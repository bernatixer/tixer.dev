import { agenda } from '../agenda.ts'
import { clock, dayLabel, lengthOf, pad, range, webLink, type Activity, type Stay, type Trip } from '../model.ts'
import { documentPdf } from './document.ts'

const width = 420, height = 700, margin = 24, right = width - margin
const ink = '172942', muted = '506379', blue = '2259C8', rule = 'D3DFEB'
const colors = { Food: 'DA8322', Outdoors: '148869', Travel: '326ED3', Visit: '8661C8', Flight: '1592B2', Other: 'C95680' }
type Row = { title: string; time: string; kind?: Activity['kind']; href?: string; address?: string; notes?: string; stay?: Stay }
type Line = { text: string; size: number; color: string; bold: boolean; href?: string }
type Page = ReturnType<ReturnType<typeof documentPdf>['page']>

function arrow(page: Page, x: number, y: number) {
  page.line(x, y, x + 6, y - 6, blue, 1.2)
  page.line(x + 1, y - 6, x + 6, y - 6, blue, 1.2)
  page.line(x + 6, y - 6, x + 6, y - 1, blue, 1.2)
}

export function itineraryPdf(trip: Trip) {
  const doc = documentPdf(width, height)
  const pages: Page[] = []
  const total = lengthOf(trip.start, trip.end)
  const start = 80, bottom = height - 38
  const labelX = margin + 101, labelWidth = right - labelX - 18
  let y = start
  let page = newPage()
  function newPage() {
    y = start
    const p = doc.page()
    pages.push(p)
    p.text(trip.title, margin, 39, 23, ink, true, right - margin - 78)
    p.text(range(trip.start, trip.end), margin, 57, 11, muted)
    p.text(total + (total === 1 ? ' day' : ' days'), right - 56, 39, 12, blue, true)
    p.text('Full details', right - 56, 57, 10, muted)
    p.rect(margin, 68, right - margin, 1.2, blue)
    return p
  }

  function layout(row: Row) {
    const lines: Line[] = []
    function add(value: string, size: number, color: string, bold = false, href?: string) {
      const style = { size, color, bold, href }
      let text = ''
      for (const word of value.trim().split(/\s+/)) {
        const next = text ? text + ' ' + word : word
        if (doc.measure(next, size, bold) <= labelWidth) {
          text = next
          continue
        }
        if (text) lines.push({ text, ...style })
        text = ''
        for (const c of word) {
          if (text && doc.measure(text + c, size, bold) > labelWidth) {
            lines.push({ text, ...style })
            text = ''
          }
          text += c
        }
      }
      if (text) lines.push({ text, ...style })
    }

    add(row.title, 12, row.time ? ink : muted, !!row.stay, row.href)
    if (row.address) add(row.address.replaceAll('→', '›'), 10, muted, false, row.href)
    if (row.stay) {
      const { paid, cost } = row.stay
      const status = paid === undefined ? '' : paid ? 'Paid' : 'Unpaid'
      const payment = [status, cost?.trim()].filter(Boolean).join(' · ')
      if (payment) add(payment, 10, paid === undefined ? ink : paid ? '087056' : '9C4816', true)
    }
    if (row.notes) {
      for (const paragraph of row.notes.split(/[\r\n]+/)) {
        for (const part of paragraph.split(/(https?:\/\/\S+)/i)) {
          if (!part.trim()) continue
          const href = webLink(part.replace(/[.,;!]+$/, ''))?.href
          add(part, 10, href ? blue : muted, false, href)
        }
      }
    }
    return { ...row, lines, size: lines.reduce((sum, line) => sum + line.size + 2, 6) }
  }

  // A trip may have a very long stretch of empty dates. Only expand planned days in that case.
  const numbers = total <= 366 ? Array.from({ length: total }, (_, i) => i)
    : [...new Set([0, ...Object.keys(trip.days).map(Number), total - 1])].filter(i => i >= 0 && i < total).sort((a, b) => a - b)
  for (const index of numbers) {
    const { iso, events, stay, place, cityUrl } = agenda(trip, index)
    const rows: Row[] = events.map(event => ({
      title: [event.flightCode, event.title].filter(Boolean).join(' · '),
      kind: event.kind, time: clock(event.start) + ' – ' + clock(event.end), href: event.href,
      address: event.address !== event.title && event.address !== place?.city ? event.address : undefined,
      notes: event.notes,
    }))
    if (stay) rows.push({ title: stay.name, time: 'Overnight', href: stay.href, stay, notes: stay.notes })
    if (!rows.length) rows.push({ title: 'No plans yet', time: '' })
    const entries = rows.map(layout)
    const head = 30
    function heading(continued = false) {
      const name = place?.city ?? 'Day ' + (index + 1)
      page.rect(margin, y + 3, 26, 19, 'E5EDFF')
      page.text(pad(index + 1), margin + 6, y + 16, 10.5, blue, true, 15)
      page.text(dayLabel(iso), margin + 33, y + 17, 10.5, muted, false, 63)
      page.text(name + (continued ? ' (continued)' : ''), labelX, y + 18, 15, ink, true, right - labelX - 18)
      if (cityUrl) {
        arrow(page, right - 10, y + 15)
        page.link(labelX - 3, y, right - labelX + 3, 24, cityUrl)
      }
      y += head
    }

    // Keep a day together if it fits. Longer days can use the space left on this page.
    const capacity = bottom - start - head
    const block = entries.reduce((sum, row) => sum + row.size, 0)
    const minimum = (size: number) => size > capacity ? 60 : size
    const required = block <= capacity ? block : minimum(entries[0].size)
    if (y + head + required > bottom) page = newPage()
    heading()
    for (const row of entries) {
      if (y + minimum(row.size) > bottom) {
        page = newPage()
        heading(true)
      }
      const background = row.stay ? 'EFF5FB' : 'FFFFFF'
      let from = 0
      while (from < row.lines.length) {
        if (from) {
          page = newPage()
          heading(true)
        }
        let end = from
        let size = 6
        while (end < row.lines.length && y + size + row.lines[end].size + 2 <= bottom) {
          size += row.lines[end++].size + 2
        }
        if (row.stay) page.rect(margin, y, right - margin, size, background)
        if (row.kind) page.rect(margin + 1, y + 6, 3, 9, colors[row.kind])
        page.text(row.time, margin + 10, y + 14, 10.5, muted, !!row.stay)
        let linkTop = y
        for (let i = from; i < end; i++) {
          const line = row.lines[i]
          if (line.href && linkTop === y) arrow(page, right - 10, y + 13)
          y += line.size + 2
          page.text(line.text, labelX, y, line.size, line.color, line.bold, labelWidth, background)
          if (i + 1 === end || line.href !== row.lines[i + 1].href) {
            if (line.href) page.link(labelX - 3, linkTop, right - labelX + 3, y - linkTop + (i + 1 === end ? 6 : 0), line.href)
            linkTop = y
          }
        }
        y += 6
        from = end
      }
    }
    y += 13
  }
  for (const [i, p] of pages.entries()) {
    p.rect(margin, height - 32, right - margin, .7, rule)
    p.text('Local times', margin, height - 15, 9.5, muted)
    arrow(p, margin + 66, height - 15)
    p.text('Open link', margin + 79, height - 15, 9.5, muted)
    p.text((i + 1) + ' / ' + pages.length, right - 34, height - 15, 10, muted, false, 34)
    p.finish()
  }
  return doc.bytes()
}

export function downloadPdf(trip: Trip) {
  const bytes = itineraryPdf(trip)
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
  const anchor = document.createElement('a')
  anchor.href = url
  const title = trip.title.replace(/[\\/:*?"<>|\x00-\x1F]/g, ' ').trim() || 'Trip'
  anchor.download = title + ' - ' + trip.start + ' - Full details.pdf'
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
