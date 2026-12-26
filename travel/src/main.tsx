import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import { Backpack, CalendarDays, Check, Pencil, Plus, TicketsPlane } from 'lucide-react'
import { TripDates } from './Calendar'
import { Wizard } from './Wizard'
import Dock from './bits/Dock'
import { Packing } from './Packing'
import { Itinerary } from './Itinerary'
import { Popover, Actions } from './Popover'
import { example, sampleId } from './sample'
import { canFit, lengthOf, range, type Trip } from './model'
import './styles.css'

type Book = { trips: Trip[]; active?: string }
type Panel = { type: 'list' | 'edit'; anchor: HTMLElement }
// Keep the original key so saved itineraries survive the rename.
const key = 'roam.trips.v1'
function read(): Book | null {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '{"trips":[]}')
    return Array.isArray(data?.trips) ? data : null
  } catch { return null }
}

function Settings({ anchor, trip, close, save, remove }: { anchor: HTMLElement; trip: Trip; close: () => void; save: (t: Trip) => void; remove: () => void }) {
  const [t, set] = useState(trip)
  const [confirm, ask] = useState(false)
  const [error, setError] = useState('')
  if (confirm) return <Popover anchor={anchor} side="below" title="Delete trip?" close={close}>
    <p>This will delete {trip.title}, its itinerary and packing list from this browser.</p>
    <div className="actions"><button className="quiet" onClick={() => ask(false)}>Cancel</button>
      <button className="primary danger" onClick={remove}>Delete trip</button></div>
  </Popover>
  return <Popover anchor={anchor} side="below" title="Edit trip" close={close}>
    <form onSubmit={e => {
      e.preventDefault()
      if (!t.title.trim()) return setError('Enter a trip name.')
      if (!t.end || t.end < t.start) return setError('Choose an end date on or after the start.')
      if (!canFit(t, lengthOf(t.start, t.end))) return setError('There are plans after the new end date. Move or remove them first.')
      save({ ...t, title: t.title.trim() })
      close()
    }}>
      <label>Trip name<input required value={t.title} maxLength={70} onChange={e => set({ ...t, title: e.target.value })} /></label>
      <TripDates start={t.start} end={t.end} change={(start, end) => { set({ ...t, start, end }); setError('') }} />
      <small>Changing the start date moves all plans with it.</small>
      {error && <p role="alert">{error}</p>}
      <Actions close={close} remove={() => ask(true)} />
    </form>
  </Popover>
}

function App() {
  const [book, setBook] = useState(read)
  const [creating, setCreating] = useState(() => location.pathname === '/new')
  const [panel, setPanel] = useState<Panel>()
  function toggle(type: Panel['type'], anchor: HTMLElement) {
    setPanel(current => current?.anchor === anchor && current.type === type ? undefined : { type, anchor })
  }
  const [packing, setPacking] = useState(false)
  const [error, setError] = useState(false)
  const trip = book?.trips.find(t => t.id === book.active) ?? book?.trips[0]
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
  useEffect(() => {
    const otherTab = (e: StorageEvent) => {
      if (e.key !== key) return
      setPanel(undefined)
      setBook(read())
    }
    window.addEventListener('storage', otherTab)
    return () => window.removeEventListener('storage', otherTab)
  }, [])
  if (!book) return <main className="problem">We couldn’t read your saved trips. Check your browser’s site storage and reload.</main>
  function store(data: Book) {
    setBook(data)
    try { localStorage.setItem(key, JSON.stringify(data)); setError(false) }
    catch { setError(true) }
  }
  function show(trips: Trip[], active = trips[0]?.id) {
    store({ trips, active })
    setPanel(undefined)
    setPacking(false)
  }
  const save = (next: Trip) => store({ ...book, trips: book.trips.map(t => t.id === next.id ? next : t) })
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
    show([next, ...book.trips])
    if (creating) leaveSetup()
  }
  const openSample = () => create(example())
  const close = () => setPanel(undefined)
  const warning = error && <div role="alert" className="warning">Changes are only in memory. Keep this tab open. <button onClick={() => store(book)}>Retry save</button></div>
  if (!trip) return <>{warning}<Wizard create={create} sample={openSample} /></>
  return <>
    {creating && <Wizard create={create} cancel={leaveSetup} />}
    <main className="planner" hidden={creating}>
      <img className="backdrop" src={'/' + trip.cover + '.jpg'} alt="" />
      {warning}
      <Dock theme="light" position="left" baseItemSize={54} magnification={94} showBadges={false}
        spring={{ mass: 0.1, stiffness: 420, damping: 20 }}
        items={[
          { label: 'My trips', icon: <TicketsPlane />, onClick: anchor => toggle('list', anchor) },
          { label: 'Itinerary', icon: <CalendarDays />, active: !packing, onClick: () => setPacking(false) },
          { label: 'Packing list', icon: <Backpack />, active: packing, onClick: () => setPacking(true) },
          { separator: true },
          { label: 'New trip', icon: <Plus />, onClick: newTrip },
        ]} />
      <header className="trip-header">
        <div className="trip-heading">
          <h1 title={trip.title}>{trip.title}</h1>
          <button type="button" className="icon" aria-label="Edit trip" title="Edit trip" onClick={e => toggle('edit', e.currentTarget)}>
            <Pencil />
          </button>
        </div>
        <span className="trip-dates">{range(trip.start, trip.end)}</span>
      </header>
      {packing ? <Packing key={trip.id} trip={trip} save={save} /> : <Itinerary key={trip.id} trip={trip} save={save} />}
      {panel?.type === 'edit' && <Settings anchor={panel.anchor} trip={trip} save={save} close={close} remove={() => show(book.trips.filter(t => t.id !== trip.id))} />}
      {panel?.type === 'list' && <Popover anchor={panel.anchor} title="My trips" close={close}>
        <div className="trip-list">{book.trips.map(t => <button key={t.id} onClick={() => show(book.trips, t.id)}>
          <img src={'/' + t.cover + '.jpg'} alt="" /><span>{t.title}<small>{range(t.start, t.end)}</small></span>
          {trip.id === t.id && <Check />}
        </button>)}</div>
        <div className="trip-list-actions">
          <button className="primary" onClick={newTrip}><Plus /> New trip</button>
          {!book.trips.some(t => t.id === sampleId) && <button className="quiet" onClick={openSample}>Open sample</button>}
        </div>
      </Popover>}
    </main>
  </>
}

createRoot(document.getElementById('root')!).render(<App />)
