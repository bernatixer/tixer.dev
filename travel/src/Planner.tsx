import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { Backpack, CalendarDays, Check, Map as MapIcon, Pencil, Plus, TicketsPlane } from 'lucide-react'
import type { Target } from './map/route'
import { TripDates } from './Calendar'
import { Wizard } from './Wizard'
import Dock from './bits/Dock'
import { Packing } from './Packing'
import { Itinerary } from './Itinerary'
import { Popover, Actions } from './Popover'
import { example, sampleId } from './sample'
import { canFit, lengthOf, range, type Trip } from './model'
import { message } from './cloud'

const TripMap = lazy(() => import('./map/TripMap'))
type View = 'itinerary' | 'map' | 'packing'

type Props = {
  trips: Trip[]
  active?: string
  select: (id: string) => void
  save: (trip: Trip) => void
  create: (trip: Trip) => void
  remove: (trip: Trip) => Promise<void>
  mode?: 'owner' | 'editor'
  tools?: ReactNode
  warning?: ReactNode
}

type Panel = { type: 'list' | 'edit'; anchor: HTMLElement }

function Settings({ anchor, trip, close, save, remove, mode }: Pick<Props, 'save' | 'remove' | 'mode'> & {
  anchor: HTMLElement; trip: Trip; close: () => void
}) {
  const [t, set] = useState(trip)
  const [confirm, ask] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const action = mode === 'editor' ? 'Leave' : 'Delete'
  if (confirm) return <Popover anchor={anchor} side="below" title={action + ' trip?'} close={close}>
    <p>{mode === 'editor' ? 'You’ll need another invitation to rejoin ' + trip.title + '.' :
      'This will delete ' + trip.title + ', its itinerary and packing list ' + (mode ? 'for everyone.' : 'from this browser.')}</p>
    {error && <p role="alert">{error}</p>}
    <div className="actions"><button className="quiet" onClick={close}>Cancel</button>
      <button className="primary danger" disabled={busy} onClick={async () => {
        setBusy(true)
        try { await remove(trip); close() }
        catch (e) { setError(message(e)); setBusy(false) }
      }}>{action} trip</button></div>
  </Popover>
  return <Popover anchor={anchor} side="below" title="Edit trip" close={close}>
    <form onSubmit={e => {
      e.preventDefault()
      if (!t.title.trim()) return setError('Enter a trip name.')
      if (!t.end || t.end < t.start) return setError('Choose an end date on or after the start.')
      if (!canFit(t, lengthOf(t.start, t.end))) return setError('There are plans after the new end date. Move or remove them first.')
      save({ ...trip, start: t.start, end: t.end, title: t.title.trim() })
      close()
    }}>
      <label>Trip name<input required value={t.title} maxLength={70} onChange={e => set({ ...t, title: e.target.value })} /></label>
      <TripDates start={t.start} end={t.end} change={(start, end) => { set({ ...t, start, end }); setError('') }} />
      <small>Changing the start date moves all plans with it.</small>
      {error && <p role="alert">{error}</p>}
      <Actions close={close} remove={() => ask(true)} removeLabel={action} />
    </form>
  </Popover>
}

