import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { handleApi } from "../worker/api.ts";

// A real SQLite database runs the same SQL and atomic batches as the hosted D1 API.
class LocalD1 {
  constructor() {
    this.db = new DatabaseSync(":memory:");
    this.db.exec("PRAGMA foreign_keys = ON");
    this.db.exec(
      readFileSync(
        new URL("../drizzle/0000_sleepy_random.sql", import.meta.url),
        "utf8",
      ),
    );
  }
  prepare(sql) {
    const statement = this.db.prepare(sql);
    let values = [];
    const prepared = {
      bind(...args) {
        values = args;
        return prepared;
      },
      async first() {
        return statement.get(...values) ?? null;
      },
      async all() {
        return { results: statement.all(...values) };
      },
      async run() {
        const result = statement.run(...values);
        return { meta: { changes: result.changes } };
      },
    };
    return prepared;
  }
  async batch(statements) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const results = [];
      for (const statement of statements) results.push(await statement.run());
      this.db.exec("COMMIT");
      return results;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
}

test("private API: separate merchants, trusted ownership, authoritative totals and atomic retries", async () => {
  const DB = new LocalD1();
  const call = async (user, route, method = "GET", body, extraHeaders = {}) => {
    const response = await handleApi(
      new Request("https://private.example" + route, {
        method,
        headers: {
          ...(user
            ? {
                "oai-authenticated-user-id": user,
                "oai-authenticated-user-email": user + "@example.test",
              }
            : {}),
          ...(body === undefined
            ? {}
            : {
                "Content-Type": "application/json",
                Origin: "https://private.example",
              }),
          ...extraHeaders,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      { DB },
    );
    return { status: response.status, body: await response.json() };
  };
  assert.equal((await call(null, "/api/shop")).status, 401);
  assert.equal((await call("alice", "/api/shop")).body, null);
  const alice = (
    await call("alice", "/api/shop", "POST", {
      name: "Alice's store",
      starter: true,
    })
  ).body;
  const bob = (
    await call("bob", "/api/shop", "POST", {
      name: "Bob's store",
      starter: true,
    })
  ).body;
  assert.equal(alice.products.length, 20);
  assert.notEqual(alice.merchant.id, bob.merchant.id);
  assert.ok(bob.products.every((p) => p.merchantId === bob.merchant.id));
  const avocado = alice.products[0];
  assert.equal(
    (await call("bob", "/api/products", "PUT", { ...avocado, name: "Stolen" }))
      .status,
    404,
  );
  assert.equal(
    (await call("bob", "/api/products/archive", "POST", { id: avocado.id }))
      .status,
    404,
  );
  assert.equal(
    (
      await call("bob", "/api/checkout", "POST", {
        id: crypto.randomUUID(),
        lines: [{ productId: avocado.id, quantity: 1 }],
        payment: "cash",
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await call(
        "alice",
        "/api/settings",
        "PATCH",
        { name: "Changed", taxBps: 500 },
        { Origin: "https://evil.example" },
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call("alice", "/api/settings", "PATCH", {
        name: "Alice's store",
        taxBps: 500,
      })
    ).status,
    200,
  );
  const id = crypto.randomUUID();
  const order = {
    id,
    lines: [{ productId: avocado.id, quantity: 2, priceCents: 1 }],
    payment: "cash",
    note: "Test order",
    totalCents: 1,
    merchantId: bob.merchant.id,
  };
  const sale = await call("alice", "/api/checkout", "POST", order);
  assert.equal(sale.status, 201);
  assert.equal(sale.body.subtotalCents, 450);
  assert.equal(sale.body.taxCents, 23);
  assert.equal(sale.body.totalCents, 473);
  assert.equal(sale.body.merchantId, alice.merchant.id);
  assert.equal(
    (await call("alice", "/api/checkout", "POST", order)).body.id,
    id,
  );
  const updated = (await call("alice", "/api/shop")).body;
  assert.equal(updated.sales.length, 1);
  assert.equal(updated.products[0].stock, avocado.stock - 2);
  assert.equal((await call("bob", "/api/shop")).body.sales.length, 0);
  const badOrder = {
    ...order,
    id: crypto.randomUUID(),
    lines: [{ productId: avocado.id, quantity: 10000 }],
  };
  assert.equal(
    (await call("alice", "/api/checkout", "POST", badOrder)).status,
    400,
  );
  assert.equal(
    (await call("alice", "/api/shop")).body.products[0].stock,
    avocado.stock - 2,
  );
  const tomato = alice.products[1];
  const weighted = await call("alice", "/api/checkout", "POST", {
    id: crypto.randomUUID(),
    lines: [{ productId: tomato.id, quantity: 500 }],
    payment: "external_card",
  });
  assert.equal(weighted.body.subtotalCents, 325);
  assert.equal(weighted.body.totalCents, 341);
  assert.equal(
    (await call("alice", "/api/shop")).body.products[1].stock,
    tomato.stock - 500,
  );
  const duplicate = { ...avocado, id: crypto.randomUUID() };
  assert.equal(
    (await call("alice", "/api/products", "PUT", duplicate)).status,
    400,
  );
  const newProduct = {
    ...avocado,
    id: crypto.randomUUID(),
    merchantId: bob.merchant.id,
    name: "Private item",
    barcode: "000123450099",
  };
  const saved = await call("alice", "/api/products", "PUT", newProduct);
  assert.equal(saved.status, 200);
  assert.equal(saved.body.merchantId, alice.merchant.id);
  assert.equal(saved.body.barcode, "000123450099");
  assert.equal(
    (
      await call("alice", "/api/products/archive", "POST", {
        id: newProduct.id,
      })
    ).status,
    200,
  );
  assert.equal(
    (await call("alice", "/api/shop")).body.products.find(
      (p) => p.id === newProduct.id,
    ).active,
    false,
  );
  assert.equal(
    (await call("alice", "/api/products", "PUT", saved.body)).status,
    200,
  );
  assert.equal(
    (await call("alice", "/api/shop")).body.products.find(
      (p) => p.id === newProduct.id,
    ).active,
    true,
  );
  DB.db.close();
});

test("private API: stale revisions cannot oversell or partially change stock", async () => {
  const DB = new LocalD1();
  const req = (route, body) =>
    new Request("https://private.example" + route, {
      method: body ? "POST" : "GET",
      headers: {
        "oai-authenticated-user-id": "alice",
        "oai-authenticated-user-email": "alice@example.test",
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  const shop = await (
    await handleApi(req("/api/shop", { name: "Last item", starter: true }), {
      DB,
    })
  ).json();
  const p = shop.products[0];
  const revision = DB.db
    .prepare("SELECT revision FROM merchants WHERE id=?")
    .get(shop.merchant.id).revision;
  // Another device commits a change between the merchant read and the guarded batch.
  const originalBatch = DB.batch.bind(DB);
  let intervene = true;
  DB.batch = async (statements) => {
    if (intervene) {
      intervene = false;
      DB.db
        .prepare(
          "UPDATE merchants SET revision=revision+1,lock_token='other-device' WHERE id=?",
        )
        .run(shop.merchant.id);
    }
    return originalBatch(statements);
  };
  const id = crypto.randomUUID();
  const response = await handleApi(
    req("/api/checkout", {
      id,
      lines: [{ productId: p.id, quantity: 1 }],
      payment: "cash",
    }),
    { DB },
  );
  assert.equal(response.status, 409);
  assert.equal(
    DB.db
      .prepare("SELECT revision FROM merchants WHERE id=?")
      .get(shop.merchant.id).revision,
    revision + 1,
  );
  const unchanged = await (await handleApi(req("/api/shop"), { DB })).json();
  assert.equal(unchanged.products[0].stock, p.stock);
  assert.equal(unchanged.sales.length, 0);
  assert.equal(
    (
      await handleApi(
        req("/api/checkout", {
          id,
          lines: [{ productId: p.id, quantity: 1 }],
          payment: "cash",
        }),
        { DB },
      )
    ).status,
    201,
  );
  DB.db.close();
});
