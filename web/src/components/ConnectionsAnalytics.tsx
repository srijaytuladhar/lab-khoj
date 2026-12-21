import type { Connection } from '../lib/types'

const SLICES = 5 // more hues than this stop being tellable apart; the rest become "Other"
const RADIUS = 15.915 // circumference 100, so dash lengths are percentages

export default function ConnectionsAnalytics({ people }: { people: Connection[] }) {
  // Everyone a request has gone to.
  const requested = people.filter((p) => p.connection_status !== 'not_sent')
  const count = (status: Connection['connection_status']) => people.filter((p) => p.connection_status === status).length
  const accepted = count('accepted')
  const waiting = count('sent') + count('pending')
  const replied = people.filter((p) => p.response_received).length
  const rate = requested.length ? Math.round((accepted / requested.length) * 100) : 0

  // Same hues as the board columns.
  const outcomes = [
    { label: 'Accepted', count: accepted, color: '#2e9e57' },
    { label: 'Waiting', count: waiting, color: 'var(--series-1)' },
    { label: 'Declined', count: count('declined'), color: '#d0443a' },
  ]

  const counts = new Map<string, number>()
  for (const p of requested) counts.set(p.country ?? 'Other', (counts.get(p.country ?? 'Other') ?? 0) + 1)
  const ranked = [...counts].filter(([code]) => code !== 'Other').sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const slices = ranked.slice(0, SLICES).map(([label, n], i) => ({ label, count: n, color: `var(--series-${i + 1})` }))
  const rest = requested.length - slices.reduce((sum, s) => sum + s.count, 0)
  if (rest) slices.push({ label: 'Other', count: rest, color: 'var(--series-other)' })

  let start = 0
  return (
    <section className="analytics" aria-label="Analytics">
      <div className="stat">
        <h2>Requests sent by country</h2>
        <div className="pie-row">
          <svg className="pie" viewBox="0 0 42 42" role="img" aria-label={`${requested.length} requests sent`}>
            {slices.map((s) => {
              const share = (s.count / requested.length) * 100
              const offset = 25 - start // 25 puts the first slice at twelve o'clock
              start += share
              const dash = Math.max(share - (slices.length > 1 ? 1 : 0), 0.1)
              return (
                <circle key={s.label} cx="21" cy="21" r={RADIUS} fill="none" stroke={s.color} strokeWidth="9"
                  strokeDasharray={`${dash} ${100 - dash}`} strokeDashoffset={offset}>
                  <title>{`${s.label}: ${s.count} (${Math.round(share)}%)`}</title>
                </circle>
              )
            })}
            <text x="21" y="21" textAnchor="middle" dominantBaseline="central">{requested.length}</text>
          </svg>
          <ul className="legend">
            {slices.map((s) => (
              <li key={s.label}><i style={{ background: s.color }} />{s.label} <span className="muted">{s.count}</span></li>
            ))}
          </ul>
        </div>
      </div>
      <div className="stat progress-stat">
        <h2>Accept rate: {rate}% ({accepted} of {requested.length})</h2>
        <div className="progress" role="img" aria-label={outcomes.map((o) => `${o.label} ${o.count}`).join(', ')}>
          {outcomes.filter((o) => o.count).map((o) => (
            <div key={o.label} title={`${o.label}: ${o.count}`} style={{ flexGrow: o.count, background: o.color }} />
          ))}
        </div>
        <ul className="legend outcomes">
          {outcomes.map((o) => (
            <li key={o.label}><i style={{ background: o.color }} />{o.label} <span className="muted">{o.count}</span></li>
          ))}
        </ul>
        <p className="muted small">
          {people.length} people · {replied} replied · {count('not_sent')} not sent yet
        </p>
      </div>
    </section>
  )
}
