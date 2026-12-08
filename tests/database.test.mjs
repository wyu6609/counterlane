import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("real PostgreSQL migration, tenant isolation, protected checkout and idempotency", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon nologin;
      create role authenticated nologin;
      create schema auth;
      create table auth.users(id uuid primary key, email text);
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema public,auth to anon,authenticated;
      grant execute on function auth.uid() to anon,authenticated;
    `);
    await db.exec(
      await readFile(
        new URL("../supabase/migrations/001_counterlane.sql", import.meta.url),
        "utf8",
      ),
    );
    await db.exec(
      await readFile(
        new URL("../supabase/tests/isolation.sql", import.meta.url),
        "utf8",
      ),
    );
    const { rows } = await db.query(
      "select count(*)::integer as count from public.merchants",
    );
    assert.equal(rows[0].count, 0, "isolation fixtures must roll back");
  } finally {
    await db.close();
  }
});
