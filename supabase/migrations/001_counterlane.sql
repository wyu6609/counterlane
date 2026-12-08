-- Counterlane, one private merchant per authenticated account.
-- Apply once through Supabase migrations or SQL editor. Never expose service-role keys.
create table public.merchants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  tax_bps integer not null default 0 check (tax_bps between 0 and 3000),
  created_at timestamptz not null default now()
);
create table public.products (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 100),
  barcode text not null check (barcode ~ '^[A-Za-z0-9._-]{4,64}$'),
  category text not null check (category in ('Produce','Bakery','Dairy & eggs','Pantry','Drinks','Deli')),
  price_cents integer not null check (price_cents between 1 and 10000000),
  weight_grams integer not null check (weight_grams between 1 and 1000000),
  stock integer not null check (stock between 0 and 100000000),
  pricing_mode text not null check (pricing_mode in ('unit','weight')),
  art text not null default 'jar' check (length(art) <= 30),
  color text not null default '#e8ede5' check (color ~ '^#[0-9a-fA-F]{6}$'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index products_merchant_barcode on public.products(merchant_id,lower(barcode));
create index products_merchant on public.products(merchant_id);
create table public.sales (
  id uuid primary key,
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  created_at timestamptz not null default now(),
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  subtotal_cents integer not null check (subtotal_cents between 1 and 100000000),
  tax_cents integer not null check (tax_cents >= 0),
  total_cents integer not null check (total_cents = subtotal_cents + tax_cents),
  payment text not null check (payment in ('cash','external_card')),
  note text not null default '' check (length(note) <= 300)
);
create index sales_merchant_created on public.sales(merchant_id,created_at desc);

alter table public.merchants enable row level security;
alter table public.products enable row level security;
alter table public.sales enable row level security;
revoke all on public.merchants, public.products, public.sales from anon, authenticated;
grant select, update(name,tax_bps) on public.merchants to authenticated;
grant select, insert, update, delete on public.products to authenticated;
grant select on public.sales to authenticated;

create policy merchants_select on public.merchants for select to authenticated using (owner_id = (select auth.uid()));
create policy merchants_update on public.merchants for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy products_select on public.products for select to authenticated using (exists (select 1 from public.merchants m where m.id = merchant_id and m.owner_id = (select auth.uid())));
create policy products_insert on public.products for insert to authenticated with check (exists (select 1 from public.merchants m where m.id = merchant_id and m.owner_id = (select auth.uid())));
create policy products_update on public.products for update to authenticated using (exists (select 1 from public.merchants m where m.id = merchant_id and m.owner_id = (select auth.uid()))) with check (exists (select 1 from public.merchants m where m.id = merchant_id and m.owner_id = (select auth.uid())));
create policy products_delete on public.products for delete to authenticated using (exists (select 1 from public.merchants m where m.id = merchant_id and m.owner_id = (select auth.uid())));
create policy sales_select on public.sales for select to authenticated using (exists (select 1 from public.merchants m where m.id = merchant_id and m.owner_id = (select auth.uid())));

create function public.create_merchant(p_name text, p_products jsonb default '[]'::jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; p jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in before creating a merchant.'; end if;
  if length(btrim(p_name)) not between 1 and 80 then raise exception 'Enter a store name of 1–80 characters.'; end if;
  if jsonb_typeof(p_products) is distinct from 'array' or jsonb_array_length(p_products) > 2000 then raise exception 'Invalid starter catalog.'; end if;
  insert into public.merchants(owner_id,name) values(auth.uid(),btrim(p_name)) returning id into v_id;
  for p in select value from jsonb_array_elements(p_products) loop
    insert into public.products(merchant_id,name,barcode,category,price_cents,weight_grams,stock,pricing_mode,art,color)
    values(v_id,btrim(p->>'name'),btrim(p->>'barcode'),p->>'category',(p->>'price_cents')::integer,(p->>'weight_grams')::integer,(p->>'stock')::integer,p->>'pricing_mode',coalesce(p->>'art','jar'),coalesce(p->>'color','#e8ede5'));
  end loop;
  return v_id;
end;
$$;
revoke all on function public.create_merchant(text,jsonb) from public, anon;
grant execute on function public.create_merchant(text,jsonb) to authenticated;

-- Ownership is checked inside this function because SECURITY DEFINER bypasses RLS.
-- Tax, prices and stock come from the database, never the caller's claimed totals.
-- The merchant lock serializes checkout. Updates and receipt creation are one transaction.
-- Retrying the same UUID returns the existing receipt without decrementing stock again.
create function public.checkout(p_merchant uuid, p_id uuid, p_lines jsonb, p_payment text, p_note text default '')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  m public.merchants%rowtype; p public.products%rowtype; prior public.sales%rowtype;
  line jsonb; q integer; item_total bigint; subtotal bigint := 0; tax bigint;
  items jsonb := '[]'::jsonb; receipt public.sales%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in before recording a sale.'; end if;
  select * into m from public.merchants where id=p_merchant and owner_id=auth.uid() for update;
  if not found then raise exception 'This merchant workspace is unavailable.'; end if;
  select * into prior from public.sales where id=p_id;
  if found then
    if prior.merchant_id <> m.id then raise exception 'This order identifier is unavailable.'; end if;
    return to_jsonb(prior);
  end if;
  if p_id is null then raise exception 'An order identifier is required.'; end if;
  if p_payment is null or p_payment not in ('cash','external_card') then raise exception 'Choose cash or an external card payment.'; end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 100 then raise exception 'An order needs 1–100 products.'; end if;
  if (select count(distinct value->>'productId') from jsonb_array_elements(p_lines)) <> jsonb_array_length(p_lines) then raise exception 'Duplicate or missing products in order.'; end if;
  for line in select value from jsonb_array_elements(p_lines) order by value->>'productId' loop
    if coalesce(line->>'quantity','') !~ '^[0-9]{1,9}$' then raise exception 'Enter a valid whole quantity or weight in grams.'; end if;
    q := (line->>'quantity')::integer;
    select * into p from public.products where id=(line->>'productId')::uuid and merchant_id=m.id and active for update;
    if not found then raise exception 'A product is no longer available. Refresh your catalog.'; end if;
    if q < 1 or q > p.stock then raise exception 'Not enough stock for %.', p.name; end if;
    item_total := case when p.pricing_mode='weight' then round(p.price_cents::numeric*q/1000)::bigint else p.price_cents::bigint*q end;
    subtotal := subtotal + item_total;
    if subtotal > 100000000 then raise exception 'Order total exceeds the allowed limit.'; end if;
    items := items || jsonb_build_array(jsonb_build_object('name',p.name,'barcode',p.barcode,'quantity',q,'pricingMode',p.pricing_mode,'priceCents',p.price_cents,'totalCents',item_total,'weightGrams',p.weight_grams));
    update public.products set stock=stock-q where id=p.id;
  end loop;
  if subtotal < 1 then raise exception 'Order total must be at least one cent.'; end if;
  tax := round(subtotal::numeric*m.tax_bps/10000)::bigint;
  insert into public.sales(id,merchant_id,items,subtotal_cents,tax_cents,total_cents,payment,note)
    values(p_id,m.id,items,subtotal,tax,subtotal+tax,p_payment,left(coalesce(p_note,''),300)) returning * into receipt;
  return to_jsonb(receipt);
end;
$$;
revoke all on function public.checkout(uuid,uuid,jsonb,text,text) from public, anon;
grant execute on function public.checkout(uuid,uuid,jsonb,text,text) to authenticated;
