import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, LoaderCircle, RotateCcw } from 'lucide-react'
import { signOut } from 'firebase/auth'
import { auth, listen, patch, stamp } from './firebase/app'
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
import Gallery from './sections/Gallery'
import {
  BudgetForm, ContributionForm, EventForm, NoteForm, SavingsForm, TaskForm, TransactionForm,
} from './components/Forms'
import { Button } from './components/UI'
import { memberUid, monthKey, normalizeMember } from './lib/utils'

const SECTIONS = ['home', 'calendar', 'notes', 'budget', 'tasks', 'gallery', 'settings']
const currentSection = () => {
  const value = window.location.hash.replace(/^#\/?/, '')
  return SECTIONS.includes(value) ? value : 'home'
}

export default function App() {
  const { user, profile, loading: authLoading, error: authError, retry } = useAuthProfile()
  const householdId = profile?.householdId
  const [section, setSection] = useState(currentSection)
  const { data, loading: dataLoading, error: dataError } = useHouseholdData(householdId, section)
  const [form, setForm] = useState(null)
  const [meta, setMeta] = useState({})
  const [metaError, setMetaError] = useState('')
  const [connected, setConnected] = useState(true)
  const [themeOverride, setThemeOverride] = useState(null)
  const repairAttempt = useRef('')
  const hiddenSections = useMemo(() => (
    Array.isArray(profile?.preferences?.hiddenSections)
      ? profile.preferences.hiddenSections.filter((id) => ['calendar', 'notes', 'budget', 'tasks', 'gallery'].includes(id))
      : []
  ), [profile?.preferences?.hiddenSections])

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
    const member = (data.members || []).map(normalizeMember).find((item) => item.uid === user.uid) || {}
    return {
      ...profile, ...member, uid: user.uid, name: member.name || profile.name,
      email: user.email, householdId,
    }
  }, [user, profile, data.members, householdId])

  const partner = useMemo(() => {
    if (!user) return null
    const nameFor = (uid) => (data.notes || []).find((item) => item.author === uid && item.authorName)?.authorName || ''
    const others = (data.members || [])
      .map(normalizeMember)
      .filter((member) => member.uid && member.uid !== user.uid)
    const direct = others.find((member) => member.name) || others[0]
    if (direct) return { ...direct, name: direct.name || nameFor(direct.uid) || 'Your partner' }

    // Older households can be missing a member record entirely. Fall back to
    // anyone who has clearly acted inside this household so notes still work.
    const candidates = [
      meta.createdBy,
      ...(data.notes || []).map((item) => item.author),
      ...(data.activity || []).map((item) => item.actor),
      ...(data.presence || []).map((item) => item.id),
    ].filter((value) => (
      value && typeof value === 'string' && value !== 'shared'
      && value !== 'system' && value !== user.uid
    ))
    const uid = candidates[0]
    if (!uid) return null
    return { uid, id: uid, name: nameFor(uid) || 'Your partner', inferred: true }
  }, [user, data.members, data.notes, data.activity, data.presence, meta.createdBy])

  // Repair a household that is missing the signed-in member's record, so the
  // other person can see them as their partner.
  useEffect(() => {
    if (!householdId || !user || !profile || !Array.isArray(data.members)) return
    if (data.members.some((member) => memberUid(member) === user.uid)) return
    const attemptKey = `${householdId}:${user.uid}`
    if (repairAttempt.current === attemptKey) return
    repairAttempt.current = attemptKey
    patch(`households/${householdId}/members/${user.uid}`, {
      uid: user.uid,
      name: profile.name || user.displayName || (user.email || '').split('@')[0] || 'Member',
      email: user.email || '',
      photoURL: profile.photoURL || '',
      role: meta.createdBy === user.uid ? 'owner' : 'member',
      joinedAt: stamp(),
    }).catch(() => {})
  }, [householdId, user, profile, data.members, meta.createdBy])

  const navigate = (next) => {
    if (!SECTIONS.includes(next)) return
    const destination = hiddenSections.includes(next) ? 'home' : next
    window.location.hash = `/${destination}`
    setSection(destination)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  useEffect(() => {
    if (!hiddenSections.includes(section)) return
    window.location.hash = '/home'
    setSection('home')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [hiddenSections, section])

  const openForm = (type, options = {}) => setForm({ type, ...options })

  const value = useMemo(() => ({
    user, profile, me, partner, household: meta, householdId, data, section, hiddenSections, navigate,
    openForm, online: connected, setTheme: setThemeOverride,
  }), [user, profile, me, partner, meta, householdId, data, section, hiddenSections, connected])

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
          <div className="auth-error" role="alert" style={{ marginBottom: 16 }}><AlertCircle size={15} style={{ verticalAlign: -3, marginRight: 6 }} />{authError || dataError || metaError}. If this says permission denied, the database rules need to be published in the Firebase console.</div>
        )}
        {section === 'home' && <Home />}
        {section === 'calendar' && <Calendar />}
        {section === 'notes' && <Notes />}
        {section === 'budget' && <Budget />}
        {section === 'tasks' && <Tasks />}
        {section === 'gallery' && <Gallery />}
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
        <span className="brand__mark" style={{ margin: '0 auto 18px' }}><LoaderCircle size={19} className="loading-spinner" /></span>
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
          <div className="auth-error" role="alert">{message}</div>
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
