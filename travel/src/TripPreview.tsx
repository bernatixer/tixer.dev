import { Plane } from 'lucide-react'
import SplitFlapText from './bits/SplitFlapText'
import { range, type Trip } from './model'

const maxColumns = 14
const flapChar = /[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{P}0-9 &+]/u

function flapLines(title: string) {
  const name = title.normalize().toUpperCase().replace(/\s+/g, ' ')
  // Each flap holds one code unit. Keep joined scripts and emoji intact in regular type.
  for (const char of name) {
    if (char.length > 1 || !flapChar.test(char)) return []
  }
  if (name.length <= maxColumns) return [name]
  const middle = Math.floor(name.length / 2)
  const breaks = [name.lastIndexOf(' ', middle), name.indexOf(' ', middle)]
  const split = breaks.find(i => i > 0 && i <= maxColumns && name.length - i - 1 <= maxColumns)
  return split ? [name.slice(0, split), name.slice(split + 1)] : []
}

export function TripPreview({ title, start, end }: Pick<Trip, 'title' | 'start' | 'end'>) {
  const lines = flapLines(title)
  const columns = Math.max(7, ...lines.map(line => line.length))
  const gap = 0.075
  const rowWidth = columns * 0.78 + (columns - 1) * gap
  const fontSize = `min(var(--flap-size, 4.75rem), ${98 / rowWidth}cqi)`
  return <div className="trip-preview" aria-hidden="true">
    <div className="trip-preview__route"><Plane /></div>
    {lines.length ? lines.map((line, index) =>
      <SplitFlapText key={index} text={line} padTo={0} loop={false}
        fontSize={fontSize} tileRadius=".12em" gap={`${gap}em`}
        tileColor="#1c3554" textColor="#fffdf5" flipsPerChar={1} flipDuration={0.06} stagger={0.005} depth={0.38} />
    ) : <span className="trip-preview__name" dir="auto">{title}</span>}
    <span className="trip-preview__dates">{start && range(start, end || start)}</span>
  </div>
}
