import { useRef, useState } from 'react'
import { Check, Pencil, Plug, Plus, Shirt, SoapDispenserDroplet, Tickets, Trash2, Umbrella, X } from 'lucide-react'
import { groups, uid, type Item, type Trip } from './model'
import { SpotlightCard } from './bits/SpotlightCard'
import { clickSpark } from './bits/ClickSpark'

const icons = [Tickets, Shirt, SoapDispenserDroplet, Plug, Umbrella]

function NewItem({ group, add }: { group: Item['group']; add: (item: Item) => void }) {
  const input = useRef<HTMLInputElement>(null)
  function commit() {
    const field = input.current!
    const title = field.value.trim()
    field.value = ''
    if (title) add({ id: uid(), title, group, packed: false })
  }
  return <form className="add-item" onSubmit={e => {
    e.preventDefault()
    commit()
    input.current?.focus()
    requestAnimationFrame(() => input.current?.scrollIntoView({ block: 'nearest' }))
  }} onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget)) commit()
  }}>
    <input ref={input} aria-label={'Add item to ' + group} maxLength={100} placeholder="Add item" autoComplete="off"
      enterKeyHint="next" onKeyDown={e => {
        if (e.key === 'Escape') { e.currentTarget.value = ''; e.currentTarget.blur() }
      }} />
    <button type="submit" aria-label={'Add to ' + group} onMouseDown={e => e.preventDefault()}><Plus /></button>
  </form>
}

function EditItem({ item, cancel, save, remove }: {
  item: Item; cancel: () => void; save: (item: Item) => void; remove: () => void
}) {
  const [title, setTitle] = useState(item.title)
  const [group, setGroup] = useState(item.group)
  return <form className="edit-item" onSubmit={e => {
    e.preventDefault()
    if (title.trim()) save({ ...item, title: title.trim(), group })
  }} onKeyDown={e => { if (e.key === 'Escape') cancel() }}>
    <input autoFocus aria-label="Item name" required maxLength={100} value={title}
      onFocus={e => e.currentTarget.select()} onChange={e => setTitle(e.target.value)} />
    <select aria-label="Category" value={group} onChange={e => setGroup(e.target.value as Item['group'])}>
      {groups.map(g => <option key={g}>{g}</option>)}
    </select>
    <div>
      <button type="button" className="icon" aria-label={'Delete ' + item.title} title="Delete item" onClick={remove}><Trash2 /></button>
      <button type="button" className="icon" aria-label="Cancel" title="Cancel" onClick={cancel}><X /></button>
      <button type="submit" aria-label="Save item" disabled={!title.trim()}><Check />Save</button>
    </div>
  </form>
}

export function Packing({ trip, save }: { trip: Trip; save: (trip: Trip) => void }) {
  const [editing, setEditing] = useState<string>()
  const [hide, setHide] = useState(false)
  const { items } = trip
  const packed = items.filter(i => i.packed).length
  const update = (next: Item) => save({ ...trip, items: items.map(i => i.id === next.id ? next : i) })
  return <section className="packing">
    <div className="pack-header">
      <strong aria-live="polite">{packed === items.length && packed ? 'All packed!' : packed + ' of ' + items.length + ' packed'}</strong>
      <progress aria-label="Packed items" max={items.length || 1} value={packed} />
      <label className="hide"><input type="checkbox" checked={hide} onChange={e => setHide(e.target.checked)} /> Hide packed</label>
    </div>
    <div className="lists">
      {groups.map((group, i) => {
        const list = items.filter(row => row.group === group)
        const Icon = icons[i]
        return <SpotlightCard key={group} className="list">
          <h3><Icon />{group}<small>{list.filter(row => row.packed).length} / {list.length}</small></h3>
          {list.filter(row => !hide || !row.packed).map(row => editing === row.id
            ? <EditItem key={row.id} item={row} cancel={() => setEditing(undefined)}
                save={item => { update(item); setEditing(undefined) }}
                remove={() => {
                  save({ ...trip, items: items.filter(r => r.id !== row.id) })
                  setEditing(undefined)
                }} />
            : <div key={row.id} className="pack-item">
                <button type="button" className="check" role="checkbox" aria-checked={row.packed} onClick={e => {
                  if (!row.packed && !hide) clickSpark(e.currentTarget.firstElementChild as HTMLElement)
                  update({ ...row, packed: !row.packed })
                }}>
                  <span>{row.packed && <Check />}</span>{row.title}
                </button>
                <button type="button" className="icon" aria-label={'Edit ' + row.title} onClick={() => setEditing(row.id)}><Pencil /></button>
              </div>)}
          <NewItem group={group} add={item => save({ ...trip, items: [...items, item] })} />
        </SpotlightCard>
      })}
    </div>
  </section>
}
