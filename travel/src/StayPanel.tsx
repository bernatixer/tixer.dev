import { useState } from 'react'
import { Banknote, BedDouble, ExternalLink, Link2, NotebookPen } from 'lucide-react'
import { webLink, type Stay } from './model'
import { Actions, Popover } from './Popover'

type Props = {
  anchor: HTMLElement
  day: string
  stay?: Stay
  save: (stay?: Stay) => void
  close: () => void
}

export function StayPanel({ anchor, day, stay, save, close }: Props) {
  const [name, setName] = useState(stay?.name ?? '')
  const [link, setLink] = useState(stay?.link ?? '')
  const [cost, setCost] = useState(stay?.cost ?? '')
  const [paid, setPaid] = useState(stay?.paid ?? false)
  const [notes, setNotes] = useState(stay?.notes ?? '')
  const [error, setError] = useState('')
  const url = webLink(link)

  function submit() {
    if (link.trim() && !url) return setError('Use a link starting with https:// or http://.')
    const label = name.trim() || url?.hostname
    if (!label) return setError('Enter a stay name or paste a link.')
    save({
      name: label,
      link: url?.href,
      cost: cost.trim() || undefined,
      paid,
      notes: notes.trim() || undefined,
    })
  }

  return <Popover anchor={anchor} side="above" title="Overnight stay" className="stay-panel" close={close}
    heading={<div className="stay-heading"><h2>Overnight stay</h2><small>{day}</small></div>}>
    <form onSubmit={e => { e.preventDefault(); submit() }} onChange={() => setError('')}>
      <div className="editor-field">
        <BedDouble />
        <input aria-label="Stay name" placeholder="Where will you sleep?" autoComplete="off" maxLength={100}
          value={name} onChange={e => setName(e.target.value)}
          onPaste={e => {
            const pasted = webLink(e.clipboardData.getData('text'))
            if (!pasted) return
            e.preventDefault()
            setLink(pasted.href)
            setError('')
          }} />
      </div>
      <div className="editor-field">
        <Link2 />
        <input aria-label="Booking or map link" placeholder="Booking or map link" inputMode="url"
          autoComplete="off" autoCapitalize="none" spellCheck={false} value={link} onChange={e => setLink(e.target.value)} />
        {url && <a aria-label="Open stay link" title="Open stay link" href={url.href} target="_blank" rel="noopener noreferrer"><ExternalLink /></a>}
      </div>
      <div className="stay-payment">
        <div className="editor-field">
          <Banknote />
          <input aria-label="Cost" placeholder="Cost" maxLength={40} value={cost} onChange={e => setCost(e.target.value)} />
        </div>
        <label><input type="checkbox" checked={paid} onChange={e => setPaid(e.target.checked)} />Paid</label>
      </div>
      <div className="editor-field">
        <NotebookPen />
        <textarea aria-label="Notes" placeholder="Notes or booking ID" rows={2} value={notes} onChange={e => setNotes(e.target.value)} />
      </div>
      {error && <p role="alert">{error}</p>}
      <Actions close={close} remove={stay && (() => save())} />
    </form>
  </Popover>
}
