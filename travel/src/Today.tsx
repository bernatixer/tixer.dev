import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, BedDouble, ChevronLeft, ChevronRight, MapPin, Sunrise, Sunset } from 'lucide-react'
import { agenda, currentDay } from './agenda'
import { clock, dateAt, daylight, format, lengthOf, type Trip } from './model'
import { kinds, vehicles } from './ActivityPanel'
import { modeFor } from './transport'
import type { Target } from './map/route'
import './today.css'

function useClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let timer: number
    function tick() {
      window.clearTimeout(timer)
      if (document.hidden) return
      setNow(new Date())
      timer = window.setTimeout(tick, 60000 - Date.now() % 60000)
    }
    tick()
    document.addEventListener('visibilitychange', tick)
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', tick) }
  }, [])
  return now
}

type Props = { trip: Trip; reveal: (target: Target) => void }

export function Today({ trip, reveal }: Props) {
  const now = useClock()
  const current = currentDay(trip, now)
  const count = lengthOf(trip.start, trip.end)
  const [choice, setChoice] = useState<number | undefined>(() => {
    const n = Number(new URLSearchParams(location.search).get('day'))
    if (Number.isInteger(n) && n > 0 && n <= count) return n - 1
  })
  const index = Math.min(choice ?? current?.index ?? 0, count - 1)
  const { iso, events, stay, place, cityUrl } = agenda(trip, index)
  const sun = daylight(iso, place)
  const time = current?.index === index ? current.minutes : undefined
  const next = time === undefined ? undefined : events.find(e => e.start > time)
  const first = Math.max(0, Math.min(count - 5, index - 2))
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const scroller = list.current!
    scroller.scrollTop = 0
    const active = scroller.querySelector<HTMLElement>('[aria-current=time], [data-next=true]')
    if (active && active.getBoundingClientRect().bottom > scroller.getBoundingClientRect().bottom) {
      scroller.scrollTop = active.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 12
    }
  }, [index])

  function go(day: number) {
    const url = new URL(location.href)
    if (day === current?.index) url.searchParams.delete('day')
    else url.searchParams.set('day', String(day + 1))
    history.replaceState(history.state, '', url)
    setChoice(day === current?.index ? undefined : day)
  }

  return <section aria-label="Today" className="today">
    <div className="today__cover">
      <img src={'/' + trip.cover + '.jpg'} alt="" />
      <div className="today__place" aria-live="polite">
        <div className="today__date">
          <span>{time !== undefined ? 'Today' : 'Day ' + (index + 1)} · {format(iso, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
          {time !== undefined && <span>{clock(time)} local</span>}
          {current && time === undefined && <button type="button" onClick={() => go(current.index)}>Today</button>}
        </div>
        <h2>{place ? <a href={cityUrl} target="_blank" rel="noopener noreferrer">{place.city}<ArrowUpRight /></a> : trip.title}</h2>
        {sun && <div className="today__sun">{sun.continuous || <>
          {sun.rise !== null && <span><Sunrise aria-label="Sunrise" />{clock(sun.rise)}</span>}
          {sun.set !== null && <span><Sunset aria-label="Sunset" />{clock(sun.set)}</span>}
        </>}</div>}
      </div>
    </div>
    <div className="today__plan">
      <nav className="day-strip" aria-label="Trip dates">
        <button type="button" aria-label="Previous day" disabled={!index} onClick={() => go(index - 1)}><ChevronLeft /></button>
        {Array.from({ length: Math.min(count, 5) }, (_, n) => {
          const day = first + n
          const date = dateAt(trip.start, day)
          return <button type="button" key={n} aria-label={format(date, { dateStyle: 'full' })}
            aria-pressed={day === index} aria-current={day === current?.index ? 'date' : undefined} onClick={() => go(day)}>
            <span>{format(date, { weekday: 'short' })}</span>{Number(date.slice(-2))}
          </button>
        })}
        <button type="button" aria-label="Next day" disabled={index === count - 1} onClick={() => go(index + 1)}><ChevronRight /></button>
      </nav>
      <div ref={list} className="today__list">
        {events.map(event => {
          const Icon = event.kind === 'Travel' ? vehicles[modeFor(event)] : kinds[event.kind]
          const active = time !== undefined && event.start <= time && time < event.end
          const upcoming = time !== undefined && event === next
          return <div key={event.id} className={'plan-stop ' + event.kind} aria-current={active ? 'time' : undefined} data-next={upcoming}>
            <button type="button" className="plan-stop__open" onClick={() => reveal({ day: index, id: event.id })}
              aria-label={'Show ' + event.title + ' in itinerary, ' + clock(event.start) + ' to ' + clock(event.end)}>
              <span className="plan-stop__time">{clock(event.start)}<small>{clock(event.end)}</small></span>
              <span className="plan-stop__icon"><Icon /></span>
              <span className="plan-stop__body">
                {active && <small className="plan-stop__status">Now</small>}
                {upcoming && <small className="plan-stop__status">Next · {until(event.start - time)}</small>}
                <strong>{event.flightCode && event.flightCode + ' · '}{event.title}</strong>
                {event.address && event.address !== event.title && <small>{event.address}</small>}
                {event.notes && <small>{event.notes}</small>}
              </span>
            </button>
            {event.href && <a aria-label={'Open location for ' + event.title} href={event.href} target="_blank" rel="noopener noreferrer"><MapPin /></a>}
          </div>
        })}
        {!events.length && <div className="today__empty">
          <p>Nothing planned for this day.</p>
          <button type="button" className="quiet" onClick={() => reveal({ day: index, id: 'city' })}>Open itinerary <ChevronRight /></button>
        </div>}
      </div>
      {stay && <div className="plan-stop night-stop">
        <button className="plan-stop__open" type="button" onClick={() => reveal({ day: index, id: 'stay' })}
          aria-label={'Show ' + stay.name + ' in itinerary'}>
          <span className="plan-stop__icon"><BedDouble /></span>
          <span className="plan-stop__body"><small>{time !== undefined ? 'Tonight' : 'Overnight'}</small><strong>{stay.name}</strong></span>
        </button>
        {stay.href && <a aria-label={'Open ' + stay.name} href={stay.href} target="_blank" rel="noopener noreferrer"><ArrowUpRight /></a>}
      </div>}
    </div>
  </section>
}

function until(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return 'in ' + [hours && hours + 'h', rest && rest + 'm'].filter(Boolean).join(' ')
}
