import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import type { Plan, PlanDetails } from '@/api/plans'

interface PlanEditorProps {
  plan?: Plan
  people: string[]
  pending: boolean
  onSave: (details: PlanDetails) => Promise<void>
  onArchive: () => Promise<void>
  onClose: () => void
}

const personKey = (name: string) => name.trim().normalize('NFC').toLowerCase()

export function PlanEditor({ plan, people, pending, onSave, onArchive, onClose }: PlanEditorProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const headingId = useId()
  const whenHintId = useId()
  const [title, setTitle] = useState(plan?.title ?? '')
  const [when, setWhen] = useState(plan?.when ?? '')
  const [note, setNote] = useState(plan?.note ?? '')
  const [selected, setSelected] = useState(plan?.people ?? [])
  const [choices, setChoices] = useState(() => [...new Set([...people, ...selected])].sort((a, b) => a.localeCompare(b)))
  const [newPerson, setNewPerson] = useState('')
  const [error, setError] = useState('')

  useLayoutEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [])

  const name = newPerson.trim().normalize('NFC')
  const person = choices.find(choice => personKey(choice) === personKey(name)) ?? name

  function addPerson() {
    if (!person) return
    if (!choices.includes(person)) setChoices([...choices, person])
    if (!selected.includes(person)) setSelected([...selected, person])
    setNewPerson('')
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

    setError('')
    try {
      await onSave({ title: title.trim(), when: when.trim(), note: note.trim(), people: selectedPeople })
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
          <div className="plan-editor__field">
            <label>
              <span>When <small>optional</small></span>
              <input maxLength={60} value={when} onChange={event => setWhen(event.target.value)}
                placeholder="April or May 2027" aria-describedby={whenHintId} />
            </label>
            <p className="plan-editor__hint" id={whenHintId}>Leave blank for Someday.</p>
          </div>
          <fieldset className="plan-editor__people">
            <legend>People <small>optional</small></legend>
            {choices.length > 0 && (
              <div className="plan-people__choices">
                {choices.map(choice => (
                  <label className="plan-person" key={choice}>
                    <input type="checkbox" checked={selected.includes(choice)} onChange={event => {
                      setSelected(event.target.checked ? [...selected, choice] : selected.filter(value => value !== choice))
                    }} />
                    {choice}
                  </label>
                ))}
              </div>
            )}
            <div className="plan-people__entry">
              <input aria-label="New person" maxLength={40} placeholder="Add a name" value={newPerson}
                onChange={event => setNewPerson(event.target.value)}
                onKeyDown={event => {
                  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
                  event.preventDefault()
                  addPerson()
                }} />
              <button className="plans-button" type="button" onClick={addPerson}>Add person</button>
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
