import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import JobSearchForm from '../components/JobSearchForm'
import LoadState from '../components/LoadState'
import MultiSelect from '../components/MultiSelect'
import { copyText } from '../lib/clipboard'
import { COUNTRIES, FRESHNESS, MAX_EXPERIENCE, connectionPrompt, jobPrompt, phdPrompt, profileIsSet, readProfile, type JobSearch } from '../lib/prompts'
import { readFile } from '../lib/store'
import { useLive } from '../lib/useLive'

type Mode = 'phd' | 'job' | 'connection'

const JOBS_KEY = 'lk:dream-jobs'
const DEFAULT_JOBS = ['Software Engineer', 'Data Engineer']
const SEARCH_KEY = 'lk:job-search'
const DEFAULT_SEARCH: JobSearch = { roles: ['Software Engineer'], stack: [], countries: [], visa: true, days: 7, experience: [0, MAX_EXPERIENCE], notes: '' }

function savedSearch(): JobSearch {
  try {
    const s = JSON.parse(localStorage.getItem(SEARCH_KEY) ?? 'null')
    const strings = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === 'string')
    if (s && strings(s.roles) && strings(s.countries) && typeof s.visa === 'boolean' && FRESHNESS.some((f) => f.days === s.days) && typeof s.notes === 'string') {
      // Searches saved before the experience range existed keep their other fields.
      const e = s.experience
      const valid = Array.isArray(e) && e.length === 2 && e.every((n) => Number.isInteger(n) && n >= 0 && n <= MAX_EXPERIENCE) && e[0] <= e[1]
      // The same for searches saved before the primary stack existed.
      return { ...s, stack: strings(s.stack) ? s.stack : [], experience: valid ? e : DEFAULT_SEARCH.experience } as JobSearch
    }
  } catch {
    // fall through to the defaults
  }
  return DEFAULT_SEARCH
}

function savedJobs() {
  try {
    const jobs = JSON.parse(localStorage.getItem(JOBS_KEY) ?? 'null')
    if (Array.isArray(jobs) && jobs.every((j) => typeof j === 'string')) return jobs as string[]
  } catch {
    // fall through to the defaults
  }
  return DEFAULT_JOBS
}

function CountryField({ selected, onChange }: { selected: string[]; onChange: (countries: string[]) => void }) {
  const [typed, setTyped] = useState('')
  const names: string[] = COUNTRIES.map((c) => c.name)
  // Countries the user typed stay in the list only while selected.
  const options = [...names, ...selected.filter((c) => !names.includes(c))]

  const add = () => {
    const name = typed.trim()
    const country = options.find((c) => c.toLowerCase() === name.toLowerCase()) ?? name
    if (country && !selected.includes(country)) onChange([...selected, country])
    setTyped('')
  }

  return (
    <>
      <MultiSelect label="Countries" options={options.map((c) => ({ value: c, label: c }))} selected={selected} onChange={onChange} />
      <div className="row">
        <input
          aria-label="Other country"
          value={typed}
          placeholder="Add another country, e.g. Malaysia"
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
        />
        <button type="button" onClick={add} disabled={!typed.trim()}>Add</button>
      </div>
    </>
  )
}

