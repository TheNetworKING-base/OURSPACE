import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { auth, listen, read, setPresence, stamp, write } from '../firebase/app'
import { onAuthStateChanged } from 'firebase/auth'
import { toList } from './utils'

export const AuthContext = createContext(null)

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('Auth context is unavailable')
  return value
}

const COLLECTIONS = [
  'members', 'calendar', 'notes', 'transactions', 'budgets',
  'tasks', 'savings', 'notifications', 'activity', 'presence', 'questions',
]

export function useHouseholdData(householdId) {
  const [data, setData] = useState({})
  const [loading, setLoading] = useState(Boolean(householdId))
  const [error, setError] = useState('')

  useEffect(() => {
    if (!householdId) {
      setData({})
      setLoading(false)
      return undefined
    }
    setLoading(true)
    setError('')
    const unsubscribes = COLLECTIONS.map((key) =>
      listen(`households/${householdId}/${key}`, (snapshot) => {
        setData((previous) => ({ ...previous, [key]: toList(snapshot) }))
      }, (err) => setError(err?.message || 'Unable to sync household data'))
    )
    const timer = setTimeout(() => setLoading(false), 1200)
    return () => {
      unsubscribes.forEach((unsubscribe) => unsubscribe())
      clearTimeout(timer)
    }
  }, [householdId])

  useEffect(() => {
    if (!householdId) return undefined
    let active = true
    const refresh = async () => {
      const entries = await Promise.all(COLLECTIONS.map(async (key) => {
        try {
          const snapshot = await read(`households/${householdId}/${key}`)
          return [key, toList(snapshot)]
        } catch { return null }
      }))
      if (!active) return
      const next = {}
      entries.filter(Boolean).forEach(([key, list]) => { next[key] = list })
      setData((previous) => ({ ...previous, ...next }))
      setError('')
    }
    window.addEventListener('ourspace:data-changed', refresh)
    return () => {
      active = false
      window.removeEventListener('ourspace:data-changed', refresh)
    }
  }, [householdId])

  return useMemo(() => ({ data, loading, error }), [data, loading, error])
}

export function usePresence(householdId, uid) {
  useEffect(() => {
    if (!householdId || !uid) return undefined
    let detach = () => {}
    let active = true
    setPresence(householdId, uid).then((fn) => {
      if (active) detach = fn
      else fn()
    }).catch(() => {})
    return () => { active = false; detach() }
  }, [householdId, uid])
}

export function useAuthProfile() {
  const [session, setSession] = useState({ user: null, profile: null, loading: true })
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const cleanup = useRef(null)

  useEffect(() => {
    let active = true
    let started = false
    let unsubscribeAuth = () => {}
    let timer

    const armTimeout = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (!active) return
        setSession((previous) => (previous.loading ? { ...previous, user: previous.user || auth.currentUser, loading: false } : previous))
        setError((previous) => previous || 'Connection timed out. Check the internet connection and your Firebase rules, then try again.')
      }, 10000)
    }

    const start = (user) => {
      if (!active || !user || started) return
      started = true
      clearTimeout(timer)
      cleanup.current?.()
      cleanup.current = null
      setSession({ user, profile: null, loading: true })
      setError('')
      cleanup.current = listen(`users/${user.uid}`, async (snapshot) => {
        if (!active) return
        let profile = snapshot.val()
        if (!profile) {
          profile = {
            name: user.displayName || user.email?.split('@')[0] || 'Member',
            email: user.email || '',
            photoURL: user.photoURL || '',
            householdId: null,
            createdAt: stamp(),
            preferences: { theme: 'light', notifications: true, currency: 'ZAR', accent: 'sage' },
          }
          try {
            await write(`users/${user.uid}`, profile)
          } catch {
            if (!active) return
            clearTimeout(timer)
            setError('Could not create your profile. Check that the database rules are published.')
            setSession({ user, profile: null, loading: false })
            return
          }
        }
        if (!active) return
        clearTimeout(timer)
        setSession({ user, profile, loading: false })
        setError('')
      }, (err) => {
        if (!active) return
        clearTimeout(timer)
        setError(err?.message || 'Unable to load your profile')
        setSession({ user, profile: null, loading: false })
      })
      armTimeout()
    }

    armTimeout()
    unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (!active) return
      if (!user) {
        started = true
        clearTimeout(timer)
        cleanup.current?.()
        cleanup.current = null
        setSession({ user: null, profile: null, loading: false })
        setError('')
        return
      }
      start(user)
    }, (err) => {
      if (!active) return
      clearTimeout(timer)
      setError(err?.message || 'Authentication failed')
      setSession({ user: null, profile: null, loading: false })
    })

    const bootstrap = setTimeout(() => {
      if (!active || started) return
      const current = auth.currentUser
      if (current) start(current)
      else {
        started = true
        setSession({ user: null, profile: null, loading: false })
        setError('')
      }
    }, 2500)

    return () => {
      active = false
      clearTimeout(timer)
      clearTimeout(bootstrap)
      unsubscribeAuth()
      cleanup.current?.()
    }
  }, [attempt])

  return { ...session, error, retry: () => setAttempt((value) => value + 1) }
}
