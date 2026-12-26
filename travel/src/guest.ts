import type { Trip } from './model.ts'

export type Book = { trips: Trip[]; active?: string }
export const guestKey = 'roam.trips.v1'
export const accountKey = 'trip.useAccount'

export function readGuest(): Book | null {
  try {
    const data = JSON.parse(localStorage.getItem(guestKey) ?? '{"trips":[]}')
    return Array.isArray(data?.trips) ? data : null
  } catch { return null }
}

// Another tab could have edited this trip while the upload was in flight.
export function removeImported(original: Trip) {
  const book = readGuest()
  if (!book) return false
  const current = book.trips.find(t => t.id === original.id)
  if (!current) return true
  if (JSON.stringify(current) !== JSON.stringify(original)) return false
  const trips = book.trips.filter(t => t.id !== original.id)
  localStorage.setItem(guestKey, JSON.stringify({
    trips, active: book.active === original.id ? trips[0]?.id : book.active,
  }))
  return true
}
