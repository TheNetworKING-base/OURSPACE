import { useEffect, useMemo, useState } from 'react'
import {
  CheckCheck, Heart, Inbox, Lightbulb, ListChecks, MessageCircleHeart, NotebookPen,
  Pencil, Plus, Search, Send, ShoppingBasket, Sparkles, Trash2,
} from 'lucide-react'
import { destroy, notificationId, patch, stamp } from '../firebase/app'
import { useApp } from '../lib/context'
import { relativeTime } from '../lib/utils'
import {
  Badge, Button, Card, ConfirmDialog, EmptyState, IconButton, Input,
  PageHeader, Tabs, useToast,
} from '../components/UI'

const REACTIONS = ['❤️', '👍', '😊', '🎉', '🙏']
const CATEGORY_ICONS = { shopping: ShoppingBasket, ideas: Lightbulb, plans: ListChecks, reminder: Sparkles, important: Sparkles, general: NotebookPen }
const REQUESTED_TAB = 'ourspace:notes-tab'

const readRequestedTab = () => {
  try { return window.sessionStorage.getItem(REQUESTED_TAB) } catch { return null }
}

const clearRequestedTab = () => {
  try { window.sessionStorage.removeItem(REQUESTED_TAB) } catch { /* storage unavailable */ }
}

function NoteCard({ note, perspective, canEdit, onEdit, onDelete }) {
  const { householdId, me, partner } = useApp()
  const toast = useToast()
  const [confirm, setConfirm] = useState(false)
  const category = note.category || 'general'
  const Icon = CATEGORY_ICONS[category] || NotebookPen
  const reactions = note.reactions || {}
  const isMine = note.author === me?.uid
  const unread = perspective === 'received' && !note.read
  const authorLabel = perspective === 'sent'
    ? `To ${partner?.name || 'your partner'}`
    : perspective === 'received'
      ? `From ${partner?.name || 'your partner'}`
      : note.authorName || (isMine ? (me?.name || 'You') : (partner?.name || 'Someone'))

  const toggleReaction = (emoji) => {
    const current = reactions[emoji] || []
    const next = current.includes(me?.uid) ? current.filter((id) => id !== me?.uid) : [...current, me?.uid]
    patch(`households/${householdId}/notes/${note.id}`, { [`reactions/${emoji}`]: next }).catch((err) => toast(err.message, 'error'))
  }

  const markRead = () => {
    patch(`households/${householdId}/notes/${note.id}`, { read: true, readAt: stamp() }).catch((err) => toast(err.message, 'error'))
  }

  return (
    <>
      <div className={`note-card ${unread ? 'is-unread' : ''} ${perspective === 'shared' ? '' : `note-card--${perspective}`}`} style={{ background: note.color || '#F7F4EE' }}>
        <div className="row row--between">
          <Badge tone={unread ? 'sage' : 'neutral'}><Icon size={12} />{category}</Badge>
          <span className="row" style={{ gap: 5, flexWrap: 'wrap' }}>
            {perspective === 'sent' && <Badge tone={note.read ? 'sage' : 'amber'}>{note.read ? 'Read' : 'Sent'}</Badge>}
            {perspective === 'sent' && (note.edited || note.editedAt) && <Badge tone="neutral">Edited</Badge>}
            {unread && <Badge tone="rose">New</Badge>}
          </span>
        </div>
        <div className="note-card__title">{note.title}</div>
        <div className="note-card__body">{note.body}</div>
        <div className="reaction-row">
          {REACTIONS.map((emoji) => (
            <button type="button" key={emoji} className={`reaction ${(reactions[emoji] || []).includes(me?.uid) ? 'is-active' : ''}`} onClick={() => toggleReaction(emoji)} title={`React with ${emoji}`}>
              {emoji} {(reactions[emoji] || []).length > 0 ? reactions[emoji].length : ''}
            </button>
          ))}
        </div>
        <div className="note-card__foot">
          <span className="tiny muted">{authorLabel} · {relativeTime(note.createdAt)}</span>
          <span className="note-card__actions">
            {unread && <IconButton icon={CheckCheck} size={15} label="Mark as read" onClick={markRead} />}
            {canEdit && <IconButton icon={Pencil} size={15} label="Edit note" onClick={() => onEdit(note)} />}
            {canEdit && <IconButton icon={Trash2} size={15} label="Delete note" onClick={() => setConfirm(true)} />}
          </span>
        </div>
      </div>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={() => onDelete(note)} title="Delete this note?" message="It will be removed for both of you." />
    </>
  )
}

