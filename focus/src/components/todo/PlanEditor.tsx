import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import type { Plan, PlanDetails } from '@/api/plans'
import { formatPlanPeriod, isPlanMonth, planMonthNames } from '@/todo/planTiming'

interface PlanEditorProps {
  plan?: Plan
  people: string[]
  pending: boolean
  onSave: (details: PlanDetails) => Promise<void>
  onArchive: () => Promise<void>
  onClose: () => void
}

const personKey = (name: string) => name.trim().normalize('NFC').toLowerCase()

function splitMonth(value = '') {
  const [year = '', month = ''] = value.split('-')
  return { year, month }
}

type MonthSelection = ReturnType<typeof splitMonth>

function monthValue({ year, month }: MonthSelection) {
  return year || month ? `${year.padStart(4, '0')}-${month}` : ''
}

function MonthField({ label, value, defaultYear, onChange }: {
  label: string
  value: MonthSelection
  defaultYear: string
  onChange: (value: MonthSelection) => void
}) {
  return (
    <fieldset className="plan-period__month">
      <legend>{label}</legend>
      <select aria-label={`${label} month`} value={value.month} onChange={event => {
        const month = event.target.value
        onChange({ month, year: month ? value.year || defaultYear : '' })
      }}>
        <option value="">Month</option>
        {planMonthNames.map((name, index) => <option key={name} value={String(index + 1).padStart(2, '0')}>{name}</option>)}
      </select>
      <input type="number" min="1" max="9999" step="1" placeholder="Year" aria-label={`${label} year`}
        value={value.year} onChange={event => onChange({ ...value, year: event.target.value })} />
    </fieldset>
  )
}

