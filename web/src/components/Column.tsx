import { useDroppable } from '@dnd-kit/core'
import { STATUS_LABELS, type Application, type Status } from '../lib/types'
import Card from './Card'

interface Props {
  status: Status
  apps: Application[]
  collapsed: boolean
  onToggle: () => void
}

export default function Column({ status, apps, collapsed, onToggle }: Props) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  return (
    <section
      ref={setNodeRef}
      className={`column${collapsed ? ' collapsed' : ''}${isOver ? ' over' : ''}`}
      data-status={status}
    >
      <button className="column-head" onClick={onToggle} aria-expanded={!collapsed}>
        <span>{STATUS_LABELS[status]}</span>
        <span className="count">{apps.length}</span>
      </button>
      {!collapsed && (
        <div className="column-body">
          {apps.map((app) => <Card key={app.id} app={app} />)}
        </div>
      )}
    </section>
  )
}
