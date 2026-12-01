import { useMemo, useState } from 'react'
import {
  CalendarClock, CalendarDays, ChevronLeft, ChevronRight, Clock, MapPin, Plus, Repeat2, Star, Trash2,
} from 'lucide-react'
import { destroy } from '../firebase/app'
import { useApp } from '../lib/context'
import {
  EVENT_CATEGORIES, addDays, categoryMeta, dateKey, daysUntil, formatDate, parseDate, timeLabel,
} from '../lib/utils'
import {
  Badge, Button, Card, ConfirmDialog, EmptyState, IconButton, Modal, PageHeader, Tabs, useToast,
} from '../components/UI'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function EventDetails({ event, onClose }) {
  const { me, partner, openForm, householdId } = useApp()
  const [confirm, setConfirm] = useState(false)
  const toast = useToast()
  if (!event) return null
  const category = categoryMeta(event.category, EVENT_CATEGORIES)
  const creator = event.createdBy === me?.uid ? me : partner
  const assignee = event.assignee === 'both' ? 'Both of us' : event.assignee === me?.uid ? me?.name : partner?.name
  const remove = async () => {
    try {
      await destroy(`households/${householdId}/calendar/${event.id}`)
      toast('Event deleted')
      setConfirm(false)
      onClose()
      return true
    } catch (err) {
      toast(err?.message || 'Could not delete the event', 'error')
      return false
    }
  }
  return (
    <>
      <Modal open onClose={onClose} title={event.title} subtitle={formatDate(event.startDate, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        footer={<>
          <Button variant="danger" icon={Trash2} onClick={() => setConfirm(true)}>Delete</Button>
          <span style={{ flex: 1 }} />
          <Button variant="secondary" onClick={onClose}>Close</Button>
          <Button onClick={() => { onClose(); openForm('event', { item: event }) }}>Edit event</Button>
        </>}>
        <div className="stack" style={{ gap: 14 }}>
          <div className="row row--wrap">
            <Badge tone="sage"><span className="mini-item__dot" style={{ background: category.color }} />{category.label}</Badge>
            {event.important && <Badge tone="amber"><Star size={12} /> Important</Badge>}
            {event.recurrence && event.recurrence !== 'none' && <Badge tone="blue"><Repeat2 size={12} /> {event.recurrence}</Badge>}
          </div>
          <div className="row"><Clock size={16} className="muted" /><span>{timeLabel(event.startTime)}{event.endTime ? ` – ${timeLabel(event.endTime)}` : ''}</span></div>
          {event.location && <div className="row"><MapPin size={16} className="muted" /><span>{event.location}</span></div>}
          <div className="row"><CalendarClock size={16} className="muted" /><span>For {assignee || 'both of us'}</span></div>
          {event.description && <p className="muted" style={{ lineHeight: 1.65, fontSize: 13.5 }}>{event.description}</p>}
          <p className="tiny muted">Added by {creator?.name || 'your partner'}{event.reminder && event.reminder !== 'none' ? ` · Reminder ${event.reminder} before` : ''}</p>
        </div>
      </Modal>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={remove} title="Delete this event?" message="This event will be removed for both of you." />
    </>
  )
}

export default function Calendar() {
  const { data, me, partner, openForm } = useApp()
  const [view, setView] = useState('month')
  const [cursor, setCursor] = useState(() => parseDate(dateKey()))
  const [details, setDetails] = useState(null)

  const events = useMemo(() => [...(data.calendar || [])].sort((a, b) => `${a.startDate}${a.startTime || ''}`.localeCompare(`${b.startDate}${b.startTime || ''}`)), [data.calendar])
  const byDate = useMemo(() => {
    const map = {}
    events.forEach((event) => {
      if (!event.startDate) return
      const start = parseDate(event.startDate)
      const end = event.endDate && event.endDate >= event.startDate ? parseDate(event.endDate) : start
      for (let day = new Date(start), count = 0; day <= end && count < 366; day = addDays(day, 1), count += 1) {
        const key = dateKey(day)
        if (!map[key]) map[key] = []
        map[key].push(event)
      }
    })
    return map
  }, [events])

  const monthLabel = cursor.toLocaleDateString('en-ZA', { month: 'long', year: 'numeric' })
  const gridStart = view === 'week'
    ? addDays(cursor, -((cursor.getDay() + 6) % 7))
    : addDays(new Date(cursor.getFullYear(), cursor.getMonth(), 1), -((new Date(cursor.getFullYear(), cursor.getMonth(), 1).getDay() + 6) % 7))
  const cells = view === 'week' ? 7 : 42
  const days = Array.from({ length: cells }, (_, index) => addDays(gridStart, index))
  const today = dateKey()

  const change = (amount) => setCursor((current) => {
    const next = new Date(current)
    if (view === 'day') next.setDate(next.getDate() + amount)
    else if (view === 'week') next.setDate(next.getDate() + amount * 7)
    else next.setMonth(next.getMonth() + amount)
    return next
  })

  const upcoming = events.filter((event) => (event.endDate || event.startDate) >= today).slice(0, 5)
  const important = events.filter((event) => event.important || ['birthday', 'anniversary'].includes(event.category)).filter((event) => (event.endDate || event.startDate) >= today).slice(0, 4)
  const title = view === 'day' ? formatDate(dateKey(cursor), { weekday: 'long', day: 'numeric', month: 'long' }) : view === 'week' ? `Week of ${formatDate(dateKey(gridStart))}` : monthLabel

  return (
    <>
      <PageHeader title="Calendar" subtitle="A shared plan for the days ahead." actions={<Button icon={Plus} onClick={() => openForm('event', { initial: { startDate: today } })}>New event</Button>} />
      <div className="grid grid--dashboard">
        <div className="stack">
          <Card>
            <div className="row row--wrap" style={{ justifyContent: 'space-between', gap: 12, marginBottom: 18 }}>
              <div className="row"><IconButton icon={ChevronLeft} label="Previous" onClick={() => change(-1)} /><span className="calendar-title">{title}</span><IconButton icon={ChevronRight} label="Next" onClick={() => change(1)} /></div>
              <div className="row row--wrap"><Button size="sm" variant="secondary" onClick={() => { setCursor(parseDate(today));  }}>Today</Button>
                <Tabs tabs={[{ id: 'month', label: 'Month' }, { id: 'week', label: 'Week' }, { id: 'day', label: 'Day' }]} active={view} onChange={setView} />
              </div>
            </div>
            {view === 'month' && (
              <div className="calendar-grid">
                {WEEKDAYS.map((day) => <div className="calendar-weekday" key={day}>{day}</div>)}
                {days.map((day) => {
                  const key = dateKey(day)
                  const dayEvents = byDate[key] || []
                  return (
                    <div key={key} className={`calendar-day ${day.getMonth() !== cursor.getMonth() ? 'is-muted' : ''} ${key === today ? 'is-today' : ''}`}>
                      <button type="button" className="calendar-day__num" onClick={() => openForm('event', { initial: { startDate: key } })} title={`Add an event on ${key}`} aria-label={`Add an event on ${formatDate(key, { weekday: 'long', day: 'numeric', month: 'long' })}`}>
                        {day.getDate()}
                      </button>
                      <div className="calendar-day__events">
                        {dayEvents.slice(0, 3).map((event) => (
                          <button type="button" className="event-pill" key={event.id} onClick={() => setDetails(event)} title={event.title}
                            style={{ background: `${categoryMeta(event.category, EVENT_CATEGORIES).color}22` }}>
                            <i style={{ background: categoryMeta(event.category, EVENT_CATEGORIES).color }} />{event.title}
                          </button>
                        ))}
                        {dayEvents.length > 3 && <span className="tiny muted">+{dayEvents.length - 3} more</span>}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
            {view === 'week' && (
              <div className="week-grid">
                {days.map((day) => {
                  const key = dateKey(day)
                  return (
                    <div key={key} className={`week-col ${key === today ? 'is-today' : ''}`}>
                      <h4>{WEEKDAYS[(day.getDay() + 6) % 7]}<span>{day.getDate()}</span></h4>
                      <div className="week-col__events">
                        {(byDate[key] || []).map((event) => (
                          <button type="button" key={event.id} className="week-event" style={{ borderColor: categoryMeta(event.category, EVENT_CATEGORIES).color }} onClick={() => setDetails(event)}>
                            <strong>{event.title}</strong>{timeLabel(event.startTime)}
                          </button>
                        ))}
                        <button type="button" className="card__link" onClick={() => openForm('event', { initial: { startDate: key } })}><Plus size={12} /> Add</button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
            {view === 'day' && (
              <div className="agenda-list">
                {(byDate[dateKey(cursor)] || []).length === 0 && <EmptyState icon={CalendarDays} title="Nothing planned" message="A free day — enjoy it, or add something to look forward to." action={<Button size="sm" onClick={() => openForm('event', { initial: { startDate: dateKey(cursor) } })}>Add event</Button>} />}
                {(byDate[dateKey(cursor)] || []).map((event) => (
                  <button type="button" className="agenda-row" key={event.id} onClick={() => setDetails(event)}>
                    <span className="agenda-row__time">{timeLabel(event.startTime) || 'All day'}</span>
                    <span className="agenda-row__bar" style={{ background: categoryMeta(event.category, EVENT_CATEGORIES).color }} />
                    <span><strong>{event.title}</strong><small>{categoryMeta(event.category, EVENT_CATEGORIES).label} · {event.assignee === 'both' ? 'Both of us' : event.assignee === me?.uid ? me?.name : partner?.name}</small></span>
                  </button>
                ))}
              </div>
            )}
          </Card>

          <Card title="Coming up" subtitle="The next things on your shared calendar" icon={CalendarClock}>
            {upcoming.length === 0 ? <EmptyState icon={CalendarClock} title="No upcoming events" message="Your calendar is clear for now." /> : (
              <div className="mini-list">
                {upcoming.map((event) => {
                  const days = Math.max(0, daysUntil(event.startDate))
                  return (
                    <button type="button" key={event.id} className="mini-item" style={{ width: '100%' }} onClick={() => setDetails(event)}>
                      <span className="mini-item__dot" style={{ background: categoryMeta(event.category, EVENT_CATEGORIES).color }} />
                      <span style={{ minWidth: 0 }}><strong>{event.title}</strong><small>{formatDate(event.startDate)} · {timeLabel(event.startTime)}</small></span>
                      <span className="mini-item__end">{days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `${days}d`}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </Card>
        </div>

        <div className="stack">
          <Card title="Important dates" subtitle="Things worth counting down to" icon={Star}>
            {important.length === 0 ? <EmptyState icon={Star} title="No important dates yet" message="Mark an event as important to see it here." /> : (
              <div className="stack" style={{ gap: 11 }}>
                {important.map((event) => (
                  <div className="countdown-strip" key={event.id}>
                    <strong>{Math.max(0, daysUntil(event.startDate))}</strong>
                    <span><strong style={{ fontFamily: 'var(--font)', fontSize: 13 }}>{event.title}</strong><small>{formatDate(event.startDate, { day: 'numeric', month: 'long' })}</small></span>
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Card title="Category key" icon={CalendarDays}>
            <div className="row row--wrap" style={{ gap: 8 }}>
              {EVENT_CATEGORIES.map((category) => <Badge key={category.id}><span className="mini-item__dot" style={{ background: category.color }} />{category.label}</Badge>)}
            </div>
          </Card>
        </div>
      </div>
      {details && <EventDetails event={details} onClose={() => setDetails(null)} />}
    </>
  )
}
