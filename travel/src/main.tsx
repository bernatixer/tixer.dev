import { createRoot } from 'react-dom/client'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Cloud } from 'lucide-react'
import { Planner } from './Planner'
import { accountKey, guestKey, readGuest, type Book } from './guest'
import './styles.css'
import './account.css'

const key = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY
const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5555/api'
const Account = lazy(() => import('./Account'))

function Guest() {
  const [book, setBook] = useState(readGuest)
  const [error, setError] = useState(false)
  useEffect(() => {
    function otherTab(e: StorageEvent) {
      if (e.key === guestKey || e.key === null) setBook(readGuest())
    }
    window.addEventListener('storage', otherTab)
    return () => window.removeEventListener('storage', otherTab)
  }, [])
  if (!book) return <main className="problem">We couldn’t read your saved trips. Check your browser’s site storage and reload.</main>
  function store(data: Book) {
    setBook(data)
    try { localStorage.setItem(guestKey, JSON.stringify(data)); setError(false) }
    catch { setError(true) }
  }
  const warning = error && <div role="alert" className="warning">Changes are only in memory. Keep this tab open. <button onClick={() => store(book)}>Retry save</button></div>
  const tools = key && <div className="account-tools">
    <a className="cloud-button" href="/sign-in" title="Sign in to sync and share trips"><Cloud /> Sign in</a>
  </div>
  return <Planner {...book} tools={tools} warning={warning}
    save={next => store({ ...book, trips: book.trips.map(t => t.id === next.id ? next : t) })}
    create={next => store({ trips: [next, ...book.trips], active: next.id })}
    select={active => store({ ...book, active })}
    remove={async trip => store({ trips: book.trips.filter(t => t.id !== trip.id) })} />
}

function start() {
  const join = location.pathname === '/join'
  if (join && location.hash && !location.hash.startsWith('#/')) {
    const token = location.hash.slice(1)
    history.replaceState(null, '', '/join')
    if (/^[a-f0-9-]{36}$/i.test(token)) sessionStorage.setItem('trip.invite', token)
    else sessionStorage.removeItem('trip.invite')
  }
  let returning = false
  try { returning = localStorage.getItem(accountKey) === '1' } catch { /* Guest storage reports the error. */ }
  if (!key || (!join && location.pathname !== '/sign-in' && !returning)) return <Guest />
  return <Suspense fallback={<main className="welcome">Opening Trip…</main>}>
    <Account publishableKey={key} apiUrl={apiUrl.replace(/\/$/, '')} />
  </Suspense>
}

createRoot(document.getElementById('root')!).render(start())
