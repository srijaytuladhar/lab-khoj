import { useEffect, useRef, useState } from 'react'
import { setJobStatus } from '../lib/store'
import type { Job } from '../lib/types'

const COPY = {
  discarded: { title: 'Discard job', button: 'Discard', placeholder: 'e.g. No visa sponsorship' },
  on_hold: { title: 'Put job on hold', button: 'Put on hold', placeholder: 'e.g. Waiting for a reply from the recruiter' },
} as const

/** Asks why before a job is discarded or put on hold. The remarks are optional and go to the top of its notes. */
export default function RemarksDialog({ job, status, onClose }: { job: Job; status: keyof typeof COPY; onClose: () => void }) {
  const copy = COPY[status]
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
      await setJobStatus(job.id, status, remarks)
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
        <p className="muted small">{job.title} · {job.company}</p>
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
