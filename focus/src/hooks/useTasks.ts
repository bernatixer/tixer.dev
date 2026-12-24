// ============================================
// TASK HOOKS - TanStack Query
// ============================================

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { tasksApi, MoveTaskRequest } from '@/api/tasks'
import { applyTaskMove, tasksForMove } from '@/todo/taskOrder'
import type { Task, TaskCreate, ColumnId, BlockedBy } from '@/todo/types'

// ============================================
// QUERY KEYS
// ============================================

export const taskKeys = {
  all: ['tasks'] as const,
  lists: () => [...taskKeys.all, 'list'] as const,
  list: () => [...taskKeys.lists()] as const,
  details: () => [...taskKeys.all, 'detail'] as const,
  detail: (id: string) => [...taskKeys.details(), id] as const,
} as const

// ============================================
// QUERIES
// ============================================

export function useTasks(enabled = true) {
  return useQuery({
    queryKey: taskKeys.list(),
    queryFn: () => tasksApi.list(),
    enabled,
  })
}

export function useTask(id: string) {
  return useQuery({
    queryKey: taskKeys.detail(id),
    queryFn: () => tasksApi.getById(id),
    enabled: !!id,
  })
}

export function useTasksByColumn(columnId: ColumnId) {
  const { data: tasks = [], ...rest } = useTasks()
  return {
    ...rest,
    data: tasks.filter(task => task.columnId === columnId),
  }
}

// ============================================
// MUTATIONS
// ============================================

export function useCreateTask() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (data: TaskCreate) => tasksApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: taskKeys.lists() })
    },
  })
}

export function useUpdateTask() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (task: Task) => tasksApi.update(task.id, task),
    onMutate: async (updatedTask) => {
      // Cancel any outgoing refetches
      await queryClient.cancelQueries({ queryKey: taskKeys.lists() })

      // Snapshot previous value
      const previousTasks = queryClient.getQueryData<Task[]>(taskKeys.list())

      // Optimistically update the cache
      if (previousTasks) {
        const updated = previousTasks.map(t => 
          t.id === updatedTask.id ? updatedTask : t
        )
        queryClient.setQueryData(taskKeys.list(), updated)
      }

      return { previousTasks }
    },
    onError: (_err, _task, context) => {
      // Rollback on error
      if (context?.previousTasks) {
        queryClient.setQueryData(taskKeys.list(), context.previousTasks)
      }
    },
    onSettled: (_, __, task) => {
      queryClient.invalidateQueries({ queryKey: taskKeys.lists() })
      queryClient.invalidateQueries({ queryKey: taskKeys.detail(task.id) })
    },
  })
}

export function useDeleteTask() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => tasksApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: taskKeys.lists() })
    },
  })
}

export function useMoveTask() {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationKey: ['tasks', 'move'],
    scope: { id: 'task-moves' },
    mutationFn: async ([moved, ...repairs]: Task[]) => {
      if (!moved) throw new Error('Task not found')
      for (const task of repairs) await tasksApi.update(task.id, task)
      return tasksApi.update(moved.id, moved)
    },
    onMutate: async (updates) => {
      await queryClient.cancelQueries({ queryKey: taskKeys.lists() })
      const previousTasks = queryClient.getQueryData<Task[]>(taskKeys.list())
      if (previousTasks) {
        queryClient.setQueryData(taskKeys.list(), applyTaskMove(previousTasks, updates))
      }
      return { previousTasks }
    },
    onError: (_err, _params, context) => {
      // Rollback on error
      if (context?.previousTasks) {
        queryClient.setQueryData(taskKeys.list(), context.previousTasks)
      }
    },
    onSuccess: async (updatedTask) => {
      // When a task is moved to "done", unblock any tasks that depend on it
      if (updatedTask.columnId === 'done') {
        const tasks = queryClient.getQueryData<Task[]>(taskKeys.list())
        if (tasks) {
          const dependentTasks = tasks.filter(
            t => t.blockedBy?.type === 'task' && t.blockedBy.taskId === updatedTask.id
          )
          
          // Unblock each dependent task (move to todo and clear blockedBy)
          for (const task of dependentTasks) {
            const unblocked: Task = {
              ...task,
              columnId: 'todo',
              blockedBy: null,
            }
            await tasksApi.update(task.id, unblocked)
          }
        }
      }
    },
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: ['tasks', 'move'] }) === 1) {
        queryClient.invalidateQueries({ queryKey: taskKeys.lists() })
      }
    },
  })

  const prepare = (params: MoveTaskRequest) =>
    tasksForMove(queryClient.getQueryData<Task[]>(taskKeys.list()) ?? [], params)
  return {
    ...mutation,
    mutate: (params: MoveTaskRequest) => mutation.mutate(prepare(params)),
    mutateAsync: (params: MoveTaskRequest) => mutation.mutateAsync(prepare(params)),
  }
}

