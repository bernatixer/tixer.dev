import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { date, dateAt, format, pad } from './model'

type Props = {
  value: string
  min?: string
  max?: string
  range?: [string, string]
  select: (day: string) => void
}

export function Calendar({ value, min = '1900-01-01', max = '9999-12-31', range, select }: Props) {
  const now = new Date()
  const today = [now.getFullYear(), pad(now.getMonth() + 1), pad(now.getDate())].join('-')
  const [cursor, setCursor] = useState(value || today)
  const grid = useRef<HTMLDivElement>(null)
  const moving = useRef(false)
  const first = cursor.slice(0, 7) + '-01'
  const offset = (date(first).getUTCDay() + 6) % 7
  const last = date(first)
  last.setUTCMonth(last.getUTCMonth() + 1, 0)
  const count = last.getUTCDate()
  const inRange = (day: string) => day >= min && day <= max
  function page(delta: number) {
    const target = date(first)
    target.setUTCMonth(target.getUTCMonth() + delta)
    if (target.getUTCFullYear() > 9999) return setCursor(max)
    const month = target.toISOString().slice(0, 7)
    target.setUTCMonth(target.getUTCMonth() + 1, 0)
    const day = month + '-' + pad(Math.min(date(cursor).getUTCDate(), target.getUTCDate()))
    setCursor(day < min ? min : day > max ? max : day)
  }
  useLayoutEffect(() => {
    if (moving.current) grid.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus()
    moving.current = false
  }, [cursor])
  function move(e: KeyboardEvent) {
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
    if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault()
      moving.current = true
      page((e.key === 'PageUp' ? -1 : 1) * (e.shiftKey ? 12 : 1))
    } else if (step[e.key]) {
      e.preventDefault()
      const next = dateAt(cursor, step[e.key])
      if (inRange(next)) {
        moving.current = true
        setCursor(next)
      }
    }
  }
  return <div className="calendar" role="group" aria-label="Calendar">
    <div className="month">
      <button type="button" className="icon" aria-label="Previous month" disabled={first <= min} onClick={() => page(-1)}><ChevronLeft /></button>
      <span aria-live="polite">{format(first, { month: 'long', year: 'numeric' })}</span>
      <button type="button" className="icon" aria-label="Next month" disabled={first.slice(0, 7) >= max.slice(0, 7)} onClick={() => page(1)}><ChevronRight /></button>
    </div>
    <div className="calendar-grid" ref={grid} onKeyDown={move}>
      {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => <small key={d}>{d}</small>)}
      {Array.from({ length: count }, (_, i) => {
        const day = dateAt(first, i)
        return <button type="button" key={day} style={i === 0 ? { gridColumn: offset + 1 } : undefined}
          aria-label={format(day, { dateStyle: 'long' })} aria-current={day === today ? 'date' : undefined}
          aria-pressed={range ? range.includes(day) : day === value} disabled={!inRange(day)}
          tabIndex={day === cursor ? 0 : -1} className={range && day > range[0] && day < range[1] ? 'between' : ''}
          onClick={() => { setCursor(day); select(day) }}>{i + 1}</button>
      })}
    </div>
  </div>
}

export function DayPicker({ value, min, max, select }: Props) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  function close() {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }
  return <div className="day-picker" onKeyDown={e => {
    if (open && e.key === 'Escape') { e.preventDefault(); close() }
  }}>
    <button className="date-button" ref={trigger} type="button" aria-expanded={open} aria-label={'Day, ' + format(value, { dateStyle: 'long' })}
      onClick={() => setOpen(!open)}>
      <CalendarDays />{format(value, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
    </button>
    {open && <Calendar value={value} min={min} max={max} select={day => { select(day); close() }} />}
  </div>
}

type DateProps = {
  start: string
  end: string
  change: (start: string, end: string) => void
  expanded?: boolean
}

export function TripDates({ start, end, change, expanded = false }: DateProps) {
  const [active, setActive] = useState<'start' | 'end' | null>(expanded ? 'start' : null)
  const choosingEnd = active === 'end'
  function select(day: string) {
    if (choosingEnd && start) {
      change(start, day)
      setActive(expanded ? 'start' : null)
    } else {
      change(day, expanded || day > end ? '' : end)
      setActive(expanded || day > end ? 'end' : null)
    }
  }
  return <div className="dates" onKeyDown={e => {
    if (!expanded && active && e.key === 'Escape') { e.preventDefault(); setActive(null) }
  }}>
    <div className="pair">
      {(['start', 'end'] as const).map(field => {
        const value = field === 'start' ? start : end
        const title = field === 'start' ? 'Start date' : 'End date'
        return <button type="button" key={field} className="date-button" disabled={field === 'end' && !start}
          aria-pressed={active === field} onClick={() => setActive(!expanded && active === field ? null : field)}>
          <small>{title}</small>
          {value ? format(value, { dateStyle: 'medium' }) : 'Choose date'}
        </button>
      })}
    </div>
    {active && <Calendar key={active} value={choosingEnd ? end || start : start} range={[start, end]}
      min={choosingEnd ? start : undefined} select={select} />}
  </div>
}
