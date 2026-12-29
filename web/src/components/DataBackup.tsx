import { useRef, useState } from 'react'
import { exportData, importData } from '../lib/store'

/** data/ is not in git. These move it between computers as one zip file. */
export default function DataBackup() {
  const input = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    setMessage('Preparing…')
    try {
      const url = URL.createObjectURL(await exportData())
      const link = document.createElement('a')
      link.href = url
      link.download = `labkhoj-data-${new Date().toISOString().slice(0, 10)}.zip`
      link.click()
      // Revoking at once would cancel the download in some browsers.
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
      setMessage(`Saved ${link.download}`)
    } catch (e) {
      setMessage((e as Error).message)
    }
    setBusy(false)
  }

  async function pick(file: File | undefined) {
    if (!file) return
    if (!window.confirm(`Replace all your applications, to-dos and profile with "${file.name}"? Your current data is saved in data/backups first.`)) return
    setBusy(true)
    setMessage('Importing…')
    try {
      const count = await importData(file)
      setMessage(`Imported ${count} files.`)
      window.location.reload()
    } catch (e) {
      setMessage((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <section className="data-backup">
      <h2>Your data</h2>
      <p className="muted small">
        Applications, documents, to-dos and profile. They are not saved in git, so keep a copy somewhere safe. The file holds
        personal details.
      </p>
      <div className="row">
        <button disabled={busy} onClick={() => void save()}>Export data</button>
        <button disabled={busy} onClick={() => input.current?.click()}>Import data…</button>
        <span className="small" role="status">{message}</span>
      </div>
      <input
        ref={input}
        type="file"
        accept=".zip"
        hidden
        onChange={(e) => {
          void pick(e.target.files?.[0])
          e.target.value = ''
        }}
      />
    </section>
  )
}