export default function Prompt() {
  const { data: profile, error } = useLive(() => readFile('profile/profile.md'), (path) => path === 'profile/profile.md', 'prompt-profile')
  const [mode, setMode] = useState<Mode>('phd')
  const [phdCountries, setPhdCountries] = useState(['Australia'])
  const [topic, setTopic] = useState<string | null>(null) // null = follow the profile
  const [jobCountries, setJobCountries] = useState(['United Arab Emirates'])
  const [jobs, setJobs] = useState<string[]>(savedJobs)
  const [newJob, setNewJob] = useState('')
  const [copied, setCopied] = useState(false)
  const [search, setSearch] = useState<JobSearch>(savedSearch)

  useEffect(() => localStorage.setItem(JOBS_KEY, JSON.stringify(jobs)), [jobs])
  useEffect(() => localStorage.setItem(SEARCH_KEY, JSON.stringify(search)), [search])
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(timer)
  }, [copied])

  // A missing file is `null` and a failed read is an error; only a loaded result can be judged.
  if (profile === undefined) return <LoadState error={error} />
  if (!profileIsSet(profile?.text))
    return (
      <div className="page">
        <h1>Prompt</h1>
        <p className="warning">
          Your profile is not set up yet, so there is nothing to build a prompt from. Put your CV and notes in <code>input/</code> and run{' '}
          <code>/build-profile</code> in Claude Code. This page unlocks once <Link to="/profile">your profile</Link> has your name.
        </p>
      </div>
    )

  const facts = readProfile(profile!.text)
  const topicValue = topic ?? facts.topic
  const prompt =
    mode === 'phd'
      ? phdPrompt({ countries: phdCountries, topic: topicValue })
      : mode === 'job'
        ? jobPrompt(search)
        : connectionPrompt({ countries: jobCountries, jobs })

  const addJob = () => {
    const job = newJob.trim()
    if (job && !jobs.some((j) => j.toLowerCase() === job.toLowerCase())) setJobs([...jobs, job])
    setNewJob('')
  }

  return (
    <div className="page prompt-page">
      <h1>Prompt</h1>
      <p className="muted">Fill in the form, then copy the prompt into Claude Code in this folder.</p>
      <div className="view-toggle prompt-mode" role="group" aria-label="Prompt type">
        <button className={mode === 'phd' ? 'primary' : ''} aria-pressed={mode === 'phd'} onClick={() => setMode('phd')}>PhD</button>
        <button className={mode === 'job' ? 'primary' : ''} aria-pressed={mode === 'job'} onClick={() => setMode('job')}>Jobs</button>
        <button className={mode === 'connection' ? 'primary' : ''} aria-pressed={mode === 'connection'} onClick={() => setMode('connection')}>Connection</button>
      </div>

      <form className="prompt-form" onSubmit={(e) => e.preventDefault()}>
        {mode === 'phd' ? (
          <>
            <CountryField selected={phdCountries} onChange={setPhdCountries} />
            <label>
              Research topic (from your profile)
              <textarea rows={3} value={topicValue} onChange={(e) => setTopic(e.target.value)} />
            </label>
            {topic !== null && topic !== facts.topic && (
              <div className="row"><button type="button" onClick={() => setTopic(null)}>Reset to profile</button></div>
            )}
            {!facts.topic && <p className="warning small">Your profile has no research direction or research interests yet. Type a topic above.</p>}
          </>
        ) : mode === 'job' ? (
          <JobSearchForm value={search} onChange={setSearch} />
        ) : (
          <>
            <CountryField selected={jobCountries} onChange={setJobCountries} />
            <div className="field">
              <span className="field-label">Dream jobs</span>
              <ul className="chips">
                {jobs.map((job) => (
                  <li key={job} className="chip">
                    {job}
                    <button type="button" aria-label={`Remove ${job}`} onClick={() => setJobs(jobs.filter((j) => j !== job))}>×</button>
                  </li>
                ))}
              </ul>
              <div className="row">
                <input
                  value={newJob}
                  placeholder="Add a job, e.g. Backend Engineer"
                  onChange={(e) => setNewJob(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addJob()
                    }
                  }}
                />
                <button type="button" onClick={addJob} disabled={!newJob.trim()}>Add</button>
              </div>
            </div>
          </>
        )}
      </form>

      <h2>Your prompt</h2>
      <div className="row">
        <button
          className="primary"
          onClick={async () => setCopied(await copyText(prompt))}
        >
          {copied ? 'Copied' : 'Copy prompt'}
        </button>
      </div>
      <textarea className="prompt-output" readOnly value={prompt} rows={mode === 'phd' ? 16 : 18} aria-label="Generated prompt" />
    </div>
  )
}
