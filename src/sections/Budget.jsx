import { useMemo, useState } from 'react'
import {
  ArrowDownLeft, ArrowUpRight, Pencil, PiggyBank, Plus, Search, Target, Trash2,
  TrendingUp, TriangleAlert, Wallet,
} from 'lucide-react'
import { destroy, patch, stamp } from '../firebase/app'
import { useApp } from '../lib/context'
import {
  BUDGET_CATEGORIES, categoryMeta, clamp, compactMoney, formatDate, money, monthKey,
  shiftMonth, sum,
} from '../lib/utils'
import {
  Button, Card, ConfirmDialog, EmptyState, Field, IconButton, Input, Modal,
  PageHeader, ProgressBar, Select, Tabs, useToast,
} from '../components/UI'

const expenseCategories = BUDGET_CATEGORIES.filter((c) => c.id !== 'income')

function TransactionList({ transactions, me, partner, onEdit }) {
  const { householdId } = useApp()
  const [confirm, setConfirm] = useState(null)
  const toast = useToast()
  const remove = async () => {
    try { await destroy(`households/${householdId}/transactions/${confirm.id}`); toast('Transaction deleted') }
    catch (err) { toast(err.message, 'error') }
    setConfirm(null)
  }
  if (!transactions.length) return <EmptyState icon={Wallet} title="No transactions yet" message="Add an income or expense to see it here." />
  return (
    <>
      <div>
        {transactions.map((tx) => {
          const meta = categoryMeta(tx.category)
          const payer = tx.paidBy === me?.uid ? me : partner
          return (
            <div className="tx-row" key={tx.id}>
              <span className="tx-row__icon" style={{ background: `${meta.color}22`, color: meta.color }}>
                {tx.kind === 'income' ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}
              </span>
              <span style={{ minWidth: 0 }}>
                <strong className="truncate">{tx.title}</strong>
                <small>{meta.label} · {formatDate(tx.date)} · {payer?.name || 'Partner'}{tx.description ? ` · ${tx.description}` : ''}</small>
              </span>
              <span className={`tx-row__amount ${tx.kind === 'income' ? 'text-good' : ''}`}>{tx.kind === 'income' ? '+' : '−'}{money(tx.amount)}</span>
              <span className="tx-row__actions">
                <IconButton icon={Pencil} size={15} label="Edit transaction" onClick={() => onEdit(tx)} />
                <IconButton icon={Trash2} size={15} label="Delete transaction" onClick={() => setConfirm(tx)} />
              </span>
            </div>
          )
        })}
      </div>
      <ConfirmDialog open={Boolean(confirm)} onClose={() => setConfirm(null)} onConfirm={remove} title="Delete transaction?" message="This removes it from both budgets and activity." />
    </>
  )
}

function SavingsTab() {
  const { data, me, partner, householdId, openForm } = useApp()
  const toast = useToast()
  const goals = data.savings || []
  const [confirm, setConfirm] = useState(null)
  const removeGoal = async () => {
    try { await destroy(`households/${householdId}/savings/${confirm.id}`); toast('Goal deleted') }
    catch (err) { toast(err.message, 'error') }
    setConfirm(null)
  }
  return (
    <div className="stack">
      <div className="row row--between">
        <div><h2 style={{ fontSize: 20 }}>Shared savings</h2><p className="muted small">Goals you are building together.</p></div>
        <div className="row"><Button variant="secondary" icon={Plus} onClick={() => openForm('contribution')}>Contribute</Button><Button icon={Target} onClick={() => openForm('savings')}>New goal</Button></div>
      </div>
      {goals.length === 0 ? (
        <Card><EmptyState icon={PiggyBank} title="No savings goals yet" message="Pick something to save for and start adding contributions." action={<Button size="sm" onClick={() => openForm('savings')}>Create a goal</Button>} /></Card>
      ) : (
        <div className="grid grid--2">
          {goals.map((goal) => {
            const contributions = Object.values(goal.contributions || {})
            const saved = sum(contributions)
            const percent = clamp((saved / (Number(goal.target) || 1)) * 100)
            const mine = sum(contributions.filter((c) => c.by === me?.uid))
            const theirs = sum(contributions.filter((c) => c.by === partner?.uid))
            return (
              <div className="goal-card" key={goal.id}>
                <div className="goal-card__top">
                  <span className="goal-card__icon" style={{ fontSize: 21 }}>{goal.emoji || '🎯'}</span>
                  <span style={{ flex: 1 }}><strong style={{ fontSize: 15 }}>{goal.title}</strong><small className="muted" style={{ display: 'block', fontSize: 12, marginTop: 3 }}>{goal.description || 'A shared goal'}</small></span>
                  <IconButton icon={Pencil} size={15} label="Edit goal" onClick={() => openForm('savings', { item: goal })} />
                  <IconButton icon={Trash2} size={15} label="Delete goal" onClick={() => setConfirm(goal)} />
                </div>
                <ProgressBar value={percent} tone="sage" />
                <div className="row row--between small"><span className="muted">{money(saved)} of {money(goal.target)}</span><strong>{Math.round(percent)}%</strong></div>
                <div className="row row--between small muted"><span>You: {money(mine)}</span><span>{partner?.name || 'Partner'}: {money(theirs)}</span><span>{money(Math.max(0, Number(goal.target) - saved))} to go</span></div>
                {contributions.length > 0 && (
                  <div className="tiny muted">
                    Latest: {[...contributions].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 2).map((c) => `${formatDate(c.date)} · ${money(c.amount)}`).join('   ')}
                  </div>
                )}
                <Button size="sm" variant="secondary" icon={Plus} onClick={() => openForm('contribution', { initialGoalId: goal.id })}>Add contribution</Button>
              </div>
            )
          })}
        </div>
      )}
      <ConfirmDialog open={Boolean(confirm)} onClose={() => setConfirm(null)} onConfirm={removeGoal} title="Delete savings goal?" message="Its contributions will be removed too." />
    </div>
  )
}

