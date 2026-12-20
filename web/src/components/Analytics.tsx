import { countryCode } from '../lib/country'
import type { Application, Status } from '../lib/types'

/** Statuses meaning an email reached the professor. */
const MAILED: Status[] = ['sent', 'response_received', 'accepted', 'rejected']
const SLICES = 5 // more hues than this stop being tellable apart; the rest become "Other"
const RADIUS = 15.915 // circumference 100, so dash lengths are percentages

export default function Analytics({ apps }: { apps: Application[] }) {
  const mailed = apps.filter((a) => MAILED.includes(a.status))
  const drafts = apps.filter((a) => a.status === 'draft').length
  const inStatus = (status: Status) => mailed.filter((a) => a.status === status).length
  // Same hues as the board columns. A rejection is a reply too.
  const outcomes = [
    { label: 'Replied', count: inStatus('response_received'), color: '#d9a400' },
    { label: 'Accepted', count: inStatus('accepted'), color: '#2e9e57' },
    { label: 'Rejected', count: inStatus('rejected'), color: '#d0443a' },
    { label: 'Waiting', count: inStatus('sent'), color: 'var(--series-1)' },
  ]
  const replies = mailed.length - inStatus('sent')
  const rate = mailed.length ? Math.round((replies / mailed.length) * 100) : 0

  const counts = new Map<string, number>()
  for (const app of mailed) {
    const code = countryCode(app.professor_email) ?? 'Other'
    counts.set(code, (counts.get(code) ?? 0) + 1)
  }
  const ranked = [...counts].filter(([code]) => code !== 'Other').sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const slices = ranked.slice(0, SLICES).map(([label, count], i) => ({ label, count, color: `var(--series-${i + 1})` }))
  const rest = mailed.length - slices.reduce((sum, s) => sum + s.count, 0)
  if (rest) slices.push({ label: 'Other', count: rest, color: 'var(--series-other)' })

  let start = 0
  return (
    <section className="analytics" aria-label="Analytics">
      <div className="stat">
        <h2>Emails sent by country</h2>
        <div className="pie-row">
          <svg className="pie" viewBox="0 0 42 42" role="img" aria-label={`${mailed.length} emails sent`}>
            {slices.map((s) => {
              const share = (s.count / mailed.length) * 100
              const offset = 25 - start // 25 puts the first slice at twelve o'clock
              start += share
              // Dash plus gap must add up to the circumference, or the offset wraps at the wrong place.
              const dash = Math.max(share - (slices.length > 1 ? 1 : 0), 0.1)
              return (
                <circle key={s.label} cx="21" cy="21" r={RADIUS} fill="none" stroke={s.color} strokeWidth="9"
                  strokeDasharray={`${dash} ${100 - dash}`} strokeDashoffset={offset}>
                  <title>{`${s.label}: ${s.count} (${Math.round(share)}%)`}</title>
                </circle>
              )
            })}
            <text x="21" y="21" textAnchor="middle" dominantBaseline="central">{mailed.length}</text>
          </svg>
          <ul className="legend">
            {slices.map((s) => (
              <li key={s.label}><i style={{ background: s.color }} />{s.label} <span className="muted">{s.count}</span></li>
            ))}
          </ul>
        </div>
      </div>
      <div className="stat progress-stat">
        <h2>Reply rate: {rate}% ({replies} of {mailed.length})</h2>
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
        <p className="muted small">{drafts} still in draft · failed and discarded not counted</p>
      </div>
    </section>
  )
}
