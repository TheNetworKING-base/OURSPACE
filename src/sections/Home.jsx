import { useState } from 'react'
import {
  CalendarDays, CheckCircle2, ChevronRight, Heart, ListTodo, NotebookPen,
  PiggyBank, Plus, Receipt, Send, Sparkles, Wallet,
} from 'lucide-react'
import { patch } from '../firebase/app'
import { useApp } from '../lib/context'
import {
  DAILY_QUESTIONS, EVENT_CATEGORIES, categoryMeta, clamp, dateKey, daysUntil,
  formatDate, money, noteDirection, relativeTime, sum, timeLabel,
} from '../lib/utils'
import {
  Avatar, Button, Card, EmptyState, Input, PageHeader, ProgressBar, useToast,
} from '../components/UI'

const INSPIRATIONS = [
  'Small routines make a beautiful shared life. You are doing better than you think.',
  'A calm home starts with two people who talk about the little things.',
  'Today is a good day to make something easier for each other.',
  'Love is often just remembering the milk and asking how the day went.',
  'You do not have to do it all today. Just the next small thing.',
]

const ACTIVITY_ICONS = { calendar: CalendarDays, notebook: NotebookPen, wallet: Wallet, check: CheckCircle2, piggy: PiggyBank, sparkles: Sparkles }

