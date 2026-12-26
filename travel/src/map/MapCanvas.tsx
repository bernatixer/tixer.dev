import { useEffect, useRef, useState } from 'react'
import { Map as GeoMap, LngLatBounds, type StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Bus, CarFront, Maximize, Minus, Plane, Plus, Ship, TrainFront, BedDouble, MapPin } from 'lucide-react'
import { kinds } from '../ActivityPanel'
import type { LngLat, Point } from './locations'
import { caption, points, unwrap, type MapDay, type Stop } from './route'

const vehicles = { flight: Plane, rail: TrainFront, road: CarFront, boat: Ship, bus: Bus }
export function icon(stop: Stop) {
  return stop.mode ? vehicles[stop.mode] : stop.kind === 'Stay' ? BedDouble : stop.kind === 'City' ? MapPin : kinds[stop.kind]
}

function styleMap(_: unknown, style: StyleSpecification): StyleSpecification {
  style.layers = style.layers.filter(layer => !layer.id.startsWith('poi_') && !layer.id.includes('shield'))
  const palette: Record<string, string> = { water: '#acd7f4', park: '#bfdfc9', landcover_wood: '#94cea9', landcover_grass: '#bedcaf' }
  for (const layer of style.layers) {
    if (layer.type === 'fill' && palette[layer.id]) {
      layer.paint = { ...layer.paint, 'fill-color': palette[layer.id], 'fill-outline-color': palette[layer.id] }
    }
    if (layer.type === 'symbol' && layer.id.startsWith('label_')) {
      if (layer.id.startsWith('label_country')) layer.maxzoom = 6.5
      layer.layout = { ...layer.layout, 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']] }
      layer.paint = { ...layer.paint, 'text-color': '#516679' }
    }
    if (layer.type === 'line' && /^(road|bridge|tunnel)_/.test(layer.id)) {
      layer.paint = { ...layer.paint, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 7, .27, 14, .88] }
    }
  }
  return style
}

export type Hover = { day: number; id?: string; anchor?: Pixel }
type Props = {
  days: MapDay[]
  day?: MapDay
  stop?: Stop
  hover?: Hover
  highlight: (value?: Hover) => void
  focus: (day: number, stop?: Stop) => void
}

function fit(map: GeoMap, coords: LngLat[], stop?: Stop, immediate = false) {
  if (!coords.length) return
  const w = map.getContainer().clientWidth
  const h = map.getContainer().clientHeight
  const mobile = w <= 700
  const panel = map.getContainer().parentElement?.querySelector<HTMLElement>('.route-panel')
  const gap = Math.min(74, w * .16, h * .12)
  const bounds = new LngLatBounds()
  for (const point of coords) bounds.extend(unwrap(point, coords[0][0]))
  map.fitBounds(bounds, {
    padding: {
      left: gap + (!mobile && panel ? panel.offsetWidth + 32 : 0), right: gap,
      top: gap + 12, bottom: gap + (mobile && panel ? panel.offsetHeight : 14),
    },
    maxZoom: stop?.point && !stop.route && !stop.point.city ? 15 : 12,
    duration: immediate || matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 520,
    linear: true,
  })
}

function viewport(days: MapDay[], day?: MapDay, stop?: Stop, all = false) {
  if (stop?.point) return points(stop)
  const bounds = (day ? [day] : days).flatMap(d => [
    ...(d.base ? [d.base.coords] : []), ...d.stops.flatMap(points),
  ])
  if (all || day) return bounds
  // Keep the main destination legible when the flight home crosses a continent.
  const bases = days.flatMap(d => d.base ? [d.base.coords] : [])
  if (bases.length >= 4) {
    const median = (n: number) => bases.map(p => p[n]).sort((a, b) => a - b)[Math.floor(bases.length / 2)]
    const x = median(0), y = median(1)
    const nearby = (p: LngLat) => Math.hypot(unwrap(p, x)[0] - x, p[1] - y) < 8
    if (bases.filter(nearby).length >= bases.length * .7) return bounds.filter(nearby)
  }
  return bounds
}

type Pixel = { x: number; y: number }
const midpoint = (a: Pixel, b: Pixel) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
function curve(coords: Pixel[], isTrack: boolean, flight: boolean) {
  const a = coords[0], b = coords.at(-1)!
  let center = coords[Math.floor(coords.length / 2)]
  let path = 'M' + coords.map(p => p.x + ',' + p.y).join(' L')
  const positions: Pixel[] = []
  if (!isTrack && coords.length === 2) {
    const mid = midpoint(a, b)
    const amount = flight ? .29 : .085
    const handle = { x: mid.x + (b.y - a.y) * amount, y: mid.y - (b.x - a.x) * amount }
    if (flight && handle.y > mid.y) {
      handle.x = 2 * mid.x - handle.x
      handle.y = 2 * mid.y - handle.y
    }
    path = 'M' + a.x + ',' + a.y + ' Q' + handle.x + ',' + handle.y + ' ' + b.x + ',' + b.y
    center = midpoint(mid, handle)
    if (flight) {
      // A long-haul flight's midpoint can be far outside the regional view.
      const length = Math.hypot(a.x - b.x, a.y - b.y)
      for (const distance of [106, 76, 48, 150]) {
        const t = Math.min(distance / length, .45)
        for (const [from, to] of [[a, b], [b, a]]) {
          positions.push({
            x: (1 - t) ** 2 * from.x + 2 * t * (1 - t) * handle.x + t ** 2 * to.x,
            y: (1 - t) ** 2 * from.y + 2 * t * (1 - t) * handle.y + t ** 2 * to.y,
          })
        }
      }
    }
  } else if (!isTrack) center = midpoint(coords[Math.floor(coords.length / 2) - 1], center)
  return { path, center, positions, angle: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI + 45 }
}

