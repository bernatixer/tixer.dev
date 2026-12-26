import { useState } from 'react'
import { Download, FileDown } from 'lucide-react'
import { Popover } from './Popover'
import { range, type Trip } from './model'
import { downloadPdf } from './pdf/itinerary'

export function PdfDownload({ trip }: { trip: Trip }) {
  const [anchor, open] = useState<HTMLButtonElement>()
  const [error, setError] = useState(false)

  function close() {
    open(undefined)
    setError(false)
  }
  return <>
    <button type="button" className="cloud-button pdf-button" aria-label="Itinerary PDF" title="Itinerary PDF"
      onClick={e => anchor ? close() : open(e.currentTarget)}><FileDown /> PDF</button>
    {anchor && <Popover anchor={anchor} side="below" title="Itinerary PDF" close={close} className="pdf-panel">
      <form onSubmit={e => {
        e.preventDefault()
        try {
          downloadPdf(trip)
          close()
        } catch { setError(true) }
      }}>
        <strong>{trip.title} · {range(trip.start, trip.end)}</strong>
        <p>Includes your full itinerary with notes, booking links, prices and payment status.</p>
        {error && <p role="alert">Couldn’t create the PDF. Please try again.</p>}
        <button type="submit" className="primary"><Download /> Download PDF</button>
      </form>
    </Popover>}
  </>
}
