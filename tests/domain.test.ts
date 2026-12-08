import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSale,
  ean13,
  lineTotal,
  validateImport,
  validateProduct,
} from "../src/domain.ts";
import type { Product, Merchant } from "../src/domain.ts";
const merchant: Merchant = {
  id: "merchant-a",
  name: "Test counter",
  taxBps: 662,
  currency: "USD",
};
const unit: Product = {
  id: "unit",
  merchantId: merchant.id,
  name: "Oat milk",
  barcode: "0012345678905",
  category: "Drinks",
  priceCents: 475,
  weightGrams: 1000,
  stock: 10,
  pricingMode: "unit",
  art: "milk",
  color: "#ece5d9",
  active: true,
};
const weighted: Product = {
  ...unit,
  id: "weight",
  name: "Tomatoes",
  barcode: "2000000000022",
  category: "Produce",
  priceCents: 650,
  weightGrams: 500,
  stock: 10000,
  pricingMode: "weight",
};
test("unit and weighted prices use integer cents, with explicit kilogram conversion", () => {
  assert.equal(lineTotal(unit, 3), 1425);
  assert.equal(lineTotal(weighted, 500), 325);
  assert.equal(lineTotal(weighted, 333), 216);
});
test("checkout computes tax from the aggregate subtotal and snapshots products", () => {
  const sale = buildSale(
    merchant,
    [unit, weighted],
    [
      { productId: "unit", quantity: 2 },
      { productId: "weight", quantity: 500 },
    ],
    "cash",
    "Thank you",
    "fixed-order",
  );
  assert.equal(sale.subtotalCents, 1275);
  assert.equal(sale.taxCents, 84);
  assert.equal(sale.totalCents, 1359);
  assert.equal(sale.items[0].barcode, "0012345678905");
  assert.equal(sale.items[1].pricingMode, "weight");
  assert.equal(unit.stock, 10);
});
test("empty orders and unavailable products cannot be sold", () => {
  assert.throws(() => buildSale(merchant, [unit], [], "cash", "", "id"));
  assert.throws(() =>
    buildSale(
      merchant,
      [{ ...unit, active: false }],
      [{ productId: "unit", quantity: 1 }],
      "cash",
      "",
      "id",
    ),
  );
  assert.throws(() =>
    buildSale(
      merchant,
      [{ ...unit, merchantId: "someone-else" }],
      [{ productId: "unit", quantity: 1 }],
      "cash",
      "",
      "id",
    ),
  );
});
test("overselling, negative, fractional and non-finite quantities are rejected", () => {
  for (const quantity of [11, 0, -1, 0.5, NaN, Infinity])
    assert.throws(() =>
      buildSale(
        merchant,
        [unit],
        [{ productId: "unit", quantity }],
        "cash",
        "",
        "id",
      ),
    );
});
test("duplicate cart entries cannot bypass the stock check", () => {
  assert.throws(() =>
    buildSale(
      merchant,
      [unit],
      [
        { productId: "unit", quantity: 6 },
        { productId: "unit", quantity: 6 },
      ],
      "cash",
      "",
      "id",
    ),
  );
});
test("product validation keeps leading zeros and rejects case-insensitive duplicate barcodes", () => {
  validateProduct(unit);
  assert.equal(unit.barcode, "0012345678905");
  assert.throws(() => validateProduct({ ...unit, id: "another" }, [unit]));
  assert.throws(() =>
    validateProduct({ ...unit, barcode: "abcd" }, [
      { ...unit, id: "other", barcode: "ABCD" },
    ]),
  );
});
test("NaN, negative prices, bad stock and unknown categories cannot enter the catalog", () => {
  for (const p of [
    { ...unit, priceCents: NaN },
    { ...unit, priceCents: 0 },
    { ...unit, stock: -1 },
    { ...unit, stock: 1.5 },
    { ...unit, weightGrams: 0 },
    { ...unit, category: "Not a category" },
  ])
    assert.throws(() => validateProduct(p as Product));
});
test("catalog import ignores source ownership and assigns fresh identifiers", () => {
  const [p] = validateImport(
    { products: [{ ...unit, merchantId: "someone-else", id: "source-id" }] },
    merchant,
  );
  assert.equal(p.merchantId, merchant.id);
  assert.notEqual(p.id, "source-id");
  assert.equal(p.barcode, unit.barcode);
});
test("a malformed or duplicate import is rejected before any mutation", () => {
  assert.throws(() => validateImport({ products: [unit, unit] }, merchant));
  assert.throws(() =>
    validateImport({ products: [{ ...unit, priceCents: "free" }] }, merchant),
  );
  assert.throws(() => validateImport({ products: [] }, merchant));
});
test("EAN-13 seed codes have valid check digits", () => {
  assert.equal(ean13("400638133393"), "4006381333931");
  const codes = Array.from({ length: 20 }, (_, i) =>
    ean13(`20000000${String(i + 1).padStart(4, "0")}`),
  );
  assert.equal(new Set(codes).size, 20);
  assert.ok(codes.every((c) => /^\d{13}$/.test(c)));
});
