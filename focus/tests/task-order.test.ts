import assert from 'node:assert/strict'
import { test } from 'node:test'
import { manualOrder, tasksForMove } from '../src/todo/taskOrder.ts'
import type { Task } from '../src/todo/types.ts'

function task(id: string, order: number, columnId: Task['columnId'] = 'todo'): Task {
  return {
    id, order, columnId, title: id, priority: 'medium', description: null, tags: [], dueDate: null,
    createdAt: new Date(0), recurrence: null, milestones: [], blockedBy: null, taskType: 'task',
    url: null, completedAt: null,
  }
}

const move = (tasks: Task[], targetIndex: number) =>
  tasksForMove(tasks, { taskId: 'move', targetColumnId: 'todo', targetIndex })

test('manual moves use visible order and keep a distinct position between adjacent tasks', () => {
  const tasks = [task('end', 2), task('move', 3), task('start', 1)]
  const changes = move(tasks, 1)
  assert.equal(changes.length, 1)
  assert.equal(changes[0].order, 1.5)
  assert.equal(tasks[1].order, 3)
  assert.equal(move(tasks, 0)[0].order, 0)
  assert.equal(move(tasks, 2)[0].order, 3)
})

test('drops into another section handle empty lists and older tasks with tied positions', () => {
  const incoming = task('move', 2, 'inbox')
  const [first] = move([incoming], 0)
  assert.equal(first.columnId, 'todo')
  assert.equal(first.order, 0)

  const tasks = [incoming, task('a', 1), task('b', 1), task('c', 1), task('d', 2)]
  const updates = move(tasks, 1)
  const result = tasks.map(t => updates.find(u => u.id === t.id) ?? t).sort(manualOrder)
  assert.deepEqual(result.map(t => t.id), ['a', 'move', 'b', 'c', 'd'])
  assert.equal(new Set(result.map(t => t.order)).size, tasks.length)
  assert.equal(result.at(-1)?.order, 2)
})