function Overlay({ map, days, day, stop, hover, highlight, focus }: Props & { map: GeoMap }) {
  const [, redraw] = useState(0)
  useEffect(() => {
    const move = () => redraw(n => n + 1)
    map.on('move', move)
    map.on('resize', move)
    return () => { map.off('move', move); map.off('resize', move) }
  }, [map])
  const w = map.getContainer().clientWidth, h = map.getContainer().clientHeight
  const reference = map.getCenter().lng
  const project = (p: LngLat) => map.project(unwrap(p, reference))
  const visible = day ? [day] : days
  const paths = visible.flatMap(d => d.stops.filter(s => s.route).map(s => ({
    event: s, ...curve(points(s).map(project), !!s.route!.track, s.mode === 'flight'),
  })))
  const buttons: { point: Point; pos: Pixel; days: number[]; entry?: Stop }[] = []
  function add(point: Point, index: number, entry?: Stop) {
    const pos = project(point.coords)
    if (pos.x < -40 || pos.x > w + 40 || pos.y < -40 || pos.y > h + 40) return
    const group = buttons.find(m => Math.hypot(m.pos.x - pos.x, m.pos.y - pos.y) < (day ? 30 : 36))
    if (group) {
      if (!group.days.includes(index)) group.days.push(index)
      return
    }
    buttons.push({ point, pos, days: [index], entry })
  }
  if (day) {
    if (stop?.route) for (const point of stop.route.nodes) add(point, day.index, stop)
    else if (stop?.point) add(stop.point, day.index, stop)
    for (const entry of day.stops) if (entry.point && !entry.approximate && !entry.route) add(entry.point, day.index, entry)
    for (const entry of day.stops) {
      if (entry.route) for (const node of entry.route.nodes) add(node, day.index, entry)
    }
    const stay = day.stops.find(s => s.kind === 'Stay' && s.approximate)
    if (day.base) add(day.base, day.index, stay)
  } else {
    for (const d of days) if (d.base) add(d.base, d.index)
    for (const d of days) {
      for (const s of d.stops) {
        if (s.point && !s.approximate && (!s.route || !d.base)) add(s.point, d.index, s)
      }
    }
  }
  // Give day numbers priority over vehicle badges on short legs.
  const occupied = buttons.map(({ pos }) => pos)
  const badges = paths.flatMap(({ event, center, positions: alternatives, angle }) => {
    const available = (p: Pixel) => p.x > 16 && p.x < w - 16 && p.y > 16 && p.y < h - 16 &&
      occupied.every(q => Math.hypot(p.x - q.x, p.y - q.y) > 33)
    const positions = [center, ...alternatives]
    if (event.mode === 'rail') {
      for (const x of [0, -36, 36]) positions.push({ x: center.x + x, y: center.y + 35 })
    }
    const position = positions.find(available)
    if (!position) return []
    occupied.push(position)
    return [{ event, center: position, angle }]
  })
  const hoverItem = visible.find(d => d.index === hover?.day)
  const event = hoverItem?.stops.find(s => s.id === hover?.id)
  const pin = event && (hover?.anchor ?? badges.find(p => p.event === event)?.center ?? (event.point && project(event.point.coords)))
  const isActive = (entry: Stop) => hover ? hover.day === entry.day && (!hover.id || hover.id === entry.id) : stop === entry
  function enter(entry: Stop) {
    return {
      onPointerEnter: () => highlight(entry), onPointerLeave: () => highlight(),
      onClick: () => focus(entry.day, entry),
    }
  }
  return <div className="map-overlay">
    <svg className="map-paths" aria-hidden="true">
      {paths.map(({ path, event: s }) => <g key={s.id} data-mode={s.mode} data-active={isActive(s)}>
        <path className="route-under" d={path} />
        <path className="route-ink" d={path} />
        {s.mode === 'rail' && <path className="route-track" d={path} />}
        <path className="route-hit" d={path} {...enter(s)} onPointerEnter={e => {
          const box = map.getContainer().getBoundingClientRect()
          highlight({ day: s.day, id: s.id, anchor: { x: e.clientX - box.left, y: e.clientY - box.top } })
        }} />
      </g>)}
    </svg>
    {buttons.map(({ pos, days: group, point, entry }) => {
      const first = group[0]
      const active = entry ? isActive(entry) : group.includes(hover?.day ?? -1)
      const Icon = entry && icon(entry)
      const label = entry?.title ?? point.name
      const number = group.map(d => d + 1).join(', ')
      const last = group.at(-1)!
      const labelWidth = point.name.length * 7.5 + 21
      const free = (side: number) => {
        const edge = pos.x + side * (labelWidth + 18)
        return edge < w - 4 && edge > (w > 700 ? 288 : 4) &&
          !occupied.some(p => p !== pos && Math.abs(p.y - pos.y) < 28 && (p.x - pos.x) * side > 0 && (p.x - pos.x) * side < labelWidth + 36)
      }
      const side = free(1) ? 'right' : free(-1) ? 'left' : undefined
      const showText = side && (!entry || day && entry.route && (stop?.id === entry.id || !stop))
      return <button key={first + '-' + point.coords.join(',')} type="button" className={'map-pin' + (entry ? ' map-site' : '')}
        data-kind={entry?.kind} data-mode={entry?.mode} data-active={active} data-side={side} data-approximate={entry?.approximate}
        style={{ left: pos.x, top: pos.y }}
        aria-label={'Day ' + number + ', ' + label}
        onPointerEnter={() => highlight(entry ?? { day: first })} onPointerLeave={() => highlight()}
        onFocus={() => highlight(entry ?? { day: first })} onBlur={() => highlight()}
        onClick={() => focus(first, entry)}>
        {Icon ? <Icon /> : <>{first + 1}{last !== first && <b>+{group.length - 1}</b>}</>}
        {showText && <span>{point.name}</span>}
      </button>
    })}
    {badges.map(({ event: s, center, angle }) => {
      const Icon = icon(s)
      return <button type="button" key={s.id} className="route-badge" data-mode={s.mode} data-active={isActive(s)}
        style={{ left: center.x, top: center.y }} {...enter(s)}
        aria-label={s.title + ', day ' + (s.day + 1) + ', ' + s.time} onFocus={() => highlight(s)} onBlur={() => highlight()}>
        <Icon style={s.mode === 'flight' ? { rotate: angle + 'deg' } : undefined} />
      </button>
    })}
    {hoverItem && event && pin && pin.x >= 0 && pin.x <= w && pin.y >= 0 && pin.y <= h &&
      <div role="tooltip" className="map-tip" data-below={pin.y < 114}
        style={{ top: pin.y, left: Math.max(w > 700 ? 418 : Math.min(w / 2, 132), Math.min(w - 132, pin.x)) }}>
        <small>Day {hoverItem.index + 1} · {hoverItem.date}</small>
        <strong>{event.title}{event.code && ' · ' + event.code}</strong>
        <span>{event.time}</span>
        {caption(event) && <small>{caption(event)}</small>}
      </div>}
  </div>
}

