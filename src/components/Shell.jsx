import { useEffect, useRef, useState } from 'react'
import {
  Bell, CalendarDays, CheckCheck, ChevronDown, ChevronUp, Download, Home, ListTodo, LogOut,
  Images, NotebookPen, Plus, RefreshCw, Settings, Sparkles, Wallet,
} from 'lucide-react'
import { signOut } from 'firebase/auth'
import { auth, patch, stamp } from '../firebase/app'
import { useApp } from '../lib/context'
import { normalizeMember, relativeTime, noteDirection } from '../lib/utils'
import { Avatar, Badge, IconButton, useToast } from './UI'
import NoteAlerts from './NoteAlerts'
import MissedDigest from './MissedDigest'
import CreatorCredit from './CreatorCredit'

export const NAV = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'notes', label: 'Notes', icon: NotebookPen },
  { id: 'budget', label: 'Budget', icon: Wallet },
  { id: 'tasks', label: 'To-do', icon: ListTodo },
  { id: 'gallery', label: 'Gallery', icon: Images },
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

const NOTIFICATION_SECTIONS = {
  note: 'notes',
  task: 'tasks',
  taskDone: 'tasks',
  event: 'calendar',
  calendar: 'calendar',
  expense: 'budget',
  income: 'budget',
  budget: 'budget',
  contribution: 'budget',
  savings: 'budget',
}

const QUICK_SECTIONS = {
  event: 'calendar',
  note: 'notes',
  partnerNote: 'notes',
  expense: 'budget',
  income: 'budget',
  task: 'tasks',
  contribution: 'budget',
}

