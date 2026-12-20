// ============================================
// WEEKLY GOALS — TanStack Query Hooks
// ============================================

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { weeklyGoalsApi } from '@/api/weeklyGoals'
import type {
  WeeklyGoal,
  WeeklyGoalCreate,
  WeeklyGoalsResponse,
} from '@/todo/goals'

export const weeklyGoalKeys = {
  all: ['weekly-goals'] as const,
  list: (week?: string) => [...weeklyGoalKeys.all, 'list', week ?? 'current'] as const,
} as const

export function useWeeklyGoals(enabled = true, week?: string) {
  return useQuery({
    queryKey: weeklyGoalKeys.list(week),
    queryFn: () => weeklyGoalsApi.list(week),
    enabled,
  })
}

export function useCreateWeeklyGoal() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: WeeklyGoalCreate) => weeklyGoalsApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: weeklyGoalKeys.all })
    },
  })
}

export function useUpdateWeeklyGoal() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: weeklyGoalKeys.all,
    mutationFn: (goal: WeeklyGoal) => weeklyGoalsApi.update(goal.id, goal),
    onMutate: async (goal) => {
      await queryClient.cancelQueries({ queryKey: weeklyGoalKeys.all })
      const filter = { queryKey: weeklyGoalKeys.all }
      const previous = queryClient.getQueriesData<WeeklyGoalsResponse>(filter)
      queryClient.setQueriesData<WeeklyGoalsResponse>(filter, data =>
        data?.weekStart === goal.weekStart
          ? { ...data, goals: data.goals.map(g => g.id === goal.id ? goal : g) }
          : data
      )
      return previous
    },
    onError: (_error, goal, previous) => {
      // boffin: roll back only this goal so another tap in the same week survives.
      for (const [key, data] of previous ?? []) {
        const original = data?.goals.find(g => g.id === goal.id)
        if (!original) continue
        queryClient.setQueryData<WeeklyGoalsResponse>(key, current =>
          current?.weekStart === goal.weekStart
            ? { ...current, goals: current.goals.map(g => g.id === goal.id ? original : g) }
            : current
        )
      }
    },
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: weeklyGoalKeys.all }) === 1) {
        queryClient.invalidateQueries({ queryKey: weeklyGoalKeys.all })
      }
    },
  })
}

export function useDeleteWeeklyGoal() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => weeklyGoalsApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: weeklyGoalKeys.all })
    },
  })
}
