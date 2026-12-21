import { useEffect, useRef, useState } from 'react'
import { COUNTRIES } from '../lib/prompts'
import { createConnection } from '../lib/store'
import { CONNECTION_STATUSES, CONNECTION_STATUS_LABELS, type ConnectionStatus, type NewConnection } from '../lib/types'

export default function NewConnectionForm({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '')
    const person = text('person').trim()
    if (!person) return setError('Name is required.')
    const input: NewConnection = {
      person,
      company_role: text('company_role'),
      country: text('country'),
      connection_status: text('connection_status') as ConnectionStatus,
      date: text('date'),
      linkedin_url: text('linkedin_url'),
      notes: text('notes'),
      message_sent: form.has('message_sent'),
      response_received: form.has('response_received'),
    }
    setSaving(true)
    try {
      await createConnection(input)
      onClose()
    } catch (e) {
      setError((e as Error).message)
      setSaving(false)
    }
  }

  return (
    <dialog ref={dialog} onClose={onClose}>
      <form onSubmit={submit}>
        <h2>New connection</h2>
        <label>
          Name
          <input name="person" required />
        </label>
        <label>
          Company / role
          <input name="company_role" placeholder="e.g. Talent Acquisition @ Careem" />
        </label>
        <label>
          LinkedIn URL
          <input name="linkedin_url" type="url" placeholder="https://www.linkedin.com/in/…" />
        </label>
        <div className="form-pair">
          <label>
            Country
            <select name="country" defaultValue="">
              <option value="">—</option>
              {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>
          </label>
          <label>
            Status
            <select name="connection_status" defaultValue="not_sent">
              {CONNECTION_STATUSES.map((s) => <option key={s} value={s}>{CONNECTION_STATUS_LABELS[s]}</option>)}
            </select>
          </label>
        </div>
        <label>
          Date
          <input name="date" type="date" />
        </label>
        <div className="form-checks">
          <label><input type="checkbox" name="message_sent" /> Messaged</label>
          <label><input type="checkbox" name="response_received" /> Replied</label>
        </div>
        <label>
          Notes
          <textarea name="notes" rows={3} />
        </label>
        {error && <p className="error">{error}</p>}
        <div className="row end">
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="submit" className="primary" disabled={saving}>Add</button>
        </div>
      </form>
    </dialog>
  )
}
