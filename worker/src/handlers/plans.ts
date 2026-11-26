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
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function boundedText(value: unknown, limit: number) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text.length <= limit ? text : null;
}

export async function listPlans(c: Ctx) {
  const userId = c.get("userId");
  const db = c.env.DB;
  const { results: plans } = await db.prepare(
    "SELECT id, title, timeframe, note, people_keys, archived FROM plans WHERE user_id = ? ORDER BY position DESC",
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
    })),
    people: people.map(row => row.name),
  });
}

export async function putPlan(c: Ctx) {
  const id = c.req.param("id");
  if (!id || !UUID.test(id)) return c.json({ error: "Invalid plan ID" }, 400);

  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  const title = boundedText(body?.title, 120);
  const timeframe = boundedText(body?.when, 60);
  const note = boundedText(body?.note, 500);
  if (!title || timeframe === null || note === null || !Array.isArray(body?.people) || body.people.length > 20) {
    return c.json({ error: "Invalid plan details" }, 400);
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
  const addNames = Array.from(people, ([key, name]) => db.prepare(
    "INSERT INTO plan_people_labels (user_id, name_key, name) VALUES (?, ?, ?) ON CONFLICT (user_id, name_key) DO NOTHING",
  ).bind(userId, key, name));
  const savePlan = db.prepare(
    `INSERT INTO plans (user_id, id, title, timeframe, note, people_keys) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (user_id, id) DO UPDATE SET title = excluded.title, timeframe = excluded.timeframe,
       note = excluded.note, people_keys = excluded.people_keys`,
  ).bind(userId, id.toLowerCase(), title, timeframe, note, JSON.stringify([...people.keys()]));
  // boffin: A failed plan write also rolls back any new names from that plan.
  await db.batch([...addNames, savePlan]);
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
