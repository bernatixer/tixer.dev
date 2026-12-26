// Adapted from https://reactbits.dev/micro/fold-send to fold on focus or hover without delaying form submission.
import type { CSSProperties } from 'react'
import './FoldSendIcon.css'

const folds = [
  [
    'M4 12 Q2 11 4 10.4 L26 3.8 Q29 3 28 6 L21 28 Q20.4 30 19.3 28 L14 18 Q13.8 17.5 13.2 17.2 Z',
    'M4 11 Q2 10 4 10 L28 9 Q30 9 28 11 L9 23 Q7 24 8 22 L12 16 Q12.5 15 11 14.5 Z',
    'M4 9 Q2 7 5 7.4 L29 11 Q31 11.4 29 13 L9 27 Q7 28 8 26 L11 16 Q11.2 15.4 10.5 15 Z'
  ],
  ['M14 18 L27.5 4.5', 'M12 15 L28 10', 'M11 15.5 L29 12'],
  ['M14 18 L14 18 L14 18', 'M12 15 L9 22 L15 18', 'M11 15.5 L16 22 L17 14.5']
];

export function FoldSendIcon() {
  return <svg className="fold-send-icon" aria-hidden="true" viewBox="0 0 32 32"
    stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" fill="currentColor">
    {folds.map(([start, middle, end], i) => <path key={i} d={start}
      strokeWidth={i === 2 ? 1.45 : 2.15} fillOpacity={i === 2 ? .29 : 0}
      style={{ '--fold-middle': `path("${middle}")`, '--fold-end': `path("${end}")` } as CSSProperties} />)}
  </svg>
}
