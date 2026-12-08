import { createClient } from "@supabase/supabase-js";
import { buildSale, validateProduct } from "./domain";
import type { ShopData, Product, Merchant, CartLine, Sale } from "./domain";
import { newDemo, seedProducts } from "./seed";
import { privateApi } from "./private-api";
const appEnv = import.meta.env as Record<string, string | undefined>;
export const sitesMode = appEnv.VITE_AUTH_PROVIDER === "sites";
export const privateAppUrl =
  "https://counterlane-private.khakisardine3.chatgpt.site";
const supabaseMode = appEnv.VITE_AUTH_PROVIDER === "supabase";
export const configured =
  sitesMode ||
  (supabaseMode &&
    Boolean(appEnv.VITE_SUPABASE_URL && appEnv.VITE_SUPABASE_ANON_KEY));
export const supabase =
  supabaseMode && appEnv.VITE_SUPABASE_URL && appEnv.VITE_SUPABASE_ANON_KEY
    ? createClient(appEnv.VITE_SUPABASE_URL!, appEnv.VITE_SUPABASE_ANON_KEY!, {
        auth: {
          flowType: "pkce",
          detectSessionInUrl: true,
          persistSession: true,
          autoRefreshToken: true,
        },
      })
    : null;
export const redirectUrl = () => location.origin + location.pathname;
const demoKey = "counterlane-demo-v1";
export function readDemo(): ShopData {
  const raw = localStorage.getItem(demoKey);
  if (raw) {
    try {
      const data = JSON.parse(raw) as ShopData;
      if (
        data.version !== 1 ||
        !Array.isArray(data.products) ||
        !Array.isArray(data.sales) ||
        !data.merchant?.id
      )
        throw new Error();
      data.products.forEach((p) => validateProduct(p));
      return data;
    } catch {
      throw new Error(
        "The local demo data could not be read. Export it from browser storage or use Reset demo in Settings.",
      );
    }
  }
  const data = newDemo();
  saveDemo(data);
  return data;
}
export function saveDemo(data: ShopData) {
  try {
    localStorage.setItem(demoKey, JSON.stringify(data));
  } catch {
    throw new Error(
      "Browser storage is unavailable or full. Changes were not saved. Free space or use a private merchant account.",
    );
  }
}
export function resetDemo() {
  const data = newDemo();
  saveDemo(data);
  return data;
}
const toProduct = (p: Record<string, unknown>): Product => ({
  id: String(p.id),
  merchantId: String(p.merchant_id),
  name: String(p.name),
  barcode: String(p.barcode),
  category: p.category as Product["category"],
  priceCents: Number(p.price_cents),
  weightGrams: Number(p.weight_grams),
  stock: Number(p.stock),
  pricingMode: p.pricing_mode as Product["pricingMode"],
  art: String(p.art),
  color: String(p.color),
  active: Boolean(p.active),
});
const productRow = (p: Product) => ({
  id: p.id,
  merchant_id: p.merchantId,
  name: p.name.trim(),
  barcode: p.barcode.trim(),
  category: p.category,
  price_cents: p.priceCents,
  weight_grams: p.weightGrams,
  stock: p.stock,
  pricing_mode: p.pricingMode,
  art: p.art,
  color: p.color,
  active: p.active,
});
const toSale = (s: Record<string, unknown>): Sale => ({
  id: String(s.id),
  merchantId: String(s.merchant_id),
  createdAt: String(s.created_at),
  items: s.items as Sale["items"],
  subtotalCents: Number(s.subtotal_cents),
  taxCents: Number(s.tax_cents),
  totalCents: Number(s.total_cents),
  payment: s.payment as Sale["payment"],
  note: String(s.note || ""),
});
function check(error: { message: string; code?: string } | null) {
  if (error)
    throw new Error(
      error.code === "23505"
        ? "That barcode is already in your catalog."
        : error.message,
    );
}
export async function fetchShop(userId: string): Promise<ShopData | null> {
  if (sitesMode) return privateApi<ShopData | null>("/api/shop");
  if (!supabase) throw new Error("Private accounts need a connected backend.");
  const m = await supabase
    .from("merchants")
    .select("*")
    .eq("owner_id", userId)
    .maybeSingle();
  check(m.error);
  if (!m.data) return null;
  const [p, s] = await Promise.all([
    supabase
      .from("products")
      .select("*")
      .eq("merchant_id", m.data.id)
      .order("created_at"),
    supabase
      .from("sales")
      .select("*")
      .eq("merchant_id", m.data.id)
      .order("created_at", { ascending: false })
      .limit(1000),
  ]);
  check(p.error);
  check(s.error);
  return {
    version: 1,
    merchant: {
      id: m.data.id,
      name: m.data.name,
      taxBps: m.data.tax_bps,
      currency: "USD",
    },
    products: (p.data ?? []).map(toProduct),
    sales: (s.data ?? []).map(toSale),
  };
}
export async function createShop(name: string, starter: boolean) {
  if (sitesMode)
    return privateApi<ShopData>("/api/shop", "POST", { name, starter });
  if (!supabase)
    throw new Error("Connect a backend to create a merchant account.");
  const { data, error } = await supabase.rpc("create_merchant", {
    p_name: name,
    p_products: starter ? seedProducts("temporary").map(productRow) : [],
  });
  check(error);
  return data;
}
export async function storeProduct(product: Product, products: Product[]) {
  validateProduct(product, products);
  if (sitesMode) return privateApi<Product>("/api/products", "PUT", product);
  if (!supabase) throw new Error("Backend not connected.");
  const { error } = await supabase
    .from("products")
    .upsert(productRow(product), { onConflict: "id" });
  check(error);
}
export async function archiveProduct(product: Product) {
  if (sitesMode)
    return privateApi("/api/products/archive", "POST", { id: product.id });
  if (!supabase) throw new Error("Backend not connected.");
  const { error } = await supabase
    .from("products")
    .update({ active: false })
    .eq("id", product.id)
    .eq("merchant_id", product.merchantId);
  check(error);
}
export async function importProducts(products: Product[]) {
  if (sitesMode)
    return privateApi("/api/products/import", "POST", { products });
  if (!supabase) throw new Error("Backend not connected.");
  const { error } = await supabase
    .from("products")
    .insert(products.map(productRow));
  check(error);
}
export async function updateMerchant(merchant: Merchant) {
  if (sitesMode)
    return privateApi("/api/settings", "PATCH", {
      name: merchant.name,
      taxBps: merchant.taxBps,
    });
  if (!supabase) throw new Error("Backend not connected.");
  const { error } = await supabase
    .from("merchants")
    .update({ name: merchant.name, tax_bps: merchant.taxBps })
    .eq("id", merchant.id);
  check(error);
}
export async function recordSale(
  shop: ShopData,
  lines: CartLine[],
  payment: Sale["payment"],
  note: string,
  id: string,
) {
  buildSale(shop.merchant, shop.products, lines, payment, note, id);
  if (sitesMode)
    return privateApi<Sale>("/api/checkout", "POST", {
      id,
      lines,
      payment,
      note,
    });
  if (!supabase) throw new Error("Backend not connected.");
  const { data, error } = await supabase.rpc("checkout", {
    p_merchant: shop.merchant.id,
    p_id: id,
    p_lines: lines,
    p_payment: payment,
    p_note: note,
  });
  check(error);
  return toSale(data as Record<string, unknown>);
}
