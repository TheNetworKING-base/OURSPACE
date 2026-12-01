import { useState } from 'react'
import { CalendarDays, Heart, NotebookPen, PiggyBank, Receipt, Target, Wallet } from 'lucide-react'
import {
  Badge, Button, ConfirmDialog, Field, Input, Modal, Select, Textarea, Toggle, useToast,
} from './UI'
import {
  BUDGET_CATEGORIES, EVENT_CATEGORIES, NOTE_COLORS, addDays, dateKey,
} from '../lib/utils'
import { create, destroy, logActivity, notificationId, notify, patch, stamp } from '../firebase/app'

function useFormState(initial) {
  const [value, setValue] = useState(initial)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  return { value, setValue, errors, setErrors, busy, setBusy }
}

function FormFooter({ onClose, busy, submitLabel, deleteLabel, onDelete, formId }) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  return (
    <>
      {onDelete && <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={busy}>{deleteLabel || 'Delete'}</Button>}
      <span style={{ flex: 1 }} />
      <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
      <Button type="submit" form={formId} disabled={busy}>{busy ? 'Saving…' : submitLabel || 'Save'}</Button>
      {onDelete && (
        <ConfirmDialog
          open={confirmDelete}
          onClose={() => setConfirmDelete(false)}
          onConfirm={onDelete}
          title="Delete this item?"
          message="This item (or the selected recurring series) will be removed for both of you. This cannot be undone."
        />
      )}
    </>
  )
}

const assigneeOptions = (me, partner) => [
  ...(me?.uid ? [{ value: me.uid, label: me.name || 'Me' }] : []),
  ...(partner?.uid ? [{ value: partner.uid, label: partner.name || 'Partner' }] : []),
  { value: 'both', label: 'Both of us' },
]

const runSideEffects = (operations, toast, warning = '') => {
  Promise.allSettled(operations).then((results) => {
    if (warning && results.some((result) => result.status === 'rejected')) toast(warning, 'info')
  })
}

