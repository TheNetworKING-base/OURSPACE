export const toList = (snapshot) => {
  const value = snapshot?.val?.()
  if (!value || typeof value !== 'object') return []
  return Object.entries(value).map(([id, item]) => ({ ...(item || {}), id }))
}

export const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

export const dateKey = (date = new Date()) => {
  const d = date instanceof Date ? date : new Date(date)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const parseDate = (key) => {
  if (!key) return new Date()
  const [y, m, d] = String(key).split('-').map(Number)
  return new Date(y || new Date().getFullYear(), (m || 1) - 1, d || 1)
}

export const addDays = (date, days) => {
  const d = new Date(date instanceof Date ? date : parseDate(date))
  d.setDate(d.getDate() + days)
  return d
}

export const monthKey = (date = new Date()) => dateKey(date).slice(0, 7)

export const shiftMonth = (key, amount) => {
  const [y, m] = key.split('-').map(Number)
  const d = new Date(y, m - 1 + amount, 1)
  return monthKey(d)
}

export const startOfWeek = (date = new Date()) => addDays(date, -((date.getDay() + 6) % 7))

export const timeLabel = (time) => {
  if (!time) return ''
  const [h, m] = time.split(':').map(Number)
  const suffix = h >= 12 ? 'PM' : 'AM'
  return `${h % 12 || 12}:${String(m || 0).padStart(2, '0')} ${suffix}`
}

export const formatDate = (key, options = { weekday: 'short', day: 'numeric', month: 'short' }) => {
  if (!key) return ''
  return parseDate(key).toLocaleDateString('en-ZA', options)
}

export const relativeTime = (value) => {
  if (!value) return 'just now'
  const time = typeof value === 'number' ? value : Number(value)
  const seconds = Math.max(0, Math.floor((Date.now() - time) / 1000))
  if (seconds < 60) return 'just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return formatDate(dateKey(new Date(time)), { day: 'numeric', month: 'short' })
}

export const daysUntil = (key) => {
  if (!key) return null
  const today = parseDate(dateKey())
  const target = parseDate(key)
  return Math.round((target - today) / 86400000)
}

export const money = (amount) => new Intl.NumberFormat('en-ZA', {
  style: 'currency', currency: 'ZAR', maximumFractionDigits: 2,
}).format(Number(amount) || 0)

export const compactMoney = (amount) => {
  const n = Number(amount) || 0
  if (Math.abs(n) >= 1000000) return `R${(n / 1000000).toFixed(1)}m`
  if (Math.abs(n) >= 1000) return `R${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k`
  return money(n)
}

export const clamp = (value, min = 0, max = 100) => Math.min(max, Math.max(min, value))
export const sum = (items, key = 'amount') => items.reduce((total, item) => total + (Number(item[key]) || 0), 0)
export const sortBy = (items, field = 'createdAt', direction = -1) =>
  [...items].sort((a, b) => direction * ((Number(a[field]) || 0) - (Number(b[field]) || 0)))
export const sortByDate = (items, field = 'date', direction = 1) =>
  [...items].sort((a, b) => direction * String(a[field] || '').localeCompare(String(b[field] || '')))

export const EVENT_CATEGORIES = [
  { id: 'personal', label: 'Personal', color: '#8A9A8B' },
  { id: 'together', label: 'Together', color: '#7A93A8' },
  { id: 'family', label: 'Family', color: '#C49A78' },
  { id: 'work', label: 'Work', color: '#9B8FA8' },
  { id: 'health', label: 'Health', color: '#C48282' },
  { id: 'travel', label: 'Travel', color: '#82A6A3' },
  { id: 'birthday', label: 'Birthday', color: '#D4A25E' },
  { id: 'anniversary', label: 'Anniversary', color: '#C87F8E' },
  { id: 'important', label: 'Important', color: '#B57B5A' },
  { id: 'other', label: 'Other', color: '#A0A09A' },
]

export const BUDGET_CATEGORIES = [
  { id: 'groceries', label: 'Groceries', color: '#8A9A8B' },
  { id: 'fuel', label: 'Fuel', color: '#C49A78' },
  { id: 'electricity', label: 'Electricity', color: '#D4A25E' },
  { id: 'rent', label: 'Rent / Bond', color: '#7A93A8' },
  { id: 'transport', label: 'Transport', color: '#82A6A3' },
  { id: 'household', label: 'Household', color: '#A8957E' },
  { id: 'entertainment', label: 'Entertainment', color: '#9B8FA8' },
  { id: 'personal', label: 'Personal', color: '#C87F8E' },
  { id: 'savings', label: 'Savings', color: '#6F9C86' },
  { id: 'medical', label: 'Medical', color: '#C48282' },
  { id: 'income', label: 'Income', color: '#6F9C86' },
  { id: 'other', label: 'Other', color: '#A0A09A' },
]

export const categoryMeta = (id, list = BUDGET_CATEGORIES) =>
  list.find((category) => category.id === id) || { id, label: id ? id.replace(/_/g, ' ') : 'Uncategorised', color: '#A0A09A' }

export const NOTE_COLORS = ['#F6ECD8', '#E5EDE4', '#E2EAF0', '#F2E4E4', '#EEE7F2', '#F7F4EE']

export const DAILY_QUESTIONS = [
  'What was the best part of your day?',
  'What is one thing we should do together this weekend?',
  'What made you smile today?',
  'What is something you are grateful for about us?',
  'What is one small thing that would make tomorrow better?',
  'Where would you love to go on our next adventure?',
  'What is a meal you would love me to cook for you?',
  'What is one goal you want us to work towards this month?',
]

export const dailyQuestion = () => DAILY_QUESTIONS[parseDate(dateKey()).getTime() / 86400000 | 0 ? Math.floor(parseDate(dateKey()).getTime() / 86400000) % DAILY_QUESTIONS.length : 0]
