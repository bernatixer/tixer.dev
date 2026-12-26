// ============================================
// TASK CARD COMPONENT
// ============================================

import { memo, FC, useState, MouseEvent, useRef, useEffect, KeyboardEvent } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import type { Task, TagConfig, TagId, ColumnId, Priority } from '@/todo/types'
import { TASK_TYPES_BY_ID } from '@/todo/types'
import { useTaskAge, formatAge } from '@/hooks/useAppState'
import { useToggleMilestone, useUnblockTask, useUpdateTask, useAddMilestone, useDeleteMilestone, useMoveTask, useDeleteTask } from '@/hooks/useTasks'
import { DueDateBadge } from './DueDateBadge'
import { MilestonesSection, ProgressChip } from './Milestones'
import { TaskText } from './TaskText'
import { StatusCircle } from './StatusCircle'
import { PriorityPill } from './PriorityPill'
import { TagEditor } from './TagEditor'

// ============================================
// EXPAND TOGGLE
// ============================================

interface ExpandToggleProps {
  expanded: boolean
  onToggle: (e: MouseEvent) => void
}

const ExpandToggle: FC<ExpandToggleProps> = ({ expanded, onToggle }) => (
  <button
    type="button"
    className={`task-expand-toggle ${expanded ? 'expanded' : ''}`}
    onClick={onToggle}
    title={expanded ? 'Hide details' : 'Show details'}
    aria-label={expanded ? 'Hide details' : 'Show details'}
  >
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="6 9 12 15 18 9" />
    </svg>
  </button>
)

// ============================================
// RECURRING BADGE
// ============================================

interface RecurringBadgeProps {
  recurrence: string
}

const RecurringBadge: FC<RecurringBadgeProps> = ({ recurrence }) => {
  const label = recurrence.charAt(0).toUpperCase() + recurrence.slice(1)
  return <span className="recurring-badge">{label}</span>
}

// ============================================
// TASK TYPE ICON
// ============================================

interface TaskTypeIconProps {
  task: Task
}

const TaskTypeIcon: FC<TaskTypeIconProps> = ({ task }) => {
  if (!task.taskType || task.taskType === 'task') return null

  const typeConfig = TASK_TYPES_BY_ID[task.taskType]
  if (!typeConfig) return null

  const handleClick = (e: MouseEvent) => {
    e.stopPropagation()
    if (task.url) {
      window.open(task.url, '_blank', 'noopener,noreferrer')
    }
  }

  return (
    <span
      className={`task-type-icon ${task.url ? 'has-url' : ''}`}
      onClick={task.url ? handleClick : undefined}
      title={task.url ? `Open ${typeConfig.name}` : typeConfig.name}
    >
      {typeConfig.icon}
    </span>
  )
}

// ============================================
// BLOCKED STRIP (sits on top of the card)
// ============================================

interface BlockedStripProps {
  task: Task
  allTasks?: Task[]
  onUnblock?: () => void
}

const BlockedStrip: FC<BlockedStripProps> = ({ task, allTasks, onUnblock }) => {
  if (!task.blockedBy) return null

  const byTask = task.blockedBy.type === 'task'
  const blockerTask = byTask
    ? allTasks?.find(t => task.blockedBy?.type === 'task' && task.blockedBy.taskId === t.id)
    : undefined
  const label = byTask
    ? blockerTask?.title ?? 'Waiting for task'
    : task.blockedBy.type === 'text' ? task.blockedBy.reason : ''

  return (
    <div className={`blocked-strip ${byTask ? 'by-task' : 'by-reason'}`} title={label}>
      <svg className="blocked-strip-icon" width="11" height="11" viewBox="0 0 24 24" aria-hidden="true">
        {byTask ? (
          <path
            d="M10 13a5 5 0 0 0 7.07 0l3-3A5 5 0 0 0 13 3l-1.7 1.7M14 11a5 5 0 0 0-7.07 0l-3 3A5 5 0 0 0 11 21l1.7-1.7"
            fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
          />
        ) : (
          <path d="M4 3h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H9l-5 4V4a1 1 0 0 1 1-1z" fill="currentColor" />
        )}
      </svg>
      <span className="blocked-strip-text">{label}</span>
      {onUnblock && (
        <button
          className="unblock-btn"
          onClick={(e) => { e.stopPropagation(); onUnblock(); }}
          title="Unblock and move to To Do"
        >
          Unblock
        </button>
      )}
    </div>
  )
}

