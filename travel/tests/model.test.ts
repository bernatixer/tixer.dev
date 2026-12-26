import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { canFit, conflict, dateAt, daylight, freeSlots, lanes, lengthOf, locationLink, moveActivity, parseTime, selectRange, sky, stayDetails, webLink, withEvent, type Activity } from '../src/model.ts'
import { example } from '../src/sample.ts'
import { readPlaces } from '../src/places.ts'

const search = readPlaces(readFileSync(new URL('../public/places.tsv', import.meta.url), 'utf8'))
const place = (name: string) => search(name)[0].place
const event = (id: string, start: number, end: number): Activity => ({ title: id, kind: 'Visit', id, start, end, notes: '' })

test('trip dates are inclusive, including leap day and clock changes', () => {
  assert.equal(lengthOf('2028-02-28', '2028-03-01'), 3)
  assert.equal(lengthOf('2027-01-01', '2027-01-01'), 1)
  assert.equal(dateAt('2026-03-28', 2), '2026-03-30')
  assert.equal(dateAt('2026-12-29', 5), '2027-01-03')
})

test('places include capital defaults, accented names and Sri Lankan stops', () => {
  assert.equal(place('Sri Lanka').city, 'Colombo')
  assert.equal(search('Sri Lanka', false).some(r => r.country), false)
  assert.equal(place('Reykjavik').city, 'Reykjavík')
  assert.equal(place('Barcelona, Venezuela').country, 'Venezuela')
  assert.equal(place('Sigiriya').zone, 'Asia/Colombo')
  assert.equal(place('Ella, Sri Lanka').zone, 'Asia/Colombo')
})

test('daylight uses the destination zone and changes with the season', () => {
  const local = daylight('2027-09-09', place('Negombo'))!
  assert(Math.abs(local.rise! - 362) < 3)
  assert(Math.abs(local.set! - 1094) < 3)
  const summer = daylight('2027-06-21', place('Barcelona'))!
  const winter = daylight('2027-12-21', place('Barcelona'))!
  assert(summer.set! > 21 * 60 && winter.set! < 18 * 60)
  assert(daylight('2027-01-04', place('Apia'))!.rise! < 480)
  assert.equal(daylight('2027-07-07'), null)
  assert.equal(sky(null, 0, 1440), undefined)
})

test('polar conditions and a sunset after midnight have valid gradients', () => {
  const summer = daylight('2027-06-21', place('Tromso'))
  const winter = daylight('2027-12-21', place('Tromso'))
  assert.equal(summer?.continuous, 'Midnight sun')
  assert.equal(winter?.continuous, 'Polar night')
  assert.notEqual(sky(summer, 0, 1440), sky(winter, 0, 1440))
  const late = daylight('2027-06-21', place('Reykjavik'))!
  assert(late.rise! > late.set!)
  const stops = [...sky(late, 0, 1440)!.matchAll(/ ([-.0-9]+)%/g)].map(m => Number(m[1]))
  assert.equal(stops.length, 10)
  assert.deepEqual(stops, stops.slice().sort((a,b) => a - b))
})

test('overlap excludes adjacent slots and the event being edited', () => {
  const a = event('one', 60, 120)
  assert.equal(conflict([a], event('two', 120, 180)), undefined)
  assert.equal(conflict([a], event('one', 70, 180)), undefined)
  assert.equal(conflict([a], event('two', 90, 100)), a)
  assert.equal(conflict([a], event('two', 0, 180)), a)
})

test('moving an activity keeps the old trip intact for undo and preserves lodging', () => {
  const trip = example()
  const e = trip.days[0].events![0]
  assert.throws(() => withEvent(trip, 0, 1, e, e.id))
  const moved = withEvent(trip, 0, 1, { ...e, start: 300, end: 365 }, e.id)
  assert.equal(moved.days[1].events![0].id, e.id)
  assert.equal(moved.days[0].stay, trip.days[0].stay)
  assert.equal(trip.days[0].events![0].id, e.id)
  assert(!moved.days[0].events!.includes(e))
  assert.equal(canFit(trip, 9), true)
  assert.equal(canFit(trip, 8), false)
})

test('calendar clicks use the available part of the hour', () => {
  const events = [event('a', 450, 490), event('b', 490, 505), event('c', 525, 600)]
  assert.deepEqual(freeSlots(events, 7), [{ start: 420, end: 450 }])
  assert.deepEqual(freeSlots(events, 8), [{ start: 505, end: 525 }])
  assert.deepEqual(freeSlots(events, 9), [])
  assert.deepEqual(freeSlots([event('d', 1360, 1420)], 23), [{ start: 1420, end: 1440 }])
  assert.deepEqual(freeSlots([event('a', 915, 945)], 15), [{ start: 900, end: 915 }, { start: 945, end: 1005 }])
})

test('a half hour before the temple stays full width after saving', () => {
  const temple = event('Temple of the Tooth', 930, 1050)
  const [slot] = freeSlots([temple], 15)
  assert.deepEqual(slot, { start: 900, end: 930 })
  assert.deepEqual(lanes([event('Tea', slot.start, slot.end), temple]), [
    { lane: 0, columns: 1 }, { lane: 0, columns: 1 },
  ])
  assert.deepEqual(lanes([event('A', 900, 915), event('B', 915, 930), temple]).map(block => block.columns), [1, 1, 1])
})