export default function Budget() {
  const { data, me, partner, householdId, openForm } = useApp()
  const toast = useToast()
  const [tab, setTab] = useState('overview')
  const [month, setMonth] = useState(() => monthKey())
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [categoryBudget, setCategoryBudget] = useState({ category: 'groceries', amount: '' })
  const [budgetOpen, setBudgetOpen] = useState(false)

  const transactions = useMemo(() => data.transactions || [], [data.transactions])
  const monthTransactions = useMemo(() => transactions.filter((tx) => (tx.date || '').startsWith(month)), [transactions, month])
  const income = sum(monthTransactions.filter((tx) => tx.kind === 'income'))
  const expenses = sum(monthTransactions.filter((tx) => tx.kind === 'expense'))
  const budget = (data.budgets || []).find((item) => item.month === month)
  const limit = Number(budget?.limit) || 0
  const remaining = income - expenses
  const spentPercent = limit ? clamp((expenses / limit) * 100) : 0
  const warning = limit && expenses > limit * 0.8
  const overspent = limit && expenses > limit
  const categoryTotals = expenseCategories.map((category) => ({
    ...category, total: sum(monthTransactions.filter((tx) => tx.kind === 'expense' && tx.category === category.id)),
  })).filter((category) => category.total > 0).sort((a, b) => b.total - a.total)
  const months = Array.from({ length: 6 }, (_, index) => shiftMonth(month, index - 5))
  const chart = months.map((key) => {
    const items = transactions.filter((tx) => (tx.date || '').startsWith(key) && tx.kind === 'expense')
    return { key, total: sum(items) }
  })
  const chartMax = Math.max(...chart.map((item) => item.total), 1)
  const visibleTransactions = monthTransactions.filter((tx) => {
    const matchesFilter = filter === 'all' || (filter === 'income' ? tx.kind === 'income' : tx.kind === 'expense')
    return matchesFilter && `${tx.title} ${tx.description || ''}`.toLowerCase().includes(search.toLowerCase())
  }).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (b.createdAt || 0) - (a.createdAt || 0))

  const saveCategoryBudget = async (event) => {
    event.preventDefault()
    if (!(Number(categoryBudget.amount) > 0)) { toast('Enter an amount above zero', 'error'); return }
    try {
      await patch(`households/${householdId}/budgets/${month}/categories`, { [categoryBudget.category]: Number(categoryBudget.amount) })
      toast('Category budget saved')
      setCategoryBudget((prev) => ({ ...prev, amount: '' }))
    } catch (err) { toast(err.message, 'error') }
  }

  return (
    <>
      <PageHeader title="Budget" subtitle="Know where the money goes, together." actions={
        <>
          <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Select month" style={{ width: 160 }} />
          <Button variant="secondary" icon={Plus} onClick={() => openForm('income', { initial: { date: `${month}-01` } })}>Income</Button>
          <Button icon={Plus} onClick={() => openForm('expense', { initial: { date: `${month}-01` } })}>Expense</Button>
        </>
      } />
      <Tabs tabs={[
        { id: 'overview', label: 'Overview', icon: Wallet },
        { id: 'transactions', label: 'Transactions', icon: ArrowUpRight, count: monthTransactions.length },
        { id: 'budgets', label: 'Budgets', icon: TrendingUp },
        { id: 'savings', label: 'Savings', icon: PiggyBank },
      ]} active={tab} onChange={setTab} style={{ marginBottom: 20 }} />

      {tab === 'overview' && (
        <div className="stack">
          <div className="grid grid--4">
            <Card><div className="stat"><span className="stat__label">Total income</span><span className="stat__value text-good">{money(income)}</span><span className="stat__foot">This month</span></div></Card>
            <Card><div className="stat"><span className="stat__label">Total expenses</span><span className="stat__value">{money(expenses)}</span><span className="stat__foot">{monthTransactions.filter((t) => t.kind === 'expense').length} transactions</span></div></Card>
            <Card><div className="stat"><span className="stat__label">Remaining</span><span className={`stat__value ${remaining < 0 ? 'text-danger' : ''}`}>{money(remaining)}</span><span className="stat__foot">Income minus expenses</span></div></Card>
            <Card><div className="stat"><span className="stat__label">Monthly limit</span><span className="stat__value">{limit ? money(limit) : 'Not set'}</span><span className="stat__foot">{limit ? `${Math.round(spentPercent)}% used` : 'Set a budget below'}</span></div></Card>
          </div>
          <div className="grid grid--dashboard">
            <div className="stack">
              <Card title="Spending overview" subtitle={new Date(`${month}-02`).toLocaleDateString('en-ZA', { month: 'long', year: 'numeric' })} icon={TrendingUp} action={<button type="button" className="card__link" onClick={() => setBudgetOpen(true)}>Edit limit</button>}>
                <div className="finance-hero">
                  <div className="stack" style={{ gap: 12 }}>
                    <div><span className="muted small">Spent so far</span><div className="finance-hero__amount">{money(expenses)}</div></div>
                    <ProgressBar value={spentPercent || (income ? clamp((expenses / income) * 100) : 0)} tone={overspent ? 'danger' : 'sage'} label={limit ? `of ${money(limit)} budget` : 'of income'} />
                    {overspent && <div className="budget-warning"><TriangleAlert size={16} /> <span>You are <strong>{money(expenses - limit)}</strong> over your monthly limit.</span></div>}
                    {!overspent && warning && <div className="budget-warning"><TriangleAlert size={16} /> <span>Approaching your limit — {money(Math.max(0, limit - expenses))} left.</span></div>}
                  </div>
                  <div className="finance-hero__ring" style={{ background: `conic-gradient(${overspent ? 'var(--danger)' : 'var(--sage)'} ${Math.min(100, spentPercent)}%, var(--surface-alt) 0)` }}>
                    <span>{Math.round(spentPercent)}%<small>used</small></span>
                  </div>
                </div>
              </Card>
              <Card title="Recent transactions" subtitle="The latest money movement" icon={ArrowUpRight} action={<button type="button" className="card__link" onClick={() => setTab('transactions')}>View all</button>}>
                <TransactionList transactions={[...monthTransactions].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 5)} me={me} partner={partner} onEdit={(tx) => openForm('expense', { item: tx })} />
              </Card>
            </div>
            <div className="stack">
              <Card title="Where it went" subtitle="By category, this month" icon={Wallet}>
                {categoryTotals.length === 0 ? <EmptyState icon={Wallet} title="Nothing to break down yet" /> : (
                  <div className="category-bars">
                    {categoryTotals.map((category) => (
                      <div className="category-bars__row" key={category.id}>
                        <span className="small">{category.label}</span><strong className="small">{money(category.total)}</strong>
                        <ProgressBar value={(category.total / Math.max(expenses, 1)) * 100} color={category.color} height={6} />
                      </div>
                    ))}
                  </div>
                )}
              </Card>
              <Card title="Monthly comparison" subtitle="Last six months of spending" icon={TrendingUp}>
                <div className="chart">
                  {chart.map((item, index) => (
                    <div className="chart__col" key={item.key} title={`${item.key}: ${money(item.total)}`}>
                      <span className="chart__value">{item.total ? compactMoney(item.total) : ''}</span>
                      <div className={`chart__bar ${index === chart.length - 1 ? '' : 'is-muted'}`} style={{ height: `${Math.max(3, (item.total / chartMax) * 110)}px` }} />
                      <span className="chart__label">{item.key.slice(5)}m</span>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        </div>
      )}

      {tab === 'transactions' && (
        <Card title={`${monthTransactions.length} transactions`} subtitle={`${formatDate(`${month}-01`, { month: 'long', year: 'numeric' })}`} icon={ArrowUpRight}>
          <div className="row row--wrap" style={{ marginBottom: 14 }}>
            <div className="search-box"><Search size={16} /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search transactions…" /></div>
            <Tabs tabs={[{ id: 'all', label: 'All' }, { id: 'expense', label: 'Expenses' }, { id: 'income', label: 'Income' }]} active={filter} onChange={setFilter} />
          </div>
          <TransactionList transactions={visibleTransactions} me={me} partner={partner} onEdit={(tx) => openForm(tx.kind === 'income' ? 'income' : 'expense', { item: tx })} />
        </Card>
      )}

      {tab === 'budgets' && (
        <div className="grid grid--dashboard">
          <div className="stack">
            <Card title="Monthly limit" subtitle={formatDate(`${month}-01`, { month: 'long', year: 'numeric' })} icon={Wallet} action={<button type="button" className="card__link" onClick={() => setBudgetOpen(true)}>Edit</button>}>
              {limit ? <><div className="stat__value">{money(limit)}</div><div style={{ marginTop: 14 }}><ProgressBar value={spentPercent} label={`${money(expenses)} spent`} tone={overspent ? 'danger' : 'sage'} /></div></>
                : <EmptyState icon={Wallet} title="No limit set" message="Set a monthly spending limit to track progress." action={<Button size="sm" onClick={() => setBudgetOpen(true)}>Set limit</Button>} />}
            </Card>
            <Card title="Spending by category" subtitle="Track each category against its budget" icon={TrendingUp}>
              {expenseCategories.filter((category) => budget?.categories?.[category.id]).length === 0 ? (
                <EmptyState icon={Target} title="No category budgets" message="Add a limit for a category below." />
              ) : (
                <div className="category-bars">
                  {expenseCategories.filter((category) => budget?.categories?.[category.id]).map((category) => {
                    const categoryLimit = Number(budget.categories[category.id])
                    const spent = categoryTotals.find((c) => c.id === category.id)?.total || 0
                    const percent = clamp((spent / categoryLimit) * 100)
                    return (
                      <div className="category-bars__row" key={category.id}>
                        <span className="small">{category.label}</span><strong className={`small ${spent > categoryLimit ? 'text-danger' : ''}`}>{money(spent)} / {money(categoryLimit)}</strong>
                        <ProgressBar value={percent} color={category.color} height={6} />
                      </div>
                    )
                  })}
                </div>
              )}
            </Card>
          </div>
          <Card title="Set category budget" subtitle="Give a category its own limit" icon={Target}>
            <form onSubmit={saveCategoryBudget} className="stack">
              <Field label="Category"><Select value={categoryBudget.category} onChange={(e) => setCategoryBudget((p) => ({ ...p, category: e.target.value }))}>{expenseCategories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
              <Field label="Monthly amount (R)"><Input type="number" min="1" step="0.01" inputMode="decimal" value={categoryBudget.amount} onChange={(e) => setCategoryBudget((p) => ({ ...p, amount: e.target.value }))} placeholder="0.00" /></Field>
              <Button type="submit" className="btn--block">Save category budget</Button>
            </form>
            <div className="divider" />
            <div className="tiny muted">Category budgets are stored per month, so each month starts fresh.</div>
          </Card>
        </div>
      )}

      {tab === 'savings' && <SavingsTab />}

      <Modal open={budgetOpen} onClose={() => setBudgetOpen(false)} title="Monthly spending limit" size="sm">
        <form id="budget-quick" onSubmit={(e) => { e.preventDefault(); const value = e.currentTarget.elements.limit.value; if (!(Number(value) > 0)) { toast('Enter a valid limit', 'error'); return } patch(`households/${householdId}/budgets/${month}`, { limit: Number(value), month, updatedBy: me?.uid, updatedAt: stamp() }).then(() => { toast('Budget updated'); setBudgetOpen(false) }).catch((err) => toast(err.message, 'error')) }}>
          <Field label={`Limit for ${formatDate(`${month}-01`, { month: 'long', year: 'numeric' })} (R)`}><Input name="limit" type="number" min="1" step="0.01" defaultValue={limit || ''} placeholder="0.00" /></Field>
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 18 }}><Button variant="ghost" onClick={() => setBudgetOpen(false)}>Cancel</Button><Button type="submit" form="budget-quick">Save</Button></div>
        </form>
      </Modal>
    </>
  )
}
