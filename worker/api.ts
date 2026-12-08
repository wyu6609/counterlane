import { buildSale, uuid, validateProduct } from "../src/domain.ts";
import type {
  CartLine,
  Merchant,
  Product,
  Sale,
  ShopData,
} from "../src/domain.ts";
import { seedProducts } from "../src/seed.ts";

export interface Statement {
  bind(...values: unknown[]): Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}
export interface Database {
  prepare(sql: string): Statement;
  batch(statements: Statement[]): Promise<{ meta: { changes: number } }[]>;
}
export interface Env {
  DB: Database;
}
type MerchantRow = {
  id: string;
  owner_id: string;
  name: string;
  tax_bps: number;
  revision: number;
  lock_token: string;
};
class ApiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
const guard =
  "EXISTS (SELECT 1 FROM merchants WHERE id = ? AND lock_token = ?)";
const validId = (value: unknown) =>
  typeof value === "string" && /^[a-f0-9-]{36}$/i.test(value);
const merchantValue = (m: MerchantRow): Merchant => ({
  id: m.id,
  name: m.name,
  taxBps: m.tax_bps,
  currency: "USD",
});
async function getMerchant(db: Database, userId: string) {
  return db
    .prepare("SELECT * FROM merchants WHERE owner_id = ?")
    .bind(userId)
    .first<MerchantRow>();
}
async function getProducts(db: Database, id: string): Promise<Product[]> {
  const r = await db
    .prepare("SELECT body FROM products WHERE merchant_id = ? ORDER BY rowid")
    .bind(id)
    .all<{ body: string }>();
  return r.results.map((r) => JSON.parse(r.body) as Product);
}
async function getShop(db: Database, m: MerchantRow): Promise<ShopData> {
  const [products, sales] = await Promise.all([
    getProducts(db, m.id),
    db
      .prepare(
        "SELECT body FROM sales WHERE merchant_id = ? ORDER BY created_at DESC LIMIT 1000",
      )
      .bind(m.id)
      .all<{ body: string }>(),
  ]);
  return {
    version: 1,
    merchant: merchantValue(m),
    products,
    sales: sales.results.map((s) => JSON.parse(s.body) as Sale),
  };
}
async function lockBatch(
  db: Database,
  m: MerchantRow,
  nonce: string,
  statements: Statement[],
) {
  const result = await db.batch([
    db
      .prepare(
        "UPDATE merchants SET revision = revision + 1, lock_token = ? WHERE id = ? AND owner_id = ? AND revision = ?",
      )
      .bind(nonce, m.id, m.owner_id, m.revision),
    ...statements,
  ]);
  if (result[0]?.meta.changes !== 1)
    throw new ApiError(
      "Your catalog changed on another device. Refresh and review the order before trying again.",
      409,
    );
  return result;
}
function cleanProduct(
  value: unknown,
  m: MerchantRow,
  others: Product[],
  fresh = false,
): Product {
  if (!value || typeof value !== "object")
    throw new ApiError("Enter valid product details.");
  const p = value as Record<string, unknown>;
  const product: Product = {
    id: fresh ? uuid() : String(p.id),
    merchantId: m.id,
    name: String(p.name ?? "").trim(),
    barcode: String(p.barcode ?? "").trim(),
    category: p.category as Product["category"],
    priceCents: Number(p.priceCents),
    weightGrams: Number(p.weightGrams),
    stock: Number(p.stock),
    pricingMode: p.pricingMode as Product["pricingMode"],
    art: typeof p.art === "string" ? p.art.slice(0, 30) : "jar",
    color: /^#[0-9a-f]{6}$/i.test(String(p.color))
      ? String(p.color)
      : "#e8ede5",
    active: p.active !== false,
  };
  if (!validId(product.id)) throw new ApiError("Invalid product identifier.");
  validateProduct(product, others);
  return product;
}
function productInsert(
  db: Database,
  p: Product,
  m: MerchantRow,
  nonce: string,
) {
  return db
    .prepare(
      `INSERT INTO products(id,merchant_id,barcode,body) SELECT ?,?,?,? WHERE ${guard} ON CONFLICT(id) DO UPDATE SET barcode=excluded.barcode,body=excluded.body WHERE products.merchant_id=excluded.merchant_id`,
    )
    .bind(p.id, m.id, p.barcode.toLowerCase(), JSON.stringify(p), m.id, nonce);
}

