import { useEffect, useRef, useState } from 'react'
import { createApplication } from '../lib/store'
import type { NewApplication } from '../lib/types'

const FIELDS: { name: keyof NewApplication; label: string; type?: string; required?: boolean }[] = [
  { name: 'university', label: 'University', required: true },
  { name: 'professor_name', label: 'Professor', required: true },
  { name: 'professor_email', label: 'Email', type: 'email' },
  { name: 'date', label: 'Date', type: 'date' },
  { name: 'department', label: 'Department' },
  { name: 'research_area', label: 'Research area' },
  { name: 'lab_url', label: 'Lab URL', type: 'url' },
]

export default function NewApplicationForm({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget)) as unknown as NewApplication
    if (!values.university.trim() || !values.professor_name.trim()) return setError('University and professor are required.')
    setSaving(true)
    try {
      await createApplication(values)
      onClose()
    } catch (e) {
      setError((e as Error).message)
      setSaving(false)
    }
  }

  return (
    <dialog ref={dialog} onClose={onClose}>
      <form onSubmit={submit}>
        <h2>New application</h2>
        {FIELDS.map((field) => (
          <label key={field.name}>
            {field.label}
            <input name={field.name} type={field.type ?? 'text'} required={field.required} />
          </label>
        ))}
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
