import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import ApplicationPage from './pages/Application'
import Board from './pages/Board'
import Connections from './pages/Connections'
import CookForMe from './pages/CookForMe'
import Dashboard from './pages/Dashboard'
import JobPage from './pages/JobPage'
import Jobs from './pages/Jobs'
import Prompt from './pages/Prompt'
import Print from './pages/Print'
import Profile from './pages/Profile'
import Todos from './pages/Todos'
import Tweak from './pages/Tweak'
import { pendingCounts } from './lib/store'
import { useLive } from './lib/useLive'
import './styles.css'
import './print.css'

const COLLAPSED_KEY = 'lk:sidebar-collapsed'

// Mono line icons: they take the text colour, so they follow the theme and the active state.
const ICONS = {
  phd: <><path d="M2 9l10-5 10 5-10 5z" /><path d="M6 11.2v4.3c0 1.2 2.7 2.5 6 2.5s6-1.3 6-2.5v-4.3" /><path d="M22 9v5" /></>,
  connection: <><circle cx="9" cy="8" r="3.2" /><path d="M2.5 19c0-3.3 2.9-5.5 6.5-5.5s6.5 2.2 6.5 5.5" /><path d="M16 5.2a3.2 3.2 0 010 5.6" /><path d="M18.5 14c1.9.7 3 2.3 3 5" /></>,
  dashboard: <><rect x="3" y="3" width="7" height="8" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="15" width="7" height="6" rx="1.5" /></>,
  jobs: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a2 2 0 012-2h2a2 2 0 012 2v2" /><path d="M3 13h18" /></>,
  todo: <><path d="M3 6l2 2 3-3" /><path d="M3 17l2 2 3-3" /><path d="M11 7h10" /><path d="M11 18h10" /></>,
  prompt: <><path d="M4 17l6-6-6-6" /><path d="M12 19h8" /></>,
  profile: <><circle cx="12" cy="8" r="3.6" /><path d="M4.5 20c0-4 3.4-6.5 7.5-6.5s7.5 2.5 7.5 6.5" /></>,
  star: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />,
}

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  )
}

/** How many are still waiting to be sent. Hidden at zero. */
function Badge({ n, what }: { n?: number; what: string }) {
  if (!n) return null
  return <span className="nav-badge" title={`${n} ${what}`} aria-label={`${n} ${what}`}>{n > 99 ? '99+' : n}</span>
}

function Sidebar() {
  const [collapsed, setCollapsed] = useState(() => {
    const saved = localStorage.getItem(COLLAPSED_KEY)
    return saved === null ? window.innerWidth <= 640 : saved === '1'
  })
  const toggle = () =>
    setCollapsed((current) => {
      localStorage.setItem(COLLAPSED_KEY, current ? '0' : '1')
      return !current
    })
  const { pathname } = useLocation()
  const { data: pending } = useLive(pendingCounts, (path) => path === 'labkhoj.db', 'pending')
  const inConnections = pathname.startsWith('/connections')
  const inPhd = pathname.startsWith('/phd') || pathname.startsWith('/app')
  const inProfile = pathname.startsWith('/profile')
  const inPrompt = pathname.startsWith('/prompt')
  const inJobs = pathname.startsWith('/jobs')
  const inTodo = pathname.startsWith('/todo')
  const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar'
  return (
    <aside className={`sidebar no-print${collapsed ? ' collapsed' : ''}`}>
      <div className="sidebar-head">
        <Link to="/" className="brand" title="Lab Khoj">{collapsed ? 'LK' : 'Lab Khoj'}</Link>
        <button className="sidebar-toggle" onClick={toggle} aria-expanded={!collapsed} aria-label={label} title={label}>
          {collapsed ? '»' : '«'}
        </button>
      </div>
      <nav aria-label="Sections">
        <NavLink to="/" end className={pathname === '/' ? 'active' : ''} title="Dashboard">
          <Icon name="dashboard" /><span className="nav-label">Dashboard</span>
        </NavLink>
        <NavLink to="/phd" className={inPhd ? 'active' : ''} title="PhD">
          <Icon name="phd" /><span className="nav-label">PhD</span><Badge n={pending?.drafts} what="PhD drafts left to send" />
        </NavLink>
        <NavLink to="/connections" className={inConnections ? 'active' : ''} title="Connection">
          <Icon name="connection" /><span className="nav-label">Connection</span><Badge n={pending?.notSent} what="connection requests left to send" />
        </NavLink>
        <NavLink to="/jobs" className={inJobs ? 'active' : ''} title="Jobs">
          <Icon name="jobs" /><span className="nav-label">Jobs</span><Badge n={pending?.saved} what="saved jobs left to apply to" />
        </NavLink>
        <NavLink to="/todo" className={inTodo ? 'active' : ''} title="To-Do">
          <Icon name="todo" /><span className="nav-label">To-Do</span><Badge n={pending?.todos} what="to-dos left" />
        </NavLink>
        <NavLink to="/prompt" className={inPrompt ? 'active' : ''} title="Prompt">
          <Icon name="prompt" /><span className="nav-label">Prompt</span>
        </NavLink>
      </nav>
      <nav className="sidebar-bottom" aria-label="Profile and links">
        <NavLink to="/profile" className={inProfile ? 'active' : ''} title="Profile">
          <Icon name="profile" /><span className="nav-label">Profile</span>
        </NavLink>
        <a href="https://github.com/srijaytuladhar/lab-khoj" target="_blank" rel="noreferrer" title="Star on GitHub">
          <Icon name="star" /><span className="nav-label">Star on GitHub</span>
        </a>
      </nav>
    </aside>
  )
}

function Layout({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation()
  const inPhd = pathname.startsWith('/phd') || pathname.startsWith('/app') || pathname.startsWith('/profile')
  return (
    <div className="shell">
      <Sidebar />
      <div className="content">
        {inPhd && (
          <header className="topbar phd-tabs no-print">
            <nav>
              <NavLink to="/phd" end>PhD Dashboard</NavLink>
              <NavLink to="/phd/tweak">Tweak</NavLink>
              <NavLink to="/phd/cook">Cook for me</NavLink>
            </nav>
          </header>
        )}
        <main>{children}</main>
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/print" element={<Print />} />
        <Route path="/" element={<Layout><Dashboard /></Layout>} />
        <Route path="/phd" element={<Layout><Board /></Layout>} />
        <Route path="/phd/tweak" element={<Layout><Tweak /></Layout>} />
        <Route path="/phd/cook" element={<Layout><CookForMe /></Layout>} />
        <Route path="/app/:id" element={<Layout><ApplicationPage /></Layout>} />
        <Route path="/jobs" element={<Layout><Jobs /></Layout>} />
        <Route path="/jobs/:id" element={<Layout><JobPage /></Layout>} />
        <Route path="/todo" element={<Layout><Todos /></Layout>} />
        <Route path="/prompt" element={<Layout><Prompt /></Layout>} />
        <Route path="/profile" element={<Layout><Profile /></Layout>} />
        <Route path="/connections" element={<Layout><Connections /></Layout>} />
        <Route path="*" element={<Layout><p className="empty">Page not found. <Link to="/">Back to the dashboard</Link></p></Layout>} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