function NotificationPanel({ onClose }) {
  const { data, me, householdId, hiddenSections, navigate, partner } = useApp()
  const toast = useToast()
  const members = (data.members || []).map(normalizeMember)
  const notifications = (data.notifications || []).filter((notification) => (
    !NOTIFICATION_SECTIONS[notification.type]
    || !hiddenSections?.includes(NOTIFICATION_SECTIONS[notification.type])
  ))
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
    const target = {
      ...NOTIFICATION_SECTIONS,
    }[notification.type]
    if (target) navigate(target)
    onClose?.()
  }

  const markAllRead = async () => {
    const pending = mine.filter((notification) => !notification.read)
    const results = await Promise.allSettled(pending.map((notification) => (
      patch(`households/${householdId}/notifications/${notification.id}`, { read: true })
    )))
    const failed = results.filter((result) => result.status === 'rejected').length
    toast(failed ? `${failed} notification${failed === 1 ? '' : 's'} could not be updated` : 'Notifications marked as read', failed ? 'error' : 'success')
  }

  return (
    <div id="notifications-panel" className="dropdown dropdown--notifications" role="region" aria-label="Notifications">
      <div className="row row--between" style={{ padding: '7px 10px 11px' }}>
        <strong style={{ fontSize: 13 }}>Notifications</strong>
        {unread > 0 && <button type="button" className="card__link" onClick={markAllRead}><CheckCheck size={14} /> Mark all read</button>}
      </div>
      <div style={{ maxHeight: 340, overflowY: 'auto' }}>
        {mine.length === 0 && <p className="muted small center" style={{ padding: 22 }}>You're all caught up.</p>}
        {mine.map((notification) => {
          const sender = members.find((member) => member.uid === notification.sender)
            || (notification.sender === me?.uid ? me : null)
            || partner
          const senderName = notification.senderName || sender?.name || 'Partner'
          return (
            <button type="button" key={notification.id} className={`dropdown__item ${notification.read ? '' : 'unread'}`}
              onClick={() => openNotification(notification)}>
              <span className="notification__avatar">
                <Avatar name={senderName} src={sender?.photoURL} size={34} />
                {!notification.read && <i aria-hidden="true" />}
              </span>
              <span><strong>{notification.title}</strong><small>{notification.body}</small><small>{relativeTime(notification.createdAt)}</small></span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default function Shell({ children }) {
  const { me, partner, household, data, section, hiddenSections = [], navigate, openForm, online } = useApp()
  const toast = useToast()
  const [notifyOpen, setNotifyOpen] = useState(false)
  const [quickOpen, setQuickOpen] = useState(false)
  const [installEvent, setInstallEvent] = useState(null)
  const [headerCollapsed, setHeaderCollapsed] = useState(() => {
    try { return localStorage.getItem('ourspace:header-collapsed') === '1' } catch { return false }
  })
  const panelRef = useRef(null)
  const quickMenuRef = useRef(null)
  const quickButtonRef = useRef(null)
  const quickHeaderButtonRef = useRef(null)
  const headerRef = useRef(null)
  const [headerHeight, setHeaderHeight] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia?.('(max-width: 900px)').matches ? 66 : 78
  ))
  const notificationsEnabled = me?.preferences?.notifications !== false
  const unreadNotes = notificationsEnabled && !hiddenSections.includes('notes')
    ? (data.notes || []).filter((note) => noteDirection(note, me, partner) === 'received' && !note.read).length
    : 0
  const unreadNotifications = notificationsEnabled
    ? (data.notifications || []).filter((notification) => (
      notification.recipient === me?.uid
      && !notification.read
      && (!NOTIFICATION_SECTIONS[notification.type] || !hiddenSections.includes(NOTIFICATION_SECTIONS[notification.type]))
    )).length
    : 0
  const visibleNav = NAV.filter(({ id }) => !hiddenSections.includes(id))
  const visibleQuick = QUICK.filter(({ type }) => (
    (type !== 'partnerNote' || partner)
    && (!QUICK_SECTIONS[type] || !hiddenSections.includes(QUICK_SECTIONS[type]))
  ))

  useEffect(() => {
    if (!notifyOpen) return undefined
    const close = (event) => { if (panelRef.current && !panelRef.current.contains(event.target)) setNotifyOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [notifyOpen])

  useEffect(() => {
    if (!quickOpen) return undefined
    const close = (event) => {
      const insideMenu = quickMenuRef.current?.contains(event.target)
      const insideFab = quickButtonRef.current?.contains(event.target)
      const insideHeaderButton = quickHeaderButtonRef.current?.contains(event.target)
      if (!insideMenu && !insideFab && !insideHeaderButton) setQuickOpen(false)
    }
    const onKey = (event) => { if (event.key === 'Escape') setQuickOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', onKey)
    }
  }, [quickOpen])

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

  useEffect(() => {
    if (!me?.uid || !notificationsEnabled || hiddenSections.includes('calendar')) return undefined
    const storageKey = `ourspace:event-reminders:${me.uid}`
    let seen
    try { seen = new Set(JSON.parse(localStorage.getItem(storageKey) || '[]')) }
    catch { seen = new Set() }
    const timers = []
    const offsets = { '30m': 30 * 60 * 1000, '1h': 60 * 60 * 1000, '1d': 24 * 60 * 60 * 1000 }

    const remember = (eventId) => {
      seen.add(eventId)
      try { localStorage.setItem(storageKey, JSON.stringify([...seen].slice(-500))) } catch { /* storage unavailable */ }
    }

    ;(data.calendar || []).forEach((event) => {
      const offset = offsets[event.reminder]
      const reminderId = `${event.id}:${event.startDate}:${event.startTime || ''}:${event.reminder}:${event.updatedAt || ''}`
      if (!event.id || !offset || !event.startDate || seen.has(reminderId)) return
      const startsAt = new Date(`${event.startDate}T${event.startTime || '09:00'}:00`).getTime()
      if (!Number.isFinite(startsAt) || startsAt <= Date.now()) return
      const reminderAt = startsAt - offset
      let timer
      const checkReminder = () => {
        const remaining = reminderAt - Date.now()
        if (remaining > 0) {
          timer = setTimeout(checkReminder, Math.min(remaining, 6 * 60 * 60 * 1000))
          timers.push(timer)
          return
        }
        remember(reminderId)
        const minutes = Math.max(1, Math.ceil((startsAt - Date.now()) / 60000))
        toast(
          `Coming up: ${event.title} in ${minutes < 60 ? `${minutes} min` : `${Math.ceil(minutes / 60)} hr`}`,
          'info',
          { name: partner?.name || me?.name || 'OURSPACE', src: partner?.photoURL || me?.photoURL }
        )
      }
      checkReminder()
    })
    return () => timers.forEach(clearTimeout)
  }, [data.calendar, hiddenSections, me?.name, me?.photoURL, me?.uid, notificationsEnabled, partner?.name, partner?.photoURL, toast])

  const today = new Date().toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const partnerOnline = Boolean((data.presence || []).find((p) => p.id === partner?.uid)?.online)
  const activeNav = NAV.find((item) => item.id === section)

  return (
    <div className={`app ${headerCollapsed ? 'app--header-hidden' : ''}`} style={{ '--topbar-h': `${headerHeight}px` }}>
      <aside className="sidebar">
        <div className="brand">
          <span className="brand__mark"><Sparkles size={19} /></span>
          <span><span className="brand__name">OURSPACE</span><span className="brand__tag">A little space for us</span></span>
        </div>
        <nav className="nav" aria-label="Main navigation">
          {visibleNav.map(({ id, label, icon: Icon }) => (
            <button type="button" key={id} className={`nav__item ${section === id ? 'is-active' : ''}`} aria-current={section === id ? 'page' : undefined} onClick={() => navigate(id)}>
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
          <CreatorCredit className="creator-credit--sidebar" />
        </div>
      </aside>

      <div className="main">
        <header
          id="app-header"
          className={`topbar ${headerCollapsed ? 'topbar--collapsed' : ''}`}
          ref={headerRef}
          aria-hidden={headerCollapsed}
          inert={headerCollapsed}
        >
          <div className="topbar__date"><strong>{today.split(',')[0]}</strong>{today.split(',').slice(1).join(',')}</div>
          <div className="topbar__spacer" />
          {!online && <span className="topbar__offline">Offline</span>}
          {installEvent && (
            <button type="button" className="btn btn--ghost btn--sm topbar__install"
              onClick={async () => {
                try { installEvent.prompt(); await installEvent.userChoice }
                catch { /* Installation can be dismissed or unsupported. */ }
                finally { setInstallEvent(null) }
              }}>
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
            <IconButton
              icon={Bell}
              label={unreadNotifications ? `Notifications, ${unreadNotifications} unread` : 'Notifications'}
              className={`notification-btn ${notifyOpen ? 'is-active' : ''}`}
              aria-expanded={notifyOpen}
              aria-controls="notifications-panel"
              onClick={() => setNotifyOpen((open) => !open)}
            />
            {unreadNotifications > 0 && <i />}
            {notifyOpen && <NotificationPanel onClose={() => setNotifyOpen(false)} />}
          </div>
          <IconButton icon={Plus} label="Quick add" className="topbar__quick" ref={quickHeaderButtonRef} aria-expanded={quickOpen} aria-controls="quick-menu" onClick={() => setQuickOpen((open) => !open)} />
          <Avatar name={me?.name || 'Me'} src={me?.photoURL} size={36} online />
          <span className="small muted" style={{ maxWidth: 120 }}>{activeNav?.label}</span>
          <IconButton
            icon={headerCollapsed ? ChevronDown : ChevronUp}
            label={headerCollapsed ? 'Expand header' : 'Collapse header'}
            className="topbar__collapse"
            aria-expanded={!headerCollapsed}
            aria-controls="app-header"
            onClick={() => setHeaderCollapsed((value) => !value)}
          />
        </header>
        <div className="content">{children}</div>
      </div>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        {visibleNav.map(({ id, label, icon: Icon }) => (
          <button type="button" key={id} className={`bottom-nav__item ${section === id ? 'is-active' : ''}`} aria-current={section === id ? 'page' : undefined} onClick={() => navigate(id)}>
            <Icon size={19} /><span>{label}</span>
            {id === 'notes' && unreadNotes > 0 && <span className="bottom-nav__badge">{unreadNotes}</span>}
          </button>
        ))}
      </nav>

      {quickOpen && (
        <div id="quick-menu" className="fab-menu" role="menu" ref={quickMenuRef}>
          {visibleQuick.map(({ type, label, icon: Icon }) => (
            <button type="button" role="menuitem" className="fab-menu__item" key={type} onClick={() => { openForm(type); setQuickOpen(false) }}>
              <span><Icon size={15} /></span>{label}
            </button>
          ))}
        </div>
      )}
      <button type="button" className={`fab ${quickOpen ? 'is-open' : ''}`} aria-label="Quick add" aria-expanded={quickOpen} aria-controls="quick-menu" onClick={() => setQuickOpen((open) => !open)} ref={quickButtonRef}>
        <Plus size={24} />
      </button>

      {notificationsEnabled && !hiddenSections.includes('notes') && <NoteAlerts />}
      {notificationsEnabled && <MissedDigest />}

      {headerCollapsed && (
        <button
          type="button"
          className="topbar-handle"
          aria-label="Show header"
          title="Show header"
          aria-controls="app-header"
          aria-expanded="false"
          onClick={() => setHeaderCollapsed(false)}
        >
          <ChevronDown size={16} />
        </button>
      )}
    </div>
  )
}
