import { useDraggable } from '@dnd-kit/core'
import { Link, useNavigate } from 'react-router-dom'
import { countryCode } from '../lib/country'
import type { Application } from '../lib/types'

export function CardBody({ app }: { app: Application }) {
  const country = countryCode(app.professor_email)
  return (
    <>
      <div className="card-title">
        <Link to={`/app/${app.id}`} draggable={false}>{app.university}</Link>
      </div>
      <div>{app.professor_name}</div>
      {app.professor_email && <div className="muted small ellipsis">{app.professor_email}</div>}
      {(app.date || app.research_area) && (
        <div className="card-meta">
          {app.date && <span className="muted small">{app.date}</span>}
          {app.research_area && <span className="tag">{app.research_area}</span>}
        </div>
      )}
      {country && (
        <div className="card-meta">
          <span className="tag" title="Country, from the email domain">{country}</span>
        </div>
      )}
    </>
  )
}

export default function Card({ app }: { app: Application }) {
  const navigate = useNavigate()
  const { listeners, setNodeRef, isDragging } = useDraggable({ id: app.id })
  return (
    <article
      ref={setNodeRef}
      className={`card${isDragging ? ' dragging' : ''}`}
      onClick={() => navigate(`/app/${app.id}`)}
      {...listeners}
    >
      <CardBody app={app} />
    </article>
  )
}
