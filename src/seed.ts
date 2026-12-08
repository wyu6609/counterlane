import { ean13, uuid } from "./domain.ts";
import type { Product, ShopData, Merchant, Category } from "./domain.ts";
const rows: [
  string,
  Category,
  number,
  number,
  number,
  "unit" | "weight",
  string,
  string,
][] = [
  ["Hass avocado", "Produce", 225, 200, 36, "unit", "avocado", "#e7eed9"],
  [
    "Heirloom tomatoes",
    "Produce",
    650,
    500,
    12000,
    "weight",
    "tomato",
    "#f9e7df",
  ],
  ["Sourdough loaf", "Bakery", 750, 800, 14, "unit", "bread", "#f3e9d9"],
  [
    "Pasture-raised eggs",
    "Dairy & eggs",
    680,
    720,
    22,
    "unit",
    "eggs",
    "#eeece1",
  ],
  ["Extra virgin olive oil", "Pantry", 1450, 750, 18, "unit", "oil", "#e9eadb"],
  ["Oat milk", "Drinks", 475, 1000, 28, "unit", "milk", "#ece5d9"],
  ["Fresh strawberries", "Produce", 595, 454, 16, "unit", "berry", "#f4e3e2"],
  [
    "Cultured butter",
    "Dairy & eggs",
    525,
    227,
    24,
    "unit",
    "butter",
    "#f3edd6",
  ],
  ["Almond croissant", "Bakery", 425, 110, 12, "unit", "croissant", "#f1e5d5"],
  ["Wildflower honey", "Pantry", 950, 340, 19, "unit", "honey", "#f6eacf"],
  ["Lemons", "Produce", 395, 150, 8000, "weight", "lemon", "#f4efce"],
  ["House coffee beans", "Pantry", 1600, 340, 25, "unit", "coffee", "#e9dfd5"],
  ["Greek yogurt", "Dairy & eggs", 625, 500, 18, "unit", "yogurt", "#e7edf0"],
  [
    "Sparkling mineral water",
    "Drinks",
    275,
    750,
    48,
    "unit",
    "water",
    "#e4eeed",
  ],
  ["Baby spinach", "Produce", 375, 142, 20, "unit", "spinach", "#e0eadb"],
  ["Jasmine rice", "Pantry", 550, 1000, 30, "unit", "rice", "#eee9e0"],
  ["Aged cheddar", "Deli", 2200, 250, 6000, "weight", "cheese", "#f5e8d2"],
  ["Fresh mozzarella", "Deli", 650, 226, 15, "unit", "mozzarella", "#e9eee5"],
  ["Orange juice", "Drinks", 550, 1000, 20, "unit", "juice", "#f8e9d6"],
  ["Country baguette", "Bakery", 450, 350, 4, "unit", "baguette", "#f0e6d7"],
];
export function seedProducts(merchantId: string): Product[] {
  return rows.map((r, i) => ({
    id: uuid(),
    merchantId,
    name: r[0],
    barcode: ean13(`20000000${String(i + 1).padStart(4, "0")}`),
    category: r[1],
    priceCents: r[2],
    weightGrams: r[3],
    stock: r[4],
    pricingMode: r[5],
    art: r[6],
    color: r[7],
    active: true,
  }));
}
export function newDemo(): ShopData {
  const merchant: Merchant = {
    id: uuid(),
    name: "Juniper Market",
    taxBps: 0,
    currency: "USD",
  };
  return {
    version: 1,
    merchant,
    products: seedProducts(merchant.id),
    sales: [],
  };
}
