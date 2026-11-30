import { useEffect, useRef, useState } from 'react'
import {
  Bell, CalendarDays, CheckCheck, ChevronDown, ChevronUp, Download, Home, ListTodo, LogOut,
  NotebookPen, Plus, RefreshCw, Settings, Sparkles, Wallet,
} from 'lucide-react'
import { signOut } from 'firebase/auth'
import { auth, patch, stamp } from '../firebase/app'
import { useApp } from '../lib/context'
import { relativeTime, noteDirection } from '../lib/utils'
import { Avatar, Badge, IconButton } from './UI'
import NoteAlerts from './NoteAlerts'

export const NAV = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'notes', label: 'Notes', icon: NotebookPen },
  { id: 'budget', label: 'Budget', icon: Wallet },
  { id: 'tasks', label: 'To-do', icon: ListTodo },
  { id: 'settings', label: 'Settings', icon: Settings },
]

const QUICK = [
  { type: 'event', label: 'New calendar event', icon: CalendarDays },
  { type: 'note', label: 'New note', icon: NotebookPen },
  { type: 'partnerNote', label: 'Message for partner', icon: Sparkles },
  { type: 'expense', label: 'New expense', icon: Wallet },
  { type: 'income', label: 'New income', icon: Wallet },
  { type: 'task', label: 'New task', icon: ListTodo },
  { type: 'contribution', label: 'Savings contribution', icon: Plus },
]

