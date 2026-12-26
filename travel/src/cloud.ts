import type { Trip } from './model.ts'
import { mergeTrip } from './merge.ts'

export class TripError extends Error {
  status: number
  constructor(status: number) {
    super(status === 401 ? 'Your session expired. Sign in again.' :
      status === 413 ? 'This trip exceeds the 512 KB limit.' :
      status === 400 ? 'Check the trip details and try again.' :
      status === 404 ? 'You no longer have access to this trip.' :
      status === 409 ? 'The trip changed. Check the latest version and try again.' :
      'Couldn’t reach Trip. Check your connection and try again.')
    this.status = status
  }
}

export function client(url: string, token: () => Promise<string | null>) {
  return async function request<T>(path = '', method = 'GET', data?: unknown): Promise<T> {
    const auth = await token()
    if (!auth) throw new TripError(401)
    const response = await fetch(url + '/trips' + path, {
      method, headers: { authorization: 'Bearer ' + auth, 'content-type': 'application/json' },
      body: data === undefined ? undefined : JSON.stringify(data),
      signal: AbortSignal.timeout(20000),
    })
    if (!response.ok) throw new TripError(response.status)
    return response.json()
  }
}

export type Api = ReturnType<typeof client>
type Version = { revision: number; owned: number }
type Document = Version & { trip: Trip }

export function message(error: unknown) {
  return error instanceof TripError ? error.message : new TripError(0).message
}

// Keep signed-in data in this session only. Guest storage never contains account trips.
export class TripStore {
  api: Api
  changed: () => void
  saved = new Map<string, Document>()
  drafts = new Map<string, Trip>()
  conflict?: string
  ready = false
  error = ''
  private running = false
  private generation = 0

  constructor(api: Api, changed: () => void) {
    this.api = api
    this.changed = changed
  }

  get trips() {
    return [...new Set([...this.saved.keys(), ...this.drafts.keys()])].map(id =>
      this.drafts.get(id) ?? this.saved.get(id)!.trip)
  }

  edit(trip: Trip) {
    this.generation++
    this.drafts.set(trip.id, trip)
    this.changed()
    void this.sync()
  }

  resolve(copy: boolean) {
    const id = this.conflict!
    const trip = this.drafts.get(id)!
    this.drafts.delete(id)
    this.conflict = undefined
    if (copy) {
      const next = { ...trip, id: crypto.randomUUID(), title: trip.title.slice(0, 63) + ' (copy)' }
      this.edit(next)
      return next.id
    }
    this.changed()
    void this.sync(true)
    return id
  }

  async remove(id: string) {
    const doc = this.saved.get(id)
    if (!doc || this.drafts.has(id)) throw new TripError(409)
    if (doc.owned) await this.api('/' + id, 'DELETE', { revision: doc.revision })
    else await this.api('/' + id + '/members/me', 'DELETE')
    this.generation++
    this.saved.delete(id)
    this.changed()
  }

  private async refresh(isEditing: () => boolean) {
    const version = this.generation
    const index = await this.api<(Version & { id: string })[]>()
    const next = new Map<string, Document>()
    for (let i = 0; i < index.length; i += 5) {
      const batch = await Promise.all(index.slice(i, i + 5).map(({ id, revision }) => {
        const old = this.saved.get(id)
        return old?.revision === revision ? old : this.api<Document>('/' + id)
      }))
      for (const doc of batch) next.set(doc.trip.id, doc)
    }
    // A user can start typing or deleting while the request is in flight.
    if (version !== this.generation || (this.ready && isEditing())) return
    this.saved = next
    this.ready = true
    this.changed()
  }

  private async write(trip: Trip) {
    const { id } = trip
    const base = this.saved.get(id)
    try {
      const result = base
        ? await this.api<Version>('/' + id, 'PUT', { trip, revision: base.revision })
        : await this.api<Version>('', 'POST', { trip })
      this.saved.set(id, { trip, revision: result.revision, owned: base?.owned ?? 1 })
      if (this.drafts.get(id) === trip) this.drafts.delete(id)
    } catch (error) {
      if (!(error instanceof TripError) || ![404, 409].includes(error.status)) throw error
      if (error.status === 404) {
        this.saved.delete(id)
        this.conflict = id
        return
      }
      const latest = await this.api<Document>('/' + id)
      this.saved.set(id, latest)
      const local = this.drafts.get(id)!
      const merged = base ? mergeTrip(base.trip, local, latest.trip) :
        JSON.stringify(trip) === JSON.stringify(latest.trip) ? local : null
      if (!merged) this.conflict = id
      else if (JSON.stringify(merged) === JSON.stringify(latest.trip)) this.drafts.delete(id)
      else this.drafts.set(id, merged)
    }
  }

  async sync(refresh = false, isEditing = () => false) {
    if (this.running || this.conflict) return
    this.running = true
    try {
      if (refresh && !this.drafts.size && !isEditing()) await this.refresh(isEditing)
      while (this.drafts.size && !this.conflict) {
        await this.write(this.drafts.values().next().value!)
        this.generation++
      }
      this.error = ''
    } catch (error) {
      this.error = message(error)
    } finally {
      this.running = false
      this.changed()
    }
  }
}
