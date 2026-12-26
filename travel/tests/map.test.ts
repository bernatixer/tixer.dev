import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readPlaces } from '../src/places.ts'
import { example } from '../src/sample.ts'
import { locationIndex, readLocation } from '../src/map/locations.ts'
import { mapDays, points, unwrap } from '../src/map/route.ts'

const fixtures = (file: string) => JSON.parse(readFileSync(new URL('../public/map/' + file + '.json', import.meta.url), 'utf8'))
const search = readPlaces(readFileSync(new URL('../public/places.tsv', import.meta.url), 'utf8'))
const index = locationIndex(search, fixtures('airports'), fixtures('sri-lanka'), fixtures('nanu-oya-ella'))

test('map links prefer exact pins, validate ranges and never dereference booking links', () => {
  for (const value of [
    '6.82, 81.12', 'geo:6.82,81.12', 'https://maps.apple.com/?ll=6.82,81.12',
    'https://www.openstreetmap.org/?mlat=6.82&mlon=81.12#map=12/2/1',
    'https://www.google.com/maps/place/X/@2,1,7z/data=!3d6.82!4d81.12',
    'https://maps.google.com/?q=6.82%2C81.12', 'https://www.openstreetmap.org/#map=12/6.82/81.12',
    'https://hotel.example/?latitude=6.82&longitude=81.12',
  ]) assert.deepEqual(readLocation(value), [81.12, 6.82])
  assert.equal(readLocation('https://maps.google.com/?ll=99,1'), undefined)
  assert.equal(readLocation('https://booking.com/hotel/lk/hill-top-guesthouse.en.html?ref=123'), 'hill top guesthouse')
  assert.equal(readLocation('https://example.org/%zz'), undefined)
})

test('the sample keeps day and time associations and uses the regional rail alignment', () => {
  const trip = example()
  const original = JSON.stringify(trip)
  const days = mapDays(trip, index)
  assert.equal(JSON.stringify(trip), original)
  assert.equal(days.length, 9)
  const train = days[4].stops.find(stop => stop.mode === 'rail')!
  assert.equal(train.day, 4)
  assert.equal(train.id, trip.days[4].events![2].id)
  assert.equal(train.time, '11:00 – 14:00')
  assert.deepEqual(train.route!.nodes.map(p => p.name), ['Nanu Oya', 'Ella'])
  assert.ok(points(train).length > 100)
  assert.equal(days[4].stops.at(-1)?.kind, 'Stay')
  assert.equal(days[4].stops.at(-1)?.approximate, true)
  assert.equal(days[0].stops[0].route, undefined)
  assert.equal(days[8].stops.find(s => s.mode === 'flight')?.route, undefined)
})

test('a saved location, a named sight and a stay with coordinates appear in their day', () => {
  const trip = example()
  trip.days[5].stay = { name: 'Inn', link: 'https://www.openstreetmap.org/?mlat=6.87&mlon=81.05' }
  trip.days[5].events![0].location = '6.85, 81.07'
  const day = mapDays(trip, index)[5]
  assert.deepEqual(day.stops[0].point?.coords, [81.07, 6.85])
  assert.deepEqual(day.stops[1].point?.coords, [81.06163, 6.87676])
  assert.deepEqual(day.stops.at(-1)?.point?.coords, [81.05, 6.87])
  assert.equal(day.stops.at(-1)?.approximate, false)
})

test('explicit endpoints override adjacent cities, including airport codes and directions URLs', () => {
  const trip = example()
  const flight = trip.days[0].events![0]
  flight.title = 'BCN-CMB'
  flight.flightCode = 'XX123'
  const leg = mapDays(trip, index)[0].stops[0]
  assert.deepEqual(leg.route?.nodes.map(p => p.name), ['BCN', 'CMB'])
  assert.equal(leg.code, 'XX123')
  const ride = trip.days[1].events![0]
  ride.location = 'https://maps.google.com/?origin=Kandy&destination=Ella'
  assert.deepEqual(mapDays(trip, index)[1].stops[0].route?.nodes.map(p => p.name), ['Kandy', 'Ella'])
  ride.location = 'https://www.google.com/maps/dir/Nanu+Oya/Ella/@7,81,8z'
  assert.deepEqual(mapDays(trip, index)[1].stops[0].route?.nodes.map(p => p.name), ['Nanu Oya', 'Ella'])
  ride.location = 'Negombo → Kurunegala → Pidurangala Rock → Sigiriya'
  assert.equal(mapDays(trip, index)[1].stops[0].route?.nodes.length, 4)
})

test('a hotel name alone cannot send the map to a namesake city in another country', () => {
  const trip = example()
  trip.days[5].stay = { name: 'Barcelona', link: 'https://booking.example/reservation/123' }
  const stay = mapDays(trip, index)[5].stops.at(-1)!
  assert.equal(stay.approximate, true)
  assert.equal(stay.point?.name, 'Ella')
})

test('unlocated trips are safe to open, and dateline crossings use the short span', () => {
  assert.deepEqual(mapDays({ ...example(), days: {} }, index), [])
  assert.deepEqual(unwrap([-179, 2], 178), [181, 2])
  assert.deepEqual(unwrap([179, 2], -178), [-181, 2])
})
