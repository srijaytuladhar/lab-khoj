import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import Conversation from '../components/Conversation'
import CopyButton from '../components/CopyButton'
import DocumentView from '../components/DocumentView'
import { EmailActions, EmailBody } from '../components/EmailView'
import LoadState from '../components/LoadState'
import PdfButton from '../components/PdfButton'
import RemarksDialog from '../components/RemarksDialog'
import Timeline from '../components/Timeline'
import { addMessage, applicationTailored, deleteMessage, getApplication, setNotes, setStatus } from '../lib/store'
import { STATUS_LABELS, STATUSES, type Application, type Status } from '../lib/types'
import { useLive } from '../lib/useLive'

const TABS = [
  { key: 'proposal', label: 'Proposal' },
  { key: 'cv', label: 'CV' },
  { key: 'email', label: 'Email' },
  { key: 'professor', label: 'Professor' },
  { key: 'conversation', label: 'Conversation' },
] as const

export default function ApplicationPage() {
  const id = Number(useParams().id)
  const { data, error } = useLive(() => getApplication(id), (path) => path === 'labkhoj.db', `app-${id}`)
  const [params, setParams] = useSearchParams()
  const [saveError, setSaveError] = useState('')
  const [holding, setHolding] = useState(false)
  const folder = data?.application?.folder ?? ''
  const { data: tailored } = useLive(
    async () => (folder ? applicationTailored(folder) : undefined),
    (path) => path.startsWith(`${folder}/`),
    folder,
  )

  if (!data) return <LoadState error={error} />
  const app = data.application
  if (!app) return <p className="empty">This application does not exist. <Link to="/phd">Back to the board</Link></p>

  const tab = TABS.find((t) => t.key === params.get('tab'))?.key ?? 'proposal'
  const path = `${app.folder}/${tab}.md`
  const save = (work: Promise<unknown>) => work.then(() => setSaveError(''), (e: Error) => setSaveError(e.message))

  return (
    <div className="page">
      <Link to="/phd" className="small">← Board</Link>
      <header className="app-head">
        <div>
          <h1>{app.university}</h1>
          <p>
            <strong>{app.professor_name}</strong>
            {app.professor_email && <> · <a href={`mailto:${app.professor_email}`}>{app.professor_email}</a></>}
          </p>
          <p className="muted small">
            {[app.department, app.research_area, app.date].filter(Boolean).join(' · ')}
            {app.lab_url && /^https?:\/\//i.test(app.lab_url) && <> · <a href={app.lab_url} target="_blank" rel="noreferrer">Lab page</a></>}
          </p>
        </div>
        <label className="status">
          Status
          <select
            value={app.status}
            onChange={(e) => {
              const status = e.target.value as Status
              if (status === 'on_hold') return setHolding(true)
              void save(setStatus(app.id, status))
            }}
          >
            {STATUSES.map((status) => <option key={status} value={status}>{STATUS_LABELS[status]}</option>)}
          </select>
        </label>
      </header>
      {saveError && <p className="error">{saveError}</p>}
      {holding && (
        <RemarksDialog
          kind="application_on_hold"
          subject={`${app.university} · ${app.professor_name}`}
          onSubmit={(remarks) => setStatus(app.id, 'on_hold', remarks)}
          onClose={() => setHolding(false)}
        />
      )}
      <Notes key={app.id} app={app} save={save} />

      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={t.key === tab} onClick={() => setParams({ tab: t.key }, { replace: true })}>
            {t.label}{t.key === 'conversation' && data.messages.length > 0 ? ` (${data.messages.length})` : ''}
          </button>
        ))}
      </div>
      {tab === 'conversation' ? (
        <Conversation
          other={app.professor_name}
          messages={data.messages}
          onAdd={(direction, body, sentAt) => addMessage(app.id, direction, body, sentAt)}
          onDelete={deleteMessage}
        />
      ) : (
      <>
      {/* The other two tabs have no file yet, and say this in their place. */}
      {tailored === false && (tab === 'cv' || tab === 'proposal') && (
        <p className="muted">
          Not tailored yet: this is a copy of your master {tab === 'cv' ? 'CV' : 'proposal'}. Run <code>/tailor {app.id}</code> in Claude Code. <CopyButton text={`/tailor ${app.id}`} label="Copy command" />
        </p>
      )}
      <DocumentView
        key={path}
        path={path}
        missing={<>Not generated yet. Run <code>/tailor {app.id}</code> in Claude Code. <CopyButton text={`/tailor ${app.id}`} label="Copy command" /></>}
        editable={tab !== 'professor'}
        render={tab === 'email' ? (text) => <EmailBody text={text} /> : undefined}
        actions={(text) => {
          if (tab === 'email') return <EmailActions text={text} to={app.professor_email} />
          if (tab === 'professor') return null
          return <PdfButton path={path} text={text} kind={tab === 'cv' ? 'CV' : 'Proposal'} university={app.university} professor={app.professor_name} department={app.department} />
        }}
      />
      </>
      )}
      <Timeline history={data.history} />
    </div>
  )
}

function Notes({ app, save }: { app: Application; save: (work: Promise<unknown>) => Promise<void> }) {
  // null means "not being edited": show whatever is in the database.
  const [draft, setDraft] = useState<string | null>(null)
  const saved = app.notes ?? ''

  async function commit() {
    if (draft === null) return
    if (draft !== saved) await save(setNotes(app.id, draft))
    // Keep anything typed while the save was in flight.
    setDraft((current) => (current === draft ? null : current))
  }

  return (
    <label className="notes">
      Notes
      <textarea
        rows={3}
        value={draft ?? saved}
        placeholder="Anything worth remembering. Saved when you click away."
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => void commit()}
      />
    </label>
  )
}
