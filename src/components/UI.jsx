import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Check, Info, X } from 'lucide-react'

const ToastContext = createContext(null)
const modalStack = []
let bodyOverflowBeforeModal = ''

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const timers = useRef(new Map())
  useEffect(() => () => timers.current.forEach((timer) => clearTimeout(timer)), [])
  const dismiss = useCallback((id) => {
    clearTimeout(timers.current.get(id))
    timers.current.delete(id)
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])
  const show = useCallback((message, tone = 'success', avatar = null) => {
    const id = `${Date.now()}${Math.random()}`
    setToasts((current) => [...current.slice(-3), { id, message, tone, avatar }])
    timers.current.set(id, setTimeout(() => dismiss(id), 4200))
  }, [dismiss])
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toast-stack" aria-live="polite">
        {toasts.map((toast) => (
          <div className={`toast toast--${toast.tone}`} key={toast.id} role={toast.tone === 'error' ? 'alert' : 'status'}>
            {toast.tone === 'error' ? <AlertTriangle size={17} /> : toast.tone === 'info' ? <Info size={17} /> : <Check size={17} />}
            {toast.avatar && <Avatar name={toast.avatar.name} src={toast.avatar.src} size={28} />}
            <span>{toast.message}</span>
            <button type="button" onClick={() => dismiss(toast.id)} aria-label="Dismiss notification"><X size={15} /></button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext) || (() => {})

export function Button({ children, variant = 'primary', size = 'md', icon: Icon, className = '', ...props }) {
  return (
    <button type="button" className={`btn btn--${variant} btn--${size} ${className}`} {...props}>
      {Icon && <Icon size={size === 'sm' ? 15 : 17} />}
      {children}
    </button>
  )
}

export function IconButton({ icon: Icon, label, className = '', size = 18, ...props }) {
  return (
    <button type="button" className={`icon-btn ${className}`} aria-label={label} title={label} {...props}>
      <Icon size={size} />
    </button>
  )
}

export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md' }) {
  const modalId = useId()
  const dialogRef = useRef(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    if (!open) return undefined
    const stackToken = {}
    if (modalStack.length === 0) bodyOverflowBeforeModal = document.body.style.overflow
    modalStack.push(stackToken)
    const previousFocus = document.activeElement
    const onKey = (event) => {
      if (modalStack[modalStack.length - 1] !== stackToken) return
      if (event.key === 'Escape') {
        closeRef.current()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const focusable = [...dialogRef.current.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')]
        .filter((element) => element.getAttribute('aria-hidden') !== 'true')
      if (!focusable.length) {
        event.preventDefault()
        dialogRef.current.focus()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    dialogRef.current?.querySelector('.modal__head button')?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      const stackIndex = modalStack.lastIndexOf(stackToken)
      if (stackIndex >= 0) modalStack.splice(stackIndex, 1)
      if (modalStack.length === 0) document.body.style.overflow = bodyOverflowBeforeModal
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus()
    }
  }, [open])
  if (!open) return null
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className={`modal modal--${size}`} role="dialog" aria-modal="true" aria-labelledby={`${modalId}-title`} aria-describedby={subtitle ? `${modalId}-subtitle` : undefined} tabIndex={-1} ref={dialogRef}>
        <div className="modal__head">
          <div>
            <h2 id={`${modalId}-title`}>{title}</h2>
            {subtitle && <p id={`${modalId}-subtitle`}>{subtitle}</p>}
          </div>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </div>
        <div className="modal__body">{children}</div>
        {footer && <div className="modal__footer">{footer}</div>}
      </div>
    </div>,
    document.body
  )
}

export function ConfirmDialog({ open, title = 'Are you sure?', message, confirmLabel = 'Delete', onConfirm, onClose }) {
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (open) setBusy(false) }, [open])
  const confirm = async () => {
    setBusy(true)
    try {
      const result = await onConfirm?.()
      if (result !== false) onClose()
    } catch {
      // The action owns its error feedback; keep the confirmation open.
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm" footer={
      <>
        <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="danger" onClick={confirm} disabled={busy}>{busy ? 'Working…' : confirmLabel}</Button>
      </>
    }>
      <p className="muted">{message}</p>
    </Modal>
  )
}

