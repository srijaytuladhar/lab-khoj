import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import Conversation from '../components/Conversation'
import CopyButton from '../components/CopyButton'
import DocumentView from '../components/DocumentView'
import JobDownload from '../components/JobDownload'
import LoadState from '../components/LoadState'
import MatchView from '../components/MatchView'
import RemarksDialog from '../components/RemarksDialog'
import { addJobMessage, deleteJobMessage, getJob, listJobMessages, setJobStatus } from '../lib/store'
import { JOB_SPONSORSHIP_LABELS, JOB_STATUSES, JOB_STATUS_LABELS, type JobStatus } from '../lib/types'
import { useLive } from '../lib/useLive'

const TABS = [
  { key: 'description', label: 'Description', file: 'description.md' },
  { key: 'match', label: 'Match', file: 'match.md' },
  { key: 'cv', label: 'CV', file: 'cv.md' },
  { key: 'cover-letter', label: 'Cover letter', file: 'cover-letter.md' },
] as const

const HEADLINE = 'Software engineer, payments and distributed systems'

export default function JobPage() {
  const id = Number(useParams().id)
  const { data: job, error } = useLive(() => getJob(id), (path) => path === 'labkhoj.db', `job-${id}`)
  const { data: messages = [] } = useLive(() => listJobMessages(id), (path) => path === 'labkhoj.db', `job-messages-${id}`)
  const [params, setParams] = useSearchParams()
  const [saveError, setSaveError] = useState('')
  const [asking, setAsking] = useState<'discarded' | 'on_hold' | null>(null)

  if (job === undefined) return <LoadState error={error} />
  if (!job) return <p className="empty">This job does not exist. <Link to="/jobs">Back to the jobs board</Link></p>

  const emails = params.get('tab') === 'emails'
  const tab = TABS.find((t) => t.key === params.get('tab')) ?? TABS[0]
  const path = `${job.folder}/${tab.file}`
  const posting = job.url && /^https?:\/\//i.test(job.url) ? job.url : null
  // setJobStatus puts "Discarded <date>: <reason>" or "On hold <date>: <reason>" on the first line of the notes.
  const reasonPattern = job.status === 'discarded' ? /^(Discarded) (\d{4}-\d{2}-\d{2}): (.*)\n?/ : job.status === 'on_hold' ? /^(On hold) (\d{4}-\d{2}-\d{2}): (.*)\n?/ : null
  const reason = reasonPattern ? job.notes?.match(reasonPattern) : null
  const notes = reason ? job.notes?.slice(reason[0].length) : job.notes

  return (
    <div className="page">
      <Link to="/jobs" className="small">← Jobs</Link>
      <header className="app-head">
        <div>
          <h1>{job.title}</h1>
          <p>
            <strong>{job.company}</strong>
            {job.location && <> · {job.location}</>}
            {posting && <> · <a href={posting} target="_blank" rel="noreferrer">Open the posting</a></>}
          </p>
          <p className="tags">
            {job.country && <span className="tag">{job.country}</span>}
            {job.remote && <span className="tag">{job.remote}</span>}
            {job.level && <span className="tag">{job.level}</span>}
            {job.match_score !== null && <span className="tag match">Match {job.match_score}%</span>}
            <span className={`tag visa-${job.sponsorship}`}>{JOB_SPONSORSHIP_LABELS[job.sponsorship]}</span>
          </p>
          {job.visa_note && <p className="muted small">Visa: {job.visa_note}</p>}
          {reason && <p className="discard-reason"><strong>{reason[1]} {reason[2]}:</strong> {reason[3]}</p>}
          {notes && <p className="muted small">{notes}</p>}
          <p className="muted small">
            {[job.salary, job.posted_date && `Posted ${job.posted_date}`, job.applied_date && `Applied ${job.applied_date}`, job.source && `Found on ${job.source}`]
              .filter(Boolean).join(' · ')}
          </p>
        </div>
        <label className="status">
          Status
          <select
            value={job.status}
            onChange={(e) => {
              const status = e.target.value as JobStatus
              if (status === 'discarded' || status === 'on_hold') return setAsking(status)
              void setJobStatus(job.id, status).then(() => setSaveError(''), (err: Error) => setSaveError(err.message))
            }}
          >
            {JOB_STATUSES.map((s) => <option key={s} value={s}>{JOB_STATUS_LABELS[s]}</option>)}
          </select>
        </label>
      </header>
      {saveError && <p className="error">{saveError}</p>}
      {asking && (
        <RemarksDialog
          kind={asking}
          subject={`${job.title} · ${job.company}`}
          onSubmit={(remarks) => setJobStatus(job.id, asking, remarks)}
          onClose={() => setAsking(null)}
        />
      )}

      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={!emails && t.key === tab.key} onClick={() => setParams({ tab: t.key }, { replace: true })}>
            {t.label}
          </button>
        ))}
        <button role="tab" aria-selected={emails} onClick={() => setParams({ tab: 'emails' }, { replace: true })}>
          Emails{messages.length > 0 ? ` (${messages.length})` : ''}
        </button>
      </div>
      {emails ? (
        <Conversation
          key={job.id}
          other={job.company}
          messages={messages}
          onAdd={(direction, body, sentAt) => addJobMessage(job.id, direction, body, sentAt)}
          onDelete={deleteJobMessage}
        />
      ) : <DocumentView
        key={path}
        path={path}
        missing={<>Not written yet. Run <code>/tailor-job {job.id}</code> in Claude Code. <CopyButton text={`/tailor-job ${job.id}`} label="Copy command" /></>}
        editable={tab.key === 'cv' || tab.key === 'cover-letter'}
        render={tab.key === 'match' ? (text) => <MatchView text={text} jobId={job.id} /> : undefined}
        actions={(text) =>
          tab.key === 'cv' || tab.key === 'cover-letter'
            ? <JobDownload path={path} kind={tab.key === 'cv' ? 'CV' : 'Cover-letter'} company={job.company} headline={HEADLINE} text={text} />
            : null}
      />}
    </div>
  )
}
