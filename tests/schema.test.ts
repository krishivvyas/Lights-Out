// supabase/schema.sql in a real Postgres (PGlite), with small stand-ins for Supabase's auth schema.
import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { MAX_XP, levelOf } from "../shared/progress";

const A = "11111111-1111-1111-1111-111111111111", B = "22222222-2222-2222-2222-222222222222";
let db: PGlite;

/** run as a signed-in player (what Supabase does for requests with their login) */
async function as<T>(uid: string, sql: string, params: unknown[] = []) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false);`);
  try { return await db.query<T>(sql, params); } finally { await db.exec("reset role;"); }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated;
    insert into auth.users values ('${A}'), ('${B}');
  `);
  await db.exec(readFileSync("supabase/schema.sql", "utf8"));
  await db.exec("grant select, insert, update on public.profiles to authenticated;"); // Supabase grants this by default
  await db.exec(readFileSync("supabase/schema.sql", "utf8")); // running it twice is safe
}, 60_000);

describe("supabase/schema.sql", () => {
  it("lets a player create and read only their own row", async () => {
    await as(A, "insert into public.profiles (id, nickname, xp) values ($1, 'Sleepy Kettle', 500)", [A]);
    await expect(as(A, "insert into public.profiles (id, nickname, xp) values ($1, 'Sneaky', 1)", [B])).rejects.toThrow();
    const mine = await as<{ nickname: string; level: number }>(A, "select nickname, level from public.profiles");
    expect(mine.rows).toEqual([{ nickname: "Sleepy Kettle", level: levelOf(500).level }]);
    expect((await as(B, "select * from public.profiles")).rows).toEqual([]);
  });

  it("can't change someone else's row", async () => {
    const r = await as(B, "update public.profiles set xp = 9999 where id = $1", [A]);
    expect(r.affectedRows ?? 0).toBe(0);
  });

  it("keeps XP believable: never down, a little per save, never past the top", async () => {
    await as(A, "update public.profiles set xp = 100 where id = $1", [A]);
    expect((await db.query<{ xp: number }>("select xp from public.profiles where id = $1", [A])).rows[0].xp).toBe(500);
    await as(A, "update public.profiles set xp = 1000000 where id = $1", [A]);
    const now = (await db.query<{ xp: number; level: number }>("select xp, level from public.profiles where id = $1", [A])).rows[0];
    expect(now.xp).toBeGreaterThan(500);
    expect(now.xp).toBeLessThanOrEqual(500 + 1000);
    expect(now.level).toBe(levelOf(now.xp).level);
    // a long break allows a whole match's worth, but still capped
    await db.exec(`alter table public.profiles disable trigger lo_guard_profile; update public.profiles set updated_at = now() - interval '1 day'; alter table public.profiles enable trigger lo_guard_profile;`);
    await as(A, "update public.profiles set xp = 1000000 where id = $1", [A]);
    const later = (await db.query<{ xp: number }>("select xp from public.profiles where id = $1", [A])).rows[0].xp;
    expect(later).toBe(Math.min(MAX_XP, now.xp + 1000));
  });

  it("a new player's first save is capped at the top level", async () => {
    await as(B, "insert into public.profiles (id, xp) values ($1, 999999)", [B]);
    const b = (await db.query<{ xp: number; level: number }>("select xp, level from public.profiles where id = $1", [B])).rows[0];
    expect(b).toEqual({ xp: MAX_XP, level: 30 });
  });
});