export function PlanEditor({ plan, people, pending, onSave, onArchive, onClose }: PlanEditorProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const personChip = useRef<HTMLButtonElement>(null)
  const headingId = useId()
  const whenHintId = useId()
  const personEntryId = useId()
  const [title, setTitle] = useState(plan?.title ?? '')
  const [when, setWhen] = useState(() =>
    plan?.period && plan.when === formatPlanPeriod(plan.period) ? '' : plan?.when ?? '',
  )
  const [start, setStart] = useState(() => splitMonth(plan?.period?.start))
  const [end, setEnd] = useState(() => splitMonth(plan?.period?.end ?? undefined))
  const [note, setNote] = useState(plan?.note ?? '')
  const [selected, setSelected] = useState(plan?.people ?? [])
  const [choices, setChoices] = useState(() => [...new Set([...people, ...selected])].sort((a, b) => a.localeCompare(b)))
  const [newPerson, setNewPerson] = useState<string | null>(null)
  const [error, setError] = useState('')

  useLayoutEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [])

  const name = (newPerson ?? '').trim().normalize('NFC')
  const person = choices.find(choice => personKey(choice) === personKey(name)) ?? name
  const currentYear = String(new Date().getFullYear())

  function closePersonEntry() {
    setNewPerson(null)
    personChip.current?.focus()
  }

  function addPerson() {
    if (!person) return
    if (!choices.includes(person)) setChoices([...choices, person])
    if (!selected.includes(person)) setSelected([...selected, person])
    closePersonEntry()
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const selectedPeople = person && !selected.includes(person) ? [...selected, person] : selected
    if (!title.trim()) {
      setError('Enter a plan title.')
      return
    }
    if (selectedPeople.length > 20) {
      setError('Choose up to 20 people.')
      return
    }

    const startMonth = monthValue(start)
    const endMonth = monthValue(end)
    if ((startMonth && !isPlanMonth(startMonth)) || (endMonth && !isPlanMonth(endMonth))) {
      setError('Choose a month and year for each date you enter.')
      return
    }
    if (endMonth && (!startMonth || endMonth < startMonth)) {
      setError(startMonth ? 'The end month must be the same as or after the start.' : 'Choose a start month first.')
      return
    }

    const period = startMonth ? { start: startMonth, end: endMonth || null } : null
    const timing = when.trim() || (period ? formatPlanPeriod(period) : '')
    setError('')
    try {
      await onSave({ title: title.trim(), when: timing, period, note: note.trim(), people: selectedPeople })
      dialog.current?.close()
    } catch {
      setError('Couldn’t save the plan. Try again.')
    }
  }

  async function archive() {
    setError('')
    try {
      await onArchive()
      dialog.current?.close()
    } catch {
      setError('Couldn’t archive the plan. Try again.')
    }
  }

  return (
    <dialog className="plan-editor ph-no-capture rr-block" ref={dialog} aria-labelledby={headingId}
      onClose={onClose} onCancel={event => { if (pending) event.preventDefault() }}>
      <form onSubmit={submit}>
        <h2 id={headingId}>{plan ? 'Edit plan' : 'Add plan'}</h2>
        <fieldset className="plan-editor__fields" disabled={pending}>
          <label>
            <span>Plan</span>
            <input required maxLength={120} value={title} onChange={event => setTitle(event.target.value)} />
          </label>
          <fieldset className="plan-editor__field" aria-describedby={whenHintId}>
            <legend>When <small>optional</small></legend>
            <div className="plan-period">
              <MonthField label="Start" value={start} defaultYear={currentYear} onChange={setStart} />
              <MonthField label="End" value={end} defaultYear={start.year || currentYear} onChange={setEnd} />
            </div>
            <label>
              <span>Timing label <small>optional</small></span>
              <input maxLength={60} value={when} onChange={event => setWhen(event.target.value)}
                placeholder="April or May 2027" />
            </label>
            <p className="plan-editor__hint" id={whenHintId}>Leave timing blank for Someday.</p>
          </fieldset>
          <fieldset className="plan-editor__people">
            <legend>People <small>optional</small></legend>
            <div className="plan-people__choices">
              {choices.map(choice => (
                <label className="plan-person" key={choice}>
                  <input type="checkbox" checked={selected.includes(choice)} onChange={event => {
                    setSelected(event.target.checked ? [...selected, choice] : selected.filter(value => value !== choice))
                  }} />
                  {choice}
                </label>
              ))}
              <button className="plan-person plan-person--add" type="button" ref={personChip}
                aria-expanded={newPerson !== null} aria-controls={personEntryId}
                onClick={() => newPerson === null ? setNewPerson('') : closePersonEntry()}>
                <span aria-hidden="true">+</span> Add person
              </button>
            </div>
            <div className="plan-people__entry" id={personEntryId} hidden={newPerson === null}>
              {newPerson !== null && (
                <>
                  <input autoFocus aria-label="New person" maxLength={40} placeholder="Add a name" value={newPerson}
                    onChange={event => setNewPerson(event.target.value)}
                    onKeyDown={event => {
                      if (event.nativeEvent.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return
                      event.preventDefault()
                      if (event.key === 'Escape') closePersonEntry()
                      else addPerson()
                    }} />
                  <button className="plans-button" type="button" disabled={!person} onClick={addPerson}>Add</button>
                  <button className="plans-button plans-button--close" type="button" aria-label="Cancel adding person"
                    onClick={closePersonEntry}>×</button>
                </>
              )}
            </div>
          </fieldset>
          <label>
            <span>Notes <small>optional</small></span>
            <textarea rows={2} maxLength={500} value={note} onChange={event => setNote(event.target.value)} />
          </label>
        </fieldset>
        {error && <p className="plans-error" role="alert">{error}</p>}
        <div className="plan-editor__actions">
          {plan && <button className="plans-button plan-editor__archive" type="button" disabled={pending} onClick={archive}>Archive</button>}
          <button className="plans-button" type="button" disabled={pending} onClick={() => dialog.current?.close()}>Cancel</button>
          <button className="plans-button plans-button--primary" type="submit" disabled={pending}>Save plan</button>
        </div>
      </form>
    </dialog>
  )
}
