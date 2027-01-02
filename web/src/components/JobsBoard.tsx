import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import RemarksDialog from './RemarksDialog'
import { setJobStatus, tailoredJobs } from '../lib/store'
import { JOB_SPONSORSHIP_LABELS, JOB_STATUSES, JOB_STATUS_LABELS, type Job, type JobStatus } from '../lib/types'
import { useLive } from '../lib/useLive'

const matchLevel = (score: number) => (score >= 70 ? 'high' : score >= 50 ? 'medium' : 'low')

function CardBody({ job }: { job: Job }) {
  return (
    <>
      {job.match_score !== null && (
        <span className={`tag match-badge ${matchLevel(job.match_score)}`} title={`Match ${job.match_score}%`}>{job.match_score}%</span>
      )}
      <div className="card-title">{job.title}</div>
      <div>{job.company}</div>
      {job.location && <div className="muted small">{job.location}</div>}
      <div className="card-meta">
        <span className="muted small">{job.applied_date ? `Applied ${job.applied_date}` : job.posted_date ? `Posted ${job.posted_date}` : ''}</span>
        <span className="tags">
          {job.country && <span className="tag">{job.country}</span>}
          {job.remote && <span className="tag">{job.remote}</span>}
          <span className={`tag visa-${job.sponsorship}`}>{JOB_SPONSORSHIP_LABELS[job.sponsorship]}</span>
        </span>
      </div>
      {job.salary && <div className="muted small">{job.salary}</div>}
      {job.notes && <div className="muted small card-notes">{job.notes}</div>}
    </>
  )
}

function JobCard({ job, tailored }: { job: Job; tailored: boolean }) {
  const { listeners, setNodeRef, isDragging } = useDraggable({ id: job.id })
  const navigate = useNavigate()
  const open = () => navigate(`/jobs/${job.id}`)
  // A click opens the job page; a drag (six pixels or more) moves the card instead.
  return (
    <article
      ref={setNodeRef}
      className={`card clickable${tailored ? ' tailored' : ''}${isDragging ? ' dragging' : ''}`}
      title={tailored ? 'Tailored: documents are ready' : undefined}
      tabIndex={0}
      role="link"
      aria-label={`${job.title} at ${job.company}${tailored ? ', tailored' : ''}`}
      onClick={open}
      onKeyDown={(e) => e.key === 'Enter' && open()}
      {...listeners}
    >
      <CardBody job={job} />
    </article>
  )
}

function JobColumn({ status, jobs, tailored, collapsed, onToggle }: {
  status: JobStatus
  jobs: Job[]
  tailored?: Set<number>
  collapsed: boolean
  onToggle: () => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  return (
    <section ref={setNodeRef} className={`column${collapsed ? ' collapsed' : ''}${isOver ? ' over' : ''}`} data-status={status}>
      <button className="column-head" onClick={onToggle} aria-expanded={!collapsed}>
        <span>{JOB_STATUS_LABELS[status]}</span>
        <span className="count">{jobs.length}</span>
      </button>
      {!collapsed && <div className="column-body">{jobs.map((job) => <JobCard key={job.id} job={job} tailored={status === 'saved' && !!tailored?.has(job.id)} />)}</div>}
    </section>
  )
}

/** Drag a job between columns; the new status is saved to the database. */
export default function JobsBoard({ jobs, onError, onReload }: {
  jobs: Job[]
  onError: (message: string) => void
  onReload: () => void
}) {
  const [collapsed, setCollapsed] = useState<Set<JobStatus>>(new Set(['interview', 'offer', 'discarded']))
  const [dragged, setDragged] = useState<Job | null>(null)
  const [asking, setAsking] = useState<{ job: Job; status: 'discarded' | 'on_hold' } | null>(null)
  const [moving, setMoving] = useState<{ id: number; status: JobStatus } | null>(null)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  )

  // Drop the optimistic move once fresh data has arrived.
  useEffect(() => setMoving(null), [jobs])

  const shown = jobs.map((j) => (j.id === moving?.id ? { ...j, status: moving.status } : j))

  const saved = jobs.filter((j) => j.status === 'saved')
  const { data: tailored } = useLive(
    () => tailoredJobs(saved),
    (path) => path.startsWith('jobs/'),
    saved.map((j) => j.id).join(),
  )

  async function drop({ active, over }: DragEndEvent) {
    setDragged(null)
    const job = jobs.find((j) => j.id === active.id)
    const status = over?.id as JobStatus | undefined
    if (!job || !status || status === job.status) return
    if (status === 'discarded' || status === 'on_hold') return setAsking({ job, status })
    setMoving({ id: job.id, status })
    onError('')
    try {
      await setJobStatus(job.id, status)
    } catch (e) {
      onError((e as Error).message)
      setMoving(null)
      onReload()
    }
  }

  const toggle = (status: JobStatus) =>
    setCollapsed((current) => {
      const next = new Set(current)
      if (!next.delete(status)) next.add(status)
      return next
    })

  return (
    <DndContext
      sensors={sensors}
      onDragStart={({ active }) => setDragged(jobs.find((j) => j.id === active.id) ?? null)}
      onDragCancel={() => setDragged(null)}
      onDragEnd={drop}
    >
      <div className="board">
        {JOB_STATUSES.map((status) => (
          <JobColumn
            key={status}
            status={status}
            jobs={shown.filter((j) => j.status === status)}
            tailored={tailored}
            collapsed={collapsed.has(status)}
            onToggle={() => toggle(status)}
          />
        ))}
      </div>
      {asking && (
        <RemarksDialog
          kind={asking.status}
          subject={`${asking.job.title} · ${asking.job.company}`}
          onSubmit={(remarks) => setJobStatus(asking.job.id, asking.status, remarks)}
          onClose={() => setAsking(null)}
        />
      )}
      <DragOverlay dropAnimation={null}>{dragged && <article className="card overlay"><CardBody job={dragged} /></article>}</DragOverlay>
    </DndContext>
  )
}
