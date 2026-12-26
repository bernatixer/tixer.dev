import { test } from 'node:test'
import assert from 'node:assert/strict'
import { agenda, currentDay, localTime } from '../src/agenda.ts'
import { example } from '../src/sample.ts'

test('Today starts and ends at the destination’s midnight', () => {
  const trip = example()
  assert.equal(currentDay(trip, new Date('2027-09-08T18:29:59Z')), undefined)
  assert.deepEqual(currentDay(trip, new Date('2027-09-08T18:30Z')), { index: 0, minutes: 0 })
  assert.deepEqual(currentDay(trip, new Date('2027-09-13T06:35Z')), { index: 4, minutes: 725 })
  assert.deepEqual(currentDay(trip, new Date('2027-09-17T18:29Z')), { index: 8, minutes: 1439 })
  assert.equal(currentDay(trip, new Date('2027-09-17T18:30Z')), undefined)
})

test('the day’s location overrides the trip default and handles a date behind UTC', () => {
  const trip = example()
  trip.place = trip.days[0].place
  trip.days[8].place = { city: 'Los Angeles', country: 'US', lat: 34, lon: -118, zone: 'America/Los_Angeles' }
  assert.deepEqual(currentDay(trip, new Date('2027-09-18T06:00Z')), { index: 8, minutes: 1380 })
  assert.deepEqual(localTime(new Date('2027-03-28T01:00Z'), 'Europe/Madrid'), { date: '2027-03-28', minutes: 180 })
  const now = new Date()
  assert.deepEqual(localTime(now, 'Unknown'), localTime(now))
})

test('the agenda keeps saved map, ticket and booking links and only opens web URLs', () => {
  const trip = example()
  const day = trip.days[5]
  const booking = 'https://booking.example/reservation?id=123&guest=1'
  day.stay = { name: 'Inn', link: booking, notes: 'Private', paid: true }
  const events = day.events!
  events[0].location = 'https://www.openstreetmap.org/?mlat=6.9&mlon=81.1'
  events[1].location = 'https://ticket.example/1234'
  events[2].location = 'javascript:alert(1)'
  const original = JSON.stringify(trip)
  const plan = agenda(trip, 5)
  assert.equal(plan.events[0].href, events[0].location)
  assert.equal(plan.events[1].href, events[1].location)
  assert.equal(plan.events[2].href, undefined)
  assert.equal(plan.stay!.href, booking)
  assert.equal(original, JSON.stringify(trip))
})

test('directions keep waypoints in order and old stays still open', () => {
  const trip = example()
  trip.days[1].events![0].location = 'Negombo → Kurunegala → Dambulla → Sigiriya'
  const day = agenda(trip, 1)
  const params = new URL(day.events[0].href!).searchParams
  assert.equal(params.get('origin'), 'Negombo')
  assert.equal(params.get('waypoints'), 'Kurunegala|Dambulla')
  assert.equal(params.get('destination'), 'Sigiriya')
  assert.equal(day.stay!.name, 'Treehouse lodge')
  assert.match(day.stay!.href!, /^https:\/\/www.google.com\/maps\/search/)
  trip.days[1].stay = 'https://booking.example/private'
  assert.equal(agenda(trip, 1).stay!.href, trip.days[1].stay)
  assert.equal(agenda({ ...trip, days: {} }, 0).events.length, 0)
})
