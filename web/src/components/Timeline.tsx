import { STATUS_LABELS, type StatusChange } from '../lib/types'

// SQLite stores UTC without a zone marker.
const local = (utc: string) =>
  new Date(`${utc.replace(' ', 'T')}Z`).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export default function Timeline({ history }: { history: StatusChange[] }) {
  return (
    <section className="timeline">
      <h2>Status timeline</h2>
      <ol>
        {history.map((change) => (
          <li key={change.id}>
            <strong>
              {change.from_status ? `${STATUS_LABELS[change.from_status]} → ` : 'Created as '}
              {STATUS_LABELS[change.to_status]}
            </strong>
            <span className="muted small">{local(change.changed_at)}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