export function useToggleMilestone() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ task, milestoneId }: { task: Task; milestoneId: string }) => {
      // Compute the update using the original task passed in
      const updatedTask: Task = {
        ...task,
        milestones: task.milestones.map(st =>
          st.id === milestoneId ? { ...st, completed: !st.completed } : st
        ),
      }
      return tasksApi.update(task.id, updatedTask)
    },
    onMutate: async ({ task, milestoneId }) => {
      await queryClient.cancelQueries({ queryKey: taskKeys.lists() })

      const previousTasks = queryClient.getQueryData<Task[]>(taskKeys.list())

      // Create the updated task
      const updatedTask: Task = {
        ...task,
        milestones: task.milestones.map(st =>
          st.id === milestoneId ? { ...st, completed: !st.completed } : st
        ),
      }

      // Update cache optimistically
      if (previousTasks) {
        const updated = previousTasks.map(t => t.id === task.id ? updatedTask : t)
        queryClient.setQueryData(taskKeys.list(), updated)
      }

      return { previousTasks }
    },
    onError: (_err, _params, context) => {
      if (context?.previousTasks) {
        queryClient.setQueryData(taskKeys.list(), context.previousTasks)
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: taskKeys.lists() })
    },
  })
}

export function useBlockTask() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ taskId, blockedBy }: { taskId: string; blockedBy: BlockedBy }) => {
      const tasks = queryClient.getQueryData<Task[]>(taskKeys.list())
      const task = tasks?.find(t => t.id === taskId)

      if (!task) {
        throw new Error('Task not found')
      }

      const updatedTask: Task = {
        ...task,
        columnId: 'blocked',
        blockedBy,
      }

      return tasksApi.update(task.id, updatedTask)
    },
    onMutate: async ({ taskId, blockedBy }) => {
      await queryClient.cancelQueries({ queryKey: taskKeys.lists() })
      const previousTasks = queryClient.getQueryData<Task[]>(taskKeys.list())

      if (previousTasks) {
        const updated = previousTasks.map(task =>
          task.id === taskId ? { ...task, columnId: 'blocked' as ColumnId, blockedBy } : task
        )
        queryClient.setQueryData(taskKeys.list(), updated)
      }

      return { previousTasks }
    },
    onError: (_err, _params, context) => {
      if (context?.previousTasks) {
        queryClient.setQueryData(taskKeys.list(), context.previousTasks)
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: taskKeys.lists() })
    },
  })
}

export function useUnblockTask() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (taskId: string) => {
      const tasks = queryClient.getQueryData<Task[]>(taskKeys.list())
      const task = tasks?.find(t => t.id === taskId)

      if (!task) {
        throw new Error('Task not found')
      }

      const updatedTask: Task = {
        ...task,
        columnId: 'todo',
        blockedBy: null,
      }

      return tasksApi.update(task.id, updatedTask)
    },
    onMutate: async (taskId) => {
      await queryClient.cancelQueries({ queryKey: taskKeys.lists() })
      const previousTasks = queryClient.getQueryData<Task[]>(taskKeys.list())

      if (previousTasks) {
        const updated = previousTasks.map(task =>
          task.id === taskId ? { ...task, columnId: 'todo' as ColumnId, blockedBy: null } : task
        )
        queryClient.setQueryData(taskKeys.list(), updated)
      }

      return { previousTasks }
    },
    onError: (_err, _params, context) => {
      if (context?.previousTasks) {
        queryClient.setQueryData(taskKeys.list(), context.previousTasks)
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: taskKeys.lists() })
    },
  })
}

export function useAddMilestone() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ task, text }: { task: Task; text: string }) => {
      const newMilestone = {
        id: crypto.randomUUID(),
        text: text.trim(),
        completed: false,
      }

      const updatedTask: Task = {
        ...task,
        milestones: [...task.milestones, newMilestone],
      }

      return tasksApi.update(task.id, updatedTask)
    },
    onMutate: async ({ task, text }) => {
      await queryClient.cancelQueries({ queryKey: taskKeys.lists() })

      const previousTasks = queryClient.getQueryData<Task[]>(taskKeys.list())

      const newMilestone = {
        id: crypto.randomUUID(),
        text: text.trim(),
        completed: false,
      }

      const updatedTask: Task = {
        ...task,
        milestones: [...task.milestones, newMilestone],
      }

      if (previousTasks) {
        const updated = previousTasks.map(t => t.id === task.id ? updatedTask : t)
        queryClient.setQueryData(taskKeys.list(), updated)
      }

      return { previousTasks }
    },
    onError: (_err, _params, context) => {
      if (context?.previousTasks) {
        queryClient.setQueryData(taskKeys.list(), context.previousTasks)
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: taskKeys.lists() })
    },
  })
}

export function useDeleteMilestone() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ task, milestoneId }: { task: Task; milestoneId: string }) => {
      const updatedTask: Task = {
        ...task,
        milestones: task.milestones.filter(st => st.id !== milestoneId),
      }
      return tasksApi.update(task.id, updatedTask)
    },
    onMutate: async ({ task, milestoneId }) => {
      await queryClient.cancelQueries({ queryKey: taskKeys.lists() })
      const previousTasks = queryClient.getQueryData<Task[]>(taskKeys.list())

      const updatedTask: Task = {
        ...task,
        milestones: task.milestones.filter(st => st.id !== milestoneId),
      }

      if (previousTasks) {
        const updated = previousTasks.map(t => t.id === task.id ? updatedTask : t)
        queryClient.setQueryData(taskKeys.list(), updated)
      }

      return { previousTasks }
    },
    onError: (_err, _params, context) => {
      if (context?.previousTasks) {
        queryClient.setQueryData(taskKeys.list(), context.previousTasks)
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: taskKeys.lists() })
    },
  })
}
