import type { Place } from './model.ts'

export interface Result { name: string; place: Place; country: boolean; search: string }
export const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()
  .replaceAll('ø', 'o').replaceAll('ł', 'l').replaceAll('ß', 'ss').replaceAll('æ', 'ae')

export function readPlaces(data: string) {
  const countries = new Map<string, string>()
  const rows: Result[] = []
  for (const line of data.split('\n')) {
    if (!line) continue
    const [city, code, lat, lon, zone, capital] = line.split('\t')
    if (!zone) {
      countries.set(city, code)
      continue
    }
    const country = countries.get(code) ?? code
    const place = { city, country, zone, lat: Number(lat), lon: Number(lon) }
    if (capital) rows.push({ name: country, search: normalize(country), country: true, place })
    rows.push({ name: city, search: normalize(city), country: false, place })
  }
  return (value: string, countries = true) => {
    const [text, region] = value.split(',').map(normalize)
    if (!text) return []
    const exact: Result[] = []
    const rest: Result[] = []
    for (const row of rows) {
      if (!row.search.startsWith(text) || (!countries && row.country)) continue
      if (region && !normalize(row.place.country).startsWith(region)) continue
      if (row.search === text) exact.push(row)
      else if (rest.length < 5) rest.push(row)
    }
    return exact.concat(rest).slice(0, 5)
  }
}

let index: Promise<ReturnType<typeof readPlaces>> | undefined
export function places() {
  index ??= fetch('/places.tsv').then(r => {
    if (!r.ok) throw new Error('Place data unavailable')
    return r.text()
  }).then(readPlaces).catch(error => {
    index = undefined
    throw error
  })
  return index
}
