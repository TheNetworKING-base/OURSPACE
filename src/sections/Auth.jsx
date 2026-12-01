import { useEffect, useState } from 'react'
import {
  ArrowLeft, ArrowRight, CalendarDays, Check, HeartHandshake, Home, LogOut, Mail, ShieldCheck, Sparkles, Wallet,
} from 'lucide-react'
import { getApps, initializeApp } from 'firebase/app'
import {
  createUserWithEmailAndPassword, getAuth, sendPasswordResetEmail, signInWithEmailAndPassword,
  signOut, updateProfile,
} from 'firebase/auth'
import { getDatabase, ref, set as setDatabase, update } from 'firebase/database'
import { app, auth, create, destroy, getInvite, makeCode, patch, stamp, write } from '../firebase/app'
import { Button, Field, Input, useToast } from '../components/UI'
import Landing from './Landing'

function Brand() {
  return (
    <div className="auth-art__brand">
      <span className="brand__mark"><Home size={19} /></span>
      <span>
        <span className="brand__name" style={{ display: 'block' }}>OURSPACE</span>
        <span className="brand__tag">A little space for us</span>
      </span>
    </div>
  )
}

const features = [
  { icon: CalendarDays, label: 'A calendar you both can rely on' },
  { icon: Wallet, label: 'Money, budgets and goals in one place' },
  { icon: HeartHandshake, label: 'Little notes that make everyday better' },
]

function friendlyError(err) {
  switch (err?.code) {
    case 'auth/unauthorized-domain':
      return `Add ${window.location.hostname} to Firebase → Authentication → Settings → Authorized domains, then try again.`
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is switched off. Enable it in Firebase → Authentication → Sign-in method.'
    case 'auth/invalid-email':
      return 'That email address is not valid.'
    case 'auth/weak-password':
      return 'Choose a stronger password with at least 6 characters.'
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact your household administrator.'
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return 'That username/email or password is incorrect.'
    case 'auth/user-not-found':
      return 'No account exists for those details yet. Create one first.'
    case 'auth/email-already-in-use':
      return 'That username/email already has an account. Sign in instead.'
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a little and try again.'
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.'
    default:
      return err?.message || 'Something went wrong'
  }
}

const JOIN_KEY = 'ourspace.partnerJoin'

const readJoin = () => {
  try {
    const value = JSON.parse(sessionStorage.getItem(JOIN_KEY) || 'null')
    return value?.householdId && value?.inviteCode ? value : null
  } catch { return null }
}

