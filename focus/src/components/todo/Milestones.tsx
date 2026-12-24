import { FC, KeyboardEvent, ReactNode, RefObject } from 'react'
import { closestCenter, DndContext, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import type { Milestone } from '@/todo/types'

// Markdown links: [label](url). Only http(s)/mailto get linkified.
const LINK_RE = /\[([^\]]+)\]\(([^)\s]+)\)/g
const isSafeHref = (url: string) => /^(https?:\/\/|mailto:)/i.test(url)

const renderMilestoneText = (text: string): ReactNode => {
  const parts: ReactNode[] = []
  let last = 0

  for (const match of text.matchAll(LINK_RE)) {
    const [raw, label, url] = match
    const start = match.index ?? 0
    if (start > last) parts.push(text.slice(last, start))
    parts.push(
      isSafeHref(url) ? (
        <a
          key={start}
          className="milestone-link"
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={e => e.stopPropagation()}
          title={url}
        >
          {label}
        </a>
      ) : (
        raw
      )
    )
    last = start + raw.length
  }

  if (last === 0) return text
  parts.push(text.slice(last))
  return parts
}

interface MilestonesSectionProps {
  milestones: Milestone[]
  onToggle: (milestoneId: string) => void
  onDelete?: (milestoneId: string) => void
  onReorder?: (from: number, to: number) => void
  newMilestoneText: string
  onNewMilestoneTextChange: (value: string) => void
  onAddMilestone: () => void
  inputRef?: RefObject<HTMLInputElement>
}

interface MilestoneRowProps extends Pick<MilestonesSectionProps, 'onToggle' | 'onDelete' | 'onReorder'> {
  milestone: Milestone
  count: number
}

const MilestoneRow: FC<MilestoneRowProps> = ({ milestone, count, onToggle, onDelete, onReorder }) => {
  const sortable = !!onReorder && count > 1
  const { setNodeRef, index, listeners, transform, transition, isDragging } = useSortable({
    id: milestone.id,
    disabled: !sortable,
    transition: { duration: 150, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
  })

  return (
    <label
      ref={setNodeRef}
      className={['milestone-item', milestone.completed && 'completed', isDragging && 'dragging'].filter(Boolean).join(' ')}
      style={{ transform: transform ? `translate3d(0, ${transform.y}px, 0)` : undefined, transition }}
      onPointerDown={event => {
        const target = event.target as Element
        if (target.closest('a, button, input')) return
        if (event.pointerType === 'touch' && !target.closest('.milestone-grip')) return
        listeners?.onPointerDown(event)
      }}
    >
      {sortable && (
        <span className="milestone-grip" aria-hidden="true" onClick={e => e.preventDefault()}>⠿</span>
      )}
      <input
        type="checkbox"
        className="subtask-checkbox"
        checked={milestone.completed}
        aria-keyshortcuts={onReorder ? 'Alt+ArrowUp Alt+ArrowDown' : undefined}
        onKeyDown={event => {
          if (!onReorder || !event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return
          event.preventDefault()
          const to = index + (event.key === 'ArrowUp' ? -1 : 1)
          if (to >= 0 && to < count) onReorder(index, to)
        }}
        onChange={() => onToggle(milestone.id)}
      />
      <span className="milestone-text">
        {renderMilestoneText(milestone.text)}
      </span>
      {onDelete && (
        <button
          type="button"
          className="milestone-delete"
          onClick={(e) => {
            e.stopPropagation()
            e.preventDefault()
            onDelete(milestone.id)
          }}
          aria-label={`Remove milestone ${milestone.text}`}
          title="Remove milestone"
        >
          &times;
        </button>
      )}
    </label>
  )
}

export const MilestonesSection: FC<MilestonesSectionProps> = ({
  milestones,
  onToggle,
  onDelete,
  onReorder,
  newMilestoneText,
  onNewMilestoneTextChange,
  onAddMilestone,
  inputRef,
}) => {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      event.stopPropagation()
      onAddMilestone()
    } else if (event.key === 'Escape' && newMilestoneText) {
      event.preventDefault()
      onNewMilestoneTextChange('')
    }
  }

  return (
    <div className="active-milestones" onClick={e => e.stopPropagation()}>
      {milestones.length > 0 && (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={({ active, over }) => {
            if (!over || active.id === over.id) return
            const from = milestones.findIndex(m => m.id === active.id)
            const to = milestones.findIndex(m => m.id === over.id)
            if (from >= 0 && to >= 0) onReorder?.(from, to)
          }}
        >
          <SortableContext items={milestones} strategy={verticalListSortingStrategy}>
            {milestones.map(milestone => (
              <MilestoneRow
                key={milestone.id}
                milestone={milestone}
                count={milestones.length}
                onToggle={onToggle}
                onDelete={onDelete}
                onReorder={onReorder}
              />
            ))}
          </SortableContext>
        </DndContext>
      )}

      <div className="milestone-add">
        <input
          ref={inputRef}
          type="text"
          className="milestone-add-input"
          value={newMilestoneText}
          onChange={e => onNewMilestoneTextChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Add milestone…"
        />
      </div>
    </div>
  )
}

interface ProgressChipProps {
  completed: number
  total: number
}

export const ProgressChip: FC<ProgressChipProps> = ({ completed, total }) => {
  const isComplete = completed === total && total > 0
  const isEmpty = completed === 0

  let className = 'progress-chip'
  if (isComplete) className += ' complete'
  if (isEmpty) className += ' empty'

  return <span className={className}>{completed}/{total}</span>
}
