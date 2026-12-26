import type { Place } from '../model.ts'
import { normalize, places, type Result } from '../places.ts'

export type LngLat = [number, number]
export type Point = { name: string; coords: LngLat; city?: boolean }
type Search = (text: string, countries?: boolean) => Result[]
type Airports = Record<string, LngLat>
type Landmark = [string, number, number]

export function cityPoint(place: Place): Point {
  return { name: place.city, coords: [place.lon, place.lat], city: true }
}

function pair(lat: string, lon: string): LngLat | undefined {
  const x = Number(lon), y = Number(lat)
  if (lon.trim() && lat.trim() && Math.abs(x) <= 180 && Math.abs(y) <= 90) return [x, y]
}

function coordinates(value: string) {
  const match = value.match(/^(?:geo:|loc:)?\s*(-?\d+(?:\.\d+)?)\s*[,;]\s*(-?\d+(?:\.\d+)?)\s*$/i)
  if (match) return pair(match[1], match[2])
}

// Keep booking URLs and search terms on the device. Prefer a pin over the map camera.
export function readLocation(value: string): string | LngLat | undefined {
  const raw = value.trim()
  if (!raw) return
  if (!/^https?:\/\//i.test(raw)) return coordinates(raw) ?? raw
  let url: URL, decoded: string
  try { url = new URL(raw); decoded = decodeURIComponent(raw) } catch { return }
  const q = url.searchParams
  const pin = decoded.match(/!3d(-?[\d.]+)!4d(-?[\d.]+)/)
  if (pin) return pair(pin[1], pin[2])
  const lat = q.get('mlat') ?? q.get('latitude') ?? q.get('lat')
  const lon = q.get('mlon') ?? q.get('longitude') ?? q.get('lng') ?? q.get('lon')
  if (lat && lon) return pair(lat, lon)
  for (const key of ['ll', 'query', 'q', 'destination', 'daddr', 'center']) {
    const coords = coordinates(q.get(key) ?? '')
    if (coords) return coords
  }
  const view = decoded.match(/(?:@|#map=[\d.]+\/)(-?[\d.]+)[,/](-?[\d.]+)/)
  if (view) return pair(view[1], view[2])
  if (url.hostname === 'booking.com' || url.hostname.endsWith('.booking.com')) {
    return decoded.match(/\/hotel\/[^/]+\/([^./]+)/)?.[1]?.replaceAll('-', ' ')
  }
  return q.get('query') || q.get('q') || decoded.match(/\/maps\/place\/([^/]+)/)?.[1]?.replaceAll('+', ' ')
}

const key = (s: string) => normalize(s).replace(/[’']/g, '').replace(/\s+/g, ' ')
const aliases: Record<string, string> = {
  'pidurangala': 'Pidurangala Rock', 'nine arches bridge': 'Nine Arch Bridge',
  'templo del diente': 'Temple of the Tooth', 'colombo airport': 'CMB',
}

export function locationIndex(search: Search, airports: Airports, landmarks: Landmark[], track: LngLat[]) {
  const names = new Map<string, Point[]>()
  for (const [name, x, y] of landmarks) {
    const id = key(name)
    if (!names.has(id)) names.set(id, [])
    names.get(id)!.push({ name, coords: [x, y] })
  }
  function lookup(text: string, context?: Place, source?: 'flight' | 'label'): Point | undefined {
    const parts = text.split(',').map(p => p.trim()).filter(Boolean)
    const first = parts[0]
    if (!first) return
    const lk = context?.country === 'Sri Lanka'
    const name = lk && Object.hasOwn(aliases, key(first)) ? aliases[key(first)] : first
    const code = name.toUpperCase()
    if ((source === 'flight' || name === code) && /^[A-Z]{3}$/.test(code) && airports[code]) {
      return { name: code, coords: airports[code] }
    }
    const matches = names.get(key(name))
    if (matches && (lk || parts.some(p => key(p) === 'sri lanka'))) {
      const byDistance = (p: Point) => context ? Math.hypot(context.lon - p.coords[0], context.lat - p.coords[1]) : 0
      return [...matches].sort((a, b) => byDistance(a) - byDistance(b))[0]
    }
    if (context && key(first) === key(context.city)) return cityPoint(context)
    const region = parts[1] || context?.country
    const exact = (r: Result) => r.search === normalize(first)
    const local = region && search(first + ', ' + region, false).find(exact)
    const found = local || (source !== 'label' || !region ? search(first, false).find(exact) : undefined)
    return found ? cityPoint(found.place) : undefined
  }

  return { lookup, track }
}

export type Index = ReturnType<typeof locationIndex>

let loading: Promise<Index> | undefined
export function loadIndex() {
  const json = async (path: string) => {
    const response = await fetch('/map/' + path + '.json')
    if (!response.ok) throw new Error('Location data unavailable')
    return response.json()
  }
  loading ??= Promise.all([places(), json('airports'), json('sri-lanka'), json('nanu-oya-ella')])
    .then(([search, airports, landmarks, track]) => locationIndex(search, airports, landmarks, track))
    .catch(error => { loading = undefined; throw error })
  return loading
}
