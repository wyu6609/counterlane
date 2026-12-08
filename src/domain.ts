export const categories = [
  "Produce",
  "Bakery",
  "Dairy & eggs",
  "Pantry",
  "Drinks",
  "Deli",
] as const;
export type Category = (typeof categories)[number];
export type Product = {
  id: string;
  merchantId: string;
  name: string;
  barcode: string;
  category: Category;
  priceCents: number;
  weightGrams: number;
  stock: number;
  pricingMode: "unit" | "weight";
  art: string;
  color: string;
  active: boolean;
};
export type Merchant = {
  id: string;
  name: string;
  taxBps: number;
  currency: "USD";
};
export type CartLine = { productId: string; quantity: number };
export type SaleItem = {
  name: string;
  barcode: string;
  quantity: number;
  pricingMode: Product["pricingMode"];
  priceCents: number;
  totalCents: number;
  weightGrams: number;
};
export type Sale = {
  id: string;
  merchantId: string;
  createdAt: string;
  items: SaleItem[];
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  payment: "cash" | "external_card";
  note: string;
};
export type ShopData = {
  version: 1;
  merchant: Merchant;
  products: Product[];
  sales: Sale[];
};
export const uuid = (): string => crypto.randomUUID();
export const money = (value: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    value / 100,
  );
export const weight = (grams: number) =>
  grams >= 1000 ? `${Number((grams / 1000).toFixed(3))} kg` : `${grams} g`;
export const quantityText = (p: Pick<Product, "pricingMode">, value: number) =>
  p.pricingMode === "weight" ? weight(value) : `${value}`;
export const lineTotal = (
  p: Pick<Product, "priceCents" | "pricingMode">,
  qty: number,
) =>
  p.pricingMode === "weight"
    ? Math.round((p.priceCents * qty) / 1000)
    : p.priceCents * qty;
export function validateProduct(p: Product, others: Product[] = []) {
  if (!p.name.trim() || p.name.trim().length > 100)
    throw new Error("Give your product a name of 1–100 characters.");
  if (!/^[A-Za-z0-9._-]{4,64}$/.test(p.barcode))
    throw new Error(
      "Use a barcode with 4–64 letters, digits, dots, hyphens or underscores.",
    );
  if (
    others.some(
      (item) =>
        item.id !== p.id &&
        item.barcode.toLowerCase() === p.barcode.toLowerCase(),
    )
  )
    throw new Error("That barcode already belongs to another product.");
  if (!categories.includes(p.category))
    throw new Error("Choose a valid category.");
  if (p.pricingMode !== "unit" && p.pricingMode !== "weight")
    throw new Error("Choose a valid selling unit.");
  if (
    !Number.isSafeInteger(p.priceCents) ||
    p.priceCents < 1 ||
    p.priceCents > 10000000
  )
    throw new Error("Enter a price between $0.01 and $100,000.");
  if (
    !Number.isSafeInteger(p.weightGrams) ||
    p.weightGrams < 1 ||
    p.weightGrams > 1000000
  )
    throw new Error("Enter a weight between 1 and 1,000,000 grams.");
  if (!Number.isSafeInteger(p.stock) || p.stock < 0 || p.stock > 100000000)
    throw new Error(
      "Stock must be a whole, nonnegative number within the allowed range.",
    );
}
export function buildSale(
  merchant: Merchant,
  products: Product[],
  lines: CartLine[],
  payment: Sale["payment"],
  note: string,
  id = uuid(),
): Sale {
  if (!lines.length) throw new Error("Add a product before recording a sale.");
  if (
    lines.length > 100 ||
    new Set(lines.map((l) => l.productId)).size !== lines.length
  )
    throw new Error("Invalid order. Please start a new order.");
  if (!["cash", "external_card"].includes(payment))
    throw new Error("Choose a payment method.");
  if (
    !Number.isInteger(merchant.taxBps) ||
    merchant.taxBps < 0 ||
    merchant.taxBps > 3000
  )
    throw new Error("Tax must be between 0% and 30%.");
  const items = lines.map((line) => {
    const p = products.find(
      (p) =>
        p.id === line.productId && p.active && p.merchantId === merchant.id,
    );
    if (!p)
      throw new Error("A product is no longer available. Refresh the catalog.");
    if (
      !Number.isSafeInteger(line.quantity) ||
      line.quantity < 1 ||
      line.quantity > p.stock
    )
      throw new Error(`Not enough stock for ${p.name}.`);
    return {
      name: p.name,
      barcode: p.barcode,
      quantity: line.quantity,
      pricingMode: p.pricingMode,
      priceCents: p.priceCents,
      totalCents: lineTotal(p, line.quantity),
      weightGrams: p.weightGrams,
    };
  });
  const subtotalCents = items.reduce((sum, item) => sum + item.totalCents, 0);
  if (subtotalCents < 1 || subtotalCents > 100000000)
    throw new Error("Order total is outside the allowed range.");
  const taxCents = Math.round((subtotalCents * merchant.taxBps) / 10000);
  return {
    id,
    merchantId: merchant.id,
    createdAt: new Date().toISOString(),
    items,
    subtotalCents,
    taxCents,
    totalCents: subtotalCents + taxCents,
    payment,
    note: note.slice(0, 300),
  };
}
export function validateImport(raw: unknown, merchant: Merchant): Product[] {
  if (
    !raw ||
    typeof raw !== "object" ||
    !("products" in raw) ||
    !Array.isArray(raw.products) ||
    !raw.products.length ||
    raw.products.length > 2000
  )
    throw new Error(
      "Choose a Counterlane catalog JSON containing 1–2,000 products.",
    );
  const products: Product[] = [];
  for (const value of raw.products) {
    if (!value || typeof value !== "object")
      throw new Error("The catalog contains an invalid product.");
    const p = value as Record<string, unknown>;
    const product = {
      id: uuid(),
      merchantId: merchant.id,
      name: String(p.name ?? "").trim(),
      barcode: String(p.barcode ?? "").trim(),
      category: p.category as Category,
      priceCents: Number(p.priceCents),
      weightGrams: Number(p.weightGrams),
      stock: Number(p.stock),
      pricingMode: p.pricingMode as Product["pricingMode"],
      art: typeof p.art === "string" ? p.art.slice(0, 30) : "jar",
      color: /^#[0-9a-f]{6}$/i.test(String(p.color))
        ? String(p.color)
        : "#e9eee5",
      active: true,
    };
    validateProduct(product, products);
    products.push(product);
  }
  return products;
}
export const ean13 = (base: string) =>
  base +
  ((10 -
    ([...base].reduce((s, n, i) => s + Number(n) * (i % 2 ? 3 : 1), 0) % 10)) %
    10);
