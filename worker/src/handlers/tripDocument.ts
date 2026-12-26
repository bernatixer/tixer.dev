type RecordValue = Record<string, unknown>;
export function record(value: unknown): value is RecordValue {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export const identifier = (value: unknown): value is string =>
  typeof value === "string" && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value);

function text(value: unknown, limit: number) {
  return typeof value === "string" && value.length <= limit;
}

function date(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\d$/.test(value) || value < "1900-01-01") return false;
  const parsed = new Date(value);
  return Number.isFinite(+parsed) && parsed.toISOString().startsWith(value);
}

function place(value: unknown) {
  return value === undefined || (record(value) && text(value.city, 256) && text(value.country, 256) &&
    text(value.zone, 128) && typeof value.lat === "number" && Math.abs(value.lat) <= 90 &&
    typeof value.lon === "number" && Math.abs(value.lon) <= 180);
}

function stay(value: unknown) {
  if (value === undefined || text(value, 8192)) return true;
  if (!record(value) || !text(value.name, 512) || !text(value.cost ?? "", 100) ||
    !text(value.notes ?? "", 65536) || (value.paid !== undefined && typeof value.paid !== "boolean")) return false;
  if (value.link === undefined) return true;
  if (typeof value.link !== "string" || value.link.length > 8192) return false;
  try { return ["http:", "https:"].includes(new URL(value.link).protocol); }
  catch { return false; }
}

const kinds = ["Visit", "Travel", "Flight", "Food", "Outdoors", "Other"];
const groups = ["Essentials", "Clothes", "Toiletries", "Tech", "Extras"];

export function validTrip(t: unknown): t is RecordValue & { id: string } {
  if (!record(t) || !identifier(t.id) || typeof t.title !== "string" || !t.title.trim() || t.title.length > 70 ||
    !date(t.start) || !date(t.end) || t.end < t.start ||
    typeof t.cover !== "string" || !["rail", "coast", "peaks"].includes(t.cover) ||
    !place(t.place) || !record(t.days) || !Array.isArray(t.items)) return false;
  const ids = new Set<string>();
  function fresh(id: unknown) {
    if (!identifier(id) || ids.has(id)) return false;
    ids.add(id);
    return true;
  }
  const last = (Date.parse(t.end) - Date.parse(t.start)) / 86400000;
  for (const [index, day] of Object.entries(t.days)) {
    if (!/^(0|[1-9]\d{0,6})$/.test(index) || !record(day) || !place(day.place) || !stay(day.stay)) return false;
    const events = day.events === undefined ? [] : day.events;
    if (!Array.isArray(events) || (+index > last && (events.length || day.stay || day.place))) return false;
    let end = 0;
    for (const event of events) {
      if (!record(event) || !fresh(event.id) || !text(event.title, 120) || !text(event.notes, 65536) ||
        typeof event.kind !== "string" || !kinds.includes(event.kind) ||
        !text(event.location ?? "", 2048) || !text(event.flightCode ?? "", 12) ||
        typeof event.start !== "number" || typeof event.end !== "number" ||
        !Number.isInteger(event.start) || !Number.isInteger(event.end) ||
        event.start < end || event.end <= event.start || event.end > 1440) return false;
      end = event.end;
    }
  }
  return t.items.every(item => record(item) && fresh(item.id) && text(item.title, 100) &&
    typeof item.group === "string" && groups.includes(item.group) && typeof item.packed === "boolean");
}
