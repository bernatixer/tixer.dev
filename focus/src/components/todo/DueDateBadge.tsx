// ============================================
// DUE DATE BADGE COMPONENT
// ============================================

import { FC, MouseEvent, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useDueDate } from '@/hooks/useAppState'
import { MiniCalendar, formatDateLocal } from './MiniCalendar'

interface DueDateBadgeProps {
  dueDate: Date | null
  onChange?: (newDate: Date | null) => void
}

const formatToInput = (date: Date | null): string => {
  if (!date) return ''
  return formatDateLocal(date instanceof Date ? date : new Date(date))
}

const quickOption = (offsetDays: number | null): Date | null => {
  if (offsetDays === null) return null
  const d = new Date()
  d.setHours(12, 0, 0, 0)
  d.setDate(d.getDate() + offsetDays)
  return d
}

export const DueDateBadge: FC<DueDateBadgeProps> = ({ dueDate, onChange }) => {
  const dateInfo = useDueDate(dueDate)
  const [isOpen, setIsOpen] = useState(false)
  const wrapperRef = useRef<HTMLSpanElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const popup = popoverRef.current
    const trigger = wrapperRef.current
    if (!isOpen || !popup || !trigger) return

    const place = () => {
      const rect = trigger.getBoundingClientRect()
      const left = Math.max(12, Math.min(rect.right - popup.offsetWidth, document.documentElement.clientWidth - popup.offsetWidth - 12))
      popup.style.left = `${left - rect.left}px`
      const above = rect.bottom + popup.offsetHeight + 10 > window.innerHeight && rect.top > popup.offsetHeight + 10
      popup.style.top = above ? 'auto' : 'calc(100% + 6px)'
      popup.style.bottom = above ? 'calc(100% + 6px)' : 'auto'
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const handleClickOutside = (e: globalThis.MouseEvent) => {
      if (
        popoverRef.current && !popoverRef.current.contains(e.target as Node) &&
        wrapperRef.current && !wrapperRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault()
        setIsOpen(false)
        wrapperRef.current?.querySelector('button')?.focus()
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [isOpen])

  if (!onChange && !dateInfo) return null

  const handleClick = (e: MouseEvent) => {
    if (!onChange) return
    e.stopPropagation()
    setIsOpen(prev => !prev)
  }

  const close = () => {
    setIsOpen(false)
    wrapperRef.current?.querySelector('button')?.focus()
  }

  const handleSelect = (dateStr: string) => {
    if (!onChange) return
    const next = new Date(`${dateStr}T12:00:00`)
    onChange(next)
    close()
  }

  const handleQuick = (offsetDays: number | null, e: MouseEvent) => {
    if (!onChange) return
    e.stopPropagation()
    onChange(quickOption(offsetDays))
    close()
  }

  const triggerClass = onChange
    ? `due-date due-date-editable ${dateInfo?.status ?? 'empty'}`
    : `due-date ${dateInfo?.status ?? ''}`

  const label = dateInfo ? dateInfo.formatted : 'Set due date'

  return (
    <span ref={wrapperRef} className="due-date-wrapper">
      {onChange ? (
        <button type="button" className={triggerClass} onClick={handleClick} aria-expanded={isOpen}
          aria-label={dateInfo ? `Edit due date, ${label}` : label} title="Edit due date">
          {label}
        </button>
      ) : <span className={triggerClass}>{label}</span>}
      {isOpen && onChange && (
        <div
          ref={popoverRef}
          className="due-date-popover"
          onClick={e => e.stopPropagation()}
        >
          <div className="due-date-popover-quick">
            <button type="button" onClick={(e) => handleQuick(0, e)}>Today</button>
            <button type="button" onClick={(e) => handleQuick(1, e)}>Tomorrow</button>
            <button type="button" onClick={(e) => handleQuick(7, e)}>+1 week</button>
            {dueDate && (
              <button
                type="button"
                className="due-date-popover-clear"
                onClick={(e) => handleQuick(null, e)}
              >
                Clear
              </button>
            )}
          </div>
          <MiniCalendar
            selectedDate={formatToInput(dueDate)}
            onSelect={handleSelect}
          />
        </div>
      )}
    </span>
  )
}