// ============================================
// TASK CARD
// ============================================

interface TaskCardProps {
  task: Task
  activeFilter: TagId | null
  availableTags: TagConfig[]
  allTasks?: Task[]
  onBlockTask?: (task: Task) => void
  variant?: 'active' | 'compact'
  isDraggable?: boolean
  initiallyExpanded?: boolean
}

export const TaskCard: FC<TaskCardProps> = memo(({
  task,
  activeFilter,
  availableTags,
  allTasks,
  onBlockTask,
  variant = 'compact',
  isDraggable = true,
  initiallyExpanded = false,
}) => {
  const [expanded, setExpanded] = useState(initiallyExpanded)
  const [isEditingTitle, setIsEditingTitle] = useState(false)
  const [titleValue, setTitleValue] = useState(task.title)
  const [isEditingDescription, setIsEditingDescription] = useState(false)
  const [descriptionValue, setDescriptionValue] = useState(task.description || '')
  const [newMilestoneText, setNewMilestoneText] = useState('')
  const titleInputRef = useRef<HTMLInputElement>(null)
  const descriptionRef = useRef<HTMLTextAreaElement>(null)
  const milestoneInputRef = useRef<HTMLInputElement>(null)

  const { mutate: toggleMilestone } = useToggleMilestone()
  const { mutate: unblockTask } = useUnblockTask()
  const { mutate: updateTask } = useUpdateTask()
  const { mutate: addMilestone } = useAddMilestone()
  const { mutate: deleteMilestone } = useDeleteMilestone()
  const { mutate: moveTask } = useMoveTask()
  const { mutate: deleteTask } = useDeleteTask()
  const { ageState, daysSinceCreation } = useTaskAge(task)

  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    isDragging,
    isOver,
    active,
    transform,
    transition,
  } = useSortable({
    id: task.id,
    data: { columnId: task.columnId, expanded },
    disabled: { draggable: !isDraggable, droppable: !isDraggable },
    transition: { duration: 165, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
  })

  const hasMilestones = task.milestones.length > 0
  const completedMilestones = task.milestones.filter(st => st.completed).length
  const isFilteredOut = activeFilter !== null && !task.tags.includes(activeFilter)
  const isActive = variant === 'active'
  const showDetails = isActive || expanded
  const showMeta = expanded || task.tags.length > 0 || !!task.dueDate || (isActive && !!task.recurrence)

  // Sync values when task changes
  useEffect(() => {
    setTitleValue(task.title)
  }, [task.title])

  useEffect(() => {
    setDescriptionValue(task.description || '')
  }, [task.description])

  // Focus inputs when editing starts
  useEffect(() => {
    if (isEditingTitle && titleInputRef.current) {
      titleInputRef.current.focus()
      titleInputRef.current.select()
    }
  }, [isEditingTitle])

  useEffect(() => {
    if (isEditingDescription && descriptionRef.current) {
      descriptionRef.current.focus()
      descriptionRef.current.select()
    }
  }, [isEditingDescription])

  const handleCardClick = () => {
    if (!isEditingTitle) {
      setExpanded(prev => !prev)
    }
  }

  const handleExpandToggle = (e: MouseEvent) => {
    e.stopPropagation()
    setExpanded(prev => !prev)
  }

  const handleStatusChange = (newColumnId: ColumnId) => {
    moveTask({ taskId: task.id, targetColumnId: newColumnId, targetIndex: 0 })
  }

  const handlePriorityChange = (newPriority: Priority) => {
    updateTask({ ...task, priority: newPriority })
  }

  const handleTagsChange = (newTags: TagId[]) => {
    updateTask({ ...task, tags: newTags })
  }

  const handleDueDateChange = (newDate: Date | null) => {
    updateTask({ ...task, dueDate: newDate })
  }

  // --- Title editing ---
  const handleEditTitle = (e: MouseEvent) => {
    e.stopPropagation()
    setIsEditingTitle(true)
  }

  const handleTitleBlur = () => {
    setIsEditingTitle(false)
    const newTitle = titleValue.trim()
    if (newTitle && newTitle !== task.title) {
      updateTask({ ...task, title: newTitle })
    } else {
      setTitleValue(task.title)
    }
  }

  const handleTitleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setTitleValue(task.title)
      setIsEditingTitle(false)
    } else if (e.key === 'Enter') {
      titleInputRef.current?.blur()
    }
  }

  // --- Description editing ---
  const handleDescriptionClick = (e: MouseEvent) => {
    e.stopPropagation()
    setIsEditingDescription(true)
  }

  const handleDescriptionBlur = () => {
    setIsEditingDescription(false)
    const newDescription = descriptionValue.trim() || null
    if (newDescription !== task.description) {
      updateTask({ ...task, description: newDescription })
    }
  }

  const handleDescriptionKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Escape') {
      setDescriptionValue(task.description || '')
      setIsEditingDescription(false)
    } else if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      descriptionRef.current?.blur()
    }
  }

  // --- Subtasks ---
  const handleMilestoneToggle = (milestoneId: string) => {
    toggleMilestone({ task, milestoneId })
  }

  const handleMilestoneDelete = (milestoneId: string) => {
    deleteMilestone({ task, milestoneId })
  }

  const handleMilestoneReorder = (from: number, to: number) => {
    const milestones = [...task.milestones]
    const [moved] = milestones.splice(from, 1)
    milestones.splice(to, 0, moved)
    updateTask({ ...task, milestones })
  }

  const handleBlockClick = (e: MouseEvent) => {
    e.stopPropagation()
    if (onBlockTask && task.columnId !== 'blocked' && task.columnId !== 'done') {
      onBlockTask(task)
    }
  }

  const handleAddMilestone = () => {
    if (newMilestoneText.trim()) {
      addMilestone({ task, text: newMilestoneText.trim() })
      setNewMilestoneText('')
      milestoneInputRef.current?.focus()
    }
  }

  const handleDeleteTask = (e: MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    if (!window.confirm(`Delete "${task.title}"?`)) return
    deleteTask(task.id)
  }

  const renderExpandedContent = () => (
    <div className="task-expanded-content" onClick={e => e.stopPropagation()}>
      <div className="task-description-section">
        {isEditingDescription ? (
          <textarea
            ref={descriptionRef}
            aria-label="Task description"
            className="task-description-input"
            value={descriptionValue}
            onChange={e => setDescriptionValue(e.target.value)}
            onBlur={handleDescriptionBlur}
            onKeyDown={handleDescriptionKeyDown}
            placeholder="Add a description..."
          />
        ) : (
          <div className={`task-description ${!task.description ? 'empty' : ''}`}>
            <button type="button" className="task-description-edit" onClick={handleDescriptionClick}
              aria-label={task.description ? 'Edit description' : 'Add a description'}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M3 17.25V21h3.75L18 9.75 14.25 6 3 17.25ZM20.7 7.05a1 1 0 0 0 0-1.42l-2.33-2.33a1 1 0 0 0-1.42 0l-1.7 1.7L19 8.75Z" />
              </svg>
            </button>
            {task.description ? <TaskText text={task.description} /> : 'Add a description...'}
          </div>
        )}
      </div>

      <div className="task-expanded-actions">
        {onBlockTask && task.columnId !== 'blocked' && task.columnId !== 'done' && (
          <button className="task-action-btn visible" onClick={handleBlockClick} title="Block this task">
            Block
          </button>
        )}
        <button className="task-action-btn visible danger" onClick={handleDeleteTask} title="Delete this task">
          Delete
        </button>
      </div>
    </div>
  )

  const dragHandle = isDraggable && (
    <span
      ref={setActivatorNodeRef}
      className="drag-handle"
      {...attributes}
      onKeyDown={event => listeners?.onKeyDown(event)}
      aria-label={`Reorder ${task.title}`}
      title="Drag to reorder or press Space and use the arrow keys"
      onClick={e => e.stopPropagation()}
    >
      <svg width="12" height="14" viewBox="0 0 12 14" fill="currentColor" aria-hidden="true">
        <circle cx="4" cy="3" r="1" /><circle cx="8" cy="3" r="1" />
        <circle cx="4" cy="7" r="1" /><circle cx="8" cy="7" r="1" />
        <circle cx="4" cy="11" r="1" /><circle cx="8" cy="11" r="1" />
      </svg>
    </span>
  )

  const titleRow = (
    <div className="task-title-row">
      <StatusCircle columnId={task.columnId} onChange={handleStatusChange} size={showDetails ? 18 : 14} />
      <TaskTypeIcon task={task} />
      {isEditingTitle ? (
        <input
          ref={titleInputRef}
          aria-label="Task title"
          className="task-title-input"
          value={titleValue}
          onChange={e => setTitleValue(e.target.value)}
          onBlur={handleTitleBlur}
          onKeyDown={handleTitleKeyDown}
          onPointerDown={e => e.stopPropagation()}
          onClick={e => e.stopPropagation()}
        />
      ) : expanded ? (
        <button type="button" className="task-title" aria-label={`Rename ${task.title}`} onClick={handleEditTitle}>
          {task.title}
        </button>
      ) : (
        <span className="task-title">{task.title}</span>
      )}
      {dragHandle}
      <PriorityPill priority={task.priority} onChange={handlePriorityChange} />
      {hasMilestones && <ProgressChip completed={completedMilestones} total={task.milestones.length} />}
      {daysSinceCreation > 3 && (
        <span className="age-badge" title={`${daysSinceCreation} days old`}>{formatAge(daysSinceCreation)}</span>
      )}
      <ExpandToggle expanded={expanded} onToggle={handleExpandToggle} />
    </div>
  )

  // Build class names
  const classNames = [
    'task-card',
    `priority-${task.priority}`,
    showDetails ? 'variant-active' : 'variant-compact',
    expanded ? 'expanded' : '',
    isDragging ? 'dragging' : '',
    isOver && active?.data.current?.columnId !== task.columnId ? 'drop-before' : '',
    isFilteredOut ? 'filtered-out' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const showBlockedStrip = task.columnId === 'blocked' && task.blockedBy

  return (
    <div
      ref={setNodeRef}
      className={classNames}
      data-task-id={task.id}
      data-age={ageState}
      data-tags={task.tags.join(',')}
      style={{
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        transition,
      }}
      onClick={handleCardClick}
      onPointerDown={event => {
        const target = event.target as Element
        if (event.pointerType === 'touch' && !target.closest('.drag-handle')) return
        if (target.closest('button, input, textarea, select, a, .active-milestones')) return
        listeners?.onPointerDown(event)
      }}
    >
      {showBlockedStrip && (
        <BlockedStrip
          task={task}
          allTasks={allTasks}
          onUnblock={() => unblockTask(task.id)}
        />
      )}

      <div className="task-header">{titleRow}</div>

      {showDetails && (
        <MilestonesSection
          milestones={task.milestones}
          showAdd={expanded}
          onToggle={handleMilestoneToggle}
          onDelete={handleMilestoneDelete}
          onReorder={handleMilestoneReorder}
          newMilestoneText={newMilestoneText}
          onNewMilestoneTextChange={setNewMilestoneText}
          onAddMilestone={handleAddMilestone}
          inputRef={milestoneInputRef}
        />
      )}

      {showMeta && (
        <div className="task-footer">
          <div className="task-footer-left">
            <TagEditor tags={task.tags} availableTags={availableTags} onChange={handleTagsChange} />
            {showDetails && task.recurrence && <RecurringBadge recurrence={task.recurrence} />}
            <DueDateBadge dueDate={task.dueDate} onChange={handleDueDateChange} />
          </div>
        </div>
      )}

      {expanded && renderExpandedContent()}
    </div>
  )
})
