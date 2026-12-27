import { useState } from 'react'
import type { LoggedMessage as Message } from '../lib/types'

// SQLite stores UTC without a zone marker.
const local = (utc: string) =>
  new Date(`${utc.replace(' ', 'T')}Z`).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

/** Value for <input type="datetime-local">: the current local time to the minute. */
function nowLocal() {
  const now = new Date()
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset())
  return now.toISOString().slice(0, 16)
}

/** A datetime-local value (local time) to the UTC form the database stores. */
const toUtc = (value: string) => new Date(value).toISOString().slice(0, 19).replace('T', ' ')

interface Props {
  /** Who the applicant is writing with: a professor or a company. */
  other: string
  messages: Message[]
  onAdd: (direction: Message['direction'], body: string, sentAt: string) => Promise<unknown>
  onDelete: (id: number) => Promise<unknown>
}

export default function Conversation({ other, messages, onAdd, onDelete }: Props) {
  const [direction, setDirection] = useState<Message['direction']>('them')
  const [body, setBody] = useState('')
  const [when, setWhen] = useState(nowLocal)
  const [error, setError] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!body.trim() || !when) return
    try {
      await onAdd(direction, body, toUtc(when))
      setBody('')
      setWhen(nowLocal())
      setError('')
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem))
    }
  }

  async function remove(message: Message) {
    if (!window.confirm('Delete this message from the log?')) return
    try {
      await onDelete(message.id)
      setError('')
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem))
    }
  }

  return (
    <section className="conversation">
      <p className="muted small">
        A log of what you and {other} have written to each other. Paste a message here after you send it, or when they reply.
      </p>
      {messages.length === 0 && <p className="empty">No messages yet.</p>}
      <ol className="messages">
        {messages.map((message) => (
          <li key={message.id} className={`message ${message.direction}`}>
            <div className="message-head">
              <strong>{message.direction === 'me' ? 'From me' : `From ${other}`}</strong>
              <span className="muted small">{local(message.sent_at)}</span>
              <button type="button" className="link-button small" onClick={() => void remove(message)} aria-label="Delete message">Delete</button>
            </div>
            <p className="message-body">{message.body}</p>
          </li>
        ))}
      </ol>

      <form className="message-form" onSubmit={(e) => void submit(e)}>
        <div className="row">
          <div className="direction-toggle" role="group" aria-label="Who wrote it">
            <button type="button" aria-pressed={direction === 'me'} onClick={() => setDirection('me')}>From me</button>
            <button type="button" aria-pressed={direction === 'them'} onClick={() => setDirection('them')}>From them</button>
          </div>
          <label className="when">
            When
            <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} required />
          </label>
        </div>
        <textarea
          rows={5}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={direction === 'me' ? 'What you wrote to them' : 'What they wrote to you'}
          required
        />
        {error && <p className="error">{error}</p>}
        <div className="row end">
          <button type="submit" className="primary" disabled={!body.trim() || !when}>Add message</button>
        </div>
      </form>
    </section>
  )
}
