import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { requireTripAuth } from "../auth";
import type { Env, Variables } from "../types";
import { identifier, record, validTrip } from "./tripDocument";

type TripEnv = { Bindings: Env; Variables: Variables };
export const trips = new Hono<TripEnv>();
trips.onError((_error, c) => c.json({ error: "Trips unavailable" }, 500));
trips.use("*", requireTripAuth);
trips.use("*", bodyLimit({
  maxSize: 512 * 1024,
  onError: c => c.json({ error: "Trip exceeds 512 KB" }, 413),
}));

async function body(c: Context<TripEnv>) {
  const value = await c.req.json().catch(() => null);
  return record(value) ? value : {};
}

const missing = (c: Context<TripEnv>) => c.json({ error: "Trip unavailable" }, 404);
const conflict = (c: Context<TripEnv>) => c.json({ error: "Trip has changed" }, 409);
const access = "(owner_id = ? OR EXISTS (SELECT 1 FROM trip_members WHERE trip_id = trips.id AND user_id = ?))";
const clearLink = "UPDATE trips SET invite_hash = NULL, invite_expires = NULL WHERE id = ? AND owner_id = ?";

trips.get("/", async c => {
  const user = c.get("userId");
  const { results } = await c.env.DB.prepare(`
    SELECT id, revision, owner_id = ? AS owned FROM trips WHERE owner_id = ?
    OR id IN (SELECT trip_id FROM trip_members WHERE user_id = ?) ORDER BY created_at DESC
  `).bind(user, user, user).all();
  return c.json(results);
});

trips.get("/:id", async c => {
  const user = c.get("userId");
  const row = await c.env.DB.prepare(`SELECT document, revision, owner_id = ? AS owned
    FROM trips WHERE id = ? AND ${access}`)
    .bind(user, c.req.param("id"), user, user).first<{ document: string; revision: number; owned: number }>();
  return row ? c.json({ trip: JSON.parse(row.document), revision: row.revision, owned: row.owned }) : missing(c);
});

trips.post("/", async c => {
  const { trip } = await body(c);
  if (!validTrip(trip)) return c.json({ error: "Invalid trip" }, 400);
  const result = await c.env.DB.prepare(`INSERT INTO trips (id, owner_id, document, created_at)
    VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`)
    .bind(trip.id, c.get("userId"), JSON.stringify(trip), new Date().toISOString()).run();
  return result.meta.changes ? c.json({ revision: 1 }, 201) : conflict(c);
});

trips.put("/:id", async c => {
  const { trip, revision } = await body(c);
  if (!validTrip(trip) || trip.id !== c.req.param("id") || !Number.isSafeInteger(revision)) {
    return c.json({ error: "Invalid trip" }, 400);
  }
  const user = c.get("userId");
  // Check membership and revision in the write itself, even if access changed since the last read.
  const result = await c.env.DB.prepare(`UPDATE trips SET document = ?, revision = revision + 1
    WHERE id = ? AND revision = ? AND ${access}`)
    .bind(JSON.stringify(trip), trip.id, revision, user, user).run();
  if (result.meta.changes) return c.json({ revision: Number(revision) + 1 });
  const visible = await c.env.DB.prepare(`SELECT 1 FROM trips WHERE id = ? AND ${access}`)
    .bind(trip.id, user, user).first();
  return visible ? conflict(c) : missing(c);
});

trips.delete("/:id", async c => {
  const { revision } = await body(c);
  if (!Number.isSafeInteger(revision)) return c.json({ error: "Missing revision" }, 400);
  const result = await c.env.DB.prepare("DELETE FROM trips WHERE id = ? AND owner_id = ? AND revision = ?")
    .bind(c.req.param("id"), c.get("userId"), revision).run();
  return result.meta.changes ? c.json({ ok: true }) : conflict(c);
});

async function hash(token: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, "0")).join("");
}

trips.get("/:id/sharing", async c => {
  const id = c.req.param("id");
  const link = await c.env.DB.prepare("SELECT invite_expires FROM trips WHERE id = ? AND owner_id = ?")
    .bind(id, c.get("userId")).first<{ invite_expires: string | null }>();
  if (!link) return missing(c);
  const { results } = await c.env.DB.prepare("SELECT id, display_name AS name FROM trip_members WHERE trip_id = ?")
    .bind(id).all();
  return c.json({ expires: link.invite_expires, members: results });
});

trips.post("/:id/invite", async c => {
  const token = crypto.randomUUID();
  const expires = new Date(Date.now() + 7 * 86400000).toISOString();
  const result = await c.env.DB.prepare("UPDATE trips SET invite_hash = ?, invite_expires = ? WHERE id = ? AND owner_id = ?")
    .bind(await hash(token), expires, c.req.param("id"), c.get("userId")).run();
  return result.meta.changes ? c.json({ token, expires }) : missing(c);
});

trips.delete("/:id/invite", async c => {
  const result = await c.env.DB.prepare(clearLink).bind(c.req.param("id"), c.get("userId")).run();
  return result.meta.changes ? c.json({ ok: true }) : missing(c);
});

trips.post("/join", async c => {
  const { token, name } = await body(c);
  if (!identifier(token) || typeof name !== "string" || !name.trim() || name.length > 80) {
    return c.json({ error: "Invalid invitation" }, 400);
  }
  const user = c.get("userId");
  const digest = await hash(token);
  const now = new Date().toISOString();
  const valid = "invite_hash = ? AND invite_expires > ?";
  const db = c.env.DB;
  const row = await db.prepare(`INSERT INTO trip_members (trip_id, user_id, id, display_name)
    SELECT id, ?, ?, ? FROM trips WHERE ${valid} AND owner_id != ?
    ON CONFLICT(trip_id, user_id) DO NOTHING RETURNING trip_id AS id`)
    .bind(user, crypto.randomUUID(), name.trim(), digest, now, user).first()
    ?? await db.prepare(`SELECT id FROM trips WHERE ${valid} AND ${access}`).bind(digest, now, user, user).first();
  return row ? c.json(row) : c.json({ error: "Invite expired or disabled" }, 404);
});

trips.delete("/:id/members/:member", async c => {
  const user = c.get("userId");
  const id = c.req.param("id");
  const member = c.req.param("member");
  if (member === "me") {
    await c.env.DB.prepare("DELETE FROM trip_members WHERE trip_id = ? AND user_id = ?").bind(id, user).run();
    return c.json({ ok: true });
  }
  const [, result] = await c.env.DB.batch([
    c.env.DB.prepare(`${clearLink} AND EXISTS (SELECT 1 FROM trip_members WHERE trip_id = ? AND id = ?)`)
      .bind(id, user, id, member),
    c.env.DB.prepare(`DELETE FROM trip_members WHERE id = ? AND trip_id = ?
      AND EXISTS (SELECT 1 FROM trips WHERE id = ? AND owner_id = ?)`).bind(member, id, id, user),
  ]);
  return result.meta.changes ? c.json({ ok: true }) : missing(c);
});
