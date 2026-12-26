import type { Day, Trip } from './model.ts'

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

function events(trip: Trip) {
  return Object.entries(trip.days).flatMap(([day, value]) =>
    (value.events ?? []).map(event => ({ ...event, day: Number(day) })))
}

// A moved activity keeps its ID. Treat its time and day as a single edit.
export function mergeTrip(base: Trip, mine: Trip, theirs: Trip): Trip | null {
  if (same(mine, base) || same(mine, theirs)) return theirs
  if (same(theirs, base)) return mine
  if (base.start !== mine.start || base.end !== mine.end ||
    base.start !== theirs.start || base.end !== theirs.end) return null

  let conflict = false
  function pick<T>(before: T, local: T, remote: T): T {
    if (same(local, before)) return remote
    if (!same(before, remote) && !same(local, remote)) conflict = true
    return local
  }
  function rows<T extends { id: string }>(original: T[], local: T[], remote: T[]) {
    const index = (list: T[]) => new Map(list.map(row => [row.id, row]))
    const a = index(original), b = index(local), c = index(remote)
    const result: T[] = []
    for (const id of new Set([...c.keys(), ...b.keys()])) {
      const row = pick(a.get(id), b.get(id), c.get(id))
      if (row) result.push(row)
    }
    return result
  }

  const title = pick(base.title, mine.title, theirs.title)
  const items = rows(base.items, mine.items, theirs.items)
  const days: Record<number, Day> = {}
  for (const key of Object.keys({ ...base.days, ...mine.days, ...theirs.days })) {
    const a = base.days[+key], b = mine.days[+key], c = theirs.days[+key]
    days[+key] = {
      place: pick(a?.place, b?.place, c?.place),
      stay: pick(a?.stay, b?.stay, c?.stay),
    }
  }
  const combined = rows(events(base), events(mine), events(theirs)).sort((a, b) => a.start - b.start)
  for (const { day, ...event } of combined) {
    const list = days[day].events ??= []
    if (list.length && list[list.length - 1].end > event.start) return null
    list.push(event)
  }
  return conflict ? null : { ...theirs, title, days, items }
}
