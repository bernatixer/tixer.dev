import { ArrowUpRight, Plane } from 'lucide-react'
import { TearTicket } from './bits/TearTicket'

function IslandStamp() {
  return <svg className="stamp" viewBox="0 0 80 80" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="40" cy="40" r="37"/>
    <circle cx="40" cy="40" r="32.5" strokeDasharray="2.5 2"/>
    <circle cx="51" cy="38" r="8" fill="currentColor"/>
    <path d="M17 53q19-7 46 0M21 57h18m4 0h14m-30 5h24M26 51q8-11 5-24m0 24q6-13 0-24"/>
    <path fill="currentColor" stroke="none" d="M31 28Q13 17 14 35q4-6 14-6-13 3-8 15 0-7 12-15 9 4 10 11 2-10-6-13 6-1 13 3-5-12-16-5 2-7 12-9-13-4-15 8-4-11-13-6 9 2 14 10z"/>
    <path d="M53 22l3 2 3-3" strokeLinecap="round" />
  </svg>
}

export function SamplePostcard({ open }: { open: () => void }) {
  return <div className="postcard sample">
    <TearTicket label="Tear off stub to open the sample itinerary" onTear={open}
      stub={<><Plane /><span className="barcode" /><ArrowUpRight /></>}>
      <button type="button" onClick={open}>
        <span className="postcard-print" aria-hidden="true">
          <img src="/rail.jpg" alt="" draggable="false" />
          <span>Greetings from <b>Sri Lanka</b></span>
        </span>
        <span className="postcard-caption">
          <IslandStamp />
          <span><small>Sample itinerary</small><strong>9 days in Sri Lanka</strong></span>
        </span>
      </button>
    </TearTicket>
  </div>
}

export function TravelPrint() {
  return <div className="postcard travel-print" aria-hidden="true">
    <img src="/coast.jpg" alt="" />
    <span>Bon voyage!</span>
    <IslandStamp />
  </div>
}
