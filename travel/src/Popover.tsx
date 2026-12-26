import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Trash2, X } from 'lucide-react'

type Props = {
  anchor: HTMLElement
  title: string
  close: () => void
  children: ReactNode
  heading?: ReactNode
  tools?: ReactNode
  side?: 'beside' | 'below' | 'above'
  className?: string
}

export function Popover({ anchor, title, close, children, heading, tools, side = 'beside', className = '' }: Props) {
  const panel = useRef<HTMLElement>(null)
  const dismiss = useRef(close)
  dismiss.current = close
  useLayoutEffect(() => {
    const node = panel.current!
    const viewport = window.visualViewport
    const table = anchor.closest('.table')
    const nav = document.querySelector('.planner .dock')
    const gap = 12
    function position() {
      if (!anchor.isConnected) return dismiss.current()
      const a = anchor.getBoundingClientRect()
      const bounds = nav?.getBoundingClientRect()
      const horizontal = bounds && bounds.width > bounds.height
      const left = Math.max(viewport?.offsetLeft ?? 0, bounds && !horizontal ? bounds.right : 0) + gap
      const top = (viewport?.offsetTop ?? 0) + gap
      const right = (viewport?.offsetLeft ?? 0) + (viewport?.width ?? window.innerWidth) - gap
      const bottom = Math.min(top + (viewport?.height ?? window.innerHeight) - gap * 2,
        horizontal ? bounds.top - gap : Infinity)
      node.style.maxHeight = Math.max(100, bottom - top) + 'px'
      node.style.maxWidth = Math.max(0, right - left) + 'px'
      const width = node.offsetWidth
      const height = node.offsetHeight
      const roomRight = a.right + gap + width <= right
      const roomLeft = a.left - gap - width >= left
      const below = bottom - a.bottom
      const above = a.top - top
      let x = a.left + (a.width - width) / 2
      let y: number
      if (bounds && !horizontal && nav?.contains(anchor)) {
        // The dock stays centered as its buttons grow and shrink under the pointer.
        x = left
        y = (bounds.top + bounds.bottom - height) / 2
      } else if (side === 'beside' && (roomRight || roomLeft)) {
        x = roomRight ? a.right + gap : a.left - width - gap
        y = a.top + (a.height - height) / 2
      } else {
        const preferAbove = side === 'above' ? above >= height + gap || above > below
          : below < height + gap && above > below
        y = preferAbove ? a.top - height - gap : a.bottom + gap
      }
      node.style.left = Math.round(Math.max(left, Math.min(right - width, x))) + 'px'
      node.style.top = Math.round(Math.max(top, Math.min(bottom - height, y))) + 'px'
    }
    function outside(e: Event) {
      if (e.target instanceof Node && !node.contains(e.target) && !anchor.contains(e.target)) dismiss.current()
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault()
        dismiss.current()
        anchor.focus({ preventScroll: true })
      }
    }
    anchor.setAttribute('aria-expanded', 'true')
    position()
    const observer = new ResizeObserver(position)
    observer.observe(node)
    observer.observe(anchor)
    table?.addEventListener('scroll', position)
    window.addEventListener('resize', position)
    viewport?.addEventListener('resize', position)
    viewport?.addEventListener('scroll', position)
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', key)
    const input = node.querySelector<HTMLInputElement>('input')
    if (input && matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true })
    else node.focus({ preventScroll: true })
    return () => {
      anchor.removeAttribute('aria-expanded')
      observer.disconnect()
      table?.removeEventListener('scroll', position)
      window.removeEventListener('resize', position)
      viewport?.removeEventListener('resize', position)
      viewport?.removeEventListener('scroll', position)
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', key)
      if (node.contains(document.activeElement)) anchor.focus({ preventScroll: true })
    }
  }, [anchor, side])
  return <section ref={panel} tabIndex={-1} aria-label={title} className={'popover ' + className}>
    <header className="popover-head">
      {heading ?? <h2>{title}</h2>}
      <div>{tools}<button type="button" className="icon" aria-label="Close" onClick={close}><X /></button></div>
    </header>
    {children}
  </section>
}

export function Actions({ close, remove, save = 'Save', removeLabel = 'Delete' }: { close: () => void; remove?: () => void; save?: string; removeLabel?: string }) {
  return <div className="actions">
    {remove && <button className="remove" type="button" onClick={remove}><Trash2 /> {removeLabel}</button>}
    <button type="button" className="quiet" onClick={close}>Cancel</button>
    <button type="submit" className="primary">{save}</button>
  </div>
}
