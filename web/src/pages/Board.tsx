import { DndContext, DragOverlay, MouseSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { useEffect, useState } from 'react'
import Analytics from '../components/Analytics'
import { CardBody } from '../components/Card'
import Column from '../components/Column'
import LoadState from '../components/LoadState'
import NewApplicationForm from '../components/NewApplicationForm'
import RemarksDialog from '../components/RemarksDialog'
import { listApplications, setStatus } from '../lib/store'
import { STATUSES, type Application, type Status } from '../lib/types'
import { useLive } from '../lib/useLive'

const SEARCHED = ['university', 'professor_name', 'professor_email', 'research_area', 'department'] as const

export default function Board() {
  const { data, error, reload } = useLive(listApplications, (path) => path === 'labkhoj.db', 'board')
  const [search, setSearch] = useState('')
  const [adding, setAdding] = useState(false)
  const [collapsed, setCollapsed] = useState<Set<Status>>(new Set(['accepted', 'rejected', 'email_failed', 'discarded']))
  const [dragged, setDragged] = useState<Application | null>(null)
  const [moving, setMoving] = useState<{ id: number; status: Status } | null>(null)
  const [saveError, setSaveError] = useState('')
  const [holding, setHolding] = useState<Application | null>(null)
  // Mouse: a few pixels of movement starts a drag, so a click still opens the card.
  // Touch: press and hold, so that swiping still scrolls the board.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  )

  // Drop the optimistic position once fresh data has arrived.
  useEffect(() => setMoving(null), [data])

  if (!data) return <LoadState error={error} />

  const needle = search.trim().toLowerCase()
  const visible = data
    .map((app) => (app.id === moving?.id ? { ...app, status: moving.status } : app))
    .filter((app) => !needle || SEARCHED.some((key) => app[key]?.toLowerCase().includes(needle)))

  async function drop({ active, over }: DragEndEvent) {
    setDragged(null)
    const app = data!.find((a) => a.id === active.id)
    const status = over?.id as Status | undefined
    if (!app || !status || status === app.status) return
    if (status === 'on_hold') return setHolding(app)
    setMoving({ id: app.id, status })
    setSaveError('')
    try {
      await setStatus(app.id, status)
    } catch (e) {
      setSaveError((e as Error).message)
      setMoving(null)
      void reload()
    }
  }

  const toggle = (status: Status) =>
    setCollapsed((current) => {
      const next = new Set(current)
      if (!next.delete(status)) next.add(status)
      return next
    })

  return (
    <div className="board-page">
      <div className="toolbar">
        <input type="search" placeholder="Search university, professor, area…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button className="primary" onClick={() => setAdding(true)}>+ New</button>
      </div>
      {data.length > 0 && <Analytics apps={data} />}
      {saveError && <p className="error">{saveError}</p>}
      {data.length === 0 && <p className="empty">No applications yet. Run <code>/new-app</code> in Claude Code.</p>}
      {data.length > 0 && visible.length === 0 && <p className="empty">Nothing matches “{search}”.</p>}
      <DndContext
        sensors={sensors}
        onDragStart={({ active }) => setDragged(data.find((a) => a.id === active.id) ?? null)}
        onDragCancel={() => setDragged(null)}
        onDragEnd={drop}
      >
        <div className="board">
          {STATUSES.map((status) => (
            <Column
              key={status}
              status={status}
              apps={visible.filter((app) => app.status === status)}
              collapsed={collapsed.has(status)}
              onToggle={() => toggle(status)}
            />
          ))}
        </div>
        <DragOverlay dropAnimation={null}>
          {dragged && <article className="card overlay"><CardBody app={dragged} /></article>}
        </DragOverlay>
      </DndContext>
      {holding && (
        <RemarksDialog
          kind="application_on_hold"
          subject={`${holding.university} · ${holding.professor_name}`}
          onSubmit={(remarks) => setStatus(holding.id, 'on_hold', remarks)}
          onClose={() => setHolding(null)}
        />
      )}
      {adding && <NewApplicationForm onClose={() => setAdding(false)} />}
    </div>
  )
}
