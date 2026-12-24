import { createRoot } from 'react-dom/client'
import { FinanceExperience } from '../src/finance/FinanceApp'
import '../src/styles/focus.css'

// Dev test entry only: production always binds the provider to a real Clerk session.
createRoot(document.getElementById('root')!).render(<FinanceExperience getToken={async () => {
  const response = await fetch('http://localhost:5556/__test/token')
  return (await response.json()).token
}} />)
