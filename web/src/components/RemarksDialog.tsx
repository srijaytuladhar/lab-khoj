import { useEffect, useRef, useState } from 'react'

const COPY = {
  discarded: { title: 'Discard job', button: 'Discard', placeholder: 'e.g. No visa sponsorship' },
  on_hold: { title: 'Put job on hold', button: 'Put on hold', placeholder: 'e.g. Waiting for a reply from the recruiter' },
  application_on_hold: { title: 'Put application on hold', button: 'Put on hold', placeholder: 'e.g. Waiting for the next intake to open' },
} as const

/** Asks why before a job is discarded, or a job or application is put on hold. The remarks are optional and go to the top of its notes. */
export default function RemarksDialog({ kind, subject, onSubmit, onClose }: {
  kind: keyof typeof COPY
  subject: string
  onSubmit: (remarks: string) => Promise<unknown>
  onClose: () => void
}) {
  const copy = COPY[kind]
  const dialog = useRef<HTMLDialogElement>(null)
  const [remarks, setRemarks] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setSaving(true)
    try {
      await onSubmit(remarks)
      onClose()
    } catch (e) {
      setError((e as Error).message)
      setSaving(false)
    }
  }

  return (
    <dialog ref={dialog} onClose={onClose}>
      <form onSubmit={submit}>
        <h2>{copy.title}</h2>
        <p className="muted small">{subject}</p>
        <label>
          Remarks (optional)
          <textarea rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder={copy.placeholder} autoFocus />
        </label>
        {error && <p className="error">{error}</p>}
        <div className="row end">
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="submit" className="primary" disabled={saving}>{copy.button}</button>
        </div>
      </form>
    </dialog>
  )
}
