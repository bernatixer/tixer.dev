// ============================================
// WEEKLY GOAL MODAL — create / edit
// ============================================

import { FC, FormEvent, useState } from 'react'
import { useCreateWeeklyGoal, useDeleteWeeklyGoal, useUpdateWeeklyGoal } from '@/hooks'
import { TodoDialog } from './TodoDialog'
import type { WeeklyGoal } from '@/todo/goals'
import { mondayOf } from '@/todo/goals'

type GoalKind = 'simple' | 'counter'

const detectKind = (goal: WeeklyGoal | undefined): GoalKind =>
  goal && goal.target > 1 ? 'counter' : 'simple'

interface WeeklyGoalModalProps {
  weekStart?: string
  existing?: WeeklyGoal
  onClose: () => void
}

export const WeeklyGoalModal: FC<WeeklyGoalModalProps> = ({ weekStart, existing, onClose }) => {
  const [title, setTitle] = useState(existing?.title ?? '')
  const [kind, setKind] = useState<GoalKind>(detectKind(existing))
  const [target, setTarget] = useState(existing && existing.target > 1 ? existing.target : 3)
  const [recurring, setRecurring] = useState(existing?.recurring ?? false)
  const create = useCreateWeeklyGoal()
  const update = useUpdateWeeklyGoal()
  const remove = useDeleteWeeklyGoal()
  const pending = create.isPending || update.isPending || remove.isPending

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (pending) return
    const trimmed = title.trim()
    if (!trimmed) return

    const resolvedTarget = kind === 'counter' ? Math.max(1, target) : 1
    const resolvedProgress = existing
      ? Math.min(existing.progress, resolvedTarget)
      : 0

    const payload = {
      weekStart: existing?.weekStart ?? weekStart ?? mondayOf(new Date()),
      title: trimmed,
      target: resolvedTarget,
      progress: resolvedProgress,
      recurring,
      order: existing?.order ?? Date.now(),
    }
    remove.reset()
    if (existing) update.mutate({ ...existing, ...payload }, { onSuccess: onClose })
    else create.mutate(payload, { onSuccess: onClose })
  }

  return (
    <TodoDialog label={existing ? 'Edit weekly goal' : 'New weekly goal'} busy={pending} onClose={onClose}>
      <form className="new-task-card-wrapper" onSubmit={handleSubmit}>
        <fieldset disabled={pending} className="task-card variant-active wg-modal">
          <div className="wg-modal__header">
            <span className="wg-modal__heading">
              {existing ? 'Edit weekly goal' : 'New weekly goal'}
            </span>
            <button type="button" className="wg-modal__close" onClick={onClose} aria-label="Close">
              ×
            </button>
          </div>

          <input
            aria-label="Goal title"
            required
            type="text"
            className="wg-modal__title-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Goal title — e.g. Go to gym"
          />

          <div className="wg-modal__kind">
            {(['simple', 'counter'] as GoalKind[]).map((k) => (
              <button
                key={k}
                type="button"
                className={`wg-modal__kind-btn ${kind === k ? 'active' : ''}`}
                onClick={() => setKind(k)}
              >
                {k === 'simple' ? 'Simple' : 'Counter'}
              </button>
            ))}
          </div>

          <p className="wg-modal__hint">
            {kind === 'simple'
              ? 'A one-shot goal. Click the cell to mark it done.'
              : 'A counter — click the cell to +1 each time.'}
          </p>

          {kind === 'counter' && (
            <div className="wg-modal__counter">
              <span className="wg-modal__field-label">Target</span>
              <div className="wg-modal__counter-controls">
                <button
                  type="button"
                  onClick={() => setTarget((t) => Math.max(2, t - 1))}
                  className="wg-modal__counter-btn"
                  disabled={target <= 2}
                >
                  −
                </button>
                <span className="wg-modal__counter-value">{target}</span>
                <button
                  type="button"
                  onClick={() => setTarget((t) => Math.min(99, t + 1))}
                  className="wg-modal__counter-btn"
                >
                  +
                </button>
              </div>
            </div>
          )}

          <label className="wg-modal__recurring">
            <input
              type="checkbox"
              checked={recurring}
              onChange={(e) => setRecurring(e.target.checked)}
            />
            <span>Recurring — refresh every Monday with progress reset</span>
          </label>

          {!pending && (create.isError || update.isError || remove.isError) && (
            <p className="todo-error" role="alert">
              {remove.isError ? 'Couldn’t delete this goal.' : 'Couldn’t save this goal.'} Try again.
            </p>
          )}
          <div className="wg-modal__actions">
            {existing && (
              <button
                type="button"
                onClick={() => remove.mutate(existing.id, { onSuccess: onClose })}
                className="wg-modal__delete-btn"
              >
                {remove.isPending ? 'Deleting…' : 'Delete'}
              </button>
            )}
            <button type="button" onClick={onClose} className="new-task-btn-cancel">
              Cancel
            </button>
            <button
              type="submit"
              className="new-task-btn-create"
              disabled={!title.trim()}
            >
              {create.isPending || update.isPending ? 'Saving…' : existing ? 'Save' : 'Create'}
            </button>
          </div>
        </fieldset>
      </form>
    </TodoDialog>
  )
}