test('time fields accept 24-hour times and numeric entry, with midnight as an end', () => {
  assert.equal(parseTime('15:30'), 930)
  assert.equal(parseTime('1530'), 930)
  assert.equal(parseTime('905'), 545)
  assert.equal(parseTime('00:00'), 0)
  assert.equal(parseTime('00:00', true), 1440)
  assert.equal(parseTime('24:00', true), 1440)
  for (const time of ['', 'a:b', '10:60', '9:', '24:00', '25:01']) assert.equal(parseTime(time), null)
})

test('locations support local place names, shared map links and a city fallback', () => {
  const kandy = place('Kandy')
  const url = 'https://maps.app.goo.gl/example'
  assert.equal(locationLink(url, kandy), url)
  assert.equal(new URL(locationLink('Tea & Co', kandy)!).searchParams.get('query'), 'Tea & Co, Kandy, Sri Lanka')
  assert.equal(new URL(locationLink('', kandy)!).searchParams.get('query'), 'Kandy, Sri Lanka')
  assert.equal(locationLink(''), undefined)
  assert.equal(locationLink('javascript:alert(1)'), undefined)
})

test('moving a flight keeps its code, location and notes', () => {
  const flight: Activity = { ...event('Flight', 500, 575), kind: 'Flight', flightCode: 'UL504', location: 'Gate 7', notes: 'Window seat' }
  const moved = moveActivity(flight, 60, 0, 1440)
  assert.deepEqual(moved, { ...flight, start: 560, end: 635 })
})

test('overnight stays still open from saved names and links', () => {
  assert.equal(stayDetails(''), undefined)
  assert.equal(stayDetails(undefined), undefined)
  assert.deepEqual(stayDetails('Lagoon guesthouse'), { name: 'Lagoon guesthouse' })
  const link = 'https://booking.example/stay?id=37'
  assert.deepEqual(stayDetails(link), { name: 'booking.example', link })
  assert.equal(webLink('  ' + link + '  ')?.href, link)
  for (const value of ['javascript:alert(1)', 'https://', 'file:///tmp/test', 'not a link']) {
    assert.equal(webLink(value), undefined)
  }
})

test('moving an activity preserves the booking details on both nights', () => {
  const trip = example()
  const stay = { name: 'Guesthouse', link: 'https://booking.example/37', cost: 'LKR 25,000', paid: true, notes: 'Booking ID 72501' }
  trip.days[0].stay = stay
  trip.days[1].stay = { ...stay, cost: '€85', paid: false }
  const activity = trip.days[0].events![0]
  const moved = withEvent(trip, 0, 1, { ...activity, start: 300, end: 365 }, activity.id)
  const saved = JSON.parse(JSON.stringify(moved))
  assert.deepEqual(stayDetails(saved.days[0].stay), stay)
  assert.deepEqual(stayDetails(saved.days[1].stay), trip.days[1].stay)
})

test('dragging snaps the change in time and keeps the original minutes and duration', () => {
  const entry = event('train', 562, 637)
  assert.deepEqual(moveActivity(entry, 4, 360, 1320), entry)
  assert.deepEqual(moveActivity(entry, 26, 360, 1320), event('train', 592, 667))
  assert.deepEqual(moveActivity(entry, -35, 360, 1320), event('train', 532, 607))
  assert.deepEqual(moveActivity(entry, -300, 360, 1320), event('train', 360, 435))
  assert.deepEqual(moveActivity(entry, 1100, 0, 1440), event('train', 1365, 1440))
  assert.deepEqual(entry, event('train', 562, 637))
})

test('dragging an empty range works in both directions and respects the last slot', () => {
  assert.deepEqual(selectRange(604, 733, 360, 1320), { start: 600, end: 735 })
  assert.deepEqual(selectRange(736, 599, 360, 1320), { start: 600, end: 735 })
  assert.deepEqual(selectRange(1317, 1320, 360, 1320), { start: 1305, end: 1320 })
  assert.deepEqual(selectRange(360, 361, 360, 1320), { start: 360, end: 375 })
})

test('short events share lanes until their buttons fit at full width', () => {
  assert.deepEqual(lanes([event('a', 5, 15), event('b', 15, 44), event('c', 55, 75), event('d', 120, 180)]), [
    { lane: 0, columns: 2 }, { lane: 1, columns: 2 }, { lane: 0, columns: 1 }, { lane: 0, columns: 1 },
  ])
})

test('short events near the bottom of the calendar stay separate', () => {
  const layout = lanes([event('a', 1295, 1305), event('b', 1310, 1315)], 1320)
  assert.deepEqual(layout, [{ lane: 0, columns: 2 }, { lane: 1, columns: 2 }])
})

test('the example has no overlapping activities', () => {
  for (const { events = [] } of Object.values(example().days)) {
    for (const entry of events) assert.equal(conflict(events, entry), undefined)
  }
})
