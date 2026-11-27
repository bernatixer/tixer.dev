import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatPlanPeriod, sortPlanTimeline } from '../src/todo/planTiming.ts'

test('the timeline sorts existing labels by their first month or year', () => {
  const plans = [
    { when: '2028' },
    { when: 'Abril o Maig 2027' },
    { when: 'Inicis 2027' },
    { when: 'finales de 2027' },
    { when: 'When we’re both free' },
  ]

  assert.deepEqual(sortPlanTimeline(plans).map(plan => plan.when), [
    'Inicis 2027', 'Abril o Maig 2027', 'finales de 2027', '2028', 'When we’re both free',
  ])
  assert.equal(plans[0].when, '2028')
})

test('chosen months take priority over a custom label', () => {
  const plans = [
    { when: 'Early 2027', period: { start: '2028-06', end: null } },
    { when: 'September 2027' },
  ]
  assert.deepEqual(sortPlanTimeline(plans), [plans[1], plans[0]])
})

test('a later date mention does not change where an older label starts', () => {
  const plans = [
    { when: 'May 2027' },
    { when: 'Finals de 2027 o gener de 2028' },
    { when: 'April 2027 to 2027-05' },
    { when: 'December 2027' },
  ]
  assert.deepEqual(sortPlanTimeline(plans), [plans[2], plans[0], plans[1], plans[3]])
})

test('format a single month, a same-year range, and a range across years', () => {
  assert.equal(formatPlanPeriod({ start: '2027-04', end: null }), 'April 2027')
  assert.equal(formatPlanPeriod({ start: '2027-04', end: '2027-05' }), 'April–May 2027')
  assert.equal(formatPlanPeriod({ start: '2027-12', end: '2028-01' }), 'December 2027 – January 2028')
})
