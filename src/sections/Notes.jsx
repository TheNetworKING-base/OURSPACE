import { useMemo, useState } from 'react'
import {
  CheckCheck, Heart, Lightbulb, ListChecks, MessageCircleHeart, NotebookPen,
  Pencil, Plus, Search, ShoppingBasket, Sparkles, Trash2,
} from 'lucide-react'
import { destroy, patch } from '../firebase/app'
import { useApp } from '../lib/context'
import { relativeTime } from '../lib/utils'
import {
  Badge, Button, Card, ConfirmDialog, EmptyState, IconButton, Input,
  PageHeader, Tabs, useToast,
} from '../components/UI'

const REACTIONS = ['❤️', '👍', '😊', '🎉', '🙏']
const CATEGORY_ICONS = { shopping: ShoppingBasket, ideas: Lightbulb, plans: ListChecks, reminder: Sparkles, important: Sparkles, general: NotebookPen }

function NoteCard({ note, onEdit, onDelete, mine }) {
  const { householdId, me } = useApp()
  const toast = useToast()
  const [confirm, setConfirm] = useState(false)
  const author = mine ? me : null
  const category = note.category || 'general'
  const Icon = CATEGORY_ICONS[category] || NotebookPen
  const reactions = note.reactions || {}
  const toggleReaction = (emoji) => {
    const current = reactions[emoji] || []
    const next = current.includes(me?.uid) ? current.filter((id) => id !== me?.uid) : [...current, me?.uid]
    patch(`households/${householdId}/notes/${note.id}`, { [`reactions/${emoji}`]: next }).catch((err) => toast(err.message, 'error'))
  }
  const markRead = () => patch(`households/${householdId}/notes/${note.id}`, { read: true })

  return (
    <>
      <div className={`note-card ${!mine && !note.read ? 'is-unread' : ''}`} style={{ background: note.color || '#F7F4EE' }}>
        <div className="row row--between">
          <Badge tone={!mine && !note.read ? 'sage' : 'neutral'}><Icon size={12} />{category}</Badge>
          {!mine && !note.read && <Badge tone="rose">New</Badge>}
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
          <span className="tiny muted">{note.authorName || author?.name || 'Your partner'} · {relativeTime(note.createdAt)}</span>
          <span className="note-card__actions">
            {!mine && !note.read && <IconButton icon={CheckCheck} size={15} label="Mark as read" onClick={markRead} />}
            <IconButton icon={Pencil} size={15} label="Edit note" onClick={() => onEdit(note)} />
            <IconButton icon={Trash2} size={15} label="Delete note" onClick={() => setConfirm(true)} />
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
  const [tab, setTab] = useState('shared')
  const [search, setSearch] = useState('')
  const notes = data.notes || []
  const shared = notes.filter((note) => note.kind === 'shared' || !note.kind)
  const toPartner = notes.filter((note) => note.kind === 'partner' && note.to !== me?.uid && (note.author ? note.author === me?.uid : note.to === partner?.uid))
  const fromPartner = notes.filter((note) => note.kind === 'partner' && note.to !== partner?.uid && (note.author ? note.author === partner?.uid : note.to === me?.uid))
  const unread = fromPartner.filter((note) => !note.read).length
  const source = tab === 'shared' ? shared : tab === 'to' ? toPartner : fromPartner
  const filtered = useMemo(() => [...source].filter((note) => `${note.title} ${note.body}`.toLowerCase().includes(search.toLowerCase())).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)), [source, search])
  const titles = { shared: 'Shared notes', to: `Notes for ${partner?.name || 'my partner'}`, from: `Notes from ${partner?.name || 'my partner'}` }
  const subtitles = {
    shared: 'Household lists, ideas and everything worth remembering.',
    to: 'Leave something thoughtful for your partner.',
    from: 'Little messages left just for you.',
  }

  return (
    <>
      <PageHeader title="Notes" subtitle={subtitles[tab]} actions={<Button icon={Plus} onClick={() => openForm(tab === 'from' ? 'note' : 'note', { initial: { kind: tab === 'to' ? 'partner' : tab === 'from' ? 'shared' : 'shared' } })}>Write a note</Button>} />
      <div className="note-toolbar">
        <Tabs tabs={[
          { id: 'shared', label: 'Shared notes', icon: NotebookPen, count: shared.length },
          { id: 'to', label: 'For my partner', icon: MessageCircleHeart, count: toPartner.length },
          { id: 'from', label: 'From my partner', icon: Heart, count: unread || undefined },
        ]} active={tab} onChange={setTab} />
        <div className="search-box"><Search size={16} /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search notes…" aria-label="Search notes" /></div>
      </div>
      <div className="grid grid--3">
        <button type="button" className="note-card" style={{ background: 'var(--surface)', borderStyle: 'dashed', minHeight: 160, justifyContent: 'center', alignItems: 'center' }} onClick={() => openForm('note', { initial: { kind: tab === 'to' ? 'partner' : 'shared' } })}>
          <span className="empty-state__icon"><Plus size={22} /></span>
          <strong style={{ fontFamily: 'var(--font)', fontSize: 13 }}>Write a new {tab === 'shared' ? 'shared note' : 'note'}</strong>
          <span className="tiny muted">Click to open the editor</span>
        </button>
        {filtered.map((note) => <NoteCard key={note.id} note={note} mine={tab !== 'from'} onEdit={(item) => openForm('note', { item })} onDelete={async (item) => {
          try { await destroy(`households/${householdId}/notes/${item.id}`); toast('Note deleted') }
          catch (err) { toast(err.message, 'error') }
        }} />)}
      </div>
      {filtered.length === 0 && (
        <Card style={{ marginTop: 18 }}>
          <EmptyState icon={NotebookPen} title={search ? 'No notes match your search' : `No notes here yet`} message={search ? 'Try a different word.' : `Your ${titles[tab].toLowerCase()} will appear here.`}
            action={search ? null : <Button size="sm" icon={Plus} onClick={() => openForm('note', { initial: { kind: tab === 'to' ? 'partner' : 'shared' } })}>{tab === 'to' && partner ? `Write a note for ${partner.name}` : 'Write a note'}</Button>} />
        </Card>
      )}
      <div className="row" style={{ marginTop: 20, gap: 8 }}><span className="tiny muted">Tip:</span><span className="tiny muted">Colour-coded notes make the important ones easy to spot.</span></div>
    </>
  )
}
