-- Run as an admin in a disposable/staging Supabase project. Fixtures roll back.
begin;
insert into auth.users(id,email) values
('10000000-0000-4000-8000-000000000001','counterlane-a@example.invalid'),
('10000000-0000-4000-8000-000000000002','counterlane-b@example.invalid');
insert into public.merchants(id,owner_id,name,tax_bps) values
('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Test merchant A',0),
('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','Test merchant B',662);
insert into public.products(id,merchant_id,name,barcode,category,price_cents,weight_grams,stock,pricing_mode) values
('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Avocado','2000000000015','Produce',225,200,4,'unit'),
('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','Tomatoes','2000000000022','Produce',650,500,2000,'weight');

set local role anon;
do $$ begin
  begin perform * from public.products; raise exception 'FAIL: anonymous product access'; exception when insufficient_privilege then null; end;
  begin perform * from public.sales; raise exception 'FAIL: anonymous sales access'; exception when insufficient_privilege then null; end;
  begin perform public.create_merchant('Anonymous','[]'); raise exception 'FAIL: anonymous merchant creation'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$ declare n integer; r jsonb; begin
  assert (select count(*) from public.merchants)=1, 'Merchant isolation failed';
  assert (select count(*) from public.products)=1, 'Product isolation failed';
  assert (select count(*) from public.sales)=0, 'Unexpected sales';
  update public.products set stock=0 where id='30000000-0000-4000-8000-000000000002';
  get diagnostics n = row_count;
  assert n=0, 'Cross-merchant update succeeded';
  delete from public.products where id='30000000-0000-4000-8000-000000000002';
  get diagnostics n = row_count;
  assert n=0, 'Cross-merchant delete succeeded';
  begin
    insert into public.products(merchant_id,name,barcode,category,price_cents,weight_grams,stock,pricing_mode)
    values('20000000-0000-4000-8000-000000000002','Intrusion','bad-barcode','Pantry',100,100,1,'unit');
    raise exception 'FAIL: cross-merchant insert succeeded';
  exception when insufficient_privilege then null; end;
  begin
    update public.products set merchant_id='20000000-0000-4000-8000-000000000002' where id='30000000-0000-4000-8000-000000000001';
    raise exception 'FAIL: merchant reassignment succeeded';
  exception when insufficient_privilege then null; end;
  begin
    update public.merchants set owner_id='10000000-0000-4000-8000-000000000002';
    raise exception 'FAIL: owner reassignment succeeded';
  exception when insufficient_privilege then null; end;
  begin
    perform public.checkout('20000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000002','[{"productId":"30000000-0000-4000-8000-000000000002","quantity":500}]','cash','');
    raise exception 'FAIL: cross-merchant checkout succeeded';
  exception when raise_exception then
    if sqlerrm <> 'This merchant workspace is unavailable.' then raise; end if;
  end;
  r := public.checkout('20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','[{"productId":"30000000-0000-4000-8000-000000000001","quantity":1}]','cash','');
  assert (r->>'total_cents')::integer=225, 'Wrong unit total';
  assert (select stock from public.products where id='30000000-0000-4000-8000-000000000001')=3, 'Stock was not reduced';
  perform public.checkout('20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','[{"productId":"30000000-0000-4000-8000-000000000001","quantity":1}]','cash','');
  assert (select stock from public.products where id='30000000-0000-4000-8000-000000000001')=3, 'Idempotency failed';
  assert (select count(*) from public.sales)=1, 'Duplicate receipt created';
  begin
    perform public.checkout('20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000003','[{"productId":"30000000-0000-4000-8000-000000000001","quantity":5}]','cash','');
    raise exception 'FAIL: overselling succeeded';
  exception when raise_exception then
    if sqlerrm not like 'Not enough stock for%' then raise; end if;
  end;
  assert (select stock from public.products where id='30000000-0000-4000-8000-000000000001')=3, 'Failed sale changed stock';
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ declare r jsonb; begin
  assert (select count(*) from public.products)=1, 'Second merchant isolation failed';
  assert (select count(*) from public.sales)=0, 'Cross-merchant receipt leak';
  assert (select stock from public.products where id='30000000-0000-4000-8000-000000000002')=2000, 'Other merchant stock was changed';
  r := public.checkout('20000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000004','[{"productId":"30000000-0000-4000-8000-000000000002","quantity":500}]','external_card','');
  assert (r->>'subtotal_cents')::integer=325, 'Wrong weighted subtotal';
  assert (r->>'tax_cents')::integer=22, 'Wrong tax rounding';
  assert (r->>'total_cents')::integer=347, 'Wrong weighted total';
  assert (select stock from public.products where id='30000000-0000-4000-8000-000000000002')=1500, 'Wrong weighted stock';
end $$;
reset role;
rollback;
