import type { Context } from "hono";
import type { Env, Variables } from "../types";

type Ctx = Context<{ Bindings: Env; Variables: Variables }>;

interface PlanRow {
  id: string;
  title: string;
  timeframe: string;
  note: string;
  people_keys: string;
  archived: number;
  start_month: string | null;
  end_month: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MONTH = /^(?!0000)[0-9]{4}-(?:0[1-9]|1[0-2])$/;

function isMonth(value: unknown): value is string {
  return typeof value === "string" && MONTH.test(value);
}

function isPeriod(value: unknown): value is { start: string; end: string | null } {
  if (!value || typeof value !== "object" || !("start" in value) || !("end" in value)) return false;
  return isMonth(value.start) && (value.end === null || (isMonth(value.end) && value.end >= value.start));
}

function boundedText(value: unknown, limit: number) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text.length <= limit ? text : null;
}

export async function listPlans(c: Ctx) {
  const userId = c.get("userId");
  const db = c.env.DB;
  const { results: plans } = await db.prepare(
    `SELECT p.id, p.title, p.timeframe, p.note, p.people_keys, p.archived, r.start_month, r.end_month
     FROM plans p LEFT JOIN plan_periods r ON r.user_id = p.user_id AND r.plan_id = p.id
     WHERE p.user_id = ? ORDER BY p.position DESC`,
  ).bind(userId).all<PlanRow>();

  // boffin: Read names after plans so the list can resolve every saved name.
  const { results: people } = await db.prepare(
    "SELECT name_key, name FROM plan_people_labels WHERE user_id = ? ORDER BY name_key",
  ).bind(userId).all<{ name_key: string; name: string }>();
  const namesByKey = new Map(people.map(row => [row.name_key, row.name]));

  return c.json({
    plans: plans.map(row => ({
      id: row.id,
      title: row.title,
      when: row.timeframe,
      note: row.note,
      people: (JSON.parse(row.people_keys) as string[]).map(key => {
        const name = namesByKey.get(key);
        if (name === undefined) throw new Error("Saved plan name is missing");
        return name;
      }),
      archived: row.archived === 1,
      ...(row.start_month !== null && { period: { start: row.start_month, end: row.end_month } }),
    })),
    people: people.map(row => row.name),
  });
}

export async function putPlan(c: Ctx) {
  const id = c.req.param("id")?.toLowerCase();
  if (!id || !UUID.test(id)) return c.json({ error: "Invalid plan ID" }, 400);

  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  const title = boundedText(body?.title, 120);
  const timeframe = boundedText(body?.when, 60);
  const note = boundedText(body?.note, 500);
  if (!title || timeframe === null || note === null || !Array.isArray(body?.people) || body.people.length > 20) {
    return c.json({ error: "Invalid plan details" }, 400);
  }
  const period = body.period;
  if (period !== undefined && period !== null && !isPeriod(period)) {
    return c.json({ error: "Invalid plan period" }, 400);
  }

  const people = new Map<string, string>();
  for (const input of body.people) {
    const name = boundedText(input, 40)?.normalize("NFC");
    if (!name || name.length > 40) return c.json({ error: "Invalid person name" }, 400);
    const key = name.toLowerCase();
    if (!people.has(key)) people.set(key, name);
  }

  const userId = c.get("userId");
  const db = c.env.DB;
  const writes = Array.from(people, ([key, name]) => db.prepare(
    "INSERT INTO plan_people_labels (user_id, name_key, name) VALUES (?, ?, ?) ON CONFLICT (user_id, name_key) DO NOTHING",
  ).bind(userId, key, name));
  const savePlan = db.prepare(
    `INSERT INTO plans (user_id, id, title, timeframe, note, people_keys) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (user_id, id) DO UPDATE SET title = excluded.title, timeframe = excluded.timeframe,
       note = excluded.note, people_keys = excluded.people_keys`,
  ).bind(userId, id, title, timeframe, note, JSON.stringify([...people.keys()]));
  if (period) {
    writes.push(savePlan, db.prepare(
      `INSERT INTO plan_periods (user_id, plan_id, start_month, end_month) VALUES (?, ?, ?, ?)
       ON CONFLICT (user_id, plan_id) DO UPDATE SET start_month = excluded.start_month, end_month = excluded.end_month`,
    ).bind(userId, id, period.start, period.end));
  } else {
    // boffin: Compare legacy timing against the saved text before replacing it.
    writes.push(db.prepare(
      `DELETE FROM plan_periods WHERE user_id = ?1 AND plan_id = ?2 AND
         (?3 = 1 OR EXISTS (SELECT 1 FROM plans WHERE user_id = ?1 AND id = ?2 AND timeframe <> ?4))`,
    ).bind(userId, id, period === null ? 1 : 0, timeframe), savePlan);
  }
  // boffin: The plan, period and new names save together.
  await db.batch(writes);
  return c.body(null, 204);
}

export async function setPlanArchived(c: Ctx) {
  const id = c.req.param("id");
  if (!id || !UUID.test(id)) return c.json({ error: "Invalid plan ID" }, 400);
  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (typeof body?.archived !== "boolean") return c.json({ error: "Invalid archive state" }, 400);

  const result = await c.env.DB.prepare("UPDATE plans SET archived = ? WHERE user_id = ? AND id = ?")
    .bind(body.archived ? 1 : 0, c.get("userId"), id.toLowerCase()).run();
  if (result.meta.changes === 0) return c.json({ error: "Plan not found" }, 404);
  return c.body(null, 204);
}
