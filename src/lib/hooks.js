import { createContext, useContext, useEffect, useMemo, useState } from 'react'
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

export function useHouseholdData(householdId, section) {
  const [data, setData] = useState({})
  const [dataHouseholdId, setDataHouseholdId] = useState(householdId || '')
  const [galleryReadyId, setGalleryReadyId] = useState('')
  const [loading, setLoading] = useState(Boolean(householdId))
  const [error, setError] = useState('')

  useEffect(() => {
    if (!householdId) {
      setDataHouseholdId('')
      setGalleryReadyId('')
      setData({})
      setLoading(false)
      setError('')
      return undefined
    }
    let active = true
    const initialized = new Set()
    setDataHouseholdId(householdId)
    setGalleryReadyId('')
    setData({})
    setLoading(true)
    setError('')
    const unsubscribes = COLLECTIONS.map((key) =>
      listen(`households/${householdId}/${key}`, (snapshot) => {
        if (!active) return
        setData((previous) => ({ ...previous, [key]: toList(snapshot) }))
        initialized.add(key)
        if (initialized.size === COLLECTIONS.length) setLoading(false)
      }, (err) => {
        if (!active) return
        setError(err?.message || 'Unable to sync household data')
        initialized.add(key)
        if (initialized.size === COLLECTIONS.length) setLoading(false)
      })
    )
    const timer = setTimeout(() => {
      if (active) setLoading(false)
    }, 10000)
    return () => {
      active = false
      unsubscribes.forEach((unsubscribe) => unsubscribe())
      clearTimeout(timer)
    }
  }, [householdId])

  useEffect(() => {
    if (!householdId || section !== 'gallery') return undefined
    let active = true
    const timer = setTimeout(() => {
      if (active) {
        setError((previous) => previous || 'Gallery is still syncing. Use Sync now to retry.')
        setGalleryReadyId(householdId)
      }
    }, 10000)
    const unsubscribe = listen(`households/${householdId}/gallery`, (snapshot) => {
      if (!active) return
      clearTimeout(timer)
      setData((previous) => ({ ...previous, gallery: toList(snapshot) }))
      setGalleryReadyId(householdId)
      setError((previous) => previous === 'Gallery is still syncing. Use Sync now to retry.' ? '' : previous)
    }, (err) => {
      if (!active) return
      clearTimeout(timer)
      setError(err?.message || 'Unable to load the shared gallery')
      setGalleryReadyId(householdId)
    })
    return () => {
      active = false
      clearTimeout(timer)
      unsubscribe()
    }
  }, [householdId, section])

  useEffect(() => {
    if (!householdId) return undefined
    let active = true
    const refresh = async () => {
      const failures = []
      const collections = section === 'gallery' ? [...COLLECTIONS, 'gallery'] : COLLECTIONS
      const entries = await Promise.all(collections.map(async (key) => {
        try {
          const snapshot = await read(`households/${householdId}/${key}`)
          return [key, toList(snapshot)]
        } catch (err) {
          failures.push(err)
          return null
        }
      }))
      if (!active) return
      const next = {}
      entries.filter(Boolean).forEach(([key, list]) => { next[key] = list })
      setData((previous) => ({ ...previous, ...next }))
      if (section === 'gallery' && entries.some((entry) => entry?.[0] === 'gallery')) setGalleryReadyId(householdId)
      setError(failures[0]?.message || '')
    }
    window.addEventListener('ourspace:data-changed', refresh)
    return () => {
      active = false
      window.removeEventListener('ourspace:data-changed', refresh)
    }
  }, [householdId, section])

  return useMemo(() => {
    const matchesHousehold = Boolean(householdId) && dataHouseholdId === householdId
    const galleryLoading = matchesHousehold && section === 'gallery' && galleryReadyId !== householdId
    return {
      data: matchesHousehold ? data : {},
      loading: Boolean(householdId) && (!matchesHousehold || loading || galleryLoading),
      error: matchesHousehold ? error : '',
    }
  }, [data, dataHouseholdId, error, galleryReadyId, householdId, loading, section])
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

  useEffect(() => {
    let active = true
    let activeUid = ''
    let unsubscribeAuth = () => {}
    let unsubscribeProfile = () => {}
    let timer

    const start = (user) => {
      if (!active || !user || activeUid === user.uid) return
      activeUid = user.uid
      clearTimeout(timer)
      unsubscribeProfile()
      unsubscribeProfile = () => {}
      setSession({ user, profile: null, loading: true })
      setError('')
      timer = setTimeout(() => {
        if (!active || activeUid !== user.uid) return
        setSession((previous) => (
          previous.user?.uid === user.uid && previous.loading
            ? { ...previous, loading: false }
            : previous
        ))
        setError((previous) => previous || 'Connection timed out. Check the internet connection and your Firebase rules, then try again.')
      }, 10000)
      unsubscribeProfile = listen(`users/${user.uid}`, async (snapshot) => {
        if (!active || activeUid !== user.uid) return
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
            if (!active || activeUid !== user.uid) return
            clearTimeout(timer)
            setError('Could not create your profile. Check that the database rules are published.')
            setSession({ user, profile: null, loading: false })
            return
          }
        }
        if (!active || activeUid !== user.uid) return
        clearTimeout(timer)
        setSession({ user, profile, loading: false })
        setError('')
      }, (err) => {
        if (!active || activeUid !== user.uid) return
        clearTimeout(timer)
        setError(err?.message || 'Unable to load your profile')
        setSession({ user, profile: null, loading: false })
      })
    }

    unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (!active) return
      if (!user) {
        activeUid = ''
        clearTimeout(timer)
        unsubscribeProfile()
        unsubscribeProfile = () => {}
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
      if (!active || activeUid) return
      const current = auth.currentUser
      if (current) start(current)
      else setSession({ user: null, profile: null, loading: false })
    }, 2500)

    return () => {
      active = false
      clearTimeout(timer)
      clearTimeout(bootstrap)
      unsubscribeAuth()
      unsubscribeProfile()
    }
  }, [attempt])

  return { ...session, error, retry: () => setAttempt((value) => value + 1) }
}