const publicAuthRoute = () => {
  if (typeof window === 'undefined') return ''
  const route = window.location.hash.replace(/^#\/?/, '')
  return route === 'login' || route === 'signup' ? route : ''
}

const usernameToEmail = (username) => {
  const slug = username.trim().toLowerCase().replace(/[^a-z0-9]/g, '') || 'member'
  return `${slug}@ourspace.app`
}

export function AuthScreen() {
  const [join] = useState(readJoin)
  const [mode, setMode] = useState(() => (join ? 'partner' : publicAuthRoute() === 'signup' ? 'register' : 'login'))
  const [showAuth, setShowAuth] = useState(() => Boolean(join) || Boolean(publicAuthRoute()))
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const toast = useToast()
  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }))
  const openAuth = (nextMode) => {
    setMode(nextMode)
    setError('')
    setSent(false)
    setShowAuth(true)
    if (!join) window.location.hash = nextMode === 'register' ? '/signup' : '/login'
  }
  const backToLanding = () => {
    if (join) return
    setMode('login')
    setShowAuth(false)
    setError('')
    setSent(false)
    window.location.hash = '/'
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  useEffect(() => {
    const syncPublicRoute = () => {
      if (join) return
      const route = publicAuthRoute()
      if (route) {
        setMode(route === 'signup' ? 'register' : 'login')
        setShowAuth(true)
      } else {
        setShowAuth(false)
      }
    }
    window.addEventListener('hashchange', syncPublicRoute)
    return () => window.removeEventListener('hashchange', syncPublicRoute)
  }, [join])
  const startSignup = () => {
    openAuth('register')
    if (window.innerWidth <= 900) {
      window.requestAnimationFrame(() => document.getElementById('auth-panel')?.scrollIntoView({ behavior: 'smooth' }))
    }
  }

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    const isPartner = mode === 'partner'
    const identifier = form.email.trim()
    if (mode === 'forgot' && !/^\S+@\S+\.\S+$/.test(identifier)) { setError('Enter the email address on your account'); return }
    if (mode === 'register' && !/^\S+@\S+\.\S+$/.test(identifier)) { setError('Enter a valid email address'); return }
    if (mode === 'login' && (!identifier || (identifier.includes('@') && !/^\S+@\S+\.\S+$/.test(identifier)))) {
      setError('Enter a valid username or email address')
      return
    }
    if (mode === 'login' && !identifier.includes('@') && (identifier.length < 2 || identifier.length > 40)) {
      setError('Enter your username or email address')
      return
    }
    if (mode === 'forgot') {
      setBusy(true)
      try { await sendPasswordResetEmail(auth, form.email.trim()); setSent(true) }
      catch (err) { setError(friendlyError(err)) }
      finally { setBusy(false) }
      return
    }
    if (!form.password) { setError('Enter your password'); return }
    if (mode === 'register' || isPartner) {
      if (form.name.trim().length < 2) { setError(isPartner ? 'Enter a username' : 'Enter your name'); return }
      if (isPartner && !/^[a-z0-9]{3,24}$/i.test(form.name.trim())) {
        setError('Use a username with 3–24 letters or numbers')
        return
      }
      if (form.password.length < 6) { setError('Use at least 6 characters for your password'); return }
      if (mode === 'register' && form.password !== form.confirm) { setError('Passwords do not match'); return }
    }
    setBusy(true)
    try {
      if (isPartner) {
        const username = form.name.trim()
        const email = usernameToEmail(username)
        const partnerApp = getApps().find((item) => item.name === 'partnerSetup') || initializeApp(app.options, 'partnerSetup')
        const setupAuth = getAuth(partnerApp)
        const setupDb = getDatabase(partnerApp)
        await signOut(setupAuth).catch(() => {})
        const credential = await createUserWithEmailAndPassword(setupAuth, email, form.password)
        const uid = credential.user.uid
        await updateProfile(credential.user, { displayName: username })
        await setDatabase(ref(setupDb, `users/${uid}`), {
          name: username, email: '', photoURL: '', householdId: join.householdId, createdAt: stamp(),
          preferences: { theme: 'light', notifications: true, currency: 'ZAR', accent: 'sage' },
        })
        try {
          await update(ref(setupDb, `households/${join.householdId}/members/${uid}`), {
            uid, name: username, email: '', photoURL: '', role: 'member', joinedAt: stamp(),
          })
        } catch (err) {
          await update(ref(setupDb, `users/${uid}`), { householdId: null }).catch(() => {})
          throw err
        }
        await update(ref(setupDb, `inviteCodes/${join.inviteCode}`), { seats: 2 }).catch(() => {})
        await signInWithEmailAndPassword(auth, email, form.password)
        sessionStorage.removeItem(JOIN_KEY)
        toast(`Welcome to ${join.name || 'your household'}`)
      } else if (mode === 'register') {
        const credential = await createUserWithEmailAndPassword(auth, form.email.trim(), form.password)
        await updateProfile(credential.user, { displayName: form.name.trim() })
        await write(`users/${credential.user.uid}`, {
          name: form.name.trim(), email: form.email.trim(), photoURL: '',
          householdId: null, createdAt: stamp(),
          preferences: { theme: 'light', notifications: true, currency: 'ZAR', accent: 'sage' },
        })
         toast('Welcome to OURSPACE')
      } else {
        const email = form.email.includes('@') ? form.email.trim() : usernameToEmail(form.email.trim())
        await signInWithEmailAndPassword(auth, email, form.password)
      }
    } catch (err) {
      setError(isPartner && err?.code === 'auth/email-already-in-use' ? 'That username is already taken'
        : mode === 'login' && !form.email.includes('@') && err?.code === 'auth/user-not-found' ? 'No account with that username yet'
        : friendlyError(err))
    } finally { setBusy(false) }
  }

  if (!showAuth && !join) {
    return <Landing onLogin={() => openAuth('login')} onStart={() => openAuth('register')} />
  }

  return (
    <div className="auth-screen">
      <aside className="auth-art">
        <div className="auth-art__top">
          <Brand />
          <span className="auth-art__badge"><i /> MADE FOR TWO</span>
        </div>

        <div className="auth-art__body">
          <div className="auth-art__copy">
            <span className="auth-art__eyebrow"><Sparkles size={13} /> A softer way to do life together</span>
            <h2>Make room for <em>what matters.</em></h2>
            <p>Bring plans, little reminders and the everyday details into one calm place you both call home.</p>
            <button type="button" className="auth-art__cta" onClick={startSignup}>
              Create your shared space <ArrowRight size={17} />
            </button>
            <span className="auth-art__promise"><ShieldCheck size={14} /> Private by design. Just the two of you.</span>
          </div>

          <div className="auth-preview" role="group" aria-label="A preview of the OURSPACE shared home">
            <div className="auth-preview__top">
              <div>
                <span className="auth-preview__kicker">YOUR SHARED SPACE</span>
                <strong>A week that feels lighter</strong>
              </div>
              <div className="auth-preview__avatars" aria-label="Two household members"><i>D</i><i>J</i></div>
            </div>
            <div className="auth-preview__event">
               <span className="auth-preview__date"><small>FRI</small><strong>16</strong></span>
              <span className="auth-preview__event-copy"><small>6:30 PM · PLANS</small><strong>Dinner at home</strong></span>
              <span className="auth-preview__together">TOGETHER</span>
            </div>
            <div className="auth-preview__bottom">
              <div className="auth-preview__tasks">
                <span className="auth-preview__section">A FEW LITTLE THINGS</span>
                <div><i className="is-done"><Check size={10} /></i><span>Water the plants</span></div>
                <div><i /><span>Pick up groceries</span></div>
              </div>
              <div className="auth-preview__note"><span>JUST A NOTE</span><strong>Saved you the last slice ♡</strong></div>
            </div>
          </div>
        </div>

        <div className="auth-art__features">
          {features.map(({ icon: Icon, label }) => (
            <div className="auth-art__feature" key={label}><span><Icon size={15} /></span>{label}</div>
          ))}
        </div>
      </aside>
      <main className="auth-panel" id="auth-panel">
        <div className="auth-card">
          {!join && <button type="button" className="auth-back" onClick={backToLanding}><ArrowLeft size={15} /> Back to OURSPACE</button>}
          <span className="auth-card__eyebrow">{mode === 'login' ? 'YOUR HOME, RIGHT WHERE YOU LEFT IT' : 'A GOOD THING STARTS HERE'}</span>
          <h1>{mode === 'partner' ? 'Add your profile' : mode === 'register' ? 'Create your space' : mode === 'forgot' ? 'Reset password' : 'Welcome back'}</h1>
          <p>{mode === 'partner' ? `Joining ${join?.name || 'your partner’s space'} — just a username and password.` : mode === 'register' ? 'Start your shared home in a few simple steps.' : mode === 'forgot' ? 'We will email you a link to get back in. Username-only profiles cannot receive reset emails.' : 'Sign in to see what the two of you have planned.'}</p>
          {error && <div className="auth-error" role="alert">{error}</div>}
          {sent && <div className="auth-note" role="status">Check your inbox for the password reset link.</div>}
          <form onSubmit={submit}>
            {(mode === 'register' || mode === 'partner') && (
              <Field label={mode === 'partner' ? 'Username' : 'Your name'} required><Input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder={mode === 'partner' ? 'Your username' : 'First name'} autoComplete={mode === 'partner' ? 'username' : 'given-name'} minLength={mode === 'partner' ? 3 : 2} maxLength={mode === 'partner' ? 24 : 80} required /></Field>
            )}
            {mode !== 'partner' && <Field label={mode === 'login' ? 'Email or username' : 'Email address'} required><Input type={mode === 'login' ? 'text' : 'email'} value={form.email} onChange={(e) => set('email', e.target.value)} placeholder={mode === 'login' ? 'you@example.com or username' : 'you@example.com'} autoComplete={mode === 'login' ? 'username' : 'email'} autoCapitalize="none" spellCheck={false} required /></Field>}
            {mode !== 'forgot' && (
              <Field label="Password" required><Input type="password" value={form.password} onChange={(e) => set('password', e.target.value)} placeholder="••••••••" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'login' ? undefined : 6} required /></Field>
            )}
            {mode === 'register' && (
              <Field label="Confirm password" required><Input type="password" value={form.confirm} onChange={(e) => set('confirm', e.target.value)} placeholder="••••••••" autoComplete="new-password" minLength={6} required /></Field>
            )}
            <Button type="submit" className="btn--block" disabled={busy} icon={ArrowRight}>
              {busy ? 'One moment…' : mode === 'partner' ? 'Add profile' : mode === 'register' ? 'Create account' : mode === 'forgot' ? 'Send reset link' : 'Sign in'}
            </Button>
          </form>
          <div className="auth-switch">
            {mode === 'login' && <>New here? <button type="button" onClick={() => { setMode('register'); setError('') }}>Create an account</button><br /><button type="button" onClick={() => { setMode('forgot'); setError('') }}>Forgot password?</button><br /><span className="small muted">Your partner? Sign in with your username too.</span></>}
            {mode === 'partner' && <><button type="button" onClick={() => { sessionStorage.removeItem(JOIN_KEY); setMode('login'); setError('') }}>Cancel and sign in instead</button></>}
            {mode !== 'login' && mode !== 'partner' && <><button type="button" onClick={() => { setMode('login'); setError(''); setSent(false) }}>Back to sign in</button></>}
          </div>
          <div className="auth-note"><ShieldCheck size={14} style={{ verticalAlign: -3, marginRight: 5 }} />Private by design — only the two members of your household can see your space.</div>
        </div>
      </main>
    </div>
  )
}

