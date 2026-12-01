import { useMemo, useState } from 'react'
import { CalendarDays, Check, CircleCheck, ListChecks, Pencil, Plus, Trash2 } from 'lucide-react'
import { destroy, logActivity, notify, patch, stamp } from '../firebase/app'
import { useApp } from '../lib/context'
import { dateKey, formatDate } from '../lib/utils'
import {
  Badge, Button, Card, ConfirmDialog, EmptyState, IconButton, PageHeader, ProgressBar, Tabs, useToast,
} from '../components/UI'

const PRIORITY = {
  low: { label: 'Low', color: '#9BA89D', tone: 'neutral' },
  medium: { label: 'Medium', color: '#7D94A9', tone: 'blue' },
  high: { label: 'High', color: '#C47A78', tone: 'danger' },
}

function celebrate() {
  const container = document.createElement('div')
  container.className = 'confetti'
  const colors = ['#7f9685', '#7d94a9', '#d9c5a6', '#c8848e', '#c99453']
  for (let i = 0; i < 28; i += 1) {
    const piece = document.createElement('i')
    piece.style.left = `${45 + Math.random() * 10}%`
    piece.style.top = '50%'
    piece.style.background = colors[i % colors.length]
    piece.style.animationDelay = `${Math.random() * 0.25}s`
    piece.style.transform = `translate(${Math.random() * 160 - 80}px, ${Math.random() * 60 - 30}px)`
    container.appendChild(piece)
  }
  document.body.appendChild(container)
  setTimeout(() => container.remove(), 1300)
}

