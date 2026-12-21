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
import { updateConnection } from '../lib/store'
import {
  CONNECTION_STATUSES,
  CONNECTION_STATUS_LABELS,
  type Connection,
  type ConnectionStatus,
} from '../lib/types'

function CardBody({ person }: { person: Connection }) {
  return (
    <>
      <div className="card-title">
        {person.linkedin_url ? (
          <a href={person.linkedin_url} target="_blank" rel="noreferrer" draggable={false}>{person.person}</a>
        ) : (
          person.person
        )}
      </div>
      {person.company_role && <div>{person.company_role}</div>}
      <div className="card-meta">
        <span className="muted small">{person.date ?? ''}</span>
        <span className="tags">
          {person.country && <span className="tag">{person.country}</span>}
          {!!person.message_sent && <span className="tag messaged">Messaged</span>}
          {!!person.response_received && <span className="tag replied">Replied</span>}
        </span>
      </div>
      {person.notes && <div className="muted small card-notes">{person.notes}</div>}
    </>
  )
}

type Flags = Partial<Pick<Connection, 'message_sent' | 'response_received'>>

// The menu button must not start a drag: dnd-kit listens for mouse and touch presses on the card.
const noDrag = {
  onMouseDown: (e: React.SyntheticEvent) => e.stopPropagation(),
  onTouchStart: (e: React.SyntheticEvent) => e.stopPropagation(),
  onPointerDown: (e: React.SyntheticEvent) => e.stopPropagation(),
}

function PersonCard({ person, onChange }: { person: Connection; onChange: (person: Connection, patch: Flags) => void }) {
  const { listeners, setNodeRef, isDragging } = useDraggable({ id: person.id })
  const [menu, setMenu] = useState<{ left: number; top: number } | null>(null)

  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [menu])

  return (
    <article ref={setNodeRef} className={`card${isDragging ? ' dragging' : ''}`} {...listeners}>
      <button
        className="card-menu-button"
        aria-label={`Actions for ${person.person}`}
        aria-haspopup="menu"
        aria-expanded={!!menu}
        {...noDrag}
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect()
          setMenu(menu ? null : { left: Math.max(8, box.right - 168), top: box.bottom + 4 })
        }}
      >
        ⋯
      </button>
      <CardBody person={person} />
      {menu && (
        <div className="card-menu" role="menu" style={{ left: menu.left, top: menu.top }} {...noDrag}>
          <label role="menuitemcheckbox" aria-checked={!!person.message_sent}>
            <input type="checkbox" checked={!!person.message_sent}
              onChange={(e) => onChange(person, { message_sent: e.target.checked ? 1 : 0 })} />
            <span className="tag messaged">Messaged</span>
          </label>
          <label role="menuitemcheckbox" aria-checked={!!person.response_received}>
            <input type="checkbox" checked={!!person.response_received}
              onChange={(e) => onChange(person, { response_received: e.target.checked ? 1 : 0 })} />
            <span className="tag replied">Replied</span>
          </label>
        </div>
      )}
    </article>
  )
}

function ConnectionColumn({ status, people, collapsed, onToggle, onChange }: {
  status: ConnectionStatus
  people: Connection[]
  collapsed: boolean
  onToggle: () => void
  onChange: (person: Connection, patch: Flags) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  return (
    <section ref={setNodeRef} className={`column${collapsed ? ' collapsed' : ''}${isOver ? ' over' : ''}`} data-status={status}>
      <button className="column-head" onClick={onToggle} aria-expanded={!collapsed}>
        <span>{CONNECTION_STATUS_LABELS[status]}</span>
        <span className="count">{people.length}</span>
      </button>
      {!collapsed && (
        <div className="column-body">
          {people.map((person) => <PersonCard key={person.id} person={person} onChange={onChange} />)}
        </div>
      )}
    </section>
  )
}

/** Drag a person between status columns; the new status is saved to the database. */
export default function ConnectionsBoard({ people, onError, onReload }: {
  people: Connection[]
  onError: (message: string) => void
  onReload: () => void
}) {
  const [collapsed, setCollapsed] = useState<Set<ConnectionStatus>>(new Set(['declined']))
  const [dragged, setDragged] = useState<Connection | null>(null)
  const [moving, setMoving] = useState<{ id: number; status: ConnectionStatus } | null>(null)
  // Mouse: a few pixels of movement starts a drag. Touch: press and hold, so swiping still scrolls.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  )

  const [flagged, setFlagged] = useState<Record<number, Flags>>({})

  // Drop the optimistic changes once fresh data has arrived.
  useEffect(() => {
    setMoving(null)
    setFlagged({})
  }, [people])

  const shown = people.map((p) => {
    const flags = flagged[p.id]
    const moved = p.id === moving?.id ? { ...p, connection_status: moving.status } : p
    return flags ? { ...moved, ...flags } : moved
  })

  async function setFlags(person: Connection, patch: Flags) {
    setFlagged((current) => ({ ...current, [person.id]: { ...current[person.id], ...patch } }))
    onError('')
    try {
      await updateConnection(person.id, patch)
    } catch (e) {
      onError((e as Error).message)
      setFlagged((current) => ({ ...current, [person.id]: {} }))
      onReload()
    }
  }

  async function drop({ active, over }: DragEndEvent) {
    setDragged(null)
    const person = people.find((p) => p.id === active.id)
    const status = over?.id as ConnectionStatus | undefined
    if (!person || !status || status === person.connection_status) return
    setMoving({ id: person.id, status })
    onError('')
    try {
      await updateConnection(person.id, { connection_status: status })
    } catch (e) {
      onError((e as Error).message)
      setMoving(null)
      onReload()
    }
  }

  const toggle = (status: ConnectionStatus) =>
    setCollapsed((current) => {
      const next = new Set(current)
      if (!next.delete(status)) next.add(status)
      return next
    })

  return (
    <DndContext
      sensors={sensors}
      onDragStart={({ active }) => setDragged(people.find((p) => p.id === active.id) ?? null)}
      onDragCancel={() => setDragged(null)}
      onDragEnd={drop}
    >
      <div className="board">
        {CONNECTION_STATUSES.map((status) => (
          <ConnectionColumn
            key={status}
            status={status}
            people={shown.filter((p) => p.connection_status === status)}
            collapsed={collapsed.has(status)}
            onToggle={() => toggle(status)}
            onChange={setFlags}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={null}>
        {dragged && <article className="card overlay"><CardBody person={dragged} /></article>}
      </DragOverlay>
    </DndContext>
  )
}