export function Field({ label, hint, error, required, children, className = '' }) {
  return (
    <label className={`field ${className}`}>
      {label && <span className="field__label">{label}{required && <em> *</em>}</span>}
      {children}
      {error ? <span className="field__error">{error}</span> : hint ? <span className="field__hint">{hint}</span> : null}
    </label>
  )
}

export function Input(props) {
  return <input className="input" {...props} />
}
export function Textarea(props) {
  return <textarea className="input textarea" rows={3} {...props} />
}
export function Select({ children, ...props }) {
  return <select className="input select" {...props}>{children}</select>
}

export function Toggle({ checked, onChange, label, description }) {
  return (
    <label className="toggle-row">
      <span>
        <strong>{label}</strong>
        {description && <small>{description}</small>}
      </span>
      <input type="checkbox" checked={Boolean(checked)} onChange={(event) => onChange(event.target.checked)} />
      <span className="toggle" aria-hidden="true" />
    </label>
  )
}

export function Card({ children, className = '', onClick, title, action, icon: Icon, subtitle, style }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag className={`card ${onClick ? 'card--clickable' : ''} ${className}`} onClick={onClick} type={onClick ? 'button' : undefined} style={style}>
      {(title || action || Icon) && (
        <div className="card__head">
          {Icon && <span className="card__icon"><Icon size={18} /></span>}
          <div className="card__heading">
            <h3>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </Tag>
  )
}

export function EmptyState({ icon: Icon, title, message, action }) {
  return (
    <div className="empty-state">
      {Icon && <span className="empty-state__icon"><Icon size={24} /></span>}
      <strong>{title}</strong>
      {message && <p>{message}</p>}
      {action}
    </div>
  )
}

export function ProgressBar({ value, color, label, tone = 'sage', height = 8 }) {
  const percent = Math.max(0, Math.min(100, Number(value) || 0))
  return (
    <div className="progress-wrap">
      {label && <div className="progress-label"><span>{label}</span><strong>{Math.round(percent)}%</strong></div>}
      <div className="progress" role="progressbar" aria-label={label || 'Progress'} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(percent)} style={{ height }}>
        <div className={`progress__fill progress__fill--${tone}`} style={{ width: `${percent}%`, background: color }} />
      </div>
    </div>
  )
}

export function Avatar({ name = '', src, size = 36, color, online, className = '' }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => { setFailed(false) }, [src])
  const initials = name.split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '?'
  return (
    <span className={`avatar ${className}`} style={{ width: size, height: size, fontSize: size * 0.36, background: color || '#DCE5DA' }} title={name}>
      {src && !failed ? <img src={src} alt={name} onError={() => setFailed(true)} /> : initials}
      {online !== undefined && <i className={`avatar__dot ${online ? 'online' : ''}`} />}
    </span>
  )
}

export function Badge({ children, tone = 'neutral', className = '' }) {
  return <span className={`badge badge--${tone} ${className}`}>{children}</span>
}

export function Tabs({ tabs, active, onChange, className = '' }) {
  const onTabKeyDown = (event, index) => {
    let nextIndex = index
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (index + 1) % tabs.length
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (index - 1 + tabs.length) % tabs.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = tabs.length - 1
    else return
    event.preventDefault()
    onChange(tabs[nextIndex].id)
    event.currentTarget.parentElement?.querySelectorAll('[role="tab"]')[nextIndex]?.focus()
  }
  return (
    <div className={`tabs ${className}`} role="tablist">
      {tabs.map((tab, index) => (
        <button type="button" role="tab" aria-selected={active === tab.id} key={tab.id}
          tabIndex={active === tab.id ? 0 : -1}
          className={`tabs__item ${active === tab.id ? 'is-active' : ''}`}
          onClick={() => onChange(tab.id)}
          onKeyDown={(event) => onTabKeyDown(event, index)}>
          {tab.icon && <tab.icon size={16} />}
          {tab.label}
          {tab.count !== undefined && <span className="tabs__count">{tab.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function Skeleton({ className = '' }) {
  return <div className={`skeleton ${className}`} />
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="page-header__actions">{actions}</div>}
    </div>
  )
}
