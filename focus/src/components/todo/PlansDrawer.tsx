import { useId, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { plansApi, type Plan, type PlanDetails, type PlansSession } from '@/api/plans'
import { formatPlanPeriod, sortPlanTimeline } from '@/todo/planTiming'
import { PlanEditor } from './PlanEditor'
import '@/styles/plans.css'

type PlanWrite = { id: string; details: PlanDetails } | { id: string; archived: boolean }

export function PlansDrawer({ session }: { session: PlansSession }) {
  const drawer = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const archiveButton = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const headingId = useId()
  const drawerId = useId()
  const [open, setOpen] = useState(false)
  const [showArchive, setShowArchive] = useState(false)
  const [editor, setEditor] = useState<{ id: string; plan?: Plan } | null>(null)
  const [restoreFailed, setRestoreFailed] = useState(false)

  const client = useQueryClient()
  // boffin: The cache key and token come from the same session, even across an account switch.
  const queryKey = ['plans', session.id]
  const getToken = () => session.getToken()
  const query = useQuery({ queryKey, queryFn: () => plansApi.list(getToken), enabled: open, networkMode: 'always' })
  const write = useMutation({
    networkMode: 'always',
    mutationFn: (request: PlanWrite) => 'details' in request
      ? plansApi.save(request.id, request.details, getToken)
      : plansApi.archive(request.id, request.archived, getToken),
    onSuccess: () => client.invalidateQueries({ queryKey }),
  })

  const plans = query.data?.plans ?? []
  const active = plans.filter(plan => !plan.archived)
  const archived = plans.filter(plan => plan.archived)
  const timed = sortPlanTimeline(active.filter(plan => plan.period || plan.when))
  const someday = active.filter(plan => !plan.period && !plan.when)

  function toggleArchive() {
    setShowArchive(!showArchive)
    setRestoreFailed(false)
    if (list.current) list.current.scrollTop = 0
  }

  async function restore(plan: Plan) {
    setRestoreFailed(false)
    try {
      await write.mutateAsync({ id: plan.id, archived: false })
      if (drawer.current?.open) archiveButton.current?.focus()
    } catch {
      setRestoreFailed(true)
    }
  }

  function planRow(plan: Plan) {
    const when = plan.period ? formatPlanPeriod(plan.period) : plan.when
    const label = plan.when !== when ? plan.when : ''
    return (
      <li key={plan.id}>
        <button className="plans-row" type="button" disabled={write.isPending && !editor}
          onClick={() => plan.archived ? void restore(plan) : setEditor({ id: plan.id, plan })}>
          {when && (
            <span className="plans-row__when">
              {when}{label && <small>{' '}<span aria-hidden="true">· </span>{label}</small>}
            </span>
          )}
          <span className="plans-row__card">
            <span className="plans-row__details">
              <strong>{plan.title}</strong>
              {plan.people.length > 0 && (
                <span className="plan-people__choices">
                  {plan.people.map(name => <span className="plan-person" key={name}>{name}</span>)}
                </span>
              )}
              {(plan.archived || plan.note) && <small>{plan.archived ? 'Restore plan' : plan.note}</small>}
            </span>
            <span aria-hidden="true">{plan.archived ? '↶' : '↗'}</span>
          </span>
        </button>
      </li>
    )
  }

  return (
    <>
      <button className="header-btn" type="button" ref={opener} aria-haspopup="dialog" aria-controls={drawerId}
        onClick={() => {
          drawer.current?.showModal()
          closeButton.current?.focus()
          setOpen(true)
        }}>
        Plans
      </button>
      <dialog className="plans-drawer ph-no-capture rr-block" id={drawerId} aria-labelledby={headingId} ref={drawer}
        onClose={() => {
          setOpen(false)
          setShowArchive(false)
          setRestoreFailed(false)
          opener.current?.focus()
        }}
        onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close() }}>
        <div className="plans-drawer__header">
          <h2 id={headingId}>Plans</h2>
          {query.data && <span className="plans-drawer__count">{active.length} saved</span>}
          <button className="plans-button plans-button--add" type="button" ref={addButton}
            disabled={(write.isPending && !editor) || !query.data} onClick={() => setEditor({ id: crypto.randomUUID() })}>
            <span aria-hidden="true">+ </span>Add plan
          </button>
          <button className="plans-button plans-button--close" type="button" ref={closeButton} aria-label="Close plans"
            onClick={() => drawer.current?.close()}>×</button>
        </div>
        <div className="plans-drawer__list" ref={list}>
          {query.isLoading && <p role="status">Loading plans…</p>}
          {query.isError && (
            <div className="plans-error" role="alert">
              <p>Couldn’t load plans.</p>
              <button className="plans-button" type="button" disabled={query.isFetching} onClick={() => void query.refetch()}>Try again</button>
            </div>
          )}
          {restoreFailed && <p className="plans-error" role="alert">Couldn’t restore the plan. Try again.</p>}
          {query.data && (showArchive ? (
            <section className="plans-group" aria-label="Archived plans">
              <h3>Archived plans</h3>
              {archived.length ? <ul role="list">{archived.map(planRow)}</ul> : <p>No archived plans yet.</p>}
            </section>
          ) : (
            <>
              <section className="plans-group" aria-label="Timeline">
                <h3>Timeline</h3>
                {timed.length ? <ol className="plans-timeline" role="list">{timed.map(planRow)}</ol> : <p>Plans with a timeframe appear here.</p>}
              </section>
              <section className="plans-group" aria-label="Someday">
                <h3>Someday</h3>
                {someday.length ? <ul role="list">{someday.map(planRow)}</ul> : <p>Plans without a timeframe appear here.</p>}
              </section>
            </>
          ))}
        </div>
        <div className="plans-drawer__footer">
          <button className="plans-button" type="button" ref={archiveButton} disabled={!query.data}
            onClick={toggleArchive}>{showArchive ? 'Back to plans' : `Archive (${archived.length})`}</button>
        </div>
      </dialog>
      {editor && (
        <PlanEditor
          key={editor.id}
          plan={editor.plan}
          people={query.data?.people ?? []}
          pending={write.isPending}
          onSave={async details => {
            await write.mutateAsync({ id: editor.id, details })
            setShowArchive(false)
          }}
          onArchive={() => write.mutateAsync({ id: editor.id, archived: true })}
          onClose={() => {
            setEditor(null)
            if (!drawer.current?.contains(document.activeElement)) addButton.current?.focus()
          }}
        />
      )}
    </>
  )
}
