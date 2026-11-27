export interface PlanPeriod {
  start: string
  end: string | null
}

interface PlanTiming {
  when: string
  period?: PlanPeriod | null
}

const months = (locale: string) => {
  const format = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' })
  return Array.from({ length: 12 }, (_, index) => format.format(Date.UTC(2000, index, 1)))
}

export const planMonthNames = months('en')
const numberedMonths = new Map([planMonthNames, months('ca'), months('es')].flatMap(names =>
  names.map((name, index) => [name.toLowerCase(), String(index + 1).padStart(2, '0')] as const),
))

export const isPlanMonth = (value: string) => /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(value)

export function formatPlanPeriod({ start, end }: PlanPeriod) {
  const [firstYear, firstMonth] = start.split('-')
  const firstName = planMonthNames[Number(firstMonth) - 1]
  if (!end || start === end) return `${firstName} ${firstYear}`
  const [lastYear, lastMonth] = end.split('-')
  const lastName = planMonthNames[Number(lastMonth) - 1]
  return firstYear === lastYear
    ? `${firstName}–${lastName} ${firstYear}`
    : `${firstName} ${firstYear} – ${lastName} ${lastYear}`
}

function timelineStart({ when, period }: PlanTiming): string | undefined {
  if (period) return period.start
  const label = when.normalize('NFC').toLowerCase()
  const firstYear = /\b(?!0000)\d{4}\b/.exec(label)
  if (!firstYear) return
  const [year] = firstYear
  const rest = label.slice(firstYear.index + year.length)
  const isoMonth = /^-(0[1-9]|1[0-2])\b/.exec(rest)?.[1]
  if (isoMonth) return `${year}-${isoMonth}`
  // boffin: Infer a position for saved labels while keeping their wording on the card.
  const words = label.slice(0, firstYear.index).match(/\p{L}+/gu) ?? []
  const month = words.map(word => numberedMonths.get(word)).find(Boolean)
  if (month) return `${year}-${month}`
  if (words.some(word => ['late', 'finals', 'finales'].includes(word))) return `${year}-10`
  if (words.some(word => ['mid', 'mitjans', 'mediados'].includes(word))) return `${year}-07`
  const followingWord = /^\s+(\p{L}+)/u.exec(rest)?.[1] ?? ''
  return `${year}-${numberedMonths.get(followingWord) ?? '01'}`
}

export function sortPlanTimeline<T extends PlanTiming>(plans: readonly T[]): T[] {
  return plans.map(plan => ({ plan, start: timelineStart(plan) })).sort((first, second) => {
    if (first.start === undefined) return second.start === undefined ? 0 : 1
    if (second.start === undefined) return -1
    return first.start.localeCompare(second.start)
  }).map(({ plan }) => plan)
}
