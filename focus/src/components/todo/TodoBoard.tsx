// ============================================
// TODO BOARD COMPONENT - Two-zone layout
// ============================================

import { FC, useState, useMemo, useEffect } from 'react'
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  pointerWithin,
  useDroppable,
  CollisionDetection,
} from '@dnd-kit/core'
import {
  sortableKeyboardCoordinates,
  SortableContext,
  verticalListSortingStrategy,
  rectSortingStrategy,
  type SortingStrategy,
} from '@dnd-kit/sortable'
import type { Task, ColumnId, TagConfig, TagId } from '@/todo/types'
import { COLUMNS_BY_ID } from '@/todo/types'
import { applyTaskMove, manualOrder } from '@/todo/taskOrder'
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
    return sorted.sort(manualOrder)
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

interface TodoBoardProps {
  tasks: Task[]
  activeFilter: TagId | null
  availableTags: TagConfig[]
  onAddTask: (columnId: ColumnId) => void
  onBlockTask: (task: Task) => void
}

// Keep the hit areas fixed while cards slide into their preview positions.
const collisionStrategy: CollisionDetection = args => {
  const { active, droppableRects, droppableContainers, pointerCoordinates: pointer } = args
  if (!pointer) {
    const occupied = new Set(droppableContainers.filter(c => c.data.current?.sortable).map(c => c.data.current?.columnId))
    return closestCorners({ ...args, droppableContainers: droppableContainers.filter(c => !occupied.has(c.id)) })
  }

  const hits = pointerWithin(args)
  const zone = hits.find(hit => hit.data?.droppableContainer.data.current?.type === 'column')
  if (!zone) return []

  // Pick the nearest card even in the gap between two rows.
  let nearest
  let distance = Infinity
  for (const candidate of droppableContainers) {
    const data = candidate.data.current
    if (!data?.sortable || data.columnId !== zone.id) continue
    const rect = droppableRects.get(candidate.id)
    if (!rect) continue
    const dx = Math.max(rect.left - pointer.x, 0, pointer.x - rect.right)
    const dy = Math.max(rect.top - pointer.y, 0, pointer.y - rect.bottom)
    const d = dx * dx + dy * dy
    if (d < distance) {
      nearest = { id: candidate.id, rect, sortable: data.sortable }
      distance = d
    }
  }

  if (!nearest) return [zone]
  if (active.data.current?.columnId === zone.id) return [{ id: nearest.id }]

  // Between sections the target is an insertion gap, including after the last card.
  const { rect, sortable: { items, index } } = nearest
  const grid = droppableRects.get(zone.id)!.width > rect.width * 1.5
  const after = grid ? pointer.x > rect.left + rect.width / 2 : pointer.y > rect.top + rect.height / 2
  return [{ id: after ? items[index + 1] ?? zone.id : nearest.id }]
}

const gridStrategy: SortingStrategy = args => {
  const [first, second] = args.rects
  return second && first.left === second.left ? verticalListSortingStrategy(args) : rectSortingStrategy(args)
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
// COMPACT SECTION (To Do, Blocked, Inbox)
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
        <SortableContext items={taskIds} strategy={columnId === 'todo' ? gridStrategy : verticalListSortingStrategy}>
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
  tasks: savedTasks,
  activeFilter,
  availableTags,
  onAddTask,
  onBlockTask,
}) => {
  const { mutate: moveTask, isPending, variables: updates, context } = useMoveTask()
  // The overlay measures its landing position before the query cache notifies React.
  const tasks = isPending && updates && (!context || context.previousTasks === savedTasks)
    ? applyTaskMove(savedTasks, updates)
    : savedTasks
  const [drag, setDrag] = useState<{ task: Task; expanded: boolean } | null>(null)
  const [sortModes, setSortModes] = useState<SortState>(getStoredSorts)

  useEffect(() => {
    window.localStorage.setItem(SORT_STORAGE_KEY, JSON.stringify(sortModes))
  }, [sortModes])

  const sensors = useSensors(
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    })
  )

  const handleDragStart = ({ active }: DragStartEvent) => {
    const task = tasks.find(t => t.id === active.id)
    if (task) setDrag({ task, expanded: active.data.current?.expanded })
  }

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setDrag(null)
    if (!over || active.id === over.id) return
    const targetColumnId: ColumnId = over.data.current?.columnId
    if (!targetColumnId) return
    const targetIndex = over.data.current?.sortable?.index
      ?? tasks.filter(t => t.columnId === targetColumnId && t.id !== active.id).length
    if (targetColumnId === active.data.current?.columnId && targetIndex === active.data.current.sortable.index) return
    moveTask({ taskId: String(active.id), targetColumnId, targetIndex })
  }

  const handleSortChange = (columnId: ColumnId, value: SortMode) => {
    setSortModes(prev => ({ ...prev, [columnId]: value }))
  }

  const getTasksByColumn = (id: ColumnId) => tasks.filter(task => task.columnId === id)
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
      onDragEnd={handleDragEnd}
      onDragCancel={() => setDrag(null)}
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
                <SortableContext items={doingIds} strategy={gridStrategy}>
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
            title={COLUMNS_BY_ID.todo.title}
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

      <DragOverlay dropAnimation={window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? null : { duration: 160, easing: 'cubic-bezier(0.2, 0, 0, 1)' }}>
        {drag && (
          <div className="drag-overlay-card" aria-hidden>
            <TaskCard
              task={drag.task}
              activeFilter={activeFilter}
              availableTags={availableTags}
              allTasks={tasks}
              variant={drag.task.columnId === 'doing' ? 'active' : 'compact'}
              initiallyExpanded={drag.expanded}
              onBlockTask={onBlockTask}
            />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}
