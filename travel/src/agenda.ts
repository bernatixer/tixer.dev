import { dateAt, lengthOf, locationLink, pad, stayDetails, webLink, type Place, type Trip } from './model.ts'

export function localTime(now: Date, zone?: string) {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(now)
    const p = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
    return { date: [p.year, p.month, p.day].join('-'), minutes: Number(p.hour) * 60 + Number(p.minute) }
  } catch {
    return { date: [now.getFullYear(), pad(now.getMonth() + 1), pad(now.getDate())].join('-'), minutes: now.getHours() * 60 + now.getMinutes() }
  }
}

export function currentDay(trip: Trip, now: Date) {
  const utc = lengthOf(trip.start, now.toISOString().slice(0, 10)) - 1
  const days = lengthOf(trip.start, trip.end)
  // A destination can be one calendar day either side of UTC.
  for (const i of [utc, utc - 1, utc + 1]) {
    if (i < 0 || i >= days) continue
    const here = localTime(now, (trip.days[i]?.place ?? trip.place)?.zone)
    if (here.date === dateAt(trip.start, i)) return { index: i, minutes: here.minutes }
  }
}

function maps(text: string, place?: Place) {
  const route = text.split(/\s*(?:→|->)\s*/).filter(Boolean)
  if (route.length > 1) {
    const params = new URLSearchParams({ api: '1', origin: route[0], destination: route.at(-1)! })
    if (route.length > 2) params.set('waypoints', route.slice(1, -1).join('|'))
    return 'https://www.google.com/maps/dir/?' + params
  }
  // A stop can be hours away from the city where the day ends.
  return locationLink(text, place && !/^(-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?|[A-Z]{3})$/.test(text) ? place : undefined)
}

export function agenda(trip: Trip, index: number) {
  const day = trip.days[index]
  const place = day?.place ?? trip.place
  const stay = stayDetails(day?.stay)
  const saved = stay?.link ? webLink(stay.link) : undefined
  const events = (day?.events ?? []).map(event => {
    const location = event.location?.trim()
    const link = location && webLink(location)
    return {
      ...event,
      address: location && !link ? location : undefined,
      href: link ? link.href : location ? maps(location) : undefined,
    }
  })
  return {
    iso: dateAt(trip.start, index), place, events,
    cityUrl: place ? locationLink(place.city + ', ' + place.country) : undefined,
    stay: stay && {
      ...stay,
      href: saved?.href ?? maps(stay.name, place),
    },
  }
}
