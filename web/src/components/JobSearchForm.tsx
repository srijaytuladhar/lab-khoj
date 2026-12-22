import { useState } from 'react'
import { COUNTRIES, FRESHNESS, JOB_ROLES, type JobSearch } from '../lib/prompts'

type Option = { value: string; label: string }

function MultiSelect({ label, options, selected, onChange }: { label: string; options: Option[]; selected: string[]; onChange: (values: string[]) => void }) {
  const toggle = (value: string) => onChange(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value])
  return (
    <div className="field" role="group" aria-label={label}>
      <span className="field-label">{label} ({selected.length} selected)</span>
      <div className="choices">
        {options.map((o) => (
          <button key={o.value} type="button" className="choice" aria-pressed={selected.includes(o.value)} onClick={() => toggle(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export default function JobSearchForm({ value, onChange }: { value: JobSearch; onChange: (search: JobSearch) => void }) {
  const [newRole, setNewRole] = useState('')
  const set = (patch: Partial<JobSearch>) => onChange({ ...value, ...patch })
  // Roles the user typed stay in the list only while selected.
  const roles = [...JOB_ROLES, ...value.roles.filter((r) => !(JOB_ROLES as readonly string[]).includes(r))]

  const addRole = () => {
    const typed = newRole.trim()
    const role = roles.find((r) => r.toLowerCase() === typed.toLowerCase()) ?? typed
    if (role && !value.roles.includes(role)) set({ roles: [...value.roles, role] })
    setNewRole('')
  }

  return (
    <>
      <MultiSelect label="Roles" options={roles.map((r) => ({ value: r, label: r }))} selected={value.roles} onChange={(selected) => set({ roles: selected })} />
      <div className="row">
        <input
          aria-label="Other role"
          value={newRole}
          placeholder="Add another role"
          onChange={(e) => setNewRole(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              addRole()
            }
          }}
        />
        <button type="button" onClick={addRole} disabled={!newRole.trim()}>Add</button>
      </div>
      <MultiSelect label="Countries" options={COUNTRIES.map((c) => ({ value: c.code, label: c.name }))} selected={value.countries} onChange={(countries) => set({ countries })} />
      <label className="switch">
        <input type="checkbox" role="switch" checked={value.visa} onChange={(e) => set({ visa: e.target.checked })} />
        Only jobs with visa sponsorship
      </label>
      <label>
        Posted within
        <select value={value.days} onChange={(e) => set({ days: Number(e.target.value) })}>
          {FRESHNESS.map((f) => <option key={f.days} value={f.days}>{f.label}</option>)}
        </select>
      </label>
      <label>
        Additional notes
        <textarea rows={3} value={value.notes} placeholder="Anything else: seniority, salary, tech stack, remote, companies to skip" onChange={(e) => set({ notes: e.target.value })} />
      </label>
    </>
  )
}
