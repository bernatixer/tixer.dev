// ============================================
// WEEKLY GOALS — Bono-loto card
// ============================================

import { FC, useEffect, useRef, useState } from 'react'
import { useUpdateWeeklyGoal, useWeeklyGoals } from '@/hooks'
import {
  formatWeekRange,
  goalFlavor,
  goalProgressFraction,
  isGoalComplete,
  type WeeklyGoal,
} from '@/todo/goals'
import { WeeklyGoalModal } from './WeeklyGoalModal'

// ============================================
// CELL
// ============================================

interface CellProps {
  goal: WeeklyGoal
  onEdit: () => void
}

const CheckIcon: FC = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <polyline points="4 12 10 18 20 6" />
  </svg>
)

const RepeatIcon: FC = () => (
  <svg width="9" height="9" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <polyline points="3 5 3 2 6 2" />
    <path d="M3 5a5 5 0 0 1 10 0" />
    <polyline points="13 11 13 14 10 14" />
    <path d="M13 11a5 5 0 0 1-10 0" />
  </svg>
)

// Bold neo-brutalist trophy — solid silhouette in `currentColor`. Handles
// drawn first as filled C-shapes so the cup overlaps them, leaving each
// handle as a clean bump on the outside of the cup.
const TrophyIcon: FC = () => (
  <svg
    className="weekly-goals__trophy-icon"
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden
  >
    {/* Left handle */}
    <path d="M5 5 C1 5 1 12 5 12 L5 11 C3 10 3 7 5 6 Z" />
    {/* Right handle */}
    <path d="M19 5 C23 5 23 12 19 12 L19 11 C21 10 21 7 19 6 Z" />
    {/* Cup */}
    <path d="M5 3 H19 V11 C19 14.5 15.5 16.5 12 16.5 C8.5 16.5 5 14.5 5 11 Z" />
    {/* Stem + stepped base */}
    <rect x="11" y="16.5" width="2" height="2.5" />
    <rect x="8" y="19" width="8" height="1.5" />
    <rect x="6" y="20.5" width="12" height="1.5" />
  </svg>
)

const Cell: FC<CellProps> = ({ goal, onEdit }) => {
  const update = useUpdateWeeklyGoal()
  const flavor = goalFlavor(goal)
  const fraction = goalProgressFraction(goal)
  const complete = isGoalComplete(goal)
  const press = useRef<{ x: number; y: number; timer: number } | null>(null)
  const skipClick = useRef(false)

  const stopHold = () => {
    if (press.current) window.clearTimeout(press.current.timer)
    press.current = null
  }
  const cancelPress = () => {
    if (press.current) skipClick.current = true
    stopHold()
  }
  useEffect(() => stopHold, [])

  const edit = (button: HTMLButtonElement) => {
    stopHold()
    if (button.disabled) return
    // boffin: releasing a long press can fire a click after the editor opens.
    skipClick.current = true
    button.focus({ preventScroll: true })
    onEdit()
  }

  const className = [
    'wg-cell',
    `wg-cell--${flavor}`,
    complete ? 'wg-cell--complete' : 'wg-cell--incomplete',
    fraction > 0 && !complete ? 'wg-cell--partial' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="wg-item">
      <button
        type="button"
        className={className}
        disabled={update.isPending}
        onPointerDown={event => {
          stopHold()
          skipClick.current = !event.isPrimary || event.button !== 0
          if (skipClick.current) return
          const button = event.currentTarget
          press.current = {
            x: event.clientX,
            y: event.clientY,
            timer: window.setTimeout(() => edit(button), 500),
          }
        }}
        onPointerMove={event => {
          const start = press.current
          if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) cancelPress()
        }}
        onPointerLeave={cancelPress}
        onPointerCancel={cancelPress}
        onPointerUp={stopHold}
        onTouchEnd={event => {
          // A long press can send the release click to the newly opened dialog.
          if (skipClick.current && event.cancelable) event.preventDefault()
        }}
        onClick={event => {
          if (event.detail && skipClick.current) return
          update.mutate({ ...goal, progress: complete ? 0 : Math.min(goal.target, goal.progress + 1) })
        }}
        onContextMenu={event => {
          event.preventDefault()
          edit(event.currentTarget)
        }}
        onKeyDown={event => {
          if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return
          if (event.key.toLowerCase() === 'e' || (event.shiftKey && event.key === 'F10')) {
            event.preventDefault()
            edit(event.currentTarget)
          }
        }}
        title={`${goal.title} · Right-click, hold or press E to edit`}
        aria-keyshortcuts="E Shift+F10"
        aria-description="Right-click, hold or press E to edit"
        aria-label={flavor === 'simple' ? goal.title : `${goal.title}, ${goal.progress} of ${goal.target}`}
        aria-pressed={flavor === 'simple' ? complete : undefined}
      >
        <span
          className="wg-cell__fill"
          style={{ transform: `scaleY(${fraction})` }}
          aria-hidden
        />
        <span className="wg-cell__content">
          <span className="wg-cell__title">{goal.title}</span>
          <span className="wg-cell__state">
            {complete ? (
              <CheckIcon />
            ) : flavor === 'simple' ? (
              <span className="wg-cell__simple">·</span>
            ) : (
              <span className="wg-cell__counter">
                {goal.progress}<span className="wg-cell__divider">/</span>{goal.target}
              </span>
            )}
          </span>
        </span>
        {goal.recurring && (
          <span className="wg-cell__badge" title="Recurring weekly">
            <RepeatIcon />
          </span>
        )}
      </button>
      {update.isError && <p role="alert" className="todo-error">Couldn’t save. Tap the goal to retry.</p>}
    </div>
  )
}