function NotificationPanel({ onClose }) {
  const { data, me, householdId, navigate } = useApp()
  const notifications = data.notifications || []
  const mine = [...notifications].filter((n) => n.recipient === me?.uid).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
  const unread = mine.filter((n) => !n.read).length

  const openNotification = (notification) => {
    patch(`households/${householdId}/notifications/${notification.id}`, { read: true }).catch(() => {})
    if (notification.type === 'note') {
      if (notification.entityId) {
        patch(`households/${householdId}/notes/${notification.entityId}`, { read: true, readAt: stamp() }).catch(() => {})
      }
      try { window.sessionStorage.setItem('ourspace:notes-tab', 'from') } catch { /* storage unavailable */ }
      window.dispatchEvent(new CustomEvent('ourspace:notes-tab-changed', { detail: { tab: 'from' } }))
    }
    const target = { note: 'notes', task: 'tasks', event: 'calendar', expense: 'budget', income: 'budget', contribution: 'budget' }[notification.type]
    if (target) navigate(target)
    onClose?.()
  }

  return (
    <div className="dropdown dropdown--notifications">
      <div className="row row--between" style={{ padding: '7px 10px 11px' }}>
        <strong style={{ fontSize: 13 }}>Notifications</strong>
        {unread > 0 && <button type="button" className="card__link" onClick={() => mine.filter((n) => !n.read).forEach((n) => patch(`households/${householdId}/notifications/${n.id}`, { read: true }))}><CheckCheck size={14} /> Mark all read</button>}
      </div>
      <div style={{ maxHeight: 340, overflowY: 'auto' }}>
        {mine.length === 0 && <p className="muted small center" style={{ padding: 22 }}>You're all caught up.</p>}
        {mine.map((notification) => (
          <button type="button" key={notification.id} className={`dropdown__item ${notification.read ? '' : 'unread'}`}
            onClick={() => openNotification(notification)}>
            <span className={`status-dot ${notification.read ? 'status-dot--off' : ''}`} />
            <span><strong>{notification.title}</strong><small>{notification.body}</small><small>{relativeTime(notification.createdAt)}</small></span>
          </button>
        ))}
      </div>
    </div>
  )
}

export default function Shell({ children }) {
  const { me, partner, household, data, section, navigate, openForm, online } = useApp()
  const [notifyOpen, setNotifyOpen] = useState(false)
  const [quickOpen, setQuickOpen] = useState(false)
  const [installEvent, setInstallEvent] = useState(null)
  const [headerCollapsed, setHeaderCollapsed] = useState(() => {
    try { return localStorage.getItem('ourspace:header-collapsed') === '1' } catch { return false }
  })
  const panelRef = useRef(null)
  const headerRef = useRef(null)
  const [headerHeight, setHeaderHeight] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia?.('(max-width: 900px)').matches ? 66 : 78
  ))
  const unreadNotes = (data.notes || []).filter((note) => noteDirection(note, me, partner) === 'received' && !note.read).length
  const unreadNotifications = (data.notifications || []).filter((n) => n.recipient === me?.uid && !n.read).length

  useEffect(() => {
    if (!notifyOpen) return undefined
    const close = (event) => { if (panelRef.current && !panelRef.current.contains(event.target)) setNotifyOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [notifyOpen])

  useEffect(() => {
    if (window.matchMedia?.('(display-mode: standalone)').matches) return undefined
    const onPrompt = (event) => { event.preventDefault(); setInstallEvent(event) }
    const onInstalled = () => setInstallEvent(null)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  useEffect(() => { setQuickOpen(false); setNotifyOpen(false) }, [section])

  useEffect(() => {
    try { localStorage.setItem('ourspace:header-collapsed', headerCollapsed ? '1' : '0') } catch { /* storage unavailable */ }
  }, [headerCollapsed])

  useEffect(() => {
    const element = headerRef.current
    if (!element) return undefined
    const measure = () => { if (element.offsetHeight > 0) setHeaderHeight(element.offsetHeight) }
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const today = new Date().toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const partnerOnline = Boolean((data.presence || []).find((p) => p.id === partner?.uid)?.online)
  const activeNav = NAV.find((item) => item.id === section)

  return (
    <div className={`app ${headerCollapsed ? 'app--header-hidden' : ''}`} style={{ '--topbar-h': `${headerHeight}px` }}>
      <aside className="sidebar">
        <div className="brand">
          <span className="brand__mark"><Sparkles size={19} /></span>
          <span><span className="brand__name">OURSPACE</span><span className="brand__tag">Our shared life</span></span>
        </div>
        <nav className="nav" aria-label="Main navigation">
          {NAV.map(({ id, label, icon: Icon }) => (
            <button type="button" key={id} className={`nav__item ${section === id ? 'is-active' : ''}`} onClick={() => navigate(id)}>
              <Icon size={18} /><span className="nav__label">{label}</span>
              {id === 'notes' && unreadNotes > 0 && <Badge tone="rose">{unreadNotes}</Badge>}
            </button>
          ))}
        </nav>
        <div className="sidebar__bottom">
          <div className="household-chip">
            <Avatar name={household?.name || 'Home'} size={34} color="#DCE5DA" />
            <span><strong className="truncate">{household?.name || 'Our household'}</strong><small>{data.members?.length || 0} members</small></span>
          </div>
          <div className="sidebar__status"><span className={`status-dot ${online ? '' : 'status-dot--off'}`} />{online ? 'Connected · live updates' : 'Reconnecting…'}</div>
          <button type="button" className="nav__item" onClick={() => signOut(auth)} style={{ marginTop: 8 }}><LogOut size={17} />Sign out</button>
        </div>
      </aside>

      <div className="main">
        <header className={`topbar ${headerCollapsed ? 'topbar--collapsed' : ''}`} ref={headerRef}>
          <div className="topbar__date"><strong>{today.split(',')[0]}</strong>{today.split(',').slice(1).join(',')}</div>
          <div className="topbar__spacer" />
          {!online && <span className="topbar__offline">Offline</span>}
          {installEvent && (
            <button type="button" className="btn btn--ghost btn--sm topbar__install"
              onClick={async () => { installEvent.prompt(); await installEvent.userChoice; setInstallEvent(null) }}>
              <Download size={15} /><span>Install</span>
            </button>
          )}
          {partner && (
            <div className="topbar__partners">
              <Avatar name={partner.name} src={partner.photoURL} size={34} online={partnerOnline} />
              <div><strong>{partner.name}</strong><small>{partnerOnline ? 'Online now' : 'Away'}</small></div>
            </div>
          )}
          <IconButton icon={RefreshCw} label="Sync now" onClick={() => window.dispatchEvent(new Event('ourspace:data-changed'))} />
          <div style={{ position: 'relative' }} ref={panelRef}>
            <IconButton icon={Bell} label="Notifications" className={`notification-btn ${notifyOpen ? 'is-active' : ''}`} onClick={() => setNotifyOpen((open) => !open)} />
            {unreadNotifications > 0 && <i />}
            {notifyOpen && <NotificationPanel onClose={() => setNotifyOpen(false)} />}
          </div>
          <IconButton icon={Plus} label="Quick add" className="topbar__quick" onClick={() => setQuickOpen((open) => !open)} />
          <Avatar name={me?.name || 'Me'} src={me?.photoURL} size={36} online />
          <span className="small muted" style={{ maxWidth: 120 }}>{activeNav?.label}</span>
          <IconButton
            icon={headerCollapsed ? ChevronDown : ChevronUp}
            label={headerCollapsed ? 'Expand header' : 'Collapse header'}
            className="topbar__collapse"
            aria-expanded={!headerCollapsed}
            onClick={() => setHeaderCollapsed((value) => !value)}
          />
        </header>
        <div className="content">{children}</div>
      </div>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        {NAV.map(({ id, label, icon: Icon }) => (
          <button type="button" key={id} className={`bottom-nav__item ${section === id ? 'is-active' : ''}`} onClick={() => navigate(id)}>
            <Icon size={19} /><span>{label}</span>
            {id === 'notes' && unreadNotes > 0 && <span className="bottom-nav__badge">{unreadNotes}</span>}
          </button>
        ))}
      </nav>

      {quickOpen && (
        <div className="fab-menu" role="menu">
          {QUICK.filter(({ type }) => type !== 'partnerNote' || partner).map(({ type, label, icon: Icon }) => (
            <button type="button" role="menuitem" className="fab-menu__item" key={type} onClick={() => { openForm(type); setQuickOpen(false) }}>
              <span><Icon size={15} /></span>{label}
            </button>
          ))}
        </div>
      )}
      <button type="button" className={`fab ${quickOpen ? 'is-open' : ''}`} aria-label="Quick add" aria-expanded={quickOpen} onClick={() => setQuickOpen((open) => !open)}>
        <Plus size={24} />
      </button>

      <NoteAlerts />

      {headerCollapsed && (
        <button
          type="button"
          className="topbar-handle"
          aria-label="Show header"
          title="Show header"
          aria-expanded="false"
          onClick={() => setHeaderCollapsed(false)}
        >
          <ChevronDown size={16} />
        </button>
      )}
    </div>
  )
}