export default function Notes() {
  const { data, me, partner, householdId, openForm } = useApp()
  const toast = useToast()
  const [tab, setTab] = useState(() => {
    const requested = readRequestedTab()
    if (requested === 'shared' || requested === 'to' || requested === 'from') {
      clearRequestedTab()
      return requested
    }
    return 'shared'
  })
  const [search, setSearch] = useState('')
  const notes = data.notes || []
  const shared = notes.filter((note) => note.kind === 'shared' || !note.kind)
  const resolveAuthor = (note) => {
    if (note.author) return note.author
    if (note.authorName && me?.name && note.authorName === me.name) return me.uid
    if (note.authorName && partner?.name && note.authorName === partner.name) return partner.uid
    return null
  }
  const sent = notes.filter((note) => {
    if (note.kind !== 'partner') return false
    const author = resolveAuthor(note)
    if (author) return author === me?.uid && note.to !== me?.uid
    return Boolean(partner?.uid) && note.to === partner?.uid
  })
  const received = notes.filter((note) => {
    if (note.kind !== 'partner') return false
    const author = resolveAuthor(note)
    if (author) return author === partner?.uid && note.to !== partner?.uid
    return Boolean(me?.uid) && note.to === me?.uid
  })
  const unread = received.filter((note) => !note.read).length
  const source = tab === 'shared' ? shared : tab === 'to' ? sent : received
  const filtered = useMemo(() => [...source].filter((note) => `${note.title} ${note.body}`.toLowerCase().includes(search.toLowerCase())).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)), [source, search])
  const partnerName = partner?.name || 'your partner'
  const canWritePartner = Boolean(partner?.uid)
  const subtitles = {
    shared: 'Household lists, ideas and everything worth remembering.',
    to: canWritePartner ? `Send notes and see when ${partnerName} reads them.` : 'Add your partner to start sending notes.',
    from: canWritePartner ? `Messages ${partnerName} has sent just to you.` : 'Notes your partner sends will appear here.',
  }
  const tips = {
    shared: 'Shared notes are visible to both of you.',
    to: 'Your partner sees a note as soon as you send it.',
    from: 'Tap “Mark as read” to keep the New badge tidy.',
  }

  useEffect(() => {
    const openRequested = (event) => {
      const requested = (event?.detail && event.detail.tab) || readRequestedTab()
      if (requested === 'shared' || requested === 'to' || requested === 'from') {
        clearRequestedTab()
        setTab(requested)
      }
    }
    window.addEventListener('ourspace:notes-tab-changed', openRequested)
    openRequested()
    return () => window.removeEventListener('ourspace:notes-tab-changed', openRequested)
  }, [])

  const compose = () => {
    if (tab === 'shared') { openForm('note', { initial: { kind: 'shared' } }); return }
    if (!canWritePartner) { toast('Add your partner first, then you can send notes', 'info'); return }
    openForm('note', { initial: { kind: 'partner' } })
  }

  const deleteNote = async (note) => {
    try {
      await destroy(`households/${householdId}/notes/${note.id}`)
      if (note.kind === 'partner' && note.author === me?.uid && partner?.uid) {
        await Promise.allSettled([
          destroy(`households/${householdId}/notifications/${notificationId('note', note.id, partner.uid)}`),
          destroy(`households/${householdId}/notifications/note__general__${partner.uid}`),
        ])
      }
      toast('Note deleted')
    } catch (err) { toast(err.message, 'error') }
  }

  const composeLabel = tab === 'shared' ? 'Write a shared note' : tab === 'to' ? (canWritePartner ? `Write to ${partnerName}` : 'Write a note') : (received.length ? 'Write back' : 'Write a note')

  return (
    <>
      <PageHeader title="Notes" subtitle={subtitles[tab]} actions={tab === 'from' && !canWritePartner ? undefined : <Button icon={Plus} onClick={compose}>{composeLabel}</Button>} />
      <div className="note-toolbar">
        <Tabs tabs={[
          { id: 'shared', label: 'Shared notes', icon: NotebookPen, count: shared.length },
          { id: 'to', label: 'For my partner', icon: MessageCircleHeart, count: sent.length },
          { id: 'from', label: 'From my partner', icon: Heart, count: unread || undefined },
        ]} active={tab} onChange={setTab} />
        <div className="search-box"><Search size={16} /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search notes…" aria-label="Search notes" /></div>
      </div>
      <div className="grid grid--3">
        {tab !== 'from' && (
          <button type="button" className="note-card" style={{ background: 'var(--surface)', borderStyle: 'dashed', minHeight: 160, justifyContent: 'center', alignItems: 'center' }} onClick={compose}>
            <span className="empty-state__icon"><Plus size={22} /></span>
            <strong style={{ fontFamily: 'var(--font)', fontSize: 13 }}>{tab === 'shared' ? 'Write a new shared note' : `Write a note for ${partnerName}`}</strong>
            <span className="tiny muted">Click to open the editor</span>
          </button>
        )}
        {filtered.map((note) => (
          <NoteCard key={note.id} note={note} perspective={tab === 'shared' ? 'shared' : tab === 'to' ? 'sent' : 'received'}
            canEdit={tab !== 'from'} onEdit={(item) => openForm('note', { item })} onDelete={deleteNote} />
        ))}
      </div>
      {filtered.length === 0 && (
        <Card style={{ marginTop: 18 }}>
          <EmptyState
            icon={search ? Search : tab === 'shared' ? NotebookPen : tab === 'to' ? Send : Inbox}
            title={search ? 'No notes match your search' : tab === 'shared' ? 'No shared notes yet' : tab === 'to' ? 'No notes sent yet' : `Nothing from ${partnerName} yet`}
            message={search ? 'Try a different word.' : tab === 'shared' ? 'Your household lists, ideas and reminders will live here.' : tab === 'to' ? (canWritePartner ? `Notes you send to ${partnerName} will be kept here.` : 'Add your partner first, then you can send notes.') : 'When they send you a note, it will appear here.'}
            action={search ? null : tab === 'from' ? (canWritePartner ? <Button size="sm" icon={Plus} onClick={compose}>{received.length ? 'Write back' : 'Write a note'}</Button> : null) : <Button size="sm" icon={Plus} onClick={compose}>{tab === 'to' ? `Write a note for ${partnerName}` : 'Write a shared note'}</Button>}
          />
        </Card>
      )}
      <div className="row" style={{ marginTop: 20, gap: 8 }}><span className="tiny muted">Tip:</span><span className="tiny muted">{tips[tab]}</span></div>
    </>
  )
}
