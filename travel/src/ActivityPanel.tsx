import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, Bus, CalendarDays, CarFront, Clock3, Coffee, ExternalLink, NotebookPen, Landmark, MapPin, Mountain, Pencil, Plane, Shapes, Ship, TrainFront, Trash2 } from 'lucide-react'
import { clock, conflict, dateAt, format, lengthOf, locationLink, markerMinutes, parseTime, uid, withEvent, type Activity, type Trip } from './model'
import { DayPicker } from './Calendar'
import { Popover } from './Popover'

export const vehicles = { flight: Plane, rail: TrainFront, road: CarFront, boat: Ship, bus: Bus }
export const kinds = { Visit: Landmark, Travel: TrainFront, Flight: Plane, Food: Coffee, Outdoors: Mountain, Other: Shapes }

export type ActivitySelection = {
  type: 'event'
  day: number
  start: number
  end: number
  event?: Activity
  anchor: HTMLElement
}

export function blockPosition(start: number, end: number, low: number, high: number) {
  const scale = 100 / ((high - low) * 60)
  const inset = end - start < 30 ? .5 : end - start < 60 ? 1 : 2
  const top = Math.min(start, high * 60 - markerMinutes)
  return {
    top: 'calc(' + (top - low * 60) * scale + '% + ' + inset + 'px)',
    height: 'calc(' + Math.max(end - start, markerMinutes) * scale + '% - ' + inset * 2 + 'px)',
  }
}

function duration(total: number) {
  const hours = Math.floor(total / 60)
  const mins = total % 60
  return [hours && hours + 'h', mins && mins + 'm'].filter(Boolean).join(' ')
}

function TimeField({ label, value, change }: {
  label: 'Starts' | 'Ends'
  value: string
  change: (value: string) => void
}) {
  const end = label === 'Ends'
  const time = parseTime(value, end)
  return <input aria-label={label} type="text" inputMode="numeric" autoComplete="off" required
    maxLength={5} value={value} placeholder="hh:mm" onFocus={e => e.currentTarget.select()}
    onChange={e => change(e.target.value)}
    onBlur={() => { if (time !== null) change(clock(time)) }}
    onKeyDown={e => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
      e.preventDefault()
      const next = (time ?? 0) + (e.key === 'ArrowUp' ? 15 : -15)
      change(clock(Math.max(end ? 1 : 0, Math.min(end ? 1440 : 1439, next))))
    }} />
}

type Props = {
  trip: Trip
  edit: ActivitySelection
  save: (trip: Trip) => void
  close: () => void
  reveal: (day: number) => void
  low: number
  high: number
}