export default function Home() {
  const { data, me, partner, household, hiddenSections = [], navigate, openForm } = useApp()
  const toast = useToast()
  const hidden = new Set(hiddenSections)
  const calendarVisible = !hidden.has('calendar')
  const notesVisible = !hidden.has('notes')
  const budgetVisible = !hidden.has('budget')
  const tasksVisible = !hidden.has('tasks')
  const today = dateKey()
  const [answer, setAnswer] = useState('')
  const events = data.calendar || []
  const tasks = data.tasks || []
  const notes = data.notes || []
  const tx = data.transactions || []
  const goals = data.savings || []
  const activity = (data.activity || []).filter((item) => {
    const sectionForActivity = {
      calendar: 'calendar', notebook: 'notes', wallet: 'budget', piggy: 'budget', check: 'tasks',
    }[item.icon]
    return !sectionForActivity || !hidden.has(sectionForActivity)
  })
  const partnerOnline = Boolean((data.presence || []).find((p) => p.id === partner?.uid)?.online)
  const firstName = (me?.name || 'there').split(' ')[0]

  const todayTasks = tasks.filter((task) => !task.completed && (!task.dueDate || task.dueDate === today))
  const outstanding = tasks.filter((task) => !task.completed && task.dueDate && task.dueDate < today)
  const upcoming = events.filter((event) => (event.endDate || event.startDate) >= today).sort((a, b) => a.startDate.localeCompare(b.startDate)).slice(0, 4)
  const recentNotes = [...notes].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 3)
  const unreadNotes = notes.filter((note) => noteDirection(note, me, partner) === 'received' && !note.read)
  const month = today.slice(0, 7)
  const monthTx = tx.filter((item) => (item.date || '').startsWith(month))
  const income = sum(monthTx.filter((item) => item.kind === 'income'))
  const expenses = sum(monthTx.filter((item) => item.kind === 'expense'))
  const budget = (data.budgets || []).find((item) => item.month === month)
  const limit = Number(budget?.limit) || 0
  const spentPercent = limit ? clamp((expenses / limit) * 100) : 0
  const recentExpenses = monthTx.filter((item) => item.kind === 'expense').sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 3)
  const questionIndex = Math.floor(new Date(`${today}T00:00:00`).getTime() / 86400000) % DAILY_QUESTIONS.length
  const question = DAILY_QUESTIONS[questionIndex]
  const questionRecord = (data.questions || []).find((item) => item.id === today)
  const answers = questionRecord?.answers || {}
  const inspiration = INSPIRATIONS[questionIndex % INSPIRATIONS.length]
  const nextImportant = events.filter((event) => event.important || ['birthday', 'anniversary'].includes(event.category)).filter((event) => event.startDate >= today).sort((a, b) => a.startDate.localeCompare(b.startDate))[0]

  const saveAnswer = async (event) => {
    event.preventDefault()
    if (!answer.trim()) return
    try {
      await patch(`households/${me.householdId}/questions/${today}`, { date: today, [`answers/${me.uid}`]: answer.trim() })
      setAnswer('')
      toast('Answer saved')
    } catch (err) { toast(err.message, 'error') }
  }

  const quickActions = [
    { label: 'Add event', icon: CalendarDays, type: 'event' },
    { label: 'Write note', icon: NotebookPen, type: 'note' },
    { label: 'Add expense', icon: Receipt, type: 'expense' },
    { label: 'Create task', icon: ListTodo, type: 'task' },
  ].filter(({ type }) => {
    const sectionForAction = { event: 'calendar', note: 'notes', expense: 'budget', task: 'tasks' }[type]
    return !hidden.has(sectionForAction)
  })

  return (
    <>
      <PageHeader title="Home" subtitle="Your shared life at a glance." />
      <div className="grid grid--hero" style={{ marginBottom: 18 }}>
        <div className="hero-card">
          <span className="hero-card__eyebrow">{new Date().toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          <h1>Hello, {firstName}.</h1>
          <p>{partner ? `${partner.name} is ${partnerOnline ? 'online right now' : 'away at the moment'}.` : 'Invite your partner to share this space.'} Everything you two need is right here — calm, clear and up to date.</p>
          {quickActions.length > 0 && (
            <div className="hero-card__actions">
              {quickActions.map(({ label, icon: Icon, type }) => <Button key={type} size="sm" variant={type === 'event' ? 'primary' : 'secondary'} icon={Icon} onClick={() => openForm(type)}>{label}</Button>)}
            </div>
          )}
        </div>
        <Card title="Today with us" subtitle={formatDate(today, { weekday: 'long', day: 'numeric', month: 'long' })} icon={Sparkles}>
          <div className="stat-grid">
            {tasksVisible && <>
              <div className="stat"><span className="stat__label">Today's tasks</span><span className="stat__value">{todayTasks.length}</span><span className="stat__foot">Waiting on you two</span></div>
              <div className="stat"><span className="stat__label">Overdue</span><span className={`stat__value ${outstanding.length ? 'text-danger' : ''}`}>{outstanding.length}</span><span className="stat__foot">Need attention</span></div>
            </>}
            {notesVisible && <div className="stat"><span className="stat__label">Unread notes</span><span className="stat__value">{unreadNotes.length}</span><span className="stat__foot">From {partner?.name?.split(' ')[0] || 'partner'}</span></div>}
            {calendarVisible && <div className="stat"><span className="stat__label">Events ahead</span><span className="stat__value">{events.filter((e) => e.startDate >= today).length}</span><span className="stat__foot">On the calendar</span></div>}
          </div>
          {(tasksVisible || notesVisible || calendarVisible) && <div className="divider" />}
          <div className="row"><Avatar name={me?.name} src={me?.photoURL} size={30} online /><Avatar name={partner?.name} src={partner?.photoURL} size={30} online={partnerOnline} style={{ marginLeft: -8 }} /><span className="tiny muted">{household?.name || 'Our household'} · {data.members?.length || 1} members</span></div>
        </Card>
      </div>

      <div className={`grid grid--dashboard ${!calendarVisible && !tasksVisible && !notesVisible ? 'home-dashboard--single' : ''}`}>
        <div className="stack">
          {calendarVisible && <Card title="Coming up" subtitle="Your next shared plans" icon={CalendarDays} action={<button type="button" className="card__link" onClick={() => navigate('calendar')}>Calendar <ChevronRight size={13} /></button>}>
            {upcoming.length === 0 ? <EmptyState icon={CalendarDays} title="Nothing scheduled" message="Enjoy the open space." /> : (
              <div className="mini-list">
                {upcoming.map((event) => (
                  <button type="button" className="mini-item" key={event.id} style={{ width: '100%' }} onClick={() => navigate('calendar')}>
                    <span className="mini-item__dot" style={{ background: categoryMeta(event.category, EVENT_CATEGORIES).color }} />
                    <span style={{ minWidth: 0 }}><strong>{event.title}</strong><small>{formatDate(event.startDate)} · {timeLabel(event.startTime) || 'All day'}</small></span>
                     <span className="mini-item__end">{daysUntil(event.startDate) <= 0 ? 'Today' : `${daysUntil(event.startDate)}d`}</span>
                  </button>
                ))}
              </div>
            )}
          </Card>}

          {tasksVisible && <Card title="Today's tasks" subtitle="A little progress goes a long way" icon={ListTodo} action={<button type="button" className="card__link" onClick={() => navigate('tasks')}>All tasks <ChevronRight size={13} /></button>}>
            {todayTasks.length === 0 ? <EmptyState icon={CheckCircle2} title="You're all caught up" message="No tasks needing attention today." /> : (
              <div className="stack" style={{ gap: 8 }}>
                {todayTasks.slice(0, 4).map((task) => (
                  <div className="mini-item" key={task.id}>
                    <span className={`mini-item__dot`} style={{ background: task.priority === 'high' ? '#C47A78' : task.priority === 'low' ? '#9BA89D' : '#7D94A9' }} />
                    <span style={{ minWidth: 0 }}><strong>{task.title}</strong><small>{task.assignee === 'both' ? 'Both of us' : task.assignee === me?.uid ? 'Your task' : partner?.name}</small></span>
                  </div>
                ))}
              </div>
            )}
          </Card>}

          {notesVisible && <Card title="Recent notes" subtitle="Words from around the house" icon={NotebookPen} action={<button type="button" className="card__link" onClick={() => navigate('notes')}>Notes <ChevronRight size={13} /></button>}>
            {recentNotes.length === 0 ? <EmptyState icon={NotebookPen} title="No notes yet" message="Leave the first one." /> : (
              <div className="stack" style={{ gap: 9 }}>
                {recentNotes.map((note) => (
                  <button type="button" key={note.id} className="mini-item" style={{ width: '100%', background: note.color || 'var(--surface-alt)' }} onClick={() => navigate('notes')}>
                    <span className="mini-item__dot" style={{ background: '#c8b89a' }} />
                    <span style={{ minWidth: 0 }}><strong>{note.title}</strong><small>{note.body?.slice(0, 62)}{note.body?.length > 62 ? '…' : ''}</small></span>
                    <span className="mini-item__end">{relativeTime(note.createdAt)}</span>
                  </button>
                ))}
              </div>
            )}
          </Card>}
        </div>

        <div className="stack">
          {budgetVisible && <Card title="Money this month" subtitle={formatDate(`${month}-01`, { month: 'long', year: 'numeric' })} icon={Wallet} action={<button type="button" className="card__link" onClick={() => navigate('budget')}>Budget <ChevronRight size={13} /></button>}>
            <div className="stat-grid" style={{ marginBottom: 14 }}>
              <div className="stat"><span className="stat__label">Income</span><span className="stat__value text-good" style={{ fontSize: 21 }}>{money(income)}</span></div>
              <div className="stat"><span className="stat__label">Spent</span><span className="stat__value" style={{ fontSize: 21 }}>{money(expenses)}</span></div>
            </div>
            <ProgressBar value={spentPercent} label={limit ? `${money(expenses)} of ${money(limit)}` : 'No limit set'} tone={spentPercent > 80 ? 'danger' : 'sage'} />
            {recentExpenses.length > 0 && <div className="divider" />}
            {recentExpenses.map((item) => (
              <div className="row row--between small" key={item.id} style={{ padding: '4px 0' }}><span className="muted truncate">{item.title}</span><strong>{money(item.amount)}</strong></div>
            ))}
            <Button size="sm" variant="secondary" icon={Plus} style={{ marginTop: 12 }} onClick={() => openForm('expense')}>Add expense</Button>
          </Card>}

          {budgetVisible && <Card title="Savings goals" subtitle="Building something together" icon={PiggyBank} action={<button type="button" className="card__link" onClick={() => navigate('budget')}>View <ChevronRight size={13} /></button>}>
            {goals.length === 0 ? <EmptyState icon={PiggyBank} title="No goals yet" message="Start saving for something you both want." /> : (
              <div className="stack" style={{ gap: 13 }}>
                {goals.slice(0, 2).map((goal) => {
                  const saved = sum(Object.values(goal.contributions || {}))
                  const percent = clamp((saved / (Number(goal.target) || 1)) * 100)
                  return <div key={goal.id}><div className="row row--between small"><span><strong>{goal.emoji || '🎯'} {goal.title}</strong></span><span className="muted">{money(saved)} / {money(goal.target)}</span></div><ProgressBar value={percent} height={7} /></div>
                })}
              </div>
            )}
          </Card>}

          <Card title="Daily question" subtitle="A gentle check-in for the two of you" icon={Heart}>
            <p style={{ fontSize: 14, lineHeight: 1.55, fontFamily: 'var(--display)' }}>“{question}”</p>
            <div className="divider" />
            <div className="stack" style={{ gap: 8 }}>
              <div className="mini-item"><Avatar name={me?.name} size={26} /><span style={{ minWidth: 0 }}><strong className="tiny">You</strong><small>{answers[me?.uid] || 'Not answered yet'}</small></span></div>
              <div className="mini-item"><Avatar name={partner?.name} size={26} /><span style={{ minWidth: 0 }}><strong className="tiny">{partner?.name?.split(' ')[0] || 'Partner'}</strong><small>{answers[partner?.uid] || 'Not answered yet'}</small></span></div>
              <form className="row" onSubmit={saveAnswer} style={{ gap: 6 }}>
                <Input value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Your answer…" aria-label="Daily question answer" />
                <Button type="submit" size="sm" icon={Send} disabled={!answer.trim()} aria-label="Save answer" />
              </form>
            </div>
          </Card>

          <Card title="Recent activity" subtitle="Little things you have both done" icon={Sparkles}>
            {activity.length === 0 ? <EmptyState icon={Sparkles} title="A fresh start" message="Your shared activity will appear here." /> : (
              <div className="stack" style={{ gap: 11 }}>
                {[...activity].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 5).map((item) => {
                  const person = item.actor === me?.uid ? me : partner
                  const Icon = ACTIVITY_ICONS[item.icon] || Sparkles
                  return (
                    <div className="row" key={item.id} style={{ alignItems: 'flex-start' }}>
                      <Avatar name={person?.name || 'Member'} src={person?.photoURL} size={28} />
                      <span style={{ minWidth: 0 }}><span className="small"><strong>{person?.name?.split(' ')[0] || 'Someone'}</strong> {item.action}</span><small className="muted tiny" style={{ display: 'block' }}>{item.detail} · {relativeTime(item.createdAt)}</small></span>
                      <Icon size={14} className="muted" style={{ marginLeft: 'auto' }} />
                    </div>
                  )
                })}
              </div>
            )}
          </Card>

          <div className="inspiration"><Sparkles size={14} style={{ verticalAlign: -3, marginRight: 6 }} />{inspiration}</div>
          {calendarVisible && nextImportant && <Card title="Counting down" icon={CalendarDays}><div className="countdown-strip"><strong>{Math.max(0, daysUntil(nextImportant.startDate))}</strong><span><strong style={{ fontFamily: 'var(--font)', fontSize: 13 }}>{nextImportant.title}</strong><small>days to go · {formatDate(nextImportant.startDate)}</small></span></div></Card>}
        </div>
      </div>
    </>
  )
}
