// ============================================
// TODO BOARD COMPONENT - Two-zone layout
// ============================================

import { FC, useCallback, useState, useMemo, useEffect, useRef } from 'react'
import {
  DndContext,
  DragEndEvent,
  DragOverEvent,
  DragOverlay,
  DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  closestCenter,
  pointerWithin,
  rectIntersection,
  CollisionDetection,
  getFirstCollision,
} from '@dnd-kit/core'
import { sortableKeyboardCoordinates, SortableContext, verticalListSortingStrategy, rectSortingStrategy } from '@dnd-kit/sortable'
import { useDroppable } from '@dnd-kit/core'
import type { Task, ColumnId, TagConfig, TagId } from '@/todo/types'
import { COLUMNS } from '@/todo/types'
import { useMoveTask } from '@/hooks/useTasks'
import { TaskCard } from './TaskCard'

type SortMode = 'manual' | 'priority' | 'dueDate' | 'newest' | 'oldest'
type SortState = Record<ColumnId, SortMode>

const SORT_STORAGE_KEY = 'todo.sortModes'

const DEFAULT_SORTS: SortState = {
  inbox: 'manual',
  todo: 'manual',
  doing: 'manual',
  blocked: 'manual',
  done: 'newest',
}

const SORT_OPTIONS: Array<{ id: SortMode; label: string }> = [
  { id: 'manual', label: 'Manual' },
  { id: 'priority', label: 'Priority' },
  { id: 'dueDate', label: 'Due Date' },
  { id: 'newest', label: 'Newest' },
  { id: 'oldest', label: 'Oldest' },
]

const PRIORITY_ORDER: Record<Task['priority'], number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
}

const getStoredSorts = (): SortState => {
  if (typeof window === 'undefined') return DEFAULT_SORTS

  try {
    const raw = window.localStorage.getItem(SORT_STORAGE_KEY)
    if (!raw) return DEFAULT_SORTS
    return { ...DEFAULT_SORTS, ...JSON.parse(raw) }
  } catch {
    return DEFAULT_SORTS
  }
}

const sortTasks = (tasks: Task[], mode: SortMode): Task[] => {
  const sorted = [...tasks]

  if (mode === 'manual') {
    return sorted.sort((a, b) => a.order - b.order || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  }

  if (mode === 'priority') {
    return sorted.sort((a, b) =>
      PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] ||
      a.order - b.order ||
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )
  }

  if (mode === 'dueDate') {
    return sorted.sort((a, b) => {
      const left = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER
      const right = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER
      return left - right || PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || a.order - b.order
    })
  }

  if (mode === 'oldest') {
    return sorted.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
  }

  return sorted.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
}

const SortSelect: FC<{
  columnId: ColumnId
  title: string
  value: SortMode
  onChange: (columnId: ColumnId, value: SortMode) => void
}> = ({ columnId, title, value, onChange }) => (
  <label className="section-sort" title={`Sort ${title}`}>
    {value !== 'manual' && <span aria-hidden>{SORT_OPTIONS.find(option => option.id === value)?.label}</span>}
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
      <path d="M1 3h14v1.5H1zm0 4.25h10v1.5H1zm0 4.25h6V13H1z" />
    </svg>
    <select
      className="section-sort-select"
      aria-label={`Sort ${title}`}
      value={value}
      onChange={e => onChange(columnId, e.target.value as SortMode)}
      onClick={e => e.stopPropagation()}
    >
      {SORT_OPTIONS.map(option => (
        <option key={option.id} value={option.id}>
          {option.label}
        </option>
      ))}
    </select>
  </label>
)

interface PendingMove {
  taskId: string
  targetColumnId: ColumnId
  targetIndex: number
}

interface TodoBoardProps {
  tasks: Task[]
  activeFilter: TagId | null
  availableTags: TagConfig[]
  onAddTask: (columnId: ColumnId) => void
  onBlockTask: (task: Task) => void
}

// Layered collision: try pointer-within first (precise for lists),
// then closest-center (stable for grids), then rect-intersection (for empty zones)
const collisionStrategy: CollisionDetection = (args) => {
  const pointer = pointerWithin(args)
  if (getFirstCollision(pointer)) return pointer
  const center = closestCenter(args)
  if (getFirstCollision(center)) return center
  return rectIntersection(args)
}

// ============================================
// DROPPABLE ZONE
// ============================================

const DroppableZone: FC<{ id: string; children: React.ReactNode; className?: string }> = ({
  id, children, className = '',
}) => {
  const { setNodeRef, isOver } = useDroppable({ id, data: { type: 'column', columnId: id } })
  return (
    <div ref={setNodeRef} className={`${className} ${isOver ? 'drag-over' : ''}`}>
      {children}
    </div>
  )
}

// ============================================
// COMPACT SECTION (Up Next, Blocked, Inbox)
// ============================================

