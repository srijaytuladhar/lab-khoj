import { Link } from 'react-router-dom'
import LoadState from '../components/LoadState'
import { dashboardData, type DashboardData } from '../lib/store'
import { useLive } from '../lib/useLive'

const pad = (n: number) => String(n).padStart(2, '0')
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
/** Monday of the week the date falls in. */
const weekStart = (d: Date) => addDays(d, -((d.getDay() + 6) % 7))
const short = (d: Date) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

const SERIES = [
  { id: 'emails', label: 'PhD emails sent', color: 'var(--series-1)', to: '/phd' },
  { id: 'requests', label: 'Connections sent', color: 'var(--series-2)', to: '/connections' },
  { id: 'applied', label: 'Jobs applied', color: 'var(--series-3)', to: '/jobs' },
] as const

type Bucket = { label: string; from: Date; days: number; tick?: string }

/** How many of the dates fall in the bucket. */
const countIn = (dates: string[], { from, days }: Bucket) => {
  const first = key(from)
  const last = key(addDays(from, days - 1))
  return dates.filter((d) => d >= first && d <= last).length
}

function Bars({ values, labels, ticks, color }: { values: number[]; labels: string[]; ticks?: (string | undefined)[]; color: string }) {
  const max = Math.max(...values, 1)
  return (
    <div className="bars" role="img" aria-label={values.map((v, i) => `${labels[i]}: ${v}`).join(', ')}>
      {values.map((v, i) => (
        <div key={labels[i]} className="bar-col" title={`${labels[i]}: ${v}`}>
          <span className="bar-n">{v || ''}</span>
          <div className="bar" style={{ height: `${(v / max) * 100}%`, background: color, opacity: i === values.length - 1 ? 1 : 0.55 }} />
          {ticks && <span className={`bar-tick${i === values.length - 1 ? ' now' : ''}`} aria-hidden="true">{ticks[i]}</span>}
        </div>
      ))}
    </div>
  )
}

function Card({ title, value, versus, versusLabel, children, color, to }: {
  title: string
  value: number
  versus: number
  versusLabel: string
  children: React.ReactNode
  color: string
  to?: string
}) {
  const diff = value - versus
  return (
    <div className="stat score-card">
      <h3>{to ? <Link to={to}>{title}</Link> : title}</h3>
      <p className="score" style={{ color }}>{value}</p>
      <p className="muted small">
        {versusLabel}: {versus}
        {diff !== 0 && <span className={diff > 0 ? 'up' : 'down'}> ({diff > 0 ? '+' : ''}{diff})</span>}
      </p>
      {children}
    </div>
  )
}

function Period({ title, subtitle, buckets, data, versusLabel }: {
  title: string
  subtitle: string
  /** Oldest first; the last one is the current period, the one before it is compared against. */
  buckets: Bucket[]
  data: DashboardData
  versusLabel: string
}) {
  const per = SERIES.map((s) => buckets.map((b) => countIn(data[s.id], b)))
  const total = buckets.map((_, i) => per.reduce((sum, series) => sum + series[i]!, 0))
  const last = buckets.length - 1
  const labels = buckets.map((b) => b.label)
  const ticks = buckets.some((b) => b.tick) ? buckets.map((b) => b.tick) : undefined
  return (
    <section className="period" aria-label={title}>
      <h2>{title} <span className="muted small">{subtitle}</span></h2>
      <div className="score-grid">
        <Card title="Total" value={total[last]!} versus={total[last - 1]!} versusLabel={versusLabel} color="var(--text)">
          <Bars values={total} labels={labels} ticks={ticks} color="var(--series-other)" />
        </Card>
        {SERIES.map((s, i) => (
          <Card key={s.id} title={s.label} value={per[i]![last]!} versus={per[i]![last - 1]!} versusLabel={versusLabel} color={s.color} to={s.to}>
            <Bars values={per[i]!} labels={labels} ticks={ticks} color={s.color} />
          </Card>
        ))}
      </div>
    </section>
  )
}

const PENDING = [
  { id: 'drafts', label: 'PhD drafts', note: 'emails not sent yet', color: 'var(--series-1)', to: '/phd' },
  { id: 'notSent', label: 'Connections not sent', note: 'requests not sent yet', color: 'var(--series-2)', to: '/connections' },
  { id: 'saved', label: 'Jobs saved', note: 'not applied to yet', color: 'var(--series-3)', to: '/jobs' },
] as const

function Pending({ data }: { data: DashboardData }) {
  return (
    <section className="period" aria-label="Pending">
      <h2>Pending <span className="muted small">still to send</span></h2>
      <div className="score-grid pending-grid">
        {PENDING.map((p) => {
          const waiting = data.pending[p.id]
          return (
            <div key={p.id} className="stat score-card">
              <h3><Link to={p.to}>{p.label}</Link></h3>
              <p className="score" style={{ color: p.color }}>{waiting}</p>
              {waiting === 0
                ? <p className="achieved small"><span aria-hidden="true">✓</span> All caught up</p>
                : <p className="muted small">{p.note}</p>}
            </div>
          )
        })}
      </div>
    </section>
  )
}

export default function Dashboard() {
  const { data, error } = useLive(dashboardData, (path) => path === 'labkhoj.db', 'dashboard')
  if (!data) return <LoadState error={error} />

  const today = new Date()
  const days: Bucket[] = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(today, i - 6)
    return { label: i === 6 ? 'Today' : d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' }), from: d, days: 1, tick: d.toLocaleDateString('en-US', { weekday: 'narrow' }) }
  })
  const thisWeek = weekStart(today)
  const weeks: Bucket[] = Array.from({ length: 8 }, (_, i) => {
    const from = addDays(thisWeek, (i - 7) * 7)
    return { label: i === 7 ? 'This week' : `Week of ${short(from)}`, from, days: 7 }
  })
  const undated = [
    data.undated.emails && `${data.undated.emails} PhD emails`,
    data.undated.requests && `${data.undated.requests} connection requests`,
    data.undated.applied && `${data.undated.applied} job applications`,
  ].filter(Boolean)

  return (
    <div className="page dashboard">
      <h1>Dashboard</h1>
      <p className="muted small">{today.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
      <Pending data={data} />
      <Period title="Daily score" subtitle="last 7 days" buckets={days} data={data} versusLabel="Yesterday" />
      <Period
        title="Weekly score"
        subtitle={`week of ${short(thisWeek)} to ${short(addDays(thisWeek, 6))}, last 8 weeks`}
        buckets={weeks}
        data={data}
        versusLabel="Last week"
      />
      {undated.length > 0 && (
        <p className="muted small">
          Not counted by day, because they have no date: {undated.join(', ')}.
          New sends are dated automatically when you move them to a sent column.
        </p>
      )}
    </div>
  )
}
