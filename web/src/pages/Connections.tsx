import { useMemo, useState } from 'react'
import ConnectionsAnalytics from '../components/ConnectionsAnalytics'
import ConnectionsBoard from '../components/ConnectionsBoard'
import NewConnectionForm from '../components/NewConnectionForm'
import LoadState from '../components/LoadState'
import { listConnections, updateConnection } from '../lib/store'
import {
  CONNECTION_STATUSES,
  CONNECTION_STATUS_LABELS,
  type Connection,
  type ConnectionStatus,
} from '../lib/types'
import { useLive } from '../lib/useLive'

const SEARCHED = ['person', 'company_role', 'notes', 'country'] as const

type YesNo = '' | 'yes' | 'no'
const matchesFlag = (value: 0 | 1, wanted: YesNo) => !wanted || !!value === (wanted === 'yes')

export default function Connections() {
  const { data, error, reload } = useLive(listConnections, (path) => path === 'labkhoj.db', 'connections')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<ConnectionStatus | ''>('')
  const [country, setCountry] = useState('')
  const [messaged, setMessaged] = useState<YesNo>('')
  const [replied, setReplied] = useState<YesNo>('')
  const [saveError, setSaveError] = useState('')
  const [adding, setAdding] = useState(false)
  const [view, setView] = useState<'board' | 'table'>(() => (localStorage.getItem('lk:connections-view') === 'table' ? 'table' : 'board'))
  const chooseView = (next: 'board' | 'table') => {
    localStorage.setItem('lk:connections-view', next)
    setView(next)
  }

  const countries = useMemo(
    () => [...new Set((data ?? []).map((c) => c.country).filter(Boolean))].sort() as string[],
    [data],
  )

  if (error?.message.includes('no such table'))
    return (
      <div className="setup">
        <h1>Update the database</h1>
        <p>The connections table is missing. Run <code>npm run db:init</code> in the project folder, then reload.</p>
      </div>
    )
  if (!data) return <LoadState error={error} />

  const needle = search.trim().toLowerCase()
  const visible = data.filter(
    (c) =>
      (!status || c.connection_status === status) &&
      (!country || c.country === country) &&
      matchesFlag(c.message_sent, messaged) &&
      matchesFlag(c.response_received, replied) &&
      (!needle || SEARCHED.some((key) => c[key]?.toLowerCase().includes(needle))),
  )
  const count = (s: ConnectionStatus) => data.filter((c) => c.connection_status === s).length

  async function change(c: Connection, patch: Parameters<typeof updateConnection>[1]) {
    setSaveError('')
    try {
      await updateConnection(c.id, patch)
    } catch (e) {
      setSaveError((e as Error).message)
      void reload()
    }
  }

  return (
    <div className={view === 'board' ? 'board-page full' : 'page connections-page'}>
      <h1>Connections</h1>
      {data.length > 0 && <ConnectionsAnalytics people={data} />}
      <div className="toolbar">
        <input type="search" placeholder="Search name, company, notes…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select value={status} onChange={(e) => setStatus(e.target.value as ConnectionStatus | '')} aria-label="Filter by status">
          <option value="">All statuses</option>
          {CONNECTION_STATUSES.map((s) => (
            <option key={s} value={s}>{CONNECTION_STATUS_LABELS[s]} ({count(s)})</option>
          ))}
        </select>
        <select value={country} onChange={(e) => setCountry(e.target.value)} aria-label="Filter by country">
          <option value="">All countries</option>
          {countries.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={messaged} onChange={(e) => setMessaged(e.target.value as YesNo)} aria-label="Filter by messaged">
          <option value="">Messaged: any</option>
          <option value="yes">Messaged ({data.filter((c) => c.message_sent).length})</option>
          <option value="no">Not messaged ({data.filter((c) => !c.message_sent).length})</option>
        </select>
        <select value={replied} onChange={(e) => setReplied(e.target.value as YesNo)} aria-label="Filter by replied">
          <option value="">Replied: any</option>
          <option value="yes">Replied ({data.filter((c) => c.response_received).length})</option>
          <option value="no">No reply ({data.filter((c) => !c.response_received).length})</option>
        </select>
        <button className="primary" onClick={() => setAdding(true)}>+ New</button>
        <span className="view-toggle" role="group" aria-label="View">
          <button className={view === 'board' ? 'primary' : ''} aria-pressed={view === 'board'} onClick={() => chooseView('board')}>Board</button>
          <button className={view === 'table' ? 'primary' : ''} aria-pressed={view === 'table'} onClick={() => chooseView('table')}>Table</button>
        </span>
      </div>
      {saveError && <p className="error">{saveError}</p>}
      {data.length === 0 && <p className="empty">No connections yet.</p>}
      {data.length > 0 && visible.length === 0 && <p className="empty">Nothing matches.</p>}
      {view === 'board' && <ConnectionsBoard people={visible} onError={setSaveError} onReload={() => void reload()} />}
      {view === 'table' && visible.length > 0 && (
        <div className="table-wrap">
          <table className="connections">
            <thead>
              <tr>
                <th>#</th><th>Person</th><th>Company / role</th><th>Country</th><th>Status</th>
                <th>Messaged</th><th>Replied</th><th>Date</th><th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((c) => (
                <tr key={c.id}>
                  <td className="muted">{c.sn}</td>
                  <td className="wide card-title">
                    {c.linkedin_url ? <a href={c.linkedin_url} target="_blank" rel="noreferrer">{c.person}</a> : c.person}
                  </td>
                  <td className="wide">{c.company_role}</td>
                  <td>{c.country}</td>
                  <td>
                    <select
                      className={`conn-status ${c.connection_status}`}
                      value={c.connection_status}
                      onChange={(e) => void change(c, { connection_status: e.target.value as ConnectionStatus })}
                      aria-label={`Status of ${c.person}`}
                    >
                      {CONNECTION_STATUSES.map((s) => <option key={s} value={s}>{CONNECTION_STATUS_LABELS[s]}</option>)}
                    </select>
                  </td>
                  <td data-label="Messaged">
                    <input type="checkbox" checked={!!c.message_sent} aria-label={`Messaged ${c.person}`}
                      onChange={(e) => void change(c, { message_sent: e.target.checked ? 1 : 0 })} />
                  </td>
                  <td data-label="Replied">
                    <input type="checkbox" checked={!!c.response_received} aria-label={`${c.person} replied`}
                      onChange={(e) => void change(c, { response_received: e.target.checked ? 1 : 0 })} />
                  </td>
                  <td className="nowrap">{c.date}</td>
                  <td className="wide muted small">{c.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {adding && <NewConnectionForm onClose={() => setAdding(false)} />}
    </div>
  )
}
