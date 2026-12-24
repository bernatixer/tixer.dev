import type { MoveTaskRequest } from '@/api/tasks'
import type { Task } from './types'

export const manualOrder = (a: Task, b: Task) =>
  a.order - b.order || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()

export function applyTaskMove(tasks: Task[], updates: Task[]) {
  const changed = new Map(updates.map(t => [t.id, t]))
  return tasks.map(t => changed.get(t.id) ?? t)
}

// The first update is the dragged task. Only repair neighbouring ranks if there's no gap.
export function tasksForMove(tasks: Task[], { taskId, targetColumnId, targetIndex }: MoveTaskRequest): Task[] {
  const task = tasks.find(t => t.id === taskId)
  if (!task) return []

  const column = tasks.filter(t => t.columnId === targetColumnId && t.id !== taskId).sort(manualOrder)
  const index = Math.min(targetIndex, column.length)
  const before = column[index - 1]
  const after = column[index]
  const order = before && after ? (before.order + after.order) / 2
    : before ? before.order + 1 : after ? after.order - 1 : 0
  const moved = {
    ...task,
    columnId: targetColumnId,
    completedAt: targetColumnId === 'done' ? task.completedAt ?? new Date() : null,
    order,
  }
  if (!before || !after || (before.order < order && order < after.order)) return [moved]

  // Older clients sometimes saved the same order for several adjacent tasks.
  let end = index + 1
  while (end < column.length && column[end].order === after.order) end++
  const group = [moved, ...column.slice(index, end)]
  const upper = column[end]?.order ?? before.order + group.length + 1
  const step = (upper - before.order) / (group.length + 1)
  return group.map((t, i) => ({ ...t, order: before.order + (i + 1) * step }))
}
