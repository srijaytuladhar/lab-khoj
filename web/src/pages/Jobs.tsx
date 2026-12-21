import { Link } from 'react-router-dom'

// Ideas only: nothing here is built yet.
const IDEAS = [
  { title: 'Track every application', text: 'Saved, applied, interview and offer, on a board like the PhD one.' },
  { title: 'Link jobs to people', text: 'See who on your Connection board works at the company, and who could refer you.' },
  { title: 'Keep the details together', text: 'Posting link, salary range, visa notes and the CV version you sent.' },
]

export default function Jobs() {
  return (
    <div className="page jobs-page">
      <div className="soon">
        <svg className="soon-icon" viewBox="0 0 24 24" width="56" height="56" fill="none" stroke="currentColor" strokeWidth="1.5"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="7" width="18" height="13" rx="2" />
          <path d="M9 7V5a2 2 0 012-2h2a2 2 0 012 2v2" />
          <path d="M3 13h18" />
          <path d="M11 13v2h2v-2" />
        </svg>
        <h1>Jobs</h1>
        <p className="soon-line" role="status">
          It is coming soon<span className="dots" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span>
        </p>
      </div>

      <h2 className="ideas-title">What it could do</h2>
      <ul className="ideas">
        {IDEAS.map((idea) => (
          <li key={idea.title} className="idea">
            <strong>{idea.title}</strong>
            <span className="muted">{idea.text}</span>
          </li>
        ))}
      </ul>
      <p className="muted small">
        Meanwhile, <Link to="/connections">your connections</Link> and the <Link to="/prompt">prompt builder</Link> are ready to use.
      </p>
    </div>
  )
}