export function HouseholdSetup({ user, profile, onLogout }) {
  const [choice, setChoice] = useState(null)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  const finish = async (householdId, householdName, role = 'member') => {
    const memberPath = `households/${householdId}/members/${user.uid}`
    await patch(memberPath, {
      uid: user.uid, name: profile?.name || user.displayName || 'Member',
      email: user.email, photoURL: profile?.photoURL || '', role,
      joinedAt: stamp(),
    })
    try {
      await patch(`users/${user.uid}`, { householdId })
    } catch (err) {
      if (role !== 'owner') await destroy(memberPath).catch(() => {})
      throw err
    }
    toast(`Welcome to ${householdName}`)
  }

  const createHousehold = async (event) => {
    event.preventDefault()
    if (name.trim().length < 2) { setError('Give your household a name'); return }
    setBusy(true)
    setError('')
    let householdIdToClean = ''
    let inviteCodeToClean = ''
    try {
      const inviteCode = makeCode()
      inviteCodeToClean = inviteCode
      const owner = {
        uid: user.uid, name: profile?.name || user.displayName || 'Member',
        email: user.email || '', photoURL: profile?.photoURL || '', role: 'owner', joinedAt: stamp(),
      }
      const id = await create('households', {
        name: name.trim(), inviteCode, createdBy: user.uid, createdAt: stamp(),
        members: { [user.uid]: owner },
      })
      householdIdToClean = id
      await write(`inviteCodes/${inviteCode}`, { householdId: id, name: name.trim(), seats: 1, createdAt: stamp() })
      await finish(id, name.trim(), 'owner')
    } catch (err) {
      if (householdIdToClean) await destroy(`households/${householdIdToClean}`).catch(() => {})
      if (inviteCodeToClean) await destroy(`inviteCodes/${inviteCodeToClean}`).catch(() => {})
      setError(err?.code === 'PERMISSION_DENIED' ? 'Permission denied — the database rules need publishing once. Open the Firebase console, paste the rules from the repo, then try again.' : err?.message || 'Could not create your household')
    }
    finally { setBusy(false) }
  }

  const joinHousehold = async (event) => {
    event.preventDefault()
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code.trim().toUpperCase())) { setError('Enter the 6-character invitation code'); return }
    setBusy(true)
    setError('')
    try {
      const normalized = code.trim().toUpperCase()
      const invite = await getInvite(normalized)
      const inviteData = invite.val()
      if (!inviteData?.householdId) { setError('No household found with that code'); setBusy(false); return }
      if (Number(inviteData.seats || 1) >= 2) { setError('This household already has two members'); setBusy(false); return }
      await finish(inviteData.householdId, inviteData.name || 'your household')
      await update(ref(getDatabase(app), `inviteCodes/${normalized}`), { seats: 2 }).catch(() => {})
    } catch (err) { setError(err?.code === 'PERMISSION_DENIED' ? 'Permission denied — the database rules need publishing once. Open the Firebase console, paste the rules from the repo, then try again.' : err?.message || 'Could not join the household') }
    finally { setBusy(false) }
  }

  return (
    <div className="auth-screen">
        <aside className="auth-art">
          <Brand />
          <div><h2>Two people.<br />One shared space.</h2><p>Create your household, then invite your partner with a private six-character code.</p></div>
        <div className="auth-art__features">{features.map(({ icon: Icon, label }) => <div className="auth-art__feature" key={label}><span><Icon size={15} /></span>{label}</div>)}</div>
      </aside>
      <main className="auth-panel">
        <div className="auth-card">
          <span className="brand__mark" style={{ marginBottom: 22 }}><Home size={19} /></span>
          <h1>Set up your household</h1>
          <p>Signed in as {profile?.name || user.email}. One of you creates the space, the other joins with the code.</p>
          {error && <div className="auth-error" role="alert">{error}</div>}
          {!choice && (
            <div className="setup-choice">
              <button type="button" className="setup-choice__button setup-choice__button--primary" onClick={() => setChoice('create')}>
                <span className="setup-choice__icon"><Home size={20} /></span>
                <span className="setup-choice__text"><strong>Create a household</strong><small>I'm the first person in our space</small></span>
                <ArrowRight size={17} className="setup-choice__arrow" />
              </button>
              <div className="setup-choice__or"><span>or</span></div>
              <button type="button" className="setup-choice__button" onClick={() => setChoice('join')}>
                <span className="setup-choice__icon setup-choice__icon--alt"><Mail size={20} /></span>
                <span className="setup-choice__text"><strong>Join with an invite code</strong><small>My partner already set it up</small></span>
                <ArrowRight size={17} className="setup-choice__arrow" />
              </button>
            </div>
          )}
          {choice === 'create' && (
            <form onSubmit={createHousehold}>
              <Field label="Household name" required><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Our Home" /></Field>
              <Button type="submit" className="btn--block" disabled={busy}>{busy ? 'Creating…' : 'Create household'}</Button>
              <Button variant="ghost" className="btn--block" onClick={() => setChoice(null)}>Back</Button>
            </form>
          )}
          {choice === 'join' && (
            <form onSubmit={joinHousehold}>
              <Field label="Invitation code" required hint="Six letters and numbers from your partner"><Input className="code-input" value={code} maxLength={6} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, ''))} placeholder="ABC123" autoCapitalize="characters" spellCheck={false} /></Field>
              <Button type="submit" className="btn--block" disabled={busy}>{busy ? 'Joining…' : 'Join household'}</Button>
              <Button variant="ghost" className="btn--block" onClick={() => setChoice(null)}>Back</Button>
            </form>
          )}
          <Button variant="ghost" className="btn--block" icon={LogOut} onClick={onLogout}>Sign out</Button>
        </div>
      </main>
    </div>
  )
}
