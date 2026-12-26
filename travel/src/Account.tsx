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
  if (!isLoaded || !session) {
    return <main className="welcome auth-page">
      <div>
        {isLoaded ? <SignIn routing="hash" withSignUp forceRedirectUrl="/sign-in" signUpForceRedirectUrl="/sign-in" /> :
          <p>Opening sign-in…</p>}
        <button className="quiet" onClick={guest}>Continue as guest</button>
      </div>
    </main>
  }
  const user = session.user
  const account = user.primaryEmailAddress?.emailAddress || user.fullName || user.username || 'Traveler'
  const api = client(apiUrl, async () => {
    if (clerk.session?.id !== session.id) return null
    return session.getToken()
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
  return <ClerkProvider publishableKey={publishableKey} telemetry={false}>
    <Session apiUrl={apiUrl} />
  </ClerkProvider>
}
