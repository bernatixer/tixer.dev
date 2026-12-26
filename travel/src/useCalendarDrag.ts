import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { clock, conflict, lengthOf, moveActivity, selectRange, withEvent, type Activity, type Trip } from './model'
import type { ActivitySelection } from './ActivityPanel'

type Preview = {
  day: number
  start: number
  end: number
  event?: Activity
  conflict?: Activity
}

type Options = {
  scroller: RefObject<HTMLDivElement>
  trip: Trip
  low: number
  high: number
  save: (trip: Trip) => void
  select: (selection?: ActivitySelection) => void
}

export function useCalendarDrag({ scroller, trip, low, high, save, select }: Options) {
  const [preview, setPreview] = useState<Preview>()
  const [notice, setNotice] = useState('')
  const cleanup = useRef<() => void>()
  const ignoreClick = useRef(false)
  useEffect(() => () => cleanup.current?.(), [trip, low, high])
  useEffect(() => {
    if (!notice) return
    const timeout = window.setTimeout(() => setNotice(''), 2700)
    return () => clearTimeout(timeout)
  }, [notice])

  function begin(e: ReactPointerEvent<HTMLButtonElement>, day: number, event?: Activity) {
    if (!e.isPrimary || e.button !== 0 || (!event && e.pointerType === 'touch')) return
    cleanup.current?.()
    const table = scroller.current!
    const body = table.querySelector<HTMLElement>('.schedule-body')!
    const count = lengthOf(trip.start, trip.end)
    const anchor = e.currentTarget
    const id = e.pointerId
    const startX = e.clientX
    const startY = e.clientY
    const minute = (y: number) => {
      const rect = body.getBoundingClientRect()
      return low * 60 + (y - rect.top) / rect.height * (high - low) * 60
    }
    const origin = minute(startY)
    let x = startX
    let y = startY
    let active = false
    let frame = 0
    let target: Preview | undefined
    function update() {
      const rect = table.getBoundingClientRect()
      const left = table.querySelector('.times')!.getBoundingClientRect().right
      const top = table.querySelector('.day-head')!.getBoundingClientRect().bottom
      const bottom = table.querySelector('.stays')!.getBoundingClientRect().top
      if (x < left || x >= rect.right || y < top || y >= bottom) {
        target = undefined
        setPreview(undefined)
        return
      }
      const colWidth = body.querySelector('.column')!.getBoundingClientRect().width
      const column = Math.floor((table.scrollLeft + x - left) / colWidth)
      const to = event ? Math.max(0, Math.min(column, count - 1)) : day
      const at = minute(y)
      const moved = event && moveActivity(event, at - origin, low * 60, high * 60)
      const range = moved ?? selectRange(origin, at, low * 60, high * 60)
      const other = conflict(trip.days[to]?.events ?? [], range)
      if (target?.day !== to || target.start !== range.start || target.end !== range.end) {
        target = { day: to, start: range.start, end: range.end, event: moved, conflict: other }
        setPreview(target)
      }
      const speed = (p: number, min: number, max: number) =>
        p < min + 26 ? -9 : p > max - 26 ? 9 : 0
      const dx = event ? speed(x, left, rect.right) : 0
      const dy = speed(y, top, bottom)
      if ((dx || dy) && !frame) frame = requestAnimationFrame(() => {
        frame = 0
        const beforeX = table.scrollLeft
        const beforeY = table.scrollTop
        table.scrollBy(dx, dy)
        if (table.scrollLeft !== beforeX || table.scrollTop !== beforeY) update()
      })
    }
    function move(p: PointerEvent) {
      if (p.pointerId !== id) return
      x = p.clientX
      y = p.clientY
      if (!active) {
        if (Math.hypot(x - startX, y - startY) < 6) return
        active = true
        ignoreClick.current = true
        select()
        setNotice('')
        table.setPointerCapture(id)
        table.classList.add('dragging')
      }
      cancelAnimationFrame(frame)
      frame = 0
      update()
    }
    function finish(p: PointerEvent) {
      if (p.pointerId !== id) return
      if (active) {
        x = p.clientX
        y = p.clientY
        update()
      }
      cleanup.current?.()
      if (!target || !active) return
      if (target.conflict) {
        const other = target.conflict
        setNotice(other.title + ' already runs from ' + clock(other.start) + ' to ' + clock(other.end) + '.')
      } else if (target.event) {
        save(withEvent(trip, day, target.day, target.event, target.event.id))
      } else {
        select({ type: 'event', day, start: target.start, end: target.end, anchor })
      }
    }
    function cancel() {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('blur', cancel)
      window.removeEventListener('keydown', key)
      if (table.hasPointerCapture(id)) table.releasePointerCapture(id)
      table.classList.remove('dragging')
      cleanup.current = undefined
      setPreview(undefined)
    }
    function key(k: KeyboardEvent) { if (k.key === 'Escape') cancel() }
    cleanup.current = cancel
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('blur', cancel)
    window.addEventListener('keydown', key)
  }

  return { begin, preview, notice, bindings: {
    onPointerDownCapture: () => { ignoreClick.current = false },
    onClickCapture: (e: React.MouseEvent) => {
      if (ignoreClick.current && e.detail) e.stopPropagation()
      ignoreClick.current = false
    },
  } }
}
