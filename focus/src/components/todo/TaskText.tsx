import type { ReactNode } from 'react'

// Match Markdown first so a URL inside a label or target only becomes one link.
const links = /\[([^\]\n]+)\]\(((?:[^\s()]|\([^\s()]*\))+)\)|\b(?:https?:\/\/|www\.)(?:[^\s<>()"']|\([^\s()]*\))+/gi

export function TaskText({ text }: { text: string }) {
  const parts: ReactNode[] = []
  let cursor = 0
  for (const match of text.matchAll(links)) {
    const [raw, label, target] = match
    const visible = label ?? raw.replace(/[.,!?;:\]}’”]+$/, '')
    const href = target ?? (/^www\./i.test(visible) ? 'https://' + visible : visible)
    if (!/^(https?:\/\/|mailto:)/i.test(href) || !URL.canParse(href)) continue

    const start = match.index
    parts.push(text.slice(cursor, start))
    parts.push(
      <a key={start} className="task-link" href={href} target="_blank" rel="noopener noreferrer"
        title={href} onClick={event => event.stopPropagation()}>
        {visible}
      </a>
    )
    cursor = start + (label ? raw.length : visible.length)
  }
  return <>{parts}{text.slice(cursor)}</>
}
