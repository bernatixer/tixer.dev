import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TripError, TripStore, type Api } from '../src/cloud.ts'
import { mergeTrip } from '../src/merge.ts'
import { example } from '../src/sample.ts'
import { withEvent, type Trip } from '../src/model.ts'
import { guestKey, readGuest, removeImported } from '../src/guest.ts'

test('activity moves, stay changes and packing edits merge without duplicating an activity', () => {
  const base = example()
  const event = base.days[0].events![0]
  const mine = withEvent(base, 0, 1, { ...event, start: 5 * 60, end: 6 * 60 }, event.id)
  const other = structuredClone(base)
  other.days[0].stay = 'Beach inn'
  other.items[0].packed = false
  const merged = mergeTrip(base, mine, other)!
  assert.equal(merged.days[0].stay, 'Beach inn')
  assert.equal(merged.items[0].packed, false)
  assert.equal(merged.days[1].events![0].id, event.id)
  assert.equal(merged.days[0].events!.some(e => e.id === event.id), false)
})

test('incompatible edits do not silently overwrite plans', () => {
  const base = example()
  const mine = structuredClone(base)
  mine.items[0].title = 'New passport'
  const other = structuredClone(base)
  other.items.shift()
  assert.equal(mergeTrip(base, mine, other), null)
  assert.equal(mergeTrip(base, mine, { ...base, end: '2027-09-10' }), null)
  const event = base.days[0].events![0]
  const add = (id: string) => withEvent(base, 0, 0, { ...event, id, start: 0, end: 90 }, id)
  assert.equal(mergeTrip(base, add('first'), add('second')), null)
})

const tick = () => new Promise(resolve => setImmediate(resolve))

function setup() {
  let trip = example()
  let revision = 1
  let offline = false
  const api: Api = async <T>(path = '', method = 'GET', data?: unknown) => {
    if (offline) throw new Error('Offline')
    if (!path) return [{ revision, owned: 1, id: trip.id }] as T
    if (method === 'GET') return { trip, revision, owned: 1 } as T
    const body = data as { trip: Trip; revision: number }
    if (revision !== body.revision) throw new TripError(409)
    trip = body.trip
    return { revision: ++revision } as T
  }
  return {
    store: () => new TripStore(api, () => {}),
    offline: (value: boolean) => { offline = value },
    trip: () => trip,
  }
}

test('retries keep the newest draft and rebase unrelated edits on the shared version', async () => {
  const { store, offline, trip } = setup()
  const a = store(), b = store()
  await a.sync(true)
  await b.sync(true)
  const base = a.trips[0]
  offline(true)
  a.edit({ ...base, title: 'First' })
  a.edit({ ...base, title: 'Newest' })
  await tick()
  assert.ok(a.error)
  assert.equal(a.trips[0].title, 'Newest')
  offline(false)
  b.edit({ ...base, items: [] })
  await tick()
  await a.sync(true)
  assert.equal(a.error, '')
  assert.equal(trip().title, 'Newest')
  assert.equal(trip().items.length, 0)
  assert.equal(a.drafts.size, 0)
})

test('simultaneous name changes require a decision, and a private copy gets a new id', async () => {
  const { store, trip } = setup()
  const a = store(), b = store()
  await a.sync(true)
  await b.sync(true)
  a.edit({ ...a.trips[0], title: 'Anna' })
  b.edit({ ...b.trips[0], title: 'Jo' })
  await tick()
  assert.equal(b.conflict, trip().id)
  assert.equal(trip().title, 'Anna')
  assert.equal(b.trips[0].title, 'Jo')
  const id = b.resolve(true)
  assert.notEqual(id, trip().id)
  assert.equal(b.drafts.get(id)?.title, 'Jo (copy)')
  assert.equal(b.saved.get(trip().id)?.trip.title, 'Anna')
})

test('a guest trip edited during import stays on the device', t => {
  const first = example()
  const second = { ...example(), id: 'next' }
  const storage = new Map([[guestKey, JSON.stringify({ trips: [first, second], active: first.id })]])
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => storage.get(key), setItem: (key: string, value: string) => storage.set(key, value),
  } })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  assert.equal(removeImported({ ...first, title: 'Older' }), false)
  assert.equal(readGuest()?.trips.length, 2)
  assert.equal(removeImported(first), true)
  assert.deepEqual(readGuest(), { trips: [second], active: 'next' })
})
