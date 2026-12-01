import { useEffect, useRef, useState } from 'react'
import { CalendarDays, CheckCircle2, Clock3, ListTodo, X } from 'lucide-react'
import { useApp } from '../lib/context'
import { dateKey, formatDate, timeLabel } from '../lib/utils'
import { Avatar } from './UI'

const TASK_REMINDER_COOLDOWN = 6 * 60 * 60 * 1000
const TASK_REMINDER_CHECK = 30 * 60 * 1000

const lastActiveKey = (uid) => `ourspace:last-active:${uid}`
const lastTaskReminderKey = (uid) => `ourspace:last-task-reminder:${uid}`

const readTime = (key) => {
  try { return Number(localStorage.getItem(key)) || 0 } catch { return 0 }
}

const writeTime = (key, value) => {
  try { localStorage.setItem(key, String(value)) } catch { /* storage unavailable */ }
}

const eventEndTime = (event) => {
  const date = event.endDate || event.startDate
  if (!date) return 0
  const time = event.endTime || event.startTime || '23:59'
  const timestamp = new Date(`${date}T${time}:00`).getTime()
  return Number.isFinite(timestamp) ? timestamp : 0
}

function dueTasksForToday(tasks, today) {
  return tasks
    .filter((task) => !task.completed && task.dueDate && task.dueDate <= today)
    .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))
}

export default function MissedDigest() {
  const { data, me, partner, hiddenSections = [], navigate } = useApp()
  const [digest, setDigest] = useState(null)
  const eventsRef = useRef(data.calendar || [])
  const tasksRef = useRef(data.tasks || [])
  eventsRef.current = data.calendar || []
  tasksRef.current = data.tasks || []
  const notificationsEnabled = me?.preferences?.notifications !== false
  const calendarVisible = !hiddenSections.includes('calendar')
  const tasksVisible = !hiddenSections.includes('tasks')

  useEffect(() => {
    if (!me?.uid) return undefined
    const activeKey = lastActiveKey(me.uid)
    const reminderKey = lastTaskReminderKey(me.uid)
    let lastActive = readTime(activeKey)

    const evaluate = (checkMissedEvents, recordActivity = true) => {
      const now = Date.now()
      const today = dateKey(new Date(now))
      const missedEvents = calendarVisible && checkMissedEvents && lastActive
        ? eventsRef.current.filter((event) => {
          const endAt = eventEndTime(event)
          return endAt > lastActive && endAt <= now
        })
        : []
      const dueTasks = tasksVisible ? dueTasksForToday(tasksRef.current, today) : []
      const lastReminder = readTime(reminderKey)
      const shouldRemindTasks = notificationsEnabled
        && dueTasks.length > 0
        && now - lastReminder >= TASK_REMINDER_COOLDOWN

      if (notificationsEnabled && (missedEvents.length > 0 || shouldRemindTasks)) {
        setDigest({ events: missedEvents, taskIds: dueTasks.map((task) => task.id) })
        if (shouldRemindTasks) writeTime(reminderKey, now)
      } else {
        setDigest((current) => current ? {
          ...current,
          events: calendarVisible ? current.events : [],
          taskIds: dueTasks.map((task) => task.id),
        } : current)
      }

      if (recordActivity) {
        lastActive = now
        writeTime(activeKey, now)
      }
    }

    evaluate(true)
    const interval = setInterval(() => evaluate(false, !document.hidden), TASK_REMINDER_CHECK)
    const onVisibilityChange = () => {
      if (document.hidden) {
        lastActive = Date.now()
        writeTime(activeKey, lastActive)
      } else {
        evaluate(true)
      }
    }
    const onPageHide = () => {
      lastActive = Date.now()
      writeTime(activeKey, lastActive)
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('pagehide', onPageHide)
    }
  }, [calendarVisible, hiddenSections, me?.uid, notificationsEnabled, tasksVisible])

  if (!digest) return null

  const events = calendarVisible ? digest.events.filter((event) => (data.calendar || []).some((current) => current.id === event.id)) : []
  const tasks = tasksVisible ? digest.taskIds
    .map((id) => (data.tasks || []).find((task) => task.id === id))
    .filter((task) => task && !task.completed) : []

  if (!events.length && !tasks.length) return null

  const close = () => setDigest(null)
  const title = events.length
    ? 'While you were away'
    : 'A few things need your attention'

  return (
    <aside className="missed-digest" role="region" aria-label="Missed events and due tasks" aria-live="polite">
      <header className="missed-digest__header">
        <span className="missed-digest__icon">
          <Avatar name={partner?.name || me?.name || 'OURSPACE'} src={partner?.photoURL || me?.photoURL} size={38} />
        </span>
        <span className="missed-digest__heading">
          <strong>{title}</strong>
          <small>{events.length + tasks.length} {events.length + tasks.length === 1 ? 'thing' : 'things'} to catch up on</small>
        </span>
        <button type="button" className="missed-digest__close" onClick={close} aria-label="Close catch-up summary" title="Close">
          <X size={17} />
        </button>
      </header>

      <div className="missed-digest__body">
        {events.length > 0 && (
          <section className="missed-digest__section" aria-labelledby="missed-events-heading">
            <h2 id="missed-events-heading"><CalendarDays size={15} /> Missed events <span>{events.length}</span></h2>
            <div className="missed-digest__list">
              {events.map((event) => (
                <button type="button" className="missed-digest__item" key={event.id} onClick={() => { close(); navigate('calendar') }}>
                  <span className="missed-digest__item-icon"><CalendarDays size={15} /></span>
                  <span className="missed-digest__item-text">
                    <strong>{event.title || 'Calendar event'}</strong>
                    <small>{formatDate(event.startDate, { weekday: 'short', day: 'numeric', month: 'short' })}{event.startTime ? ` · ${timeLabel(event.startTime)}` : ''}</small>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {tasks.length > 0 && (
          <section className="missed-digest__section" aria-labelledby="due-tasks-heading">
            <h2 id="due-tasks-heading"><ListTodo size={15} /> Due &amp; overdue to-dos <span>{tasks.length}</span></h2>
            <div className="missed-digest__list">
              {tasks.map((task) => {
                const overdue = task.dueDate < dateKey()
                return (
                  <button type="button" className="missed-digest__item" key={task.id} onClick={() => { close(); navigate('tasks') }}>
                    <span className={`missed-digest__item-icon ${overdue ? 'is-overdue' : ''}`}>
                      {overdue ? <Clock3 size={15} /> : <CheckCircle2 size={15} />}
                    </span>
                    <span className="missed-digest__item-text">
                      <strong>{task.title || 'Household to-do'}</strong>
                      <small className={overdue ? 'is-overdue' : ''}>{overdue ? 'Overdue' : 'Due today'} · {formatDate(task.dueDate)}</small>
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        )}
      </div>
    </aside>
  )
}