export async function handleApi(request: Request, env: Env): Promise<Response> {
  try {
    // These identity headers are supplied and validated by Sites dispatch, never by the frontend.
    const userId = request.headers.get("oai-authenticated-user-id"),
      email = request.headers.get("oai-authenticated-user-email");
    if (!userId || !email)
      return json({ error: "Sign in to your private merchant account." }, 401);
    const url = new URL(request.url);
    if (request.method !== "GET") {
      const origin = request.headers.get("Origin");
      if (origin && origin !== url.origin)
        throw new ApiError("Cross-origin writes are not allowed.", 403);
      if (!request.headers.get("Content-Type")?.includes("application/json"))
        throw new ApiError("Send a JSON request.", 415);
      if (Number(request.headers.get("Content-Length") ?? 0) > 2 * 1024 * 1024)
        throw new ApiError("Choose a request smaller than 2 MB.", 413);
    }
    if (url.pathname === "/api/me" && request.method === "GET")
      return json({ user: { id: userId, email } });
    if (!env.DB)
      return json(
        {
          error:
            "Your private database is being prepared. Please try again shortly.",
        },
        503,
      );
    const db = env.DB;
    let m = await getMerchant(db, userId);
    if (url.pathname === "/api/shop" && request.method === "GET")
      return json(m ? await getShop(db, m) : null);
    if (url.pathname === "/api/shop" && request.method === "POST") {
      if (m)
        throw new ApiError(
          "Your store already exists. Refresh to open it.",
          409,
        );
      const body = (await request.json()) as {
        name?: unknown;
        starter?: unknown;
      };
      const name = String(body.name ?? "").trim();
      if (name.length < 1 || name.length > 80)
        throw new ApiError("Enter a store name of 1–80 characters.");
      const merchantId = uuid(),
        products = body.starter === true ? seedProducts(merchantId) : [];
      await db.batch([
        db
          .prepare("INSERT INTO merchants(id,owner_id,name) VALUES(?,?,?)")
          .bind(merchantId, userId, name),
        ...products.map((p) =>
          db
            .prepare(
              "INSERT INTO products(id,merchant_id,barcode,body) VALUES(?,?,?,?)",
            )
            .bind(p.id, merchantId, p.barcode.toLowerCase(), JSON.stringify(p)),
        ),
      ]);
      m = await getMerchant(db, userId);
      return json(await getShop(db, m!), 201);
    }
    if (!m) throw new ApiError("Create your merchant workspace first.", 404);
    if (url.pathname === "/api/products" && request.method === "PUT") {
      const raw = (await request.json()) as Record<string, unknown>;
      if (!raw || !validId(raw.id))
        throw new ApiError("Invalid product identifier.");
      const existing = await db
        .prepare("SELECT merchant_id FROM products WHERE id = ?")
        .bind(raw.id)
        .first<{ merchant_id: string }>();
      if (existing && existing.merchant_id !== m.id)
        throw new ApiError("This product is unavailable.", 404);
      const products = await getProducts(db, m.id),
        p = cleanProduct(raw, m, products),
        nonce = uuid();
      await lockBatch(db, m, nonce, [productInsert(db, p, m, nonce)]);
      return json(p);
    }
    if (url.pathname === "/api/products/archive" && request.method === "POST") {
      const body = (await request.json()) as { id?: unknown };
      if (!validId(body.id)) throw new ApiError("Choose a valid product.");
      const products = await getProducts(db, m.id),
        p = products.find((p) => p.id === body.id);
      if (!p) throw new ApiError("This product is unavailable.", 404);
      const nonce = uuid();
      await lockBatch(db, m, nonce, [
        productInsert(db, { ...p, active: false }, m, nonce),
      ]);
      return json({ ok: true });
    }
    if (url.pathname === "/api/products/import" && request.method === "POST") {
      const body = (await request.json()) as { products?: unknown };
      if (
        !Array.isArray(body.products) ||
        body.products.length < 1 ||
        body.products.length > 40
      )
        throw new ApiError(
          "Import 1–40 products at a time in the private hosted version.",
        );
      const existing = await getProducts(db, m.id),
        incoming: Product[] = [];
      for (const raw of body.products)
        incoming.push(cleanProduct(raw, m, [...existing, ...incoming], true));
      const nonce = uuid();
      await lockBatch(
        db,
        m,
        nonce,
        incoming.map((p) => productInsert(db, p, m!, nonce)),
      );
      return json({ count: incoming.length });
    }
    if (url.pathname === "/api/settings" && request.method === "PATCH") {
      const body = (await request.json()) as {
        name?: unknown;
        taxBps?: unknown;
      };
      const name = String(body.name ?? "").trim(),
        tax = Number(body.taxBps);
      if (
        name.length < 1 ||
        name.length > 80 ||
        !Number.isInteger(tax) ||
        tax < 0 ||
        tax > 3000
      )
        throw new ApiError(
          "Enter a store name and a tax rate between 0% and 30%.",
        );
      const nonce = uuid();
      await lockBatch(db, m, nonce, [
        db
          .prepare(
            "UPDATE merchants SET name=?,tax_bps=? WHERE id=? AND lock_token=?",
          )
          .bind(name, tax, m.id, nonce),
      ]);
      return json({ ok: true });
    }
    if (url.pathname === "/api/checkout" && request.method === "POST") {
      const body = (await request.json()) as {
        id?: unknown;
        lines?: unknown;
        payment?: unknown;
        note?: unknown;
      };
      if (!validId(body.id))
        throw new ApiError("An order identifier is required.");
      const existing = await db
        .prepare("SELECT body FROM sales WHERE id=? AND merchant_id=?")
        .bind(body.id, m.id)
        .first<{ body: string }>();
      if (existing) return json(JSON.parse(existing.body));
      if (!Array.isArray(body.lines) || body.lines.length > 40)
        throw new ApiError(
          "Keep private orders to 40 different products or fewer.",
        );
      const products = await getProducts(db, m.id),
        sale = buildSale(
          merchantValue(m),
          products,
          body.lines as CartLine[],
          body.payment as Sale["payment"],
          String(body.note ?? ""),
          String(body.id),
        ),
        nonce = uuid();
      const statements = (body.lines as CartLine[]).map((line) => {
        const p = products.find((p) => p.id === line.productId)!;
        return productInsert(
          db,
          { ...p, stock: p.stock - line.quantity },
          m!,
          nonce,
        );
      });
      statements.push(
        db
          .prepare(
            `INSERT INTO sales(id,merchant_id,body,created_at) SELECT ?,?,?,? WHERE ${guard}`,
          )
          .bind(
            sale.id,
            m.id,
            JSON.stringify(sale),
            sale.createdAt,
            m.id,
            nonce,
          ),
      );
      try {
        await lockBatch(db, m, nonce, statements);
      } catch (e) {
        const prior = await db
          .prepare("SELECT body FROM sales WHERE id=? AND merchant_id=?")
          .bind(sale.id, m.id)
          .first<{ body: string }>();
        if (prior) return json(JSON.parse(prior.body));
        throw e;
      }
      return json(sale, 201);
    }
    return json({ error: "That action is unavailable." }, 404);
  } catch (e) {
    if (e instanceof ApiError) return json({ error: e.message }, e.status);
    const message = e instanceof Error ? e.message : "";
    if (/UNIQUE constraint failed/.test(message))
      return json(
        {
          error: "That barcode or store already exists. Refresh and try again.",
        },
        409,
      );
    if (e instanceof SyntaxError)
      return json(
        { error: "The request could not be read. Please try again." },
        400,
      );
    if (
      /stock|product|barcode|order|quantity|weight|price|tax|category|selling unit/i.test(
        message,
      ) &&
      !message.includes("SQL")
    )
      return json({ error: message }, 400);
    console.error("Counterlane API request failed", urlPath(request));
    return json(
      {
        error:
          "The change could not be saved. Refresh and try again; your order is kept for retry.",
      },
      503,
    );
  }
}
function urlPath(request: Request) {
  return new URL(request.url).pathname;
}