export function MapCanvas(props: Props) {
  const { days, day, stop } = props
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<GeoMap>()
  const [failed, setFailed] = useState(false)
  const initialized = useRef(false)
  const current = useRef(props)
  current.current = props
  useEffect(() => {
    const element = container.current!
    let instance: GeoMap
    try {
      instance = new GeoMap({
        container: element, center: [0, 15], zoom: 1.5, maxZoom: 18,
        pitchWithRotate: false, dragRotate: false, touchPitch: false, maxPitch: 0,
        attributionControl: false, canvasContextAttributes: { preserveDrawingBuffer: false },
      })
    } catch { setFailed(true); return }
    instance.touchZoomRotate.disableRotation()
    instance.on('error', () => { if (!instance.getStyle()?.layers?.length) setFailed(true) })
    instance.setStyle('https://tiles.openfreemap.org/styles/liberty', { transformStyle: styleMap })
    instance.on('load', () => setFailed(false))
    setMap(instance)
    const resize = new ResizeObserver(() => {
      instance.resize()
      const { days, day, stop } = current.current
      fit(instance, viewport(days, day, stop), stop, true)
    })
    resize.observe(element)
    return () => { resize.disconnect(); instance.remove() }
  }, [])
  useEffect(() => {
    if (!map) return
    fit(map, viewport(days, day, stop), stop, !initialized.current)
    initialized.current = true
  }, [map, days, day, stop])
  return <>
    <div ref={container} className="map-base" />
    {map && <>
      <Overlay {...props} map={map} />
      <div className="map-zoom">
        <button type="button" title="Fit full route" aria-label="Fit full route"
          onClick={() => fit(map, viewport(days, day, undefined, true))}><Maximize /></button>
        <button type="button" aria-label="Zoom in" onClick={() => map.zoomIn()}><Plus /></button>
        <button type="button" aria-label="Zoom out" onClick={() => map.zoomOut()}><Minus /></button>
      </div>
    </>}
    {failed && <div className="map-failed" role="status">Map unavailable. You can still browse the route.</div>}
    <div className="map-credits">
      <a target="_blank" rel="noopener" href="https://openfreemap.org/">OpenFreeMap</a>
      <a target="_blank" rel="noopener" href="https://openmaptiles.org/">© OpenMapTiles</a>
      <a target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>
    </div>
  </>
}
