import { clock, dateAt, dayLabel, lengthOf, stayDetails, type Activity, type Place, type Trip } from '../model.ts'
import { cityPoint, readLocation, type Index, type LngLat, type Point } from './locations.ts'

export type Mode = 'rail' | 'flight' | 'road' | 'boat' | 'bus'
export type Target = { day: number; id: string }
export type Stop = Target & {
  kind: Activity['kind'] | 'City' | 'Stay'
  title: string
  time: string
  point?: Point
  approximate?: boolean
  mode?: Mode
  code?: string
  route?: { nodes: Point[]; track?: LngLat[] }
}
export type MapDay = { index: number; date: string; city: string; base?: Point; stops: Stop[] }

function modeFor(event: Activity): Mode {
  if (event.kind === 'Flight' || event.flightCode) return 'flight'
  if (/\b(train|rail|metro|tren|express|railway|tram)\b|🚆|🚄|🚂|🚇/iu.test(event.title)) return 'rail'
  if (/\b(ferry|boat|ship|cruise|barco)\b|⛴|🚢/iu.test(event.title)) return 'boat'
  if (/\b(bus|coach|autobus)\b|🚌/iu.test(event.title)) return 'bus'
  return 'road'
}

function locate(index: Index, place: Place | undefined, field: string | undefined, label: string, flight = false) {
  const value = field && readLocation(field)
  if (Array.isArray(value)) return { name: label, coords: value }
  return value ? index.lookup(value, place, flight ? 'flight' : undefined) : undefined
}

function endpoints(event: Activity, mode: Mode) {
  const location = event.location?.trim()
  if (location && /^https?:\/\//i.test(location)) {
    try {
      const url = new URL(location)
      const q = url.searchParams
      const start = q.get('origin') ?? q.get('saddr')
      const end = q.get('destination') ?? q.get('daddr')
      if (start && end) return [start, end]
      const path = url.pathname.split('/maps/dir/')[1]?.split('/@')[0]
      const stops = path?.split('/').filter(Boolean).map(s => decodeURIComponent(s.replaceAll('+', ' ')))
      if (stops && stops.length >= 2) return stops
    } catch { /* The title may still name the stops. */ }
  }
  for (const raw of [location, event.title]) {
    if (!raw || /^https?:\/\//i.test(raw)) continue
    const text = raw.replace(/^(?:(?:take |catch )?(?:a |the )?(?:train|flight|drive|bus|ferry|taxi|tren|vuelo|road|rail|fly|travel)\s+)?(?:from\s+)?/i, '')
    const parts = text.split(/\s*(?:→|->|–|—)\s*|\s+(?:to|a|-)\s+/i)
    if (parts.length > 1) return parts
    if (mode === 'flight') {
      const codes = raw.match(/\b([A-Z]{3})\s*[-/]\s*([A-Z]{3})\b/)
      if (codes) return codes.slice(1)
    }
  }
}

function journey(index: Index, place: Place | undefined, event: Activity, previous?: Point) {
  const mode = modeFor(event)
  const flight = mode === 'flight'
  const resolve = (text: string) => locate(index, place, text, text, flight)
  const parts = endpoints(event, mode)
  const base = place && cityPoint(place)
  const destination = event.title.match(/\b(?:to|into|in|towards|cap a)\s+(.+)$/i)?.[1]
  const supplied = event.location ? locate(index, place, event.location, event.title, flight) : undefined
  const arriving = flight && /\b(land|landing|arrive|arrival|arribada)\b/i.test(event.title)
  const target = supplied ?? (destination ? resolve(destination) : undefined)
  const nodes = parts ? parts.map(resolve) : [arriving || flight && !target ? undefined : previous, target ?? base]
  const point = nodes.at(-1) ?? target ?? base
  const approximate = !nodes.at(-1) || (!parts && !target)
  const result = { mode, code: event.flightCode, point, approximate }
  if (!nodes.every((p): p is Point => !!p) || nodes.length < 2) return result
  const start = nodes[0], end = nodes[nodes.length - 1]
  if (nodes.every(node => node.coords[0] === start.coords[0] && node.coords[1] === start.coords[1])) return result

  // The regional extract includes the actual rail alignment between these two stations.
  if (mode === 'rail' && nodes.length === 2 && index.track.length > 1) {
    const near = (p: Point, q: LngLat) => Math.hypot(p.coords[0] - q[0], p.coords[1] - q[1]) < .02
    const first = index.track[0], last = index.track.at(-1)!
    const track = near(start, first) && near(end, last) ? index.track :
      near(start, last) && near(end, first) ? [...index.track].reverse() : undefined
    if (track) {
      const point = { ...end, coords: track.at(-1)! }
      return { ...result, point, route: { nodes: [{ ...start, coords: track[0] }, point], track } }
    }
  }
  return { ...result, route: { nodes } }
}

export function mapDays(trip: Trip, index: Index) {
  const days: MapDay[] = []
  let previous: Point | undefined
  const length = lengthOf(trip.start, trip.end)
  // Trips can span years with only a handful of planned days.
  const numbers = length > 366 ? [...new Set([0, ...Object.keys(trip.days).map(Number)])].filter(i => i < length)
    : Array.from({ length }, (_, i) => i)
  for (const day of numbers) {
    const info = trip.days[day]
    const place = info?.place ?? trip.place
    const base = place && cityPoint(place)
    const stops: Stop[] = []
    let origin = previous ?? base
    for (const event of info?.events ?? []) {
      const stop = { day, id: event.id, title: event.title, kind: event.kind, time: clock(event.start) + ' – ' + clock(event.end) }
      if (event.kind === 'Travel' || event.kind === 'Flight') {
        const leg = journey(index, place, event, origin)
        stops.push({ ...stop, ...leg })
        origin = leg.point ?? origin
      } else {
        const point = locate(index, place, event.location, event.title) ?? index.lookup(event.title, place, 'label')
        stops.push({ ...stop, point: point ?? base, approximate: !point })
      }
    }
    const stay = stayDetails(info?.stay)
    if (stay) {
      const point = locate(index, place, stay.link, stay.name) ?? index.lookup(stay.name, place, 'label')
      stops.push({ day, id: 'stay', title: stay.name, time: 'Overnight', kind: 'Stay', point: point ?? base, approximate: !point })
    }
    if (!stops.length && !base) continue
    days.push({ index: day, date: dayLabel(dateAt(trip.start, day)), city: place?.city ?? 'Day ' + (day + 1), base, stops })
    previous = base ?? origin
  }
  return days
}

export function points(stop: Stop): LngLat[] {
  return stop.route?.track ?? stop.route?.nodes.map(p => p.coords) ?? (stop.point ? [stop.point.coords] : [])
}

export function caption(stop: Stop) {
  if (stop.route) return stop.route.nodes.map(p => p.name).join(' → ')
  if (!stop.point) return 'Location unknown'
  if (stop.point.city) return stop.point.name + ' · City only'
  return stop.point.name === stop.title ? '' : stop.point.name
}

// Keep routes that cross the antimeridian in a single copy of the world.
export function unwrap([x, y]: LngLat, reference: number): LngLat {
  return [x + 360 * Math.round((reference - x) / 360), y]
}
