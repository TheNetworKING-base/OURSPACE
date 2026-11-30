import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, RotateCcw } from 'lucide-react'
import { signOut } from 'firebase/auth'
import { auth, listen } from './firebase/app'
import { useAuthProfile, useHouseholdData, usePresence } from './lib/hooks'
import { AppContext } from './lib/context'
import { AuthScreen, HouseholdSetup } from './sections/Auth'
import Shell from './components/Shell'
import Home from './sections/Home'
import Calendar from './sections/Calendar'
import Notes from './sections/Notes'
import Budget from './sections/Budget'
import Tasks from './sections/Tasks'
import Settings from './sections/Settings'
import {
  BudgetForm, ContributionForm, EventForm, NoteForm, SavingsForm, TaskForm, TransactionForm,
} from './components/Forms'
import { Button } from './components/UI'
import { monthKey } from './lib/utils'

const SECTIONS = ['home', 'calendar', 'notes', 'budget', 'tasks', 'settings']
const currentSection = () => {
  const value = window.location.hash.replace(/^#\/?/, '')
  return SECTIONS.includes(value) ? value : 'home'
}

export default function App() {
  const { user, profile, loading: authLoading, error: authError, retry } = useAuthProfile()
  const householdId = profile?.householdId
  const { data, loading: dataLoading, error: dataError } = useHouseholdData(householdId)
  const [section, setSection] = useState(currentSection)
  const [form, setForm] = useState(null)
  const [meta, setMeta] = useState({})
  const [metaError, setMetaError] = useState('')
  const [connected, setConnected] = useState(true)
  const [themeOverride, setThemeOverride] = useState(null)

  usePresence(householdId, user?.uid)

  useEffect(() => {
    const onHash = () => setSection(currentSection())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => listen('.info/connected', (snapshot) => setConnected(Boolean(snapshot.val()))), [])

  useEffect(() => {
    if (!householdId) { setMeta({}); setMetaError(''); return undefined }
    setMetaError('')
    return listen(`households/${householdId}`, (snapshot) => {
      const value = snapshot.val() || {}
      setMeta({ name: value.name, inviteCode: value.inviteCode, createdBy: value.createdBy })
      setMetaError('')
    }, (err) => setMetaError(err?.message || 'Unable to read this household'))
  }, [householdId])

  const theme = themeOverride || profile?.preferences?.theme || 'light'
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.dataset.accent = profile?.preferences?.accent || 'sage'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#1b1e1c' : '#f7f5f1')
  }, [theme, profile?.preferences?.accent])

  const me = useMemo(() => {
    if (!user || !profile) return null
    const member = (data.members || []).find((item) => item.id === user.uid) || {}
    return { ...profile, ...member, uid: user.uid, email: user.email, householdId }
  }, [user, profile, data.members, householdId])

  const partner = useMemo(() => {
    if (!user) return null
    const member = (data.members || []).find((item) => item.id !== user.uid)
    return member || null
  }, [user, data.members])

  const navigate = (next) => {
    if (!SECTIONS.includes(next)) return
    window.location.hash = `/${next}`
    setSection(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const openForm = (type, options = {}) => setForm({ type, ...options })

  const value = useMemo(() => ({
    user, profile, me, partner, household: meta, householdId, data, section, navigate,
    openForm, online: connected, setTheme: setThemeOverride,
  }), [user, profile, me, partner, meta, householdId, data, section, connected])

  if (authLoading) return <LoadingScreen label="Opening your space…" />
  if (authError && !profile) return <ErrorScreen message={authError} onRetry={retry} />
  if (!user) return <AuthScreen />
  if (!profile) return <LoadingScreen label="Loading your profile…" />
  if (!householdId) return <HouseholdSetup user={user} profile={profile} onLogout={() => signOut(auth)} />
  if (dataLoading) return <LoadingScreen label="Syncing your household…" />

  const closeForm = () => setForm(null)
  const key = form ? `${form.type}-${form.item?.id || ''}-${JSON.stringify(form.initial || '')}-${form.initialGoalId || ''}` : ''

  return (
    <AppContext.Provider value={value}>
      <Shell>
        {(authError || dataError || metaError) && (
          <div className="auth-error" style={{ marginBottom: 16 }}><AlertCircle size={15} style={{ verticalAlign: -3, marginRight: 6 }} />{authError || dataError || metaError}. If this says permission denied, the database rules need to be published in the Firebase console.</div>
        )}
        {section === 'home' && <Home />}
        {section === 'calendar' && <Calendar />}
        {section === 'notes' && <Notes />}
        {section === 'budget' && <Budget />}
        {section === 'tasks' && <Tasks />}
        {section === 'settings' && <Settings />}
      </Shell>
      {form?.type === 'event' && <EventForm key={key} open onClose={closeForm} householdId={householdId} me={me} partner={partner} events={data.calendar || []} item={form.item} initial={form.initial} />}
      {(form?.type === 'note' || form?.type === 'partnerNote') && <NoteForm key={key} open onClose={closeForm} householdId={householdId} me={me} partner={partner} item={form.item} initial={form.type === 'partnerNote' ? { ...form.initial, kind: 'partner' } : form.initial} />}
      {(form?.type === 'expense' || form?.type === 'income') && <TransactionForm key={key} open onClose={closeForm} householdId={householdId} me={me} partner={partner} item={form.item} initial={{ ...form.initial, kind: form.type }} />}
      {form?.type === 'task' && <TaskForm key={key} open onClose={closeForm} householdId={householdId} me={me} partner={partner} item={form.item} initial={form.initial} />}
      {form?.type === 'savings' && <SavingsForm key={key} open onClose={closeForm} householdId={householdId} me={me} item={form.item} />}
      {form?.type === 'contribution' && <ContributionForm key={key} open onClose={closeForm} householdId={householdId} me={me} partner={partner} goals={data.savings || []} initialGoalId={form.initialGoalId} />}
      {form?.type === 'budget' && <BudgetForm key={key} open onClose={closeForm} householdId={householdId} me={me} month={monthKey()} item={form.item} />}
    </AppContext.Provider>
  )
}

function LoadingScreen({ label }) {
  return (
    <div className="auth-screen" style={{ placeItems: 'center' }}>
      <div className="center">
        <span className="brand__mark" style={{ margin: '0 auto 18px' }}><AlertCircle size={19} /></span>
        <p className="muted">{label}</p>
        <button type="button" className="card__link" style={{ marginTop: 12 }} onClick={() => window.location.reload()}>Reload page</button>
      </div>
    </div>
  )
}

function ErrorScreen({ message, onRetry }) {
  return (
    <div className="auth-screen">
      <main className="auth-panel">
        <div className="auth-card">
          <span className="brand__mark" style={{ marginBottom: 22 }}><AlertCircle size={19} /></span>
          <h1>Couldn't open your space</h1>
          <p>Firebase did not finish connecting. This is usually a connection issue, a database rule, or a missing authorised domain.</p>
          <div className="auth-error">{message}</div>
          <div className="stack" style={{ gap: 9 }}>
            <Button className="btn--block" icon={RotateCcw} onClick={onRetry}>Try again</Button>
            <Button variant="secondary" className="btn--block" onClick={() => window.location.reload()}>Reload page</Button>
          </div>
          <div className="auth-note">On GitHub Pages: add <strong>{window.location.hostname}</strong> under Firebase → Authentication → Settings → Authorized domains. Also paste the database rules into Realtime Database → Rules.</div>
        </div>
      </main>
    </div>
  )
}
