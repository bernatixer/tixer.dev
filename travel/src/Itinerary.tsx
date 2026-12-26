import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { BedDouble, Clock3, MapPin, Plus, Sunrise, Sunset } from 'lucide-react'
import { clock, dateAt, dayLabel, daylight, freeSlots, lanes, lengthOf, sky, stayDetails, type Day, type Trip } from './model'
import { Actions, Popover } from './Popover'
import { ActivityPanel, blockPosition, kinds, type ActivitySelection } from './ActivityPanel'
import { StayPanel } from './StayPanel'
import { useCalendarDrag } from './useCalendarDrag'
import { PlacePicker } from './PlacePicker'
import { normalize, places } from './places'
import type { Target } from './map/route'

type DaySelection = { day: number; type: 'city' | 'stay'; anchor: HTMLElement }
type Editor = DaySelection | ActivitySelection
type Props = { trip: Trip; save: (trip: Trip) => void }

function DayEditor({ trip, save, edit, close }: Props & { edit: DaySelection; close: () => void }) {
  const day = trip.days[edit.day] ?? {}
  const [place, setPlace] = useState(day.place ?? trip.place)
  const [value, setValue] = useState(place?.city ?? '')
  const [error, setError] = useState('')
  const label = dayLabel(dateAt(trip.start, edit.day))
  function update(patch: Partial<Day>) {
    save({ ...trip, days: { ...trip.days, [edit.day]: { ...day, ...patch } } })
    close()
  }
  if (edit.type === 'stay') return <StayPanel anchor={edit.anchor} day={label} stay={stayDetails(day.stay)}
    save={stay => update({ stay })} close={close} />
  return <Popover anchor={edit.anchor} side="below" title="Day location" close={close}>
    <form onSubmit={async e => {
      e.preventDefault()
      const search = await places().catch(() => null)
      const found = place ?? search?.(value, false).find(r => r.search === normalize(value.split(',')[0]))?.place
      if (!found) { setError('Choose a city from the list. Try the nearest town if yours is missing.'); return }
      update({ place: found })
    }}>
      <p>{label} · Sunrise and sunset use this city’s local time.</p>
      <PlacePicker citiesOnly value={value} onChange={(v, match) => { setValue(v); setPlace(match?.place); setError('') }} />
      {place && <small>{place.country} · {place.zone}</small>}
      {error && <p role="alert">{error}</p>}
      <Actions close={close} remove={day.place && (() => update({ place: undefined }))} />
    </form>
  </Popover>
}

// Keep long trips scrollable without creating thousands of time-slot buttons.
const windowSize = 60