interface CompactSectionProps {
  columnId: ColumnId
  title: string
  tasks: Task[]
  allTasks: Task[]
  activeFilter: TagId | null
  availableTags: TagConfig[]
  sortMode: SortMode
  onSortChange: (columnId: ColumnId, value: SortMode) => void
  onBlockTask: (task: Task) => void
  onAddTask?: () => void
}

const CompactSection: FC<CompactSectionProps> = ({
  columnId, title, tasks, allTasks, activeFilter, availableTags, sortMode, onSortChange, onBlockTask, onAddTask,
}) => {
  const sortedTasks = useMemo(() => sortTasks(tasks, sortMode), [tasks, sortMode])
  const taskIds = sortedTasks.map(t => t.id)
  const isManual = sortMode === 'manual'
  const addTask = onAddTask && (
    <button className="add-task-inline" onClick={onAddTask} aria-label={`Add task to ${title}`}>
      Add task
    </button>
  )

  return (
    <div className={`sidebar-section section-${columnId}`}>
      <div className="sidebar-section-header">
        <div className="sidebar-section-heading">
          <h3 className="sidebar-section-title">{title}</h3>
          <span className="sidebar-section-count">{tasks.length}</span>
        </div>
        {tasks.length > 0 && addTask}
        <SortSelect columnId={columnId} title={title} value={sortMode} onChange={onSortChange} />
      </div>
      <DroppableZone id={columnId} className="sidebar-section-tasks">
        <SortableContext items={taskIds} strategy={columnId === 'todo' ? rectSortingStrategy : verticalListSortingStrategy}>
          {sortedTasks.map(task => (
            <TaskCard
              key={task.id}
              task={task}
              activeFilter={activeFilter}
              availableTags={availableTags}
              allTasks={allTasks}
              onBlockTask={onBlockTask}
              variant="compact"
              isDraggable={isManual}
            />
          ))}
        </SortableContext>
        {tasks.length === 0 && addTask}
      </DroppableZone>
    </div>
  )
}

// ============================================
// MAIN BOARD
// ============================================

