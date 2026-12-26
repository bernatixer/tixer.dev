import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, X } from 'lucide-react'
import Stepper, { Step } from './bits/Stepper'
import { FoldSendIcon } from './bits/FoldSendIcon'
import { SamplePostcard, TravelPrint } from './Postcard'
import { TripPreview } from './TripPreview'
import { PlacePicker } from './PlacePicker'
import { normalize, places, type Result } from './places'
import { lengthOf, uid, type Trip } from './model'
import { TripDates } from './Calendar'

type Props = { tools?: ReactNode; create: (trip: Trip) => void; sample?: () => void; cancel?: () => void }

export function Wizard({ create, sample, cancel, tools }: Props) {
  const page = useRef<HTMLElement>(null)
  const returning = Boolean(cancel)
  const [step, setStep] = useState(1)
  const [destination, setDestination] = useState('')
  const [match, setMatch] = useState<Result>()
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const days = start && end ? lengthOf(start, end) : 0
  const [customTitle, setTitle] = useState<string>()
  const title = customTitle ?? destination.trim()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const country = match?.place.country
  const cover = country === 'Switzerland' ? 'peaks' : country === 'Italy' ? 'coast' : 'rail'
  const duration = days === 1 ? '1 day' : days + ' days'

  useEffect(() => {
    if (!returning) return
    const input = page.current?.querySelector('input')
    if (input && matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true })
    else page.current?.focus({ preventScroll: true })
  }, [returning])
  useEffect(() => {
    if (!cancel) return
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) cancel()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [cancel])

  function goTo(n: number) {
    setError('')
    setStep(n)
  }
  async function next() {
    if (busy) return
    if (step === 1) {
      if (!destination.trim()) { setError('Enter a city or country.'); return }
      setBusy(true)
      const search = await places().catch(() => null)
      const result = match || search?.(destination).find(row => row.search === normalize(destination.split(',')[0]))
      setMatch(result)
      setBusy(false)
      goTo(2)
      return
    }
    if (!title.trim()) { setError('Give your trip a name.'); return }
    if (!start || !end) { setError('Choose a start and end date.'); return }
    if (end < start) { setError('Choose an end date on or after the start.'); return }
    create({ id: uid(), title: title.trim(), start, end, cover, place: match?.place, days: {}, items: [] })
  }

  const form = <form className="passport" onSubmit={e => { e.preventDefault(); void next() }}>
    <Stepper theme="light" frame={false} width="100%" step={step} indicator="bars" showFooter={false}
      linear onStepChange={goTo}>
      <Step title="Destination">
        <h1>Where to<span>?</span></h1>
        <div className="destination">
          <PlacePicker value={destination} onChange={(v, m) => { setDestination(v); setMatch(m); setError('') }} />
          <button type="submit" className="primary" aria-label="Continue" disabled={busy}>
            <span>Continue</span>
            <FoldSendIcon />
          </button>
        </div>
      </Step>
      <Step title={days && step === 2 ? duration : 'Dates'}>
        <h1>When<span>?</span></h1>
        <label>Trip name
          <input required maxLength={70} value={title} onChange={e => { setTitle(e.target.value); setError('') }} />
        </label>
        <TripDates expanded start={start} end={end} change={(a, b) => { setStart(a); setEnd(b); setError('') }} />
      </Step>
    </Stepper>
    {error && <p role="alert">{error}</p>}
    {step === 2 && <div className="wizard-actions">
      <button type="button" className="quiet" onClick={() => goTo(1)}><ArrowLeft /> Back</button>
      <button type="submit" className="primary">Create trip <FoldSendIcon /></button>
    </div>}
  </form>
  return <main className="welcome" ref={page} tabIndex={-1} aria-label="New trip">
    <img className="backdrop" src={sample ? '/rail.jpg' : '/coast.jpg'} alt="" />
    {tools}
    {cancel && <button type="button" className="quiet cancel-trip" onClick={cancel}><X /> Cancel</button>}
    <div className="setup" data-step={step}>
      {form}
      {step === 1 && (sample ? <SamplePostcard open={sample} /> : <TravelPrint />)}
      {step === 2 && <TripPreview title={title.trim() || destination.trim()} start={start} end={end} />}
    </div>
  </main>
}