export function Itinerary({ trip, save, target }: Props & { target?: Target }) {
  const scroller = useRef<HTMLDivElement>(null)
  const [first, setFirst] = useState(Math.max(0, (target?.day ?? 0) - 20))
  const [edit, setEdit] = useState<Editor>()
  const [full, setFull] = useState(false)
  const count = lengthOf(trip.start, trip.end)
  const size = Math.min(count, windowSize)
  const offset = Math.min(first, count - size)
  const events = Object.values(trip.days).flatMap(d => d.events ?? [])
  const low = full ? 0 : Math.floor(Math.min(360, ...events.map(e => e.start)) / 60)
  const high = full ? 24 : Math.ceil(Math.max(1320, ...events.map(e => e.end)) / 60)
  const days = useMemo(() => Array.from({ length: size }, (_, i) => {
    const day = offset + i
    const info = trip.days[day]
    const place = info?.place ?? trip.place
    const iso = dateAt(trip.start, day)
    const events = info?.events ?? []
    return { day, label: dayLabel(iso), place, stay: stayDetails(info?.stay), events, layout: lanes(events, high * 60), sun: daylight(iso, place) }
  }), [size, offset, trip, high])
  const hours = Array.from({ length: high - low }, (_, i) => low + i)
  useEffect(() => {
    const el = scroller.current
    if (!el || !target) return
    const column = el.querySelector<HTMLElement>('[data-day="' + target.day + '"]')
    if (!column) return
    const cell = target.id === 'stay' ? el.querySelectorAll<HTMLElement>('.stays button')[target.day - offset]
      : target.id === 'city' ? undefined : document.getElementById(target.id)
    const heading = el.querySelectorAll<HTMLElement>('.day-head .day')[target.day - offset]
    const gutter = el.querySelector('.axis')!.getBoundingClientRect().width
    el.scrollLeft += column.getBoundingClientRect().left - el.getBoundingClientRect().left
      - gutter - Math.max(0, (el.clientWidth - gutter - column.clientWidth) / 2)
    if (cell?.classList.contains('event')) {
      el.scrollTop += cell.getBoundingClientRect().top - el.getBoundingClientRect().top - (el.clientHeight - cell.clientHeight) / 2
    }
    heading.classList.add('map-reveal')
    cell?.classList.add('map-reveal')
    const focus = cell ?? heading
    focus.focus({ preventScroll: true })
    const clear = () => { heading.classList.remove('map-reveal'); cell?.classList.remove('map-reveal') }
    const timer = setTimeout(clear, 3500)
    return () => { clearTimeout(timer); clear() }
  }, [target])
  useEffect(() => {
    const el = scroller.current!
    function wheel(event: WheelEvent) {
      if (event.ctrlKey || event.shiftKey || event.deltaX || !event.deltaY ||
          el.scrollHeight > el.clientHeight || el.scrollWidth <= el.clientWidth) return
      event.preventDefault()
      const unit = event.deltaMode === 1 ? 24 : event.deltaMode === 2 ? el.clientWidth : 1
      el.scrollLeft += event.deltaY * unit
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])
  function reveal(n: number) {
    if (count > windowSize) setFirst(Math.max(0, Math.min(n - 20, count - windowSize)))
  }
  const drag = useCalendarDrag({ scroller, trip, low, high, save, select: setEdit })
  const { preview } = drag
  const close = () => setEdit(undefined)
  function open(selection: Editor) {
    setEdit(previous => previous?.anchor === selection.anchor ? undefined : selection)
  }
  const label = full ? 'Daytime' : 'Show 24h'
  return <section className="schedule">
    <div className="table" ref={scroller} {...drag.bindings} tabIndex={0} role="region" aria-label="Trip calendar" onScroll={e => {
      if (count <= windowSize) return
      const width = e.currentTarget.querySelector('.column')!.getBoundingClientRect().width
      reveal(Math.floor(e.currentTarget.scrollLeft / width))
    }}>
      <div className="sheet" style={{ '--columns': count, '--hours': hours.length,
        '--first': offset, '--visible': size, '--after': count - offset - size } as CSSProperties}>
        <div className="row day-head">
          <button type="button" className="axis hours" title={label} aria-label={label}
            aria-pressed={full} onClick={() => setFull(!full)}><Clock3 /><span>{label}</span></button>
          {days.map(({ day, label, place, sun }) => <button key={day} className="day" onClick={e => open({ day, type: 'city', anchor: e.currentTarget })} aria-label={'Set city for ' + label}>
            <small>{label}</small>
            <strong>{place?.city || 'Set city'}</strong>
            {sun ? <span className="sun" title={'Estimated local times in ' + place?.city}>{sun.continuous || <>
              <Sunrise aria-label="Sunrise" />{sun.rise === null ? '—' : clock(sun.rise)}
              <Sunset aria-label="Sunset" />{sun.set === null ? '—' : clock(sun.set)}
            </>}</span> : <span className="sun"><MapPin /> Add daylight times</span>}
          </button>)}
        </div>
        <div className="row schedule-body">
          <div className="times">{hours.map(h => <span key={h}>{padHour(h)}</span>)}</div>
          {days.map(({ sun, events, layout, day, label }) => <div key={day} className="column" data-day={day} style={{ background: sky(sun, low*60, high*60) }}>
            {hours.map(h => <div key={h} className="hour">
              {freeSlots(events, h).map(slot => <button key={slot.start} className="slot" type="button"
                style={{ top: (slot.start - h * 60) * 100 / 60 + '%', bottom: Math.max(0, (h + 1) * 60 - slot.end) * 100 / 60 + '%' }}
                aria-label={'Add activity on ' + label + ' at ' + clock(slot.start)}
                onPointerDown={e => drag.begin(e, day)}
                onClick={e => open({ type: 'event', day, ...slot, anchor: e.currentTarget })}><Plus /></button>)}
            </div>)}
            {events.map((event, j) => {
              const Icon = kinds[event.kind]
              const duration = event.end - event.start
              const { lane, columns } = layout[j]
              return <button className={'event ' + event.kind + (duration < 85 ? ' short' : '')} key={event.id} id={event.id}
                data-brief={duration < 30 || undefined} data-moving={preview?.event?.id === event.id || undefined}
                onPointerDown={e => drag.begin(e, day, event)}
                style={{ ...blockPosition(event.start, event.end, low, high),
                  left: 'calc(' + lane * 100 / columns + '% + 4px)', width: 'calc(' + 100 / columns + '% - 8px)' }}
                title={[event.title, clock(event.start)+'–'+clock(event.end), event.flightCode, event.location, event.notes].filter(Boolean).join('\n')}
                aria-label={[event.title, event.flightCode].filter(Boolean).join(', ') + ', ' + clock(event.start) + ' to ' + clock(event.end)}
                onClick={e => open({ type: 'event', day, event, start: event.start, end: event.end, anchor: e.currentTarget })}>
                <span><Icon />{event.flightCode && event.flightCode + ' · '}{event.title}</span>
                <small>{clock(event.start)} – {clock(event.end)}</small>
                {event.notes && duration >= 150 && <small>{event.notes}</small>}
              </button>
            })}
            {preview?.day === day && <div className={'drag-preview ' + (preview.event?.kind || 'Visit')}
              data-invalid={!!preview.conflict} data-first={preview.start < (low + 1) * 60}
              style={blockPosition(preview.start, preview.end, low, high)}>
              <strong>{preview.event?.title || 'New activity'}</strong>
              <span>{clock(preview.start)} – {clock(preview.end)}{preview.conflict && ' · Busy'}</span>
            </div>}
          </div>)}
        </div>
        <div className="row stays">
          <div className="axis"><BedDouble /> Stay</div>
          {days.map(({ day, label, stay }) => <button key={day} onClick={e => open({ day, type: 'stay', anchor: e.currentTarget })} aria-label={'Overnight stay for ' + label}>
            {stay ? <><BedDouble /><span>{stay.name}</span></> : <><Plus /> Add stay</>}
          </button>)}
        </div>
      </div>
    </div>
    {drag.notice && <div className="calendar-notice" role="status">{drag.notice}</div>}
    {edit && (edit.type === 'event'
      ? <ActivityPanel key={edit.event?.id ?? edit.day + '-' + edit.start} trip={trip} edit={edit} save={save}
          close={close} low={low} high={high} reveal={reveal} />
      : <DayEditor key={edit.type + edit.day} trip={trip} save={save} edit={edit} close={close} />)}
  </section>
}

const padHour = (hour: number) => clock(hour * 60)
