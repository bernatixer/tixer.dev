import { useEffect, useReducer, useState } from 'react'
import { Cloud, CloudUpload, LogOut, Share2, Users } from 'lucide-react'
import { message, TripError, TripStore, type Api } from './cloud'
import { readGuest, removeImported } from './guest'
import { range, uid, type Trip } from './model'
import { Planner } from './Planner'
import { Popover } from './Popover'
import { sampleId } from './sample'
import { ShareTrip } from './Sharing'

type Props = {
  api: Api
  account: string
  userId: string
  signOut: () => Promise<void>
  joined?: string
  offerImport?: boolean
}

// Guest samples have the same fixed ID in every browser.
function accountTrip(trip: Trip) {
  return trip.id === sampleId ? { ...trip, id: uid(), sample: true } : trip
}

function ImportTrips({ account, api, close }: {
  account: string; api: Api; close: (active?: string) => void
}) {
  const [book] = useState(readGuest)
  const [selected, setSelected] = useState(() => new Set(book?.trips.map(t => t.id)))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [uploaded, setUploaded] = useState(new Map<string, string>())

  async function move() {
    if (!book || busy) return
    setBusy(true)
    setError('')
    const done = new Map(uploaded)
    try {
      for (const original of book.trips) {
        if (!selected.has(original.id) || done.has(original.id)) continue
        const trip = accountTrip(original)
        try { await api('', 'POST', { trip }) }
        catch (e) {
          if (!(e instanceof TripError && e.status === 409)) throw e
          const saved = await api<{ trip: Trip; owned: number }>('/' + trip.id)
          if (!saved.owned || JSON.stringify(saved.trip) !== JSON.stringify(trip)) throw e
        }
        done.set(original.id, trip.id)
        setUploaded(new Map(done))
        if (!removeImported(original)) {
          setError('A trip changed in another tab. We kept the newer version on this device.')
          return
        }
      }
      close(done.get(book.active ?? '') ?? done.values().next().value)
    } catch (e) { setError(message(e)) }
    finally { setBusy(false) }
  }
  return <main className="welcome">
    <div className="account-page">
      <h1>Trips on this device</h1>
      <p>Move the trips you want to sync to {account}. Anything you leave here stays in this browser.</p>
      {book?.trips.map(t => <label className="import-row" key={t.id}>
        <input type="checkbox" checked={selected.has(t.id)} disabled={busy || uploaded.has(t.id)} onChange={() => {
          const next = new Set(selected)
          if (selected.has(t.id)) next.delete(t.id)
          else next.add(t.id)
          setSelected(next)
        }} />
        <span>{t.title}<small>{uploaded.has(t.id) ? 'Moved' : range(t.start, t.end)}</small></span>
      </label>)}
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy || selected.size <= uploaded.size} onClick={move}>
        <CloudUpload /> {busy ? 'Moving trips…' : 'Move selected trips'}
      </button>
      <button className="quiet" disabled={busy} onClick={() => close(uploaded.values().next().value)}>
        {uploaded.size ? 'Done' : 'Keep on this device'}
      </button>
    </div>
  </main>
}

function editing() {
  return !!document.querySelector('.popover, .edit-item, [data-moving=true], .add-item:focus-within')
}

export function SyncedPlanner({ api, account, userId, signOut, joined, offerImport }: Props) {
  const [, update] = useReducer(value => value + 1, 0)
  const [store] = useState(() => new TripStore(api, update))
  const activeKey = 'trip.active.' + userId
  const [active, setActive] = useState(() => joined ?? localStorage.getItem(activeKey) ?? '')
  const [importing, setImporting] = useState(() => !!(offerImport && readGuest()?.trips.length))
  const [panel, setPanel] = useState<{ type: 'account' | 'share'; anchor: HTMLElement }>()
  const [accountError, setAccountError] = useState('')
  const [leaving, setLeaving] = useState(false)
  const close = () => setPanel(undefined)
  const trips = store.trips
  const trip = trips.find(t => t.id === active) ?? trips[0]
  const owned = trip ? store.saved.get(trip.id)?.owned !== 0 : false
  const dirty = store.drafts.size > 0

  useEffect(() => {
    if (importing) return
    function refresh() {
      if (!document.hidden) void store.sync(true, editing)
    }
    refresh()
    const timer = window.setInterval(refresh, 12000)
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [store, importing])
  useEffect(() => {
    if (!dirty) return
    function warn(e: BeforeUnloadEvent) { e.preventDefault(); e.returnValue = true }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  useEffect(() => {
    close()
    if (trip) localStorage.setItem(activeKey, trip.id)
  }, [activeKey, trip?.id])

  async function logout() {
    setLeaving(true)
    try { await signOut() }
    catch { setLeaving(false); setAccountError('Couldn’t sign out. Try again.') }
  }
  if (importing) return <ImportTrips account={account} api={api} close={id => {
    if (id) setActive(id)
    setImporting(false)
  }} />
  const retry = <button onClick={() => store.sync(true)}>Retry</button>
  if (!store.ready) return <main className="welcome"><div className="account-page">
    {store.error ? <><p role="alert">{store.error}</p>{retry}<button className="quiet" disabled={leaving} onClick={logout}>Sign out</button></> :
      <p>Loading your trips…</p>}
  </div></main>

  const conflict = store.conflict
  const warning = conflict ? <div className="warning sync-warning" role="alert">
    {store.saved.has(conflict) ? 'Someone changed the same plan in ' : 'You lost access to '}{store.drafts.get(conflict)!.title}.
    <button onClick={() => setActive(store.resolve(true))}>Save my version as a private copy</button>
    <button onClick={() => setActive(store.resolve(false))}>Discard my changes</button>
  </div> : store.error && <div role="alert" className="warning sync-warning">
    {store.error} {dirty && 'Unsaved changes are in this tab.'} {retry}
  </div>

  const tools = <div className="account-tools">
    {trip && (owned ? <button className="cloud-button" aria-label="Share trip"
      disabled={!store.saved.has(trip.id)} onClick={e => setPanel({ type: 'share', anchor: e.currentTarget })}>
      <Share2 /> <span>Share</span></button> : <span className="shared-label"><Users /> Shared</span>)}
    <button className="profile" aria-label="Account" title={account} onClick={e => setPanel({ type: 'account', anchor: e.currentTarget })}>
      {account.slice(0, 1).toUpperCase()}
    </button>
  </div>
  return <>
    <Planner trips={trips} active={active} tools={tools} warning={warning} mode={owned ? 'owner' : 'editor'}
      select={setActive} save={next => store.edit(next)} remove={next => store.remove(next.id)}
      create={next => {
        const newTrip = accountTrip(next)
        setActive(newTrip.id)
        store.edit(newTrip)
      }} />
    {panel?.type === 'share' && trip && owned && <ShareTrip api={api} id={trip.id} anchor={panel.anchor} close={close} />}
    {panel?.type === 'account' && <Popover title="Account" anchor={panel.anchor} side="below" close={close}>
      <div className="share-content">
        <p>{account}</p>
        <small><Cloud /> {store.error || conflict ? 'Sync paused' : dirty ? 'Saving…' : 'Trips synced'}</small>
        {!!readGuest()?.trips.length && <button className="quiet" disabled={dirty} onClick={() => { close(); setImporting(true) }}>
          <CloudUpload /> Import from this device</button>}
        <button className="quiet" disabled={dirty || leaving} onClick={logout}><LogOut /> Sign out</button>
        {accountError && <p role="alert">{accountError}</p>}
      </div>
    </Popover>}
  </>
}