export function ActivityPanel({ trip, edit, save, close, reveal, low, high }: Props) {
  const current = edit.event
  const [view, setView] = useState(!!current)
  const [title, setTitle] = useState(current?.title ?? '')
  const [kind, setKind] = useState<Activity['kind']>(current?.kind ?? 'Visit')
  const [notes, setNotes] = useState(current?.notes ?? '')
  const [location, setLocation] = useState(current?.location ?? '')
  const [flightCode, setFlightCode] = useState(current?.flightCode ?? '')
  const span = useRef(edit.end - edit.start)
  const [day, setDay] = useState(dateAt(trip.start, edit.day))
  const [start, setStart] = useState(clock(edit.start))
  const [end, setEnd] = useState(clock(edit.end))
  const [error, setError] = useState('')
  const to = lengthOf(trip.start, day) - 1
  const place = trip.days[to]?.place ?? trip.place
  const link = locationLink(location, place)
  const startTime = parseTime(start)
  const endTime = parseTime(end, true)
  const validRange = startTime !== null && endTime !== null && endTime > startTime
  const Icon = kinds[kind]
  if (current && view) {
    return <Popover anchor={edit.anchor} title="Activity details" close={close} className="activity-details"
      heading={<span className={'category-tag ' + kind}><Icon />{kind}</span>}
      tools={<>
        <button className="icon" title="Edit activity" aria-label="Edit activity" onClick={() => setView(false)}><Pencil /></button>
        <button className="icon delete-activity" title="Delete activity" aria-label="Delete activity" onClick={() => {
          save(withEvent(trip, edit.day, edit.day, null, current.id))
          close()
        }}><Trash2 /></button>
      </>}>
      <h2>{current.title}</h2>
      <p><CalendarDays />{format(day, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
      <p><Clock3 />{start} – {end} <small>{duration(current.end - current.start)}</small></p>
      {flightCode && <p><Plane />{flightCode}</p>}
      {link && <p><MapPin /><a href={link} target="_blank" rel="noopener noreferrer">
        {location ? (/^https?:/i.test(location) ? 'Open location' : location) : place?.city + ', ' + place?.country}
        <ExternalLink />
      </a></p>}
      {notes && <p className="activity-notes"><NotebookPen /><span>{notes}</span></p>}
    </Popover>
  }
  function handleSave() {
    if (startTime === null || endTime === null) return setError('Use a 24-hour time like 15:30.')
    if (location.trim() && !link) return setError('Enter an address or a link that starts with https://.')
    const code = kind === 'Flight' ? flightCode.replace(/[\s-]/g, '') : ''
    if (code && !/^[A-Z0-9]{2,3}\d{1,4}[A-Z]?$/.test(code)) return setError('Enter the airline and flight number, such as UL 504.')
    const event = {
      id: current?.id ?? uid(), title: title.trim(), kind, notes: notes.trim(), start: startTime, end: endTime,
      location: location.trim() || undefined, flightCode: code || undefined,
    }
    if (!event.title) return setError('Enter an activity name.')
    if (event.end <= event.start) return setError('Choose a later end time. Split overnight plans across two days.')
    const other = conflict(trip.days[to]?.events ?? [], event)
    if (other) return setError('This overlaps “' + other.title + '” (' + clock(other.start) + '–' + clock(other.end) + '). Choose another time.')
    save(withEvent(trip, edit.day, to, event, event.id))
    close()
    reveal(to)
    requestAnimationFrame(() => document.getElementById(event.id)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }))
  }
  const column = edit.anchor.closest('.column')
  return <Popover key="form" anchor={edit.anchor} title={current ? 'Edit activity' : 'Add activity'}
    className="activity-panel" close={close} heading={<span className="place-label"><MapPin />{place?.city || 'Day ' + (edit.day + 1)}</span>}>
    {!current && column && to === edit.day && validRange && startTime >= low * 60 && endTime <= high * 60 &&
      createPortal(<div className={'event draft ' + kind} data-brief={endTime - startTime < 30 || undefined}
        style={blockPosition(startTime, endTime, low, high)} aria-hidden="true">
        <span><Icon />{title.trim() || 'New activity'}</span>
        <small>{start} – {end}</small>
      </div>, column)}
    <form onSubmit={e => { e.preventDefault(); handleSave() }} onChange={() => setError('')}>
      <input className="activity-title" aria-label="Activity" required maxLength={120} placeholder="Add a title" autoComplete="off"
        value={title} onChange={e => setTitle(e.target.value)} />
      <div role="group" aria-label="Category" className="categories">
        {(Object.keys(kinds) as Activity['kind'][]).map(k => {
          const Mark = kinds[k]
          return <button key={k} type="button" className={k} aria-pressed={kind === k} onClick={() => { setKind(k); setError('') }}>
            <Mark />{k}
          </button>
        })}
      </div>
      {kind === 'Flight' && <div className="editor-field">
        <Plane />
        <input aria-label="Flight code" autoCapitalize="characters" autoComplete="off" spellCheck={false}
          placeholder="Flight code (e.g. UL 504)" maxLength={12}
          value={flightCode} onChange={e => setFlightCode(e.target.value.toUpperCase())} />
      </div>}
      <DayPicker value={day} min={trip.start} max={trip.end} select={d => { setDay(d); setError('') }} />
      <div className="time-range">
        <Clock3 />
        <TimeField label="Starts" value={start} change={value => {
          setStart(value)
          const next = parseTime(value)
          if (next !== null) setEnd(clock(Math.min(1440, next + span.current)))
        }} />
        <ArrowRight />
        <TimeField label="Ends" value={end} change={value => {
          setEnd(value)
          const next = parseTime(value, true)
          if (next !== null && startTime !== null && next > startTime) span.current = next - startTime
        }} />
        {validRange && <small>{duration(endTime - startTime)}</small>}
      </div>
      <div className="editor-field">
        <MapPin />
        <input aria-label="Location" placeholder="Place, address or map link" value={location} maxLength={2048}
          onChange={e => setLocation(e.target.value)} />
        {location.trim() && link && <a aria-label="Open location" title="Open location" href={link} target="_blank" rel="noopener noreferrer"><ExternalLink /></a>}
      </div>
      <div className="editor-field">
        <NotebookPen />
        <textarea value={notes} onChange={e => setNotes(e.target.value)} aria-label="Notes" placeholder="Add notes" rows={2} />
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="quiet" onClick={close}>Cancel</button>
        <button type="submit" className="primary">Save</button>
      </div>
    </form>
  </Popover>
}
