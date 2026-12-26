import { useEffect, useState } from 'react'
import { Check, Copy, Link2, Link2Off, UserMinus } from 'lucide-react'
import { message, TripError, type Api } from './cloud'
import { Popover } from './Popover'

type Sharing = { expires: string | null; members: { id: string; name: string }[] }

export function ShareTrip({ anchor, close, id, api }: {
  anchor: HTMLElement; close: () => void; id: string; api: Api
}) {
  const [info, setInfo] = useState<Sharing>()
  const [link, setLink] = useState('')
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState('')
  const path = '/' + id
  const active = info?.expires && Date.parse(info.expires) > Date.now()
  async function run(action: () => Promise<void>) {
    setError('')
    setBusy(true)
    try { await action() }
    catch (e) { setError(message(e)) }
    finally { setBusy(false) }
  }
  async function load() { setInfo(await api<Sharing>(path + '/sharing')) }
  useEffect(() => { void run(load) }, [id])
  async function generate() {
    const { token, expires } = await api<{ token: string; expires: string }>(path + '/invite', 'POST')
    setInfo({ ...info!, expires })
    setLink(location.origin + '/join#' + token)
    setCopied(false)
  }
  async function revoke(member?: string) {
    await api(path + (member ? '/members/' + member : '/invite'), 'DELETE')
    setLink('')
    setRemoving('')
    await load()
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setError('')
    } catch { setError('Select the link and copy it manually.') }
  }

  return <Popover anchor={anchor} side="below" title="Share trip" close={close} className="share-panel">
    <div className="share-content">
      <p>Anyone with the link can sign in and edit the itinerary, stay details and packing list.</p>
      {link && <label>Invite link<input readOnly value={link} onFocus={e => e.target.select()} /></label>}
      {info && <button className="primary" disabled={busy} onClick={() => link ? copy() : run(generate)}>
        {link ? copied ? <><Check /> Copied</> : <><Copy /> Copy link</> :
          <><Link2 />{active ? 'Replace invite link' : 'Create invite link'}</>}
      </button>}
      {active ? <>
        <small>Expires {new Date(info!.expires!).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}.
          {!link && ' A new link will replace the old one.'}</small>
        <button className="quiet" disabled={busy} onClick={() => run(() => revoke())}><Link2Off /> Turn off link</button>
      </> : info && <small>Links expire after 7 days.</small>}
      {info?.members.map(member => <div className="member" key={member.id}>
        <span>{member.name}</span>
        {removing === member.id ? <>
          <button className="quiet" onClick={() => setRemoving('')}>Cancel</button>
          <button className="remove" disabled={busy} onClick={() => run(() => revoke(member.id))}>Remove</button>
        </> : <button className="icon" aria-label={'Remove ' + member.name} onClick={() => setRemoving(member.id)}><UserMinus /></button>}
      </div>)}
      {removing && active && <small>Removing someone also turns off the invite link.</small>}
      {error && <p role="alert">{error}</p>}
      {!info && !error && <small>Checking access…</small>}
      {!info && error && <button className="quiet" onClick={() => run(load)}>Retry</button>}
    </div>
  </Popover>
}

export function Invitation({ api, firstName, account, joined }: {
  api: Api; firstName: string; account: string; joined: (id?: string) => void
}) {
  const [name, setName] = useState(firstName.slice(0, 80))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const token = sessionStorage.getItem('trip.invite')
  async function join() {
    if (!name.trim() || busy) return
    setBusy(true)
    try {
      const result = await api<{ id: string }>('/join', 'POST', { token, name })
      joined(result.id)
    } catch (e) {
      setError(e instanceof TripError && [400, 404].includes(e.status) ? 'This link is invalid or expired. Ask the owner for a new one.' : message(e))
      setBusy(false)
    }
  }
  return <main className="welcome">
    <form className="account-page" onSubmit={e => { e.preventDefault(); void join() }}>
      <h1>Join a trip</h1>
      {token ? <>
        <p>Signed in as {account}. You’ll share the itinerary and packing list.</p>
        <label>Name shown to the trip owner
          <input required autoComplete="given-name" maxLength={80} value={name} onChange={e => setName(e.target.value)} />
        </label>
        <button disabled={busy || !name.trim()} className="primary">Join trip</button>
      </> : <p>This link is incomplete. Ask the owner for a new one.</p>}
      {error && <p role="alert">{error}</p>}
      <button type="button" disabled={busy} className="quiet" onClick={() => joined()}>Back to my trips</button>
    </form>
  </main>
}