export function EventForm({ open, onClose, householdId, me, partner, events = [], item, initial }) {
  const start = initial?.startDate || dateKey()
  const base = {
    title: item?.title || '', description: item?.description || '',
    startDate: item?.startDate || start, endDate: item?.endDate || start,
    startTime: item?.startTime || '09:00', endTime: item?.endTime || '10:00',
    category: item?.category || 'together', assignee: item?.assignee || 'both',
    important: Boolean(item?.important), recurrence: item?.recurrence || 'none',
    reminder: item?.reminder || 'none', location: item?.location || '',
  }
  const form = useFormState(base)
  const toast = useToast()
  const [series, setSeries] = useState(false)

  const save = async (event) => {
    event.preventDefault()
    const v = form.value
    const errors = {}
    if (!v.title.trim()) errors.title = 'Give the event a title'
    if (!v.startDate) errors.startDate = 'Choose a start date'
    if (v.endDate && v.endDate < v.startDate) errors.endDate = 'End date must be after the start date'
    if (v.endTime && v.startTime && v.endDate === v.startDate && v.endTime <= v.startTime) errors.endTime = 'End time must be after start time'
    form.setErrors(errors)
    if (Object.keys(errors).length) return
    form.setBusy(true)
    try {
      const payload = {
        ...v, title: v.title.trim(), createdBy: item?.createdBy || me?.uid,
        updatedAt: stamp(),
      }
      if (item) {
        if (series && item.seriesId) {
          const seriesEvents = events.filter((e) => e.seriesId === item.seriesId)
          await Promise.all(seriesEvents.map((entry) => {
            const { id, createdAt, startDate, endDate, ...rest } = payload
            void id; void createdAt; void startDate; void endDate
            return patch(`households/${householdId}/calendar/${entry.id}`, {
              ...rest, startDate: entry.startDate, endDate: entry.endDate, updatedAt: stamp(),
            })
          }))
        } else {
          const { id, createdAt, ...rest } = payload
          void id; void createdAt
          await patch(`households/${householdId}/calendar/${item.id}`, rest)
        }
        runSideEffects([logActivity(householdId, me?.uid, 'updated an event', payload.title, 'calendar')], toast)
      } else {
        const seriesId = v.recurrence === 'none' ? null : `series-${Date.now()}`
        const occurrences = []
        const count = v.recurrence === 'daily' ? 30 : v.recurrence === 'weekly' ? 26 : v.recurrence === 'monthly' ? 12 : 1
        const durationDays = v.endDate && v.endDate !== v.startDate
          ? Math.max(0, Math.round((new Date(`${v.endDate}T00:00:00`) - new Date(`${v.startDate}T00:00:00`)) / 86400000))
          : 0
        for (let i = 0; i < count; i += 1) {
          const offset = v.recurrence === 'daily' ? i : v.recurrence === 'weekly' ? i * 7 : 0
          let date = v.startDate
          if (offset) date = dateKey(addDays(new Date(`${v.startDate}T00:00:00`), offset))
          if (v.recurrence === 'monthly' && i) {
            const [y, m, d] = v.startDate.split('-').map(Number)
            const monthStart = new Date(y, m - 1 + i, 1)
            const lastDay = new Date(y, m + i, 0).getDate()
            const next = new Date(monthStart.getFullYear(), monthStart.getMonth(), Math.min(d, lastDay))
            date = dateKey(next)
          }
          occurrences.push({
            ...payload, startDate: date,
            endDate: durationDays ? dateKey(addDays(new Date(`${date}T00:00:00`), durationDays)) : date,
            seriesId, createdAt: stamp(),
          })
        }
        const eventIds = await Promise.all(occurrences.map((entry) => create(`households/${householdId}/calendar`, entry)))
        const notification = notify({
          householdId, recipient: partner?.uid, sender: me?.uid, senderName: me?.name,
          type: 'calendar', entityId: seriesId || eventIds[0],
          title: 'Calendar update', body: `${me?.name || 'Your partner'} added “${payload.title}”`,
        })
        runSideEffects([
          notification,
          logActivity(householdId, me?.uid, 'added an event', payload.title, 'calendar'),
        ], toast, 'Event saved, but some shared updates may not have synced.')
      }
      toast('Event saved')
      onClose()
    } catch (err) {
      toast(err?.message || 'Could not save the event', 'error')
    } finally {
      form.setBusy(false)
    }
  }

  const remove = async () => {
    form.setBusy(true)
    try {
      if (series && item?.seriesId) {
        const seriesEvents = events.filter((e) => e.seriesId === item.seriesId)
        await Promise.all(seriesEvents.map((entry) => destroy(`households/${householdId}/calendar/${entry.id}`)))
      } else await destroy(`households/${householdId}/calendar/${item.id}`)
      runSideEffects([logActivity(householdId, me?.uid, 'deleted an event', item.title, 'calendar')], toast)
      toast('Event deleted')
      onClose()
      return true
    } catch (err) {
      toast(err?.message || 'Could not delete the event', 'error')
      return false
    }
    finally { form.setBusy(false) }
  }

  const set = (key, value) => form.setValue((prev) => ({ ...prev, [key]: value }))
  const v = form.value

  return (
    <Modal open={open} onClose={onClose} size="lg" title={item ? 'Edit event' : 'New event'} subtitle="Plan something worth looking forward to."
      footer={<FormFooter formId="event-form" onClose={onClose} busy={form.busy} submitLabel={item ? 'Save changes' : 'Create event'} onDelete={item ? remove : null} deleteLabel="Delete event" />}>
      <form onSubmit={save} id="event-form" className="form-grid">
        <Field label="Title" required error={form.errors.title} className="field--full">
          <Input value={v.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Date night" aria-invalid={Boolean(form.errors.title)} />
        </Field>
        <Field label="Start date" required error={form.errors.startDate}>
          <Input type="date" value={v.startDate} onChange={(e) => set('startDate', e.target.value)} />
        </Field>
        <Field label="End date" error={form.errors.endDate}>
          <Input type="date" value={v.endDate} onChange={(e) => set('endDate', e.target.value)} />
        </Field>
        <Field label="Start time">
          <Input type="time" value={v.startTime} onChange={(e) => set('startTime', e.target.value)} />
        </Field>
        <Field label="End time" error={form.errors.endTime}>
          <Input type="time" value={v.endTime} onChange={(e) => set('endTime', e.target.value)} />
        </Field>
        <Field label="Category">
          <Select value={v.category} onChange={(e) => set('category', e.target.value)}>
            {EVENT_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </Select>
        </Field>
        <Field label="For">
          <Select value={v.assignee} onChange={(e) => set('assignee', e.target.value)}>
            {assigneeOptions(me, partner).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        </Field>
        <Field label="Repeats" hint="Creates 30 daily, 26 weekly, or 12 monthly events.">
          <Select value={v.recurrence} onChange={(e) => set('recurrence', e.target.value)}>
            <option value="none">Does not repeat</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </Select>
        </Field>
          <Field label="Reminder" hint="Shown in OURSPACE while the app is open.">
          <Select value={v.reminder} onChange={(e) => set('reminder', e.target.value)}>
            <option value="none">No reminder</option>
            <option value="30m">30 minutes before</option>
            <option value="1h">1 hour before</option>
            <option value="1d">1 day before</option>
          </Select>
        </Field>
        <Field label="Location" className="field--full">
          <Input value={v.location} onChange={(e) => set('location', e.target.value)} placeholder="Optional" />
        </Field>
        <Field label="Description" className="field--full">
          <Textarea value={v.description} onChange={(e) => set('description', e.target.value)} placeholder="Add a few details…" />
        </Field>
        <div className="field--full">
          <Toggle checked={v.important} onChange={(val) => set('important', val)} label="Mark as important" description="Highlight this on the calendar" />
          {item?.seriesId && <Toggle checked={series} onChange={setSeries} label="Apply to whole series" description="Update or delete every occurrence" />}
        </div>
      </form>
    </Modal>
  )
}

export function NoteForm({ open, onClose, householdId, me, partner, item, initial }) {
  const kind = item?.kind || initial?.kind || 'shared'
  const isPartnerNote = ['partner', 'private', 'personal'].includes(kind)
  const storedRecipient = item?.to && typeof item.to === 'string' && item.to.length > 12 && !['shared', 'partner', 'them'].includes(item.to)
    ? item.to
    : null
  const recipient = isPartnerNote
    ? (storedRecipient || partner?.uid)
    : 'shared'
  const base = {
    title: item?.title || '', body: item?.body || '', kind,
    category: item?.category || 'general', color: item?.color || NOTE_COLORS[0],
  }
  const form = useFormState(base)
  const toast = useToast()
  const v = form.value

  const save = async (event) => {
    event.preventDefault()
    const errors = {}
    if (!v.title.trim() && !v.body.trim()) errors.body = 'Write something before saving'
    if (isPartnerNote && !recipient) errors.to = 'Add your partner before sending a note'
    form.setErrors(errors)
    if (Object.keys(errors).length) {
      if (errors.to) toast(errors.to, 'error')
      return
    }
    form.setBusy(true)
    try {
      const payload = {
        title: v.title.trim() || 'Untitled note', body: v.body.trim(),
        kind: isPartnerNote ? 'partner' : 'shared',
        category: v.category, color: v.color, to: recipient,
        author: item?.author || me?.uid, authorName: item?.authorName || me?.name,
        read: item?.read || false, reactions: item?.reactions || {},
        updatedAt: stamp(),
      }
      if (item) {
        await patch(`households/${householdId}/notes/${item.id}`, { ...payload, editedAt: stamp() })
        runSideEffects([logActivity(householdId, me?.uid, 'edited a note', payload.title, 'notebook')], toast)
      } else {
        const noteId = await create(`households/${householdId}/notes`, { ...payload, createdAt: stamp() })
        const sideEffects = [logActivity(householdId, me?.uid, 'wrote a note', payload.title, 'notebook')]
        if (isPartnerNote && recipient) {
          sideEffects.push(notify({
            householdId, recipient, sender: me?.uid, senderName: me?.name, type: 'note', entityId: noteId,
            title: 'A note for you', body: `${me?.name || 'Your partner'} sent you “${payload.title}”`,
          }))
        }
        runSideEffects(sideEffects, toast, 'Note saved, but some shared updates may not have synced.')
      }
      toast(item ? 'Note updated' : isPartnerNote ? 'Note sent' : 'Note saved')
      onClose()
    } catch (err) { toast(err?.message || 'Could not save the note', 'error') }
    finally { form.setBusy(false) }
  }

  const remove = async () => {
    form.setBusy(true)
    try {
      await destroy(`households/${householdId}/notes/${item.id}`)
      if (['partner', 'private', 'personal'].includes(item.kind || item.type) && item.author === me?.uid && partner?.uid) {
        await Promise.allSettled([
          destroy(`households/${householdId}/notifications/${notificationId('note', item.id, partner.uid)}`),
          destroy(`households/${householdId}/notifications/note__general__${partner.uid}`),
        ])
      }
      toast('Note deleted')
      onClose()
      return true
    } catch (err) {
      toast(err?.message || 'Could not delete the note', 'error')
      return false
    }
    finally { form.setBusy(false) }
  }

  const set = (key, value) => form.setValue((prev) => ({ ...prev, [key]: value }))
  return (
    <Modal open={open} onClose={onClose}
      title={item ? 'Edit note' : isPartnerNote ? `Write a note for ${partner?.name || 'your partner'}` : 'Write a shared note'}
      subtitle={isPartnerNote ? `Only ${partner?.name || 'your partner'} will see this.` : 'Visible to both of you.'}
      footer={<FormFooter formId="note-form" onClose={onClose} busy={form.busy} submitLabel={item ? 'Save changes' : isPartnerNote ? 'Send note' : 'Save note'} onDelete={item ? remove : null} />}>
      <form onSubmit={save} className="form-grid" id="note-form">
        <div className={`note-audience ${isPartnerNote ? 'is-private' : ''}`}>
          {isPartnerNote ? <Heart size={15} /> : <NotebookPen size={15} />}
          <span>{isPartnerNote ? `Private note to ${partner?.name || 'your partner'}` : 'Shared with both of you'}</span>
        </div>
        <Field label="Title" className="field--full">
          <Input value={v.title} onChange={(e) => set('title', e.target.value)} placeholder="Give it a short title" />
        </Field>
        <Field label="What's on your mind?" required error={form.errors.body} className="field--full">
          <Textarea rows={6} value={v.body} onChange={(e) => set('body', e.target.value)} placeholder="Write your note here…" aria-invalid={Boolean(form.errors.body)} />
        </Field>
        <Field label="Category" className="field--full">
          <Select value={v.category} onChange={(e) => set('category', e.target.value)}>
            {['general', 'shopping', 'ideas', 'important', 'plans', 'reminder'].map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}
          </Select>
        </Field>
        <div className="field field--full">
          <span className="field__label">Note colour</span>
          <div className="field-row">
            {NOTE_COLORS.map((color) => (
              <button type="button" key={color} className={`swatch ${v.color === color ? 'is-selected' : ''}`} style={{ background: color }} onClick={() => set('color', color)} aria-label={`Colour ${color}`} />
            ))}
          </div>
        </div>
      </form>
    </Modal>
  )
}

export function TransactionForm({ open, onClose, householdId, me, partner, item, initial }) {
  const base = {
    kind: item?.kind || initial?.kind || 'expense',
    title: item?.title || '', amount: item?.amount ?? '', category: item?.category || 'groceries',
    date: item?.date || dateKey(), description: item?.description || '', paidBy: item?.paidBy || me?.uid,
  }
  const form = useFormState(base)
  const toast = useToast()
  const v = form.value

  const save = async (event) => {
    event.preventDefault()
    const errors = {}
    if (!v.title.trim()) errors.title = 'Enter a description'
    if (!(Number(v.amount) > 0)) errors.amount = 'Enter an amount greater than zero'
    if (!v.date) errors.date = 'Choose a date'
    form.setErrors(errors)
    if (Object.keys(errors).length) return
    form.setBusy(true)
    try {
      const category = v.kind === 'income' ? 'income' : v.category
      const payload = {
        ...v, title: v.title.trim(), amount: Number(v.amount), category,
        author: item?.author || me?.uid, updatedAt: stamp(),
      }
      let notification = Promise.resolve()
      if (item) {
        const { id, createdAt, ...rest } = payload
        void id; void createdAt
        await patch(`households/${householdId}/transactions/${item.id}`, rest)
      } else {
        const transactionId = await create(`households/${householdId}/transactions`, { ...payload, createdAt: stamp() })
        notification = notify({
          householdId, recipient: partner?.uid, sender: me?.uid, senderName: me?.name,
          type: v.kind, entityId: transactionId,
          title: v.kind === 'income' ? 'Income recorded' : 'New expense',
          body: `${me?.name || 'Your partner'} added ${payload.title} (R${payload.amount})`,
        })
      }
      const activity = logActivity(householdId, me?.uid, item ? 'updated a transaction' : v.kind === 'income' ? 'added income' : 'added an expense', payload.title, 'wallet')
      if (item) runSideEffects([activity], toast)
      else runSideEffects([notification, activity], toast, 'Transaction saved, but some shared updates may not have synced.')
      toast('Transaction saved')
      onClose()
    } catch (err) { toast(err?.message || 'Could not save the transaction', 'error') }
    finally { form.setBusy(false) }
  }

  const remove = async () => {
    form.setBusy(true)
    try {
      await destroy(`households/${householdId}/transactions/${item.id}`)
      toast('Transaction deleted')
      onClose()
      return true
    } catch (err) {
      toast(err?.message || 'Could not delete the transaction', 'error')
      return false
    }
    finally { form.setBusy(false) }
  }

  const set = (key, value) => form.setValue((prev) => ({ ...prev, [key]: value }))
  return (
    <Modal open={open} onClose={onClose} title={item ? 'Edit transaction' : v.kind === 'income' ? 'Add income' : 'Add expense'} subtitle="Keep the numbers honest and the peace of mind intact."
      footer={<FormFooter formId="transaction-form" onClose={onClose} busy={form.busy} submitLabel={item ? 'Save changes' : 'Add transaction'} onDelete={item ? remove : null} />}>
      <form onSubmit={save} className="form-grid" id="transaction-form">
        <Field label="Type" className="field--full">
          <div className="tabs">
            <button type="button" className={`tabs__item ${v.kind === 'expense' ? 'is-active' : ''}`} onClick={() => set('kind', 'expense')}>Expense</button>
            <button type="button" className={`tabs__item ${v.kind === 'income' ? 'is-active' : ''}`} onClick={() => set('kind', 'income')}>Income</button>
          </div>
        </Field>
        <Field label="Title" required error={form.errors.title} className="field--full">
          <Input value={v.title} onChange={(e) => set('title', e.target.value)} placeholder={v.kind === 'income' ? 'e.g. Salary' : 'e.g. Weekly groceries'} aria-invalid={Boolean(form.errors.title)} />
        </Field>
        <Field label="Amount (R)" required error={form.errors.amount}>
          <Input type="number" min="0.01" step="0.01" inputMode="decimal" value={v.amount} onChange={(e) => set('amount', e.target.value)} placeholder="0.00" aria-invalid={Boolean(form.errors.amount)} />
        </Field>
        <Field label="Date" required error={form.errors.date}>
          <Input type="date" value={v.date} onChange={(e) => set('date', e.target.value)} />
        </Field>
        {v.kind === 'expense' && (
          <Field label="Category">
            <Select value={v.category} onChange={(e) => set('category', e.target.value)}>
              {BUDGET_CATEGORIES.filter((c) => c.id !== 'income').map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Paid by">
          <Select value={v.paidBy} onChange={(e) => set('paidBy', e.target.value)}>
            <option value={me?.uid}>{me?.name || 'Me'}</option>
            {partner?.uid && <option value={partner.uid}>{partner.name}</option>}
          </Select>
        </Field>
        <Field label="Description" className="field--full">
          <Textarea value={v.description} onChange={(e) => set('description', e.target.value)} placeholder="Optional details" />
        </Field>
      </form>
    </Modal>
  )
}

export function TaskForm({ open, onClose, householdId, me, partner, item, initial }) {
  const base = {
    title: item?.title || '', description: item?.description || '',
    assignee: item?.assignee || initial?.assignee || 'both', dueDate: item?.dueDate || '',
    priority: item?.priority || 'medium', category: item?.category || 'household',
    completed: Boolean(item?.completed),
  }
  const form = useFormState(base)
  const toast = useToast()
  const v = form.value

  const save = async (event) => {
    event.preventDefault()
    if (!v.title.trim()) { form.setErrors({ title: 'Enter a task title' }); return }
    form.setBusy(true)
    try {
      const payload = {
        ...v, title: v.title.trim(), author: item?.author || me?.uid, updatedAt: stamp(),
      }
      let notification = Promise.resolve()
      if (item) {
        const { id, createdAt, ...rest } = payload
        void id; void createdAt
        await patch(`households/${householdId}/tasks/${item.id}`, rest)
      } else {
        const taskId = await create(`households/${householdId}/tasks`, { ...payload, createdAt: stamp(), completedAt: null })
        notification = notify({
          householdId, recipient: partner?.uid, sender: me?.uid, senderName: me?.name,
          type: 'task', entityId: taskId, title: 'New task',
          body: `${me?.name || 'Your partner'} assigned “${payload.title}”${v.assignee === 'both' ? ' to both of you' : ' to you'}`,
        })
      }
      const activity = logActivity(householdId, me?.uid, item ? 'updated a task' : 'added a task', payload.title, 'check')
      runSideEffects([notification, activity], toast, item ? '' : 'Task saved, but some shared updates may not have synced.')
      toast('Task saved')
      onClose()
    } catch (err) { toast(err?.message || 'Could not save the task', 'error') }
    finally { form.setBusy(false) }
  }

  const remove = async () => {
    form.setBusy(true)
    try {
      await destroy(`households/${householdId}/tasks/${item.id}`)
      toast('Task deleted')
      onClose()
      return true
    } catch (err) {
      toast(err?.message || 'Could not delete the task', 'error')
      return false
    }
    finally { form.setBusy(false) }
  }

  const set = (key, value) => form.setValue((prev) => ({ ...prev, [key]: value }))
  return (
    <Modal open={open} onClose={onClose} title={item ? 'Edit task' : 'New task'} subtitle="Share the load, celebrate the little wins."
      footer={<FormFooter formId="task-form" onClose={onClose} busy={form.busy} submitLabel={item ? 'Save changes' : 'Create task'} onDelete={item ? remove : null} />}>
      <form onSubmit={save} className="form-grid" id="task-form">
        <Field label="Task" required error={form.errors.title} className="field--full">
          <Input value={v.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Pay electricity bill" aria-invalid={Boolean(form.errors.title)} />
        </Field>
        <Field label="Description" className="field--full">
          <Textarea value={v.description} onChange={(e) => set('description', e.target.value)} placeholder="Optional details" />
        </Field>
        <Field label="Assign to">
          <Select value={v.assignee} onChange={(e) => set('assignee', e.target.value)}>
            {assigneeOptions(me, partner).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        </Field>
        <Field label="Due date">
          <Input type="date" value={v.dueDate} onChange={(e) => set('dueDate', e.target.value)} />
        </Field>
        <Field label="Priority">
          <Select value={v.priority} onChange={(e) => set('priority', e.target.value)}>
            <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
          </Select>
        </Field>
        <Field label="Category">
          <Select value={v.category} onChange={(e) => set('category', e.target.value)}>
            {['household', 'admin', 'shopping', 'personal', 'shared', 'other'].map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}
          </Select>
        </Field>
      </form>
    </Modal>
  )
}

export function SavingsForm({ open, onClose, householdId, me, item }) {
  const base = { title: item?.title || '', target: item?.target ?? '', description: item?.description || '', emoji: item?.emoji || '🏡' }
  const form = useFormState(base)
  const toast = useToast()
  const v = form.value

  const save = async (event) => {
    event.preventDefault()
    if (!v.title.trim()) { form.setErrors({ title: 'Name your goal' }); return }
    if (!(Number(v.target) > 0)) { form.setErrors({ target: 'Enter a target amount' }); return }
    form.setBusy(true)
    try {
      const payload = { title: v.title.trim(), target: Number(v.target), description: v.description, emoji: v.emoji, updatedAt: stamp() }
      if (item) {
        const { id, createdAt, contributions, ...rest } = payload
        void id; void createdAt; void contributions
        await patch(`households/${householdId}/savings/${item.id}`, rest)
      } else {
        await create(`households/${householdId}/savings`, { ...payload, createdAt: stamp() })
        runSideEffects([logActivity(householdId, me?.uid, 'created a savings goal', payload.title, 'piggy')], toast)
      }
      toast('Savings goal saved')
      onClose()
    } catch (err) { toast(err?.message || 'Could not save the goal', 'error') }
    finally { form.setBusy(false) }
  }

  return (
    <Modal open={open} onClose={onClose} title={item ? 'Edit savings goal' : 'New savings goal'} subtitle="Every small contribution adds up."
      footer={<FormFooter formId="savings-form" onClose={onClose} busy={form.busy} submitLabel="Save goal" />}>
      <form onSubmit={save} className="form-grid" id="savings-form">
        <Field label="Goal name" required error={form.errors.title} className="field--full">
          <Input value={v.title} onChange={(e) => form.setValue((p) => ({ ...p, title: e.target.value }))} placeholder="e.g. Holiday fund" />
        </Field>
        <Field label="Target amount (R)" required error={form.errors.target}>
          <Input type="number" min="1" step="0.01" inputMode="decimal" value={v.target} onChange={(e) => form.setValue((p) => ({ ...p, target: e.target.value }))} />
        </Field>
        <Field label="Icon">
          <Select value={v.emoji} onChange={(e) => form.setValue((p) => ({ ...p, emoji: e.target.value }))}>
            {['🏡', '✈️', '🚗', '🎁', '💍', '📚', '🌱', '🎯'].map((emoji) => <option key={emoji} value={emoji}>{emoji}</option>)}
          </Select>
        </Field>
        <Field label="Description" className="field--full">
          <Textarea value={v.description} onChange={(e) => form.setValue((p) => ({ ...p, description: e.target.value }))} placeholder="What are you saving for?" />
        </Field>
      </form>
    </Modal>
  )
}

export function ContributionForm({ open, onClose, householdId, me, partner, goals = [], initialGoalId }) {
  const [goalId, setGoalId] = useState(initialGoalId || goals[0]?.id || '')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(dateKey())
  const [note, setNote] = useState('')
  const [by, setBy] = useState(me?.uid)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const toast = useToast()

  const save = async (event) => {
    event.preventDefault()
    if (!goalId) { setError('Create a savings goal first'); return }
    if (!(Number(amount) > 0)) { setError('Enter an amount greater than zero'); return }
    setBusy(true)
    try {
      const contributionId = await create(`households/${householdId}/savings/${goalId}/contributions`, {
        amount: Number(amount), date, note, by, author: me?.uid, createdAt: stamp(),
      })
      const goal = goals.find((g) => g.id === goalId)
      runSideEffects([
        logActivity(householdId, me?.uid, 'added to savings', `${goal?.title || 'a goal'} · R${Number(amount)}`, 'piggy'),
        notify({
          householdId, recipient: partner?.uid, sender: me?.uid, senderName: me?.name,
          type: 'contribution', entityId: contributionId,
        title: 'Savings contribution', body: `${me?.name || 'Your partner'} added R${Number(amount)} to ${goal?.title || 'a goal'}`,
        }),
      ], toast, 'Contribution saved, but some shared updates may not have synced.')
      toast('Contribution added')
      onClose()
    } catch (err) { toast(err?.message || 'Could not save the contribution', 'error') }
    finally { setBusy(false) }
  }

  return (
    <Modal open={open} onClose={onClose} title="Add to savings" subtitle="A little closer to the goal."
      footer={<FormFooter formId="contribution-form" onClose={onClose} busy={busy} submitLabel="Add contribution" />}>
      <form onSubmit={save} className="form-grid" id="contribution-form">
        <Field label="Goal" className="field--full">
          <Select value={goalId} onChange={(e) => setGoalId(e.target.value)}>
            {goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}
          </Select>
        </Field>
        <Field label="Amount (R)" required error={error}>
          <Input type="number" min="0.01" step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
        </Field>
        <Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Contributed by">
          <Select value={by} onChange={(e) => setBy(e.target.value)}>
            <option value={me?.uid}>{me?.name || 'Me'}</option>
            {partner?.uid && <option value={partner.uid}>{partner.name}</option>}
          </Select>
        </Field>
        <Field label="Note"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" /></Field>
      </form>
    </Modal>
  )
}

export function BudgetForm({ open, onClose, householdId, me, month, item }) {
  const base = { month: item?.month || month, limit: item?.limit ?? '' }
  const [value, setValue] = useState(base)
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState({})
  const toast = useToast()

  const save = async (event) => {
    event.preventDefault()
    const nextErrors = {}
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value.month)) nextErrors.month = 'Choose a valid month'
    if (!(Number(value.limit) > 0)) nextErrors.limit = 'Enter a monthly limit'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return
    setBusy(true)
    try {
      await patch(`households/${householdId}/budgets/${value.month}`, {
        limit: Number(value.limit), month: value.month, updatedBy: me?.uid, updatedAt: stamp(),
      })
      runSideEffects([logActivity(householdId, me?.uid, 'updated the budget', `R${Number(value.limit)} for ${value.month}`, 'wallet')], toast)
      toast('Budget updated')
      onClose()
    } catch (err) { toast(err?.message || 'Could not save the budget', 'error') }
    finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={onClose} title="Monthly budget" subtitle="Set a spending limit that feels right."
      footer={<FormFooter formId="budget-form" onClose={onClose} busy={busy} submitLabel="Save budget" />}>
      <form onSubmit={save} className="form-grid" id="budget-form">
        <Field label="Month" required error={errors.month}><Input type="month" value={value.month} onChange={(e) => setValue((p) => ({ ...p, month: e.target.value }))} aria-invalid={Boolean(errors.month)} /></Field>
        <Field label="Spending limit (R)" required error={errors.limit}>
          <Input type="number" min="1" step="0.01" inputMode="decimal" value={value.limit} onChange={(e) => setValue((p) => ({ ...p, limit: e.target.value }))} />
        </Field>
      </form>
    </Modal>
  )
}

export const formIcons = {
  event: CalendarDays, note: NotebookPen, partnerNote: Heart, expense: Receipt,
  income: Wallet, task: Badge, savings: PiggyBank, contribution: Target,
}