export const TodoBoard: FC<TodoBoardProps> = ({
  tasks,
  activeFilter,
  availableTags,
  onAddTask,
  onBlockTask,
}) => {
  const { mutate: moveTask } = useMoveTask()
  const [activeTask, setActiveTask] = useState<Task | null>(null)
  const [pendingMove, setPendingMove] = useState<PendingMove | null>(null)
  const [sortModes, setSortModes] = useState<SortState>(getStoredSorts)
  const isDropping = useRef(false)

  useEffect(() => {
    window.localStorage.setItem(SORT_STORAGE_KEY, JSON.stringify(sortModes))
  }, [sortModes])

  // Clear pending move once the optimistic update has been applied
  useEffect(() => {
    if (isDropping.current && pendingMove) {
      const task = tasks.find(t => t.id === pendingMove.taskId)
      if (task && task.columnId === pendingMove.targetColumnId) {
        setPendingMove(null)
        isDropping.current = false
      }
    }
  }, [tasks, pendingMove])

  const sensors = useSensors(
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    })
  )

  // Apply pending move for visual preview during drag
  const displayTasks = useMemo(() => {
    if (!pendingMove) return tasks

    const task = tasks.find(t => t.id === pendingMove.taskId)
    if (!task) return tasks

    const withoutTask = tasks.filter(t => t.id !== pendingMove.taskId)
    const targetColumnTasks = withoutTask.filter(t => t.columnId === pendingMove.targetColumnId)
    const otherTasks = withoutTask.filter(t => t.columnId !== pendingMove.targetColumnId)
    // Manual sorting uses order, so splicing alone would hide the drag preview.
    const before = targetColumnTasks[pendingMove.targetIndex - 1]
    const after = targetColumnTasks[pendingMove.targetIndex]
    const order = before && after ? (before.order + after.order) / 2
      : before ? before.order + 1 : after ? after.order - 1 : 0
    const updatedTask = { ...task, columnId: pendingMove.targetColumnId, order }
    targetColumnTasks.splice(pendingMove.targetIndex, 0, updatedTask)

    return [...otherTasks, ...targetColumnTasks]
  }, [tasks, pendingMove])

  const getTasksByColumn = useCallback(
    (columnId: ColumnId) => displayTasks.filter(task => task.columnId === columnId),
    [displayTasks]
  )

  const handleDragStart = (event: DragStartEvent) => {
    const task = tasks.find(t => t.id === event.active.id)
    if (task) setActiveTask(task)
  }

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event
    if (!over) return

    const activeId = active.id as string
    const overId = over.id as string
    if (activeId === overId) return

    const draggedTask = tasks.find(t => t.id === activeId)
    if (!draggedTask) return

    let nextMove: PendingMove | null = null

    // Hovering over a column droppable (empty area)
    const overColumn = COLUMNS.find(c => c.id === overId)
    if (overColumn) {
      const count = displayTasks.filter(
        t => t.columnId === overColumn.id && t.id !== activeId
      ).length
      nextMove = { taskId: activeId, targetColumnId: overColumn.id, targetIndex: count }
    } else {
      // Hovering over another task card
      const overTask = displayTasks.find(t => t.id === overId)
      if (overTask && draggedTask.id !== overTask.id) {
        const columnTasks = displayTasks.filter(
          t => t.columnId === overTask.columnId && (event.activatorEvent instanceof KeyboardEvent || t.id !== activeId)
        )
        const overIndex = columnTasks.findIndex(t => t.id === overId)
        nextMove = {
          taskId: activeId,
          targetColumnId: overTask.columnId,
          targetIndex: overIndex >= 0 ? overIndex : columnTasks.length,
        }
      }
    }

    // Only update state if the move actually changed
    if (nextMove) {
      setPendingMove(prev => {
        if (
          prev &&
          prev.taskId === nextMove.taskId &&
          prev.targetColumnId === nextMove.targetColumnId &&
          prev.targetIndex === nextMove.targetIndex
        ) {
          return prev // no change — skip re-render
        }
        return nextMove
      })
    }
  }

  const handleDragEnd = (_event: DragEndEvent) => {
    setActiveTask(null)

    if (pendingMove) {
      isDropping.current = true
      moveTask(pendingMove)
    }
  }

  const handleDragCancel = () => {
    setActiveTask(null)
    setPendingMove(null)
  }

  const handleSortChange = (columnId: ColumnId, value: SortMode) => {
    setSortModes(prev => ({ ...prev, [columnId]: value }))
  }

  // Get tasks for each zone
  const doingTasks = getTasksByColumn('doing')
  const blockedTasks = getTasksByColumn('blocked')
  const todoTasks = getTasksByColumn('todo')
  const inboxTasks = getTasksByColumn('inbox')
  const sortedDoingTasks = useMemo(() => sortTasks(doingTasks, sortModes.doing), [doingTasks, sortModes.doing])
  const doingIds = sortedDoingTasks.map(t => t.id)
  const canDragDoing = sortModes.doing === 'manual'

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionStrategy}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div className="todo-board-v2">
        {/* ===== MAIN ZONE: Active work ===== */}
        <div className="main-zone">
          {/* Doing section */}
          {doingTasks.length > 0 && (
            <div className="active-section section-doing">
              <div className="active-section-header">
                <div className="active-section-heading">
                  <h2 className="active-section-title">In Progress</h2>
                  <span className="active-section-count">{doingTasks.length}</span>
                </div>
                <SortSelect columnId="doing" title="In Progress" value={sortModes.doing} onChange={handleSortChange} />
              </div>
              <DroppableZone id="doing" className="active-section-tasks doing-grid">
                <SortableContext items={doingIds} strategy={rectSortingStrategy}>
                  {sortedDoingTasks.map(task => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      activeFilter={activeFilter}
                      availableTags={availableTags}
                      allTasks={tasks}
                      onBlockTask={onBlockTask}
                      variant="active"
                      isDraggable={canDragDoing}
                    />
                  ))}
                </SortableContext>
              </DroppableZone>
            </div>
          )}

          {/* Empty state for main zone */}
          {doingTasks.length === 0 && (
            <DroppableZone id="doing" className="main-zone-empty">
              <div className="empty-state">
                <span className="empty-state-icon">&#9673;</span>
                <p>No tasks in progress</p>
                <p className="empty-state-hint">Drag a task here or change its status to start working</p>
              </div>
            </DroppableZone>
          )}
          <CompactSection
            columnId="todo"
            title="Up Next"
            tasks={todoTasks}
            allTasks={tasks}
            activeFilter={activeFilter}
            availableTags={availableTags}
            sortMode={sortModes.todo}
            onSortChange={handleSortChange}
            onBlockTask={onBlockTask}
            onAddTask={() => onAddTask('todo')}
          />
        </div>

        <div className="sidebar-zone">
          {blockedTasks.length > 0 && (
            <CompactSection
              columnId="blocked"
              title="Blocked"
              tasks={blockedTasks}
              allTasks={tasks}
              activeFilter={activeFilter}
              availableTags={availableTags}
              sortMode={sortModes.blocked}
              onSortChange={handleSortChange}
              onBlockTask={onBlockTask}
            />
          )}
          <CompactSection
            columnId="inbox"
            title="Inbox"
            tasks={inboxTasks}
            allTasks={tasks}
            activeFilter={activeFilter}
            availableTags={availableTags}
            sortMode={sortModes.inbox}
            onSortChange={handleSortChange}
            onBlockTask={onBlockTask}
            onAddTask={() => onAddTask('inbox')}
          />
        </div>
      </div>

      <DragOverlay dropAnimation={null}>
        {activeTask && (
          <div className="drag-overlay-card">
            <TaskCard
              task={activeTask}
              activeFilter={activeFilter}
              availableTags={availableTags}
              allTasks={tasks}
              variant="compact"
              isDraggable={false}
            />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}
