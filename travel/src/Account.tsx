import { useEffect, useState } from 'react'
import { ClerkProvider, SignIn, useClerk, useSession } from '@clerk/react'
import { client } from './cloud'
import { accountKey } from './guest'
import { Invitation } from './Sharing'
import { SyncedPlanner } from './SyncedPlanner'

function guest() {
  localStorage.removeItem(accountKey)
  sessionStorage.removeItem('trip.invite')
  location.replace('/')
}

function Session({ apiUrl }: { apiUrl: string }) {
  const clerk = useClerk()
  const { isLoaded, session } = useSession()
  const [delayed, setDelayed] = useState(false)
  useEffect(() => {
    if (isLoaded) return
    const timer = setTimeout(() => setDelayed(true), 8000)
    return () => clearTimeout(timer)
  }, [isLoaded])
  if (!isLoaded || !session) {
    return <main className="welcome auth-page">
      <div>
        {isLoaded ? <SignIn routing="hash" withSignUp forceRedirectUrl="/sign-in" signUpForceRedirectUrl="/sign-in" /> :
          delayed ? <>
            <p role="alert">Sign-in is taking longer than usual.</p>
            <button className="primary" onClick={() => location.reload()}>Try again</button>
          </> : <p>Opening sign-in…</p>}
        <button className="quiet" onClick={guest}>Continue as guest</button>
      </div>
    </main>
  }
  const user = session.user
  const account = user.primaryEmailAddress?.emailAddress || user.fullName || user.username || 'Traveler'
  const api = client(apiUrl, async () => {
    const current = clerk.session
    if (current?.id !== session.id) return null
    return current.getToken()
  })
  return <SignedIn key={session.id} api={api} userId={user.id} account={account}
    firstName={user.firstName || user.username || ''} signOut={async () => {
      localStorage.removeItem(accountKey)
      try { await clerk.signOut({ redirectUrl: '/' }) }
      catch (error) { localStorage.setItem(accountKey, '1'); throw error }
    }} />
}

function SignedIn({ firstName, ...props }: React.ComponentProps<typeof SyncedPlanner> & { firstName: string }) {
  const [joining, setJoining] = useState(() => location.pathname === '/join' || !!sessionStorage.getItem('trip.invite'))
  const [offerImport] = useState(() => !joining && location.pathname === '/sign-in')
  const [joined, setJoined] = useState<string>()
  useEffect(() => {
    if (joining) return
    localStorage.setItem(accountKey, '1')
    if (location.pathname === '/sign-in' || location.pathname === '/join') history.replaceState(null, '', '/')
  }, [joining])
  if (joining) return <Invitation api={props.api} firstName={firstName} account={props.account} joined={id => {
    sessionStorage.removeItem('trip.invite')
    setJoined(id)
    setJoining(false)
  }} />
  return <SyncedPlanner {...props} joined={joined} offerImport={offerImport} />
}

export default function Account({ publishableKey, apiUrl }: { publishableKey: string; apiUrl: string }) {
  const invite = location.pathname === '/join' || !!sessionStorage.getItem('trip.invite')
  return <ClerkProvider publishableKey={publishableKey} telemetry={false}
    appearance={{ variables: {
      colorPrimary: '#295bce', colorForeground: '#16263d', fontFamily: 'Geist, Arial, sans-serif', borderRadius: '12px',
    } }}
    localization={{ signIn: { start: {
      titleCombined: invite ? 'Join a trip' : 'Continue to Trip',
      subtitleCombined: invite ? 'Sign in or create an account to accept your invitation.' : 'Sync your plans and share trips with friends.',
    } } }}>
    <Session apiUrl={apiUrl} />
  </ClerkProvider>
}
