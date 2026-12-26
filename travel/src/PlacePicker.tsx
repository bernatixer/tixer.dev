import { useEffect, useId, useState } from 'react'
import { MapPin, Globe2, Check } from 'lucide-react'
import { places, type Result } from './places'

export function PlacePicker({ value, onChange, citiesOnly = false }: {
  value: string
  onChange: (text: string, match?: Result) => void
  citiesOnly?: boolean
}) {
  const [search, setSearch] = useState<Awaited<ReturnType<typeof places>>>()
  const [error, setError] = useState(false)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const id = useId()
  useEffect(() => { places().then(fn => setSearch(() => fn)).catch(() => setError(true)) }, [])
  const matches = search?.(value, !citiesOnly) ?? []
  const visible = open && matches.length > 0
  function select(row: Result) {
    onChange(row.name, row)
    setOpen(false)
  }
  return <div className="place-picker">
    <div className="search-field">
      <MapPin size={20} />
      <input role="combobox" aria-label={citiesOnly ? 'City' : 'Destination'} value={value}
        autoComplete="off" maxLength={70} placeholder={citiesOnly ? 'Search for a city' : 'City or country'}
        aria-autocomplete="list" aria-expanded={visible} aria-controls={id}
        aria-activedescendant={visible && active >= 0 ? id + active : undefined}
        onBlur={() => { if (!citiesOnly) setOpen(false) }}
        onFocus={() => { if (!citiesOnly) setOpen(true) }}
        onChange={e => {
          const text = e.target.value
          onChange(text)
          setActive(-1)
          setOpen(true)
        }}
        onKeyDown={e => {
          if (e.key === 'Escape' && visible) { e.preventDefault(); e.stopPropagation(); setOpen(false) }
          if (matches.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault()
            setOpen(true)
            setActive(e.key === 'ArrowDown' ? (active + 1) % matches.length : active < 1 ? matches.length - 1 : active - 1)
          }
          if (e.key === 'Enter' && visible && matches[active]) { e.preventDefault(); select(matches[active]) }
        }}
      />
    </div>
    {visible && <div id={id} role="listbox" aria-label="Places" className="results">
      {matches.map((row, i) => <button key={i} id={id + i} type="button" role="option" aria-selected={active === i}
        tabIndex={-1} onMouseDown={e => e.preventDefault()} onClick={() => select(row)}>
        {row.country ? <Globe2 /> : <MapPin />}
        <span>{row.name} <small>{row.country ? 'Country' : row.place.country}</small></span>
        {active === i && <Check />}
      </button>)}
    </div>}
    {error && <small role="alert">Place search is unavailable. You can still enter a trip name.</small>}
  </div>
}
