import { getTimes } from 'suncalc'

export type Place = { city: string; country: string; zone: string; lat: number; lon: number }
export type Activity = {
  id: string
  title: string
  kind: 'Visit' | 'Travel' | 'Flight' | 'Food' | 'Outdoors' | 'Other'
  start: number
  end: number
  notes: string
  location?: string
  flightCode?: string
}
export const groups = ['Essentials', 'Clothes', 'Toiletries', 'Tech', 'Extras'] as const
export type Item = { id: string; title: string; group: typeof groups[number]; packed: boolean }
export type Stay = { name: string; link?: string; cost?: string; paid?: boolean; notes?: string }
export type Day = { place?: Place; stay?: Stay | string; events?: Activity[] }
export type Trip = {
  id: string
  sample?: boolean
  title: string
  start: string
  end: string
  cover: 'rail' | 'coast' | 'peaks'
  place?: Place
  days: Record<number, Day>
  items: Item[]
}

export const uid = () => crypto.randomUUID()
export const date = (iso: string) => new Date(iso + 'T00:00:00Z')
export const dateAt = (start: string, day: number) => new Date(+date(start) + day * 86400000).toISOString().slice(0, 10)
export const lengthOf = (start: string, end: string) => (+date(end) - +date(start)) / 86400000 + 1
export const format = (iso: string, options: Intl.DateTimeFormatOptions) =>
  date(iso).toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' })
