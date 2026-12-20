import { MissingDbError } from '../lib/store'

/** What to show while data is loading or after it failed to. */
export default function LoadState({ error }: { error?: Error }) {
  if (!error) return <p className="empty">Loading…</p>
  if (error instanceof MissingDbError)
    return (
      <div className="setup">
        <h1>Set up Lab Khoj</h1>
        <p>There is no database yet. Run <code>npm run db:init</code> in the project folder.</p>
        <p className="muted">This page updates on its own once the database exists.</p>
      </div>
    )
  return (
    <div className="setup">
      <h1>Something went wrong</h1>
      <p className="error">{error.message}</p>
      <p className="muted">The app only works under <code>npm run dev</code>, which provides access to <code>data/</code>.</p>
    </div>
  )
}
