import { useMemo, useState } from 'react'
import JobsBoard from '../components/JobsBoard'
import LoadState from '../components/LoadState'
import { listJobs } from '../lib/store'
import { JOB_SPONSORSHIP, JOB_SPONSORSHIP_LABELS, type JobSponsorship } from '../lib/types'
import { useLive } from '../lib/useLive'

const SEARCHED = ['title', 'company', 'location', 'notes', 'visa_note'] as const

export default function Jobs() {
  const { data, error, reload } = useLive(listJobs, (path) => path === 'labkhoj.db', 'jobs')
  const [search, setSearch] = useState('')
  const [country, setCountry] = useState('')
  const [sponsorship, setSponsorship] = useState<JobSponsorship | ''>('')
  const [saveError, setSaveError] = useState('')

  const countries = useMemo(() => [...new Set((data ?? []).map((j) => j.country).filter(Boolean))].sort() as string[], [data])

  if (error?.message.includes('no such table'))
    return (
      <div className="setup">
        <h1>Update the database</h1>
        <p>The jobs table is missing. Run <code>npm run db:init</code> in the project folder, then reload.</p>
      </div>
    )
  if (!data) return <LoadState error={error} />

  const needle = search.trim().toLowerCase()
  const visible = data.filter(
    (j) =>
      (!country || j.country === country) &&
      (!sponsorship || j.sponsorship === sponsorship) &&
      (!needle || SEARCHED.some((key) => j[key]?.toLowerCase().includes(needle))),
  )

  return (
    <div className="board-page full">
      <h1>Jobs</h1>
      <div className="toolbar">
        <input type="search" placeholder="Search title, company, notes…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select value={country} onChange={(e) => setCountry(e.target.value)} aria-label="Filter by country">
          <option value="">All countries</option>
          {countries.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={sponsorship} onChange={(e) => setSponsorship(e.target.value as JobSponsorship | '')} aria-label="Filter by visa evidence">
          <option value="">Any visa evidence</option>
          {JOB_SPONSORSHIP.map((s) => (
            <option key={s} value={s}>{JOB_SPONSORSHIP_LABELS[s]} ({data.filter((j) => j.sponsorship === s).length})</option>
          ))}
        </select>
        <span className="muted small">{visible.length} of {data.length} jobs</span>
      </div>
      {saveError && <p className="error">{saveError}</p>}
      {data.length === 0 && <p className="empty">No jobs yet. Ask Claude Code to search for some.</p>}
      <JobsBoard jobs={visible} onError={setSaveError} onReload={() => void reload()} />
    </div>
  )
}
