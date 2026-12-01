import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Heart, X } from 'lucide-react'
import { notificationId, patch, stamp } from '../firebase/app'
import { useApp } from '../lib/context'
import { noteDirection, relativeTime } from '../lib/utils'
import { Avatar } from './UI'

const AUTO_DISMISS = 7000
const SEEN_LIMIT = 300

const seenKey = (uid) => `ourspace:note-alerts:${uid || 'anon'}`

const readSeen = (uid) => {
  try {
    const parsed = JSON.parse(localStorage.getItem(seenKey(uid)) || '[]')
    return new Set(Array.isArray(parsed) ? parsed : [])
  } catch { return new Set() }
}

const writeSeen = (uid, seen) => {
  try {
    localStorage.setItem(seenKey(uid), JSON.stringify([...seen].slice(-SEEN_LIMIT)))
  } catch { /* storage unavailable */ }
}

function NoteAlert({ note, partnerName, partnerPhotoURL, onOpen, onDismiss }) {
  const [paused, setPaused] = useState(false)
  const dismissRef = useRef(onDismiss)
  dismissRef.current = onDismiss

  useEffect(() => {
    if (paused) return undefined
    const timer = setTimeout(() => dismissRef.current(), AUTO_DISMISS)
    return () => clearTimeout(timer)
  }, [paused])

  return (
    <div
      className={`note-alert ${paused ? 'is-paused' : ''}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <button type="button" className="note-alert__content" onClick={onOpen}>
        <span className="note-alert__avatar">
          <Avatar name={partnerName} src={partnerPhotoURL} size={38} />
          <span className="note-alert__avatar-badge" aria-hidden="true"><Heart size={10} fill="currentColor" /></span>
        </span>
        <span className="note-alert__text">
          <span className="note-alert__eyebrow">New note from {partnerName}</span>
          <strong>{note.title || 'A note for you'}</strong>
          {note.body && <span className="note-alert__body">{note.body}</span>}
          <span className="note-alert__time">{relativeTime(note.createdAt)}</span>
        </span>
        <span className="note-alert__open" aria-hidden="true"><ArrowRight size={15} /></span>
      </button>
      <button
        type="button"
        className="note-alert__close"
        aria-label="Dismiss note alert"
        onClick={onDismiss}
      >
        <X size={14} />
      </button>
      <span className="note-alert__timer" aria-hidden="true" />
    </div>
  )
}

/**
 * Animated pop-ups for notes the partner sent. Every unread note that has not
 * been announced on this device is queued — including notes that arrived while
 * the app was closed — so missed messages are still surfaced on the next login.
 */
export default function NoteAlerts() {
  const { data, me, partner, householdId, navigate } = useApp()
  const [queue, setQueue] = useState([])
  const [pageVisible, setPageVisible] = useState(() => !document.hidden)

  useEffect(() => {
    const onVisibility = () => setPageVisible(!document.hidden)
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  useEffect(() => {
    if (!me?.uid || !pageVisible) return
    const received = (data.notes || []).filter((note) => noteDirection(note, me, partner) === 'received' && !note.read)
    if (!received.length) return
    const seen = readSeen(me.uid)
    const fresh = received
      .filter((note) => !seen.has(note.id))
      .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))
    if (!fresh.length) return
    fresh.forEach((note) => seen.add(note.id))
    writeSeen(me.uid, seen)
    setQueue((current) => {
      const ids = new Set(current.map((note) => note.id))
      return [...current, ...fresh.filter((note) => !ids.has(note.id))]
    })
  }, [data.notes, me, partner, pageVisible])

  if (!queue.length) return null

  const dismiss = (id) => setQueue((current) => current.filter((note) => note.id !== id))

  const openInbox = (dismissedId = null) => {
    try { window.sessionStorage.setItem('ourspace:notes-tab', 'from') } catch { /* storage unavailable */ }
    window.dispatchEvent(new CustomEvent('ourspace:notes-tab-changed', { detail: { tab: 'from' } }))
    navigate('notes')
    if (dismissedId) dismiss(dismissedId)
    else setQueue([])
  }

  const open = (note) => {
    patch(`households/${householdId}/notes/${note.id}`, { read: true, readAt: stamp() }).catch(() => {})
    patch(`households/${householdId}/notifications/${notificationId('note', note.id, me?.uid)}`, { read: true }).catch(() => {})
    openInbox(note.id)
  }

  const partnerName = partner?.name || 'your partner'
  const partnerPhotoURL = partner?.photoURL
  const visible = queue.slice(0, 3)
  const extra = queue.length - visible.length

  return (
    <div className="note-alerts" aria-live="polite">
      {visible.map((note) => (
        <NoteAlert
          key={note.id}
          note={note}
          partnerName={partnerName}
          partnerPhotoURL={partnerPhotoURL}
          onOpen={() => open(note)}
          onDismiss={() => dismiss(note.id)}
        />
      ))}
      {extra > 0 && (
        <button type="button" className="note-alerts__more" onClick={openInbox}>
          +{extra} more new {extra === 1 ? 'note' : 'notes'} · View all
        </button>
      )}
    </div>
  )
}