export default function Tasks() {
  const { data, me, partner, householdId, openForm } = useApp()
  const toast = useToast()
  const [filter, setFilter] = useState('all')
  const [confirm, setConfirm] = useState(null)
  const tasks = useMemo(() => data.tasks || [], [data.tasks])
  const today = dateKey()

  const toggle = async (task) => {
    const completed = !task.completed
    try {
      await patch(`households/${householdId}/tasks/${task.id}`, {
        completed, completedAt: completed ? stamp() : null, updatedAt: stamp(),
      })
      if (completed) {
        celebrate()
        const sideEffects = [logActivity(householdId, me?.uid, 'completed a task', task.title, 'check')]
        if (task.assignee === 'both' || (task.assignee && task.assignee !== me?.uid)) {
          sideEffects.push(notify({
            householdId, recipient: partner?.uid, sender: me?.uid, senderName: me?.name,
            type: 'taskDone', entityId: `${task.id}-${Date.now()}`,
            title: 'Task completed', body: `${me?.name || 'Your partner'} finished “${task.title}”`,
          }))
        }
        Promise.allSettled(sideEffects).then((results) => {
          if (results.some((result) => result.status === 'rejected')) toast('Task updated, but some shared updates may not have synced.', 'info')
        })
      }
    } catch (err) { toast(err.message, 'error') }
  }

  const remove = async () => {
    try {
      await destroy(`households/${householdId}/tasks/${confirm.id}`)
      toast('Task deleted')
      setConfirm(null)
      return true
    } catch (err) {
      toast(err.message, 'error')
      return false
    }
  }

  const counts = {
    all: tasks.length,
    mine: tasks.filter((task) => task.assignee === me?.uid || task.assignee === 'both').length,
    partner: tasks.filter((task) => task.assignee === partner?.uid || task.assignee === 'both').length,
    shared: tasks.filter((task) => task.assignee === 'both').length,
    completed: tasks.filter((task) => task.completed).length,
    overdue: tasks.filter((task) => !task.completed && task.dueDate && task.dueDate < today).length,
  }
  const done = counts.completed
  const progress = tasks.length ? (done / tasks.length) * 100 : 0
  const visible = useMemo(() => {
    const filtered = tasks.filter((task) => {
      if (filter === 'mine') return task.assignee === me?.uid || task.assignee === 'both'
      if (filter === 'partner') return task.assignee === partner?.uid || task.assignee === 'both'
      if (filter === 'shared') return task.assignee === 'both'
      if (filter === 'completed') return task.completed
      if (filter === 'overdue') return !task.completed && task.dueDate && task.dueDate < today
      if (filter === 'open') return !task.completed
      return true
    })
    const priority = { high: 0, medium: 1, low: 2 }
    return filtered.sort((a, b) => Number(a.completed) - Number(b.completed) || (priority[a.priority] ?? 1) - (priority[b.priority] ?? 1) || String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')))
  }, [tasks, filter, me?.uid, partner?.uid, today])

  return (
    <>
      <PageHeader title="To-do" subtitle="Share the load and celebrate the small wins." actions={<Button icon={Plus} onClick={() => openForm('task')}>New task</Button>} />
      <Card className="task-progress-card" style={{ marginBottom: 20 }}>
        <div className="ring" style={{ background: `conic-gradient(var(--sage) ${progress}%, var(--surface-alt) 0)` }}><span>{Math.round(progress)}%</span></div>
        <div className="stack" style={{ gap: 9 }}>
          <div className="row row--between"><strong style={{ fontSize: 15 }}>Household progress</strong><Badge tone="sage">{done} of {tasks.length} done</Badge></div>
          <ProgressBar value={progress} tone="sage" />
          <span className="small muted">{tasks.length - done} still to do · {counts.overdue} overdue · {counts.shared} shared</span>
        </div>
      </Card>
      <Tabs style={{ marginBottom: 18 }} active={filter} onChange={setFilter} tabs={[
        { id: 'all', label: 'All', icon: ListChecks, count: counts.all },
        { id: 'mine', label: 'My tasks', count: counts.mine },
        { id: 'partner', label: `${partner?.name?.split(' ')[0] || 'Partner'}'s`, count: counts.partner },
        { id: 'shared', label: 'Shared', count: counts.shared },
        { id: 'open', label: 'Open', count: counts.all - counts.completed },
        { id: 'completed', label: 'Completed', count: counts.completed },
        { id: 'overdue', label: 'Overdue', count: counts.overdue },
      ]} />
      <div className="stack">
        {visible.length === 0 && (
          <Card><EmptyState icon={CircleCheck} title={filter === 'overdue' ? 'Nothing overdue' : 'All clear here'} message="Add a task or enjoy the calm." action={<Button size="sm" icon={Plus} onClick={() => openForm('task')}>New task</Button>} /></Card>
        )}
        {visible.map((task) => {
          const priority = PRIORITY[task.priority] || PRIORITY.medium
          const assignee = task.assignee === 'both' ? 'Both of us' : task.assignee === me?.uid ? me?.name : partner?.name
          const overdue = !task.completed && task.dueDate && task.dueDate < today
          return (
            <div className={`task-row ${task.completed ? 'is-done' : ''}`} key={task.id}>
              <span className="priority-line" style={{ background: priority.color }} />
              <button type="button" className={`task-check ${task.completed ? 'is-done' : ''}`} onClick={() => toggle(task)} aria-label={task.completed ? 'Reopen task' : 'Complete task'}><Check size={14} /></button>
              <span style={{ minWidth: 0, flex: 1 }}>
                <span className="task-row__title">{task.title}</span>
                {task.description && <span className="task-row__desc">{task.description}</span>}
                <span className="task-meta">
                  <Badge tone={priority.tone}>{priority.label}</Badge>
                  <Badge>{assignee || 'Shared'}</Badge>
                  {task.category && <Badge>{task.category}</Badge>}
                  {task.dueDate && <Badge tone={overdue ? 'danger' : 'neutral'}><CalendarDays size={11} />{formatDate(task.dueDate)}{overdue ? ' · Overdue' : ''}</Badge>}
                </span>
              </span>
              <span className="task-row__actions">
                <IconButton icon={Pencil} size={15} label="Edit task" onClick={() => openForm('task', { item: task })} />
                <IconButton icon={Trash2} size={15} label="Delete task" onClick={() => setConfirm(task)} />
              </span>
            </div>
          )
        })}
      </div>
      <ConfirmDialog open={Boolean(confirm)} onClose={() => setConfirm(null)} onConfirm={remove} title="Delete this task?" message="It will disappear from both of your lists." />
    </>
  )
}
