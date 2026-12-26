import type { Activity } from './model.ts'

export type Mode = 'rail' | 'flight' | 'road' | 'boat' | 'bus'

export function modeFor(event: Activity): Mode {
  if (event.kind === 'Flight' || event.flightCode) return 'flight'
  if (/\b(train|rail|metro|tren|express|railway|tram)\b|🚆|🚄|🚂|🚇/iu.test(event.title)) return 'rail'
  if (/\b(ferry|boat|ship|cruise|barco)\b|⛴|🚢/iu.test(event.title)) return 'boat'
  if (/\b(bus|coach|autobus)\b|🚌/iu.test(event.title)) return 'bus'
  return 'road'
}
