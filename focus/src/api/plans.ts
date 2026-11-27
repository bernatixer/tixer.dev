import { get, patch, put, type TokenProvider } from './client'
import type { PlanPeriod } from '@/todo/planTiming'

export interface PlansSession {
  id: string
  getToken: TokenProvider
}

export interface PlanDetails {
  title: string
  when: string
  period?: PlanPeriod | null
  note: string
  people: string[]
}

export interface Plan extends PlanDetails {
  id: string
  archived: boolean
}

interface PlansResponse {
  plans: Plan[]
  people: string[]
}

export const plansApi = {
  list: (getToken: TokenProvider) => get<PlansResponse>('/plans', getToken),
  save: (id: string, details: PlanDetails, getToken: TokenProvider) => put<PlanDetails, void>(`/plans/${id}`, details, getToken),
  archive: (id: string, archived: boolean, getToken: TokenProvider) =>
    patch<{ archived: boolean }, void>(`/plans/${id}`, { archived }, getToken),
}
