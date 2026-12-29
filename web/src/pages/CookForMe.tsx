import { useEffect, useRef, useState } from 'react'
import CopyButton from '../components/CopyButton'
import LoadState from '../components/LoadState'
import { cookPrompt, type ChosenSupervisor } from '../lib/prompts'
import { listSupervisors } from '../lib/store'
import type { Supervisor } from '../lib/types'
import { useLive } from '../lib/useLive'

const COUNTRIES: Record<string, string> = { US: 'United States', AU: 'Australia', NZ: 'New Zealand' }
const countryName = (code: string) => COUNTRIES[code] ?? code

function PromptDialog({ chosen, onClose }: { chosen: ChosenSupervisor[]; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const prompt = cookPrompt(chosen)

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  return (
    <dialog ref={dialog} className="prompt-dialog" onClose={onClose}>
      <h2>Your prompt</h2>
      <p className="muted small">Paste it into Claude Code in this project. It updates your proposal and CV, then adds new supervisors here.</p>
      <textarea className="prompt-output" readOnly value={prompt} rows={16} aria-label="Generated prompt" />
      <div className="row end">
        <button type="button" onClick={onClose}>Close</button>
        <CopyButton text={prompt} label="Copy prompt" />
      </div>
    </dialog>
  )
}

export default function CookForMe() {
  const { data, error } = useLive(listSupervisors, (path) => path === 'labkhoj.db', 'supervisors')
  const [search, setSearch] = useState('')
  const [country, setCountry] = useState('')
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set())
  const [showPrompt, setShowPrompt] = useState(false)
  const toggle = (id: number) =>
    setSelected((current) => {
      const next = new Set(current)
      if (!next.delete(id)) next.add(id)
      return next
    })

  if (error?.message.includes('no such table'))
    return (
      <div className="setup">
        <h1>Update the database</h1>
        <p>The supervisors table is missing. Run <code>npm run db:init</code> in the project folder, then reload.</p>
      </div>
    )
  if (!data) return <LoadState error={error} />

  const needle = search.trim().toLowerCase()
  const inCountry = (s: Supervisor) => !country || s.country === country
  const professors = data.filter(
    (s) =>
      s.professor_name &&
      inCountry(s) &&
      (!needle || [s.professor_name, s.university, s.topic, s.note].some((v) => v?.toLowerCase().includes(needle))),
  )
  // A later search can find someone at a university that had no match before.
  const matched = new Set(data.filter((s) => s.professor_name).map((s) => s.university))
  const unmatched = data.filter(
    (s) => !s.professor_name && !matched.has(s.university) && inCountry(s) && (!needle || s.university.toLowerCase().includes(needle)),
  )
  const countries = [...new Set(data.map((s) => s.country))]
  // From all rows, so a selection survives searching and filtering.
  const chosen = data.filter((s) => s.professor_name && selected.has(s.id))

  return (
    <div className="page connections-page">
      <div className="cook-head">
        <h1>Cook for me</h1>
        {chosen.length > 0 && (
          <div className="row">
            <button type="button" onClick={() => setSelected(new Set())}>Clear</button>
            <button type="button" className="primary" onClick={() => setShowPrompt(true)}>Generate prompt ({chosen.length})</button>
          </div>
        )}
      </div>
      <p className="muted">Possible PhD supervisors, best match first. Click rows to select them, and open each link and the staff page before you email anyone.</p>
      {data.length === 0 ? (
        <p className="empty">Nothing here yet.</p>
      ) : (
        <>
          <div className="toolbar">
            <input type="search" placeholder="Search professor, university, topic…" value={search} onChange={(e) => setSearch(e.target.value)} />
            <select value={country} onChange={(e) => setCountry(e.target.value)} aria-label="Filter by country">
              <option value="">All countries</option>
              {countries.map((c) => <option key={c} value={c}>{countryName(c)}</option>)}
            </select>
          </div>
          {professors.length === 0 ? (
            <p className="empty">No professor matches.</p>
          ) : (
            <div className="table-wrap">
              <table className="connections">
                <thead>
                  <tr><th>#</th><th>Professor</th><th>University</th><th>Country</th><th>Similar research topic</th></tr>
                </thead>
                <tbody>
                  {professors.map((s) => (
                    <tr
                      key={s.id}
                      className={selected.has(s.id) ? 'selectable selected' : 'selectable'}
                      // Links and the checkbox do their own thing.
                      onClick={(e) => !(e.target as HTMLElement).closest('a, label') && toggle(s.id)}
                    >
                      <td className="muted">{s.rank}</td>
                      <td className="wide card-title">
                        <label className="pick">
                          <input type="checkbox" checked={selected.has(s.id)} onChange={() => toggle(s.id)} />
                          {s.professor_name}
                        </label>
                      </td>
                      <td className="wide">{s.university}</td>
                      <td>{countryName(s.country)}</td>
                      <td className="wide">
                        {s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.topic}</a> : s.topic}
                        {s.note && <div className="muted small">{s.note}</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {unmatched.length > 0 && (
            <>
              <h2>No good match found</h2>
              <p className="muted small">Web searches, often just one per university, found none. That does not prove nobody there works on this.</p>
              {countries.map((code) => {
                const rows = unmatched.filter((s) => s.country === code)
                if (!rows.length) return null
                return (
                  <p key={code}>
                    <strong>{countryName(code)} ({rows.length}):</strong> {rows.map((s) => s.university).join(', ')}
                  </p>
                )
              })}
              {unmatched.filter((s) => s.note).map((s) => <p key={s.id} className="muted small">{s.university}: {s.note}</p>)}
            </>
          )}
        </>
      )}
      {showPrompt && <PromptDialog chosen={chosen} onClose={() => setShowPrompt(false)} />}
    </div>
  )
}
