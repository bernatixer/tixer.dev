import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, CalendarDays, ChevronLeft, ChevronRight, MapPinOff, Route } from 'lucide-react'
import type { Trip } from '../model'
import { caption, mapDays, type Stop, type Target } from './route'
import { loadIndex, locationIndex, type Index } from './locations'
import { icon, MapCanvas, type Hover } from './MapCanvas'
import './map.css'

type Props = { trip: Trip; reveal: (target: Target) => void }

export default function TripMap({ trip, reveal }: Props) {
  const [index, setIndex] = useState<Index>()
  const [selection, select] = useState<Target>()
  const [hover, highlight] = useState<Hover>()
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    loadIndex().then(setIndex).catch(() => setIndex(locationIndex(() => [], {}, [], [])))
  }, [])
  const days = useMemo(() => index ? mapDays(trip, index) : [], [trip, index])
  const position = days.findIndex(d => d.index === selection?.day)
  const day = days[position]
  const stop = day?.stops.find(s => s.id === selection?.id)

  function focus(n: number, entry?: Stop) {
    highlight(undefined)
    select({ day: n, id: entry?.id ?? 'city' })
  }
  function all() {
    highlight(undefined)
    select(undefined)
  }
  useEffect(() => {
    const active = list.current?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (active) active.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    else list.current?.scrollTo(0, 0)
  }, [selection])
  useEffect(() => {
    function close(e: KeyboardEvent) {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.popover')) all()
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [])
  if (!index) return <section className="trip-map map-empty" role="status">Finding places…</section>
  if (!days.some(d => d.base || d.stops.some(s => s.point))) return <section className="trip-map map-empty">
    <MapPinOff /><h2>No places to map yet</h2>
    <p>Set a city or add a location to an activity in your itinerary.</p>
    <button className="primary" onClick={() => reveal({ day: 0, id: 'city' })}>Go to itinerary</button>
  </section>
  return <section className="trip-map" aria-label="Trip map">
    <MapCanvas days={days} day={day} stop={stop} hover={hover} highlight={highlight} focus={focus} />
    <aside className="route-panel" aria-label="Trip route">
      {day ? <>
        <header className="route-heading">
          <button type="button" className="all-days" onClick={all}><ArrowLeft /> All days</button>
          <button className="icon" aria-label="Previous day" disabled={!position} onClick={() => focus(days[position - 1].index)}><ChevronLeft /></button>
          <button className="icon" aria-label="Next day" disabled={position === days.length - 1} onClick={() => focus(days[position + 1].index)}><ChevronRight /></button>
        </header>
        <div className="day-summary">
          <h2>{day.city}</h2><small>Day {day.index + 1} · {day.date}</small>
        </div>
        <div className="route-list" key={day.index} ref={list}>
          {!day.stops.length && <p>No activities or stays for this day.</p>}
          {day.stops.map(s => {
            const Icon = icon(s)
            const selected = stop?.id === s.id
            return <button type="button" className="route-row" key={s.id}
              data-kind={s.kind} data-mode={s.mode} aria-pressed={selected} data-highlight={hover?.id === s.id}
              onClick={() => focus(day.index, s)} onPointerEnter={() => highlight(s)} onPointerLeave={() => highlight(undefined)}>
              <span className="route-symbol"><Icon /></span>
              <span className="route-label">
                <small>{s.time}{s.code && ' · ' + s.code}</small>
                <strong>{s.title}</strong>
                {(s.route || selected) && caption(s) && <small>{caption(s)}</small>}
                {selected && s.route && <small>{s.route.track ? 'Rail line' : 'Approximate route'}</small>}
              </span>
            </button>
          })}
        </div>
        <button type="button" className="show-plan" onClick={() => reveal({ day: day.index, id: stop?.id ?? 'city' })}>
          <CalendarDays /> Show in itinerary <ChevronRight />
        </button>
      </> : <>
        <header className="route-heading"><Route /><h2>Route</h2><small>{days.length} {days.length === 1 ? 'day' : 'days'}</small></header>
        <div className="route-list" key="all" ref={list}>
          {days.map(d => {
            const modes = new Set(d.stops.flatMap(s => s.mode ? [icon(s)] : []))
            return <button type="button" key={d.index} className="route-row route-day"
              aria-label={'Day ' + (d.index + 1) + ', ' + d.city + ', ' + d.date} data-highlight={hover?.day === d.index}
              onPointerEnter={() => highlight({ day: d.index })} onPointerLeave={() => highlight(undefined)}
              onClick={() => focus(d.index)}>
              <span className="route-number">{d.index + 1}</span>
              <span className="route-label"><strong>{d.city}</strong><small>{d.date}</small></span>
              {[...modes].map((Icon, i) => <Icon key={i} />)}
              <ChevronRight />
            </button>
          })}
        </div>
      </>}
    </aside>
  </section>
}