export const dayLabel = (iso: string) => format(iso, { weekday: 'short', day: 'numeric', month: 'short' })
export const range = (start: string, end: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).formatRange(date(start), date(end))
export const pad = (n: number) => String(n).padStart(2, '0')
export const clock = (minutes: number) => pad(Math.floor(minutes / 60)) + ':' + pad(minutes % 60)
export const minutes = (time: string) => {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

export function parseTime(value: string, end = false) {
  const match = /^(\d{1,2})(?::?(\d{2}))?$/.exec(value.trim())
  if (!match) return null
  const hour = Number(match[1])
  const minute = Number(match[2] ?? 0)
  if (end && (hour === 24 || hour === 0) && !minute) return 1440
  if (hour >= 24 || minute >= 60) return null
  return hour * 60 + minute
}

export function webLink(value: string) {
  const text = value.trim()
  if (!/^https?:\/\//i.test(text)) return undefined
  try { return new URL(text) } catch { return undefined }
}

// Earlier trips stored only the accommodation name.
export function stayDetails(stay: Day['stay']): Stay | undefined {
  if (!stay) return undefined
  if (typeof stay !== 'string') return stay
  const url = webLink(stay)
  return url ? { name: url.hostname, link: url.href } : { name: stay }
}

export function locationLink(location: string, place?: Place) {
  const text = location.trim()
  if (/^https?:\/\//i.test(text)) return webLink(text)?.href
  if (/^[a-z][a-z0-9+.-]*:/i.test(text)) return undefined
  const query = [text, place?.city, place?.country].filter(Boolean).join(', ')
  return query ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query) : undefined
}

export function daylight(iso: string, place?: Place) {
  if (!place) return null
  let local: Intl.DateTimeFormat
  try {
    local = new Intl.DateTimeFormat('en-GB', { timeZone: place.zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  } catch {
    return null
  }
  // Include the local date in the offset for islands across the international date line.
  const midnight = +date(iso)
  const nearNoon = new Date(midnight + (720 - Math.round(place.lon * 4)) * 60000)
  const parts = new Intl.DateTimeFormat('en-GB', { dateStyle: 'short', timeZone: place.zone }).formatToParts(nearNoon)
  const values = Object.fromEntries(parts.map(p => [p.type, Number(p.value)]))
  const localMidnight = Date.UTC(values.year, values.month - 1, values.day)
  const offset = minutes(local.format(nearNoon)) - (nearNoon.getTime() - localMidnight) / 60000
  const times = getTimes(new Date(midnight + (720 - offset) * 60000), place.lat, place.lon, 0, offset)
  return {
    rise: times.sunrise ? minutes(local.format(times.sunrise)) : null,
    set: times.sunset ? minutes(local.format(times.sunset)) : null,
    continuous: times.alwaysUp ? 'Midnight sun' : times.alwaysDown ? 'Polar night' : null,
  }
}

export function sky(sun: ReturnType<typeof daylight>, start: number, end: number) {
  if (!sun) return undefined
  const night = 'var(--night)'
  const day = 'var(--day)'
  if (sun.continuous) return sun.continuous === 'Polar night' ? night : day
  const boundaries: [number, boolean][] = []
  if (sun.rise !== null) boundaries.push([sun.rise, true])
  if (sun.set !== null) boundaries.push([sun.set, false])
  if (!boundaries.length) return undefined
  const stops = boundaries.sort(([a], [b]) => a - b).flatMap(([at, rising], i, all) => {
    const radius = Math.min(95, (at - (all[i-1]?.[0] ?? -200)) / 2, ((all[i+1]?.[0] ?? 1640) - at) / 2)
    const colors = [night, 'var(--twilight)', 'var(--horizon)', 'var(--sunlight)', day]
    return (rising ? colors : colors.reverse()).map((color, n) =>
      color + ' ' + ((at + (n - 2) * radius / 2 - start) * 100 / (end - start)) + '%')
  })
  return 'linear-gradient(to bottom, ' + stops.join(',') + ')'
}

export function conflict(events: Activity[], event: { id?: string; start: number; end: number }) {
  return events.find(e => e.id !== event.id && e.end > event.start && e.start < event.end)
}

// The button only covers the open part of this hour. A new plan can continue into the next.
export function freeSlots(events: Activity[], hour: number) {
  const slots = []
  let start = hour * 60
  const limit = start + 60
  for (const event of events) {
    if (event.end <= start) continue
    if (event.start > start) slots.push({ start, end: Math.min(start + 60, event.start) })
    start = event.end
    if (start >= limit) return slots
  }
  slots.push({ start, end: Math.min(start + 60, 1440) })
  return slots
}

// Standard quarter-hour slots stack. Only shorter custom times can share a row.
export const markerMinutes = 15
export function lanes(events: Activity[], endOfGrid = 1440) {
  const layout: { lane: number; columns: number }[] = []
  let ends: number[] = []
  let group = 0
  for (const [i, event] of events.entries()) {
    const start = Math.min(event.start, endOfGrid - markerMinutes)
    if (ends.every(end => end <= start)) {
      ends = []
      group = i
    }
    const free = ends.findIndex(end => end <= start)
    const lane = free === -1 ? ends.length : free
    ends[lane] = Math.max(event.end, start + markerMinutes)
    layout.push({ lane, columns: ends.length })
    if (free === -1) for (let j = group; j < i; j++) layout[j].columns = ends.length
  }
  return layout
}

export function withEvent(trip: Trip, from: number, to: number, event: Activity | null, id: string) {
  const days = { ...trip.days }
  days[from] = { ...days[from], events: (days[from]?.events || []).filter(e => e.id !== id) }
  if (event) {
    const events = days[to]?.events ?? []
    if (conflict(events, event)) throw new Error('This time is already taken.')
    days[to] = { ...days[to], events: [...events, event].sort((a, b) => a.start - b.start) }
  }
  return { ...trip, days }
}

export function canFit(trip: Trip, length: number) {
  return Object.entries(trip.days).every(([i, day]) =>
    Number(i) < length || !(day.stay || day.place || day.events?.length))
}

// Snap the change in time so a horizontal drag keeps the original minutes.
export function moveActivity(event: Activity, delta: number, low: number, high: number) {
  const duration = event.end - event.start
  const snapped = Math.round(delta / 15) * 15
  const start = Math.max(low, Math.min(high - duration, event.start + snapped))
  return { ...event, start, end: start + duration }
}

export function selectRange(origin: number, cursor: number, low: number, high: number) {
  const fixed = Math.floor(origin / 15) * 15
  const moving = Math.round(cursor / 15) * 15
  const start = Math.max(low, Math.min(fixed, moving))
  return { start, end: Math.min(high, Math.max(fixed, moving, start + 15)) }
}
