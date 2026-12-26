import { test } from 'node:test'
import assert from 'node:assert/strict'
import { itineraryPdf } from '../src/pdf/itinerary.ts'
import { example } from '../src/sample.ts'

// Node has no canvas. Keep line measurements deterministic for the pagination tests.
function render(trip: ReturnType<typeof example>) {
  const canvas = { getContext: () => ({ measureText: (s: string) => ({ width: s.length * 6 }) }) }
  const original = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', { value: { createElement: () => canvas }, configurable: true })
  try {
    return Buffer.from(itineraryPdf(trip)).toString('latin1')
  } finally {
    if (original) Object.defineProperty(globalThis, 'document', original)
    else Reflect.deleteProperty(globalThis, 'document')
  }
}

function strings(pdf: string) {
  const decoder = new TextDecoder('windows-1252')
  return Array.from(pdf.matchAll(/<([a-f0-9]+)>/g), m => decoder.decode(Buffer.from(m[1], 'hex')))
}

test('the sample fits a small, three-page PDF and every cross-reference points at its object', () => {
  const pdf = render(example())
  assert.ok(pdf.startsWith('%PDF-1.4'))
  assert.ok(pdf.length < 50000)
  assert.equal(pdf.match(/\/Type \/Page\b/g)?.length, 3)
  const offset = Number(pdf.match(/startxref\n(\d+)\n%%EOF/)![1])
  const table = pdf.slice(offset).split('\n')
  assert.equal(table[0], 'xref')
  const count = Number(table[1].split(' ')[1])
  for (let i = 1; i < count; i++) {
    const pos = Number(table[2 + i].slice(0, 10))
    assert.ok(pdf.startsWith(i + ' 0 obj\n', pos))
  }
})

test('the itinerary always includes notes, prices, payment status and links', () => {
  const trip = example()
  const day = trip.days[2]
  const map = 'https://maps.apple.com/?q=Temple&ll=7,80'
  const reservation = 'https://hotel.example/book?id=123&name=(test)'
  day.events![0].location = map
  day.events![0].notes = 'Meet at the bridge\nBring a jacket'
  day.stay = { name: 'Inn', link: reservation, cost: '€250.50', paid: true, notes: 'Booking 123\nReception closes at 22:00' }
  const original = JSON.stringify(trip)
  const values = strings(render(trip))
  for (const detail of ['Full details', map, reservation, 'Meet at the bridge', 'Bring a jacket', 'Booking 123', 'Reception closes at 22:00', 'Paid · €250.50']) {
    assert.ok(values.includes(detail), detail)
  }
  assert.equal(JSON.stringify(trip), original)
})

test('payment status and cost can be saved independently without assigning a status to legacy stays', () => {
  const trip = example()
  trip.days[0].stay = { name: 'Hotel', paid: false, cost: 'LKR 18,000' }
  trip.days[1].stay = { name: 'Hostel', paid: true }
  trip.days[2].stay = { name: 'Camp', cost: '0 EUR' }
  const values = strings(render(trip))
  assert.deepEqual(values.filter(s => /^(Paid|Unpaid)\b/.test(s)), ['Unpaid · LKR 18,000', 'Paid'])
  assert.ok(values.includes('0 EUR'))
})

test('multi-page stay notes keep the last line and full link target', () => {
  const trip = example()
  trip.end = trip.start
  const link = 'https://hotel.example/booking/' + 'a'.repeat(100)
  const notes = Array.from({ length: 115 }, (_, i) => 'Detail ' + i)
  trip.days[0].stay = { name: 'Villa', notes: [...notes, link, 'Final detail'].join('\n') }
  const values = strings(render(trip))
  assert.deepEqual(values.filter(s => /^Detail /.test(s)), notes)
  assert.ok(values.includes(link))
  assert.ok(values.includes('Final detail'))
})

test('a busy day can continue on another page without skipping any activities', () => {
  const trip = example()
  trip.end = trip.start
  trip.days[0].events = Array.from({ length: 60 }, (_, i) => ({
    id: 'event-' + i, title: 'Stop ' + i, kind: 'Visit', start: i * 20, end: i * 20 + 15, notes: '',
  }))
  const values = strings(render(trip))
  assert.ok(values.includes('Negombo (continued)'))
  assert.deepEqual(values.filter(s => s.startsWith('Stop ')), trip.days[0].events.map(e => e.title))
})