export function Planner({ trips, active, save, create: add, remove, select, mode, tools, warning }: Props) {
  const [creating, setCreating] = useState(() => location.pathname === '/new')
  const [panel, setPanel] = useState<Panel>()
  function toggle(type: Panel['type'], anchor: HTMLElement) {
    setPanel(current => current?.anchor === anchor && current.type === type ? undefined : { type, anchor })
  }
  const [view, setView] = useState<View>(() => new URLSearchParams(location.search).get('view') === 'map' ? 'map' : 'itinerary')
  const [target, setTarget] = useState<Target>()
  function navigateTo(next: View, stop?: Target) {
    setPanel(undefined)
    setTarget(stop)
    setView(next)
    const url = new URL(location.href)
    if (next === 'map') url.searchParams.set('view', 'map')
    else url.searchParams.delete('view')
    history.replaceState(history.state, '', url)
  }
  const trip = trips.find(t => t.id === active) ?? trips[0]
  useEffect(() => {
    document.title = creating ? 'New trip · Trip' : trip ? trip.title + ' · Trip' : 'Trip · Travel planner'
  }, [creating, trip?.title])
  useEffect(() => {
    function navigate() {
      setPanel(undefined)
      setCreating(location.pathname === '/new')
    }
    window.addEventListener('popstate', navigate)
    return () => window.removeEventListener('popstate', navigate)
  }, [])
  function show(id: string) {
    select(id)
    navigateTo('itinerary')
  }
  useEffect(() => { setPanel(undefined) }, [trip?.id])
  function newTrip() {
    setPanel(undefined)
    history.pushState({ fromPlanner: true }, '', '/new')
    setCreating(true)
  }
  function leaveSetup() {
    if (history.state?.fromPlanner) {
      history.back()
    } else {
      history.replaceState(null, '', '/')
      setCreating(false)
    }
  }
  const create = (next: Trip) => {
    add(next)
    navigateTo('itinerary')
    if (creating) leaveSetup()
  }
  const openSample = () => create(example())
  const close = () => setPanel(undefined)
  if (!trip) return <>{warning}<Wizard create={create} sample={openSample} tools={tools} /></>
  return <>
    {creating && <Wizard create={create} cancel={leaveSetup} />}
    <main className="planner" hidden={creating}>
      <img className="backdrop" src={'/' + trip.cover + '.jpg'} alt="" />
      {warning}
      <Dock theme="light" position="left" baseItemSize={54} magnification={94} showBadges={false}
        spring={{ mass: 0.1, stiffness: 420, damping: 20 }}
        items={[
          { label: 'My trips', icon: <TicketsPlane />, onClick: anchor => toggle('list', anchor) },
          { label: 'Itinerary', icon: <CalendarDays />, active: view === 'itinerary', onClick: () => navigateTo('itinerary') },
          { label: 'Map', icon: <MapIcon />, active: view === 'map', onClick: () => navigateTo('map') },
          { label: 'Packing list', icon: <Backpack />, active: view === 'packing', onClick: () => navigateTo('packing') },
          ...(view === 'map' ? [] : [{ separator: true },
            { label: 'New trip', icon: <Plus />, onClick: newTrip }]),
        ]} />
      <header className="trip-header">
        <div className="trip-info">
          <div className="trip-heading">
            <h1 title={trip.title}>{trip.title}</h1>
            {view !== 'map' && <button type="button" className="icon" aria-label="Edit trip" title="Edit trip" onClick={e => toggle('edit', e.currentTarget)}>
              <Pencil />
            </button>}
          </div>
          <span className="trip-dates">{range(trip.start, trip.end)}</span>
        </div>
        {view !== 'map' && tools}
      </header>
      {view === 'map' ? <Suspense fallback={<section className="problem">Opening map…</section>}>
        <TripMap key={trip.id} trip={trip} reveal={stop => navigateTo('itinerary', stop)} />
      </Suspense> : view === 'packing' ? <Packing key={trip.id} trip={trip} save={save} /> :
        <Itinerary key={trip.id} trip={trip} save={save} target={target} />}
      {panel?.type === 'edit' && <Settings anchor={panel.anchor} trip={trip} save={save} close={close} remove={remove} mode={mode} />}
      {panel?.type === 'list' && <Popover anchor={panel.anchor} title="My trips" close={close}>
        <div className="trip-list">{trips.map(t => <button key={t.id} onClick={() => show(t.id)}>
          <img src={'/' + t.cover + '.jpg'} alt="" /><span>{t.title}<small>{range(t.start, t.end)}</small></span>
          {trip.id === t.id && <Check />}
        </button>)}</div>
        {view !== 'map' && <div className="trip-list-actions">
          <button className="primary" onClick={newTrip}><Plus /> New trip</button>
          {!trips.some(t => t.id === sampleId || t.sample) && <button className="quiet" onClick={openSample}>Open sample</button>}
        </div>}
      </Popover>}
    </main>
  </>
}
