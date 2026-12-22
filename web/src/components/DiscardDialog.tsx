import { useEffect, useRef, useState } from 'react'
import { setJobStatus } from '../lib/store'
import type { Job } from '../lib/types'

/** Asks why before a job is discarded. The remarks are optional and go to the top of its notes. */
export default function DiscardDialog({ job, onClose }: { job: Job; onClose: () => void }) {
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
      await setJobStatus(job.id, 'discarded', remarks)
      onClose()
    } catch (e) {
      setError((e as Error).message)
      setSaving(false)
    }
  }

  return (
    <dialog ref={dialog} onClose={onClose}>
      <form onSubmit={submit}>
        <h2>Discard job</h2>
        <p className="muted small">{job.title} · {job.company}</p>
        <label>
          Remarks (optional)
          <textarea rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="e.g. No visa sponsorship" autoFocus />
        </label>
        {error && <p className="error">{error}</p>}
        <div className="row end">
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="submit" className="primary" disabled={saving}>Discard</button>
        </div>
      </form>
    </dialog>
  )
}