// ============================================
// WEEKLY GOALS BOARD
// ============================================

export const WeeklyGoals: FC<{ enabled: boolean }> = ({ enabled }) => {
  const { data, isLoading, isError, isFetching, refetch } = useWeeklyGoals(enabled)
  const [editor, setEditor] = useState<WeeklyGoal | 'new' | null>(null)
  const [collapsed, setCollapsed] = useState(false)

  const goals = data?.goals ?? []
  const weekStart = data?.weekStart
  const completed = goals.filter(isGoalComplete).length
  const total = goals.length
  const allComplete = total > 0 && completed === total

  if (!enabled) return null

  return (
    <section className={`weekly-goals ${collapsed ? 'weekly-goals--collapsed' : ''}`}>
      <header className="weekly-goals__header">
        <div className="weekly-goals__title-block">
          <button
            type="button"
            className="weekly-goals__collapse"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Expand weekly goals' : 'Collapse weekly goals'}
          >
            <svg
              width="10"
              height="10"
              viewBox="0 0 10 10"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{
                transform: collapsed ? 'rotate(-90deg)' : 'rotate(0deg)',
                transition: 'transform 0.2s ease',
              }}
            >
              <polyline points="2 3.5 5 6.5 8 3.5" />
            </svg>
          </button>
          <span className="weekly-goals__label">THIS WEEK</span>
          {weekStart && (
            <span className="weekly-goals__range">{formatWeekRange(weekStart)}</span>
          )}
          {allComplete && (
            <span className="weekly-goals__trophy">
              <TrophyIcon />
              <span>WEEK CLEARED</span>
            </span>
          )}
        </div>
        {data && (
          <div className="weekly-goals__meta">
            <span className={`weekly-goals__tally ${allComplete ? 'weekly-goals__tally--won' : ''}`}>
              <span className="weekly-goals__tally-num">{completed}</span>
              <span className="weekly-goals__tally-divider">/</span>
              <span className="weekly-goals__tally-den">{total}</span>
            </span>
          </div>
        )}
      </header>

      {isError && (
        <div className="todo-error" role="alert">
          Couldn’t load weekly goals. <button disabled={isFetching} onClick={() => refetch()}>Retry goals</button>
        </div>
      )}
      {!collapsed && isLoading && <div className="weekly-goals__loading" role="status">Loading goals…</div>}
      {!collapsed && data && (
        <div className={`weekly-goals__grid ${allComplete ? 'weekly-goals__grid--won' : ''}`}>
          {goals.map((goal) => (
            <Cell
              key={goal.id}
              goal={goal}
              onEdit={() => setEditor(goal)}
            />
          ))}
          <button
            type="button"
            className="wg-cell wg-cell--add"
            onClick={() => setEditor('new')}
            aria-label="Add weekly goal"
            title="Add weekly goal"
          >
            <span className="wg-cell__add-plus">+</span>
            <span className="wg-cell__add-label">ADD GOAL</span>
          </button>
        </div>
      )}

      {editor && (
        <WeeklyGoalModal
          weekStart={weekStart}
          existing={editor === 'new' ? undefined : editor}
          onClose={() => setEditor(null)}
        />
      )}
    </section>
  )
}
