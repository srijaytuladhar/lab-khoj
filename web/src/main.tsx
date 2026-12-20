import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Route, Routes } from 'react-router-dom'
import ApplicationPage from './pages/Application'
import Board from './pages/Board'
import Print from './pages/Print'
import Profile from './pages/Profile'
import './styles.css'
import './print.css'

function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="topbar no-print">
        <Link to="/" className="brand">Lab Khoj</Link>
        <nav>
          <NavLink to="/" end>Board</NavLink>
          <NavLink to="/profile">Profile</NavLink>
        </nav>
      </header>
      <main>{children}</main>
    </>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/print" element={<Print />} />
        <Route path="/" element={<Layout><Board /></Layout>} />
        <Route path="/app/:id" element={<Layout><ApplicationPage /></Layout>} />
        <Route path="/profile" element={<Layout><Profile /></Layout>} />
        <Route path="*" element={<Layout><p className="empty">Page not found. <Link to="/">Back to the board</Link></p></Layout>} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
