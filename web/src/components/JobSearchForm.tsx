import { useState } from 'react'
import MultiSelect from './MultiSelect'
import RangeSlider from './RangeSlider'
import { COUNTRIES, FRESHNESS, JOB_ROLES, MAX_EXPERIENCE, experienceLabel, type JobSearch } from '../lib/prompts'

export default function JobSearchForm({ value, onChange }: { value: JobSearch; onChange: (search: JobSearch) => void }) {
  const [newRole, setNewRole] = useState('')
  const [newSkill, setNewSkill] = useState('')
  const set = (patch: Partial<JobSearch>) => onChange({ ...value, ...patch })
  // Roles the user typed stay in the list only while selected.
  const roles = [...JOB_ROLES, ...value.roles.filter((r) => !(JOB_ROLES as readonly string[]).includes(r))]

  const addRole = () => {
    const typed = newRole.trim()
    const role = roles.find((r) => r.toLowerCase() === typed.toLowerCase()) ?? typed
    if (role && !value.roles.includes(role)) set({ roles: [...value.roles, role] })
    setNewRole('')
  }

  // "Java, Spring Boot" adds both at once.
  const addSkills = () => {
    const stack = [...value.stack]
    for (const skill of newSkill.split(',').map((s) => s.trim()).filter(Boolean)) {
      if (!stack.some((s) => s.toLowerCase() === skill.toLowerCase())) stack.push(skill)
    }
    set({ stack })
    setNewSkill('')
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
      <div className="field">
        <span className="field-label">Primary stack</span>
        {value.stack.length > 0 && (
          <ul className="chips">
            {value.stack.map((skill) => (
              <li key={skill} className="chip">
                {skill}
                <button type="button" aria-label={`Remove ${skill}`} onClick={() => set({ stack: value.stack.filter((s) => s !== skill) })}>×</button>
              </li>
            ))}
          </ul>
        )}
        <div className="row">
          <input
            aria-label="Add to primary stack"
            value={newSkill}
            placeholder="e.g. Java, Spring Boot, Python"
            onChange={(e) => setNewSkill(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                addSkills()
              }
            }}
          />
          <button type="button" onClick={addSkills} disabled={!newSkill.trim()}>Add</button>
        </div>
      </div>
      <MultiSelect label="Countries" options={COUNTRIES.map((c) => ({ value: c.code, label: c.name }))} selected={value.countries} onChange={(countries) => set({ countries })} />
      <div className="field">
        <span>Years of experience: <strong>{experienceLabel(value.experience)}</strong></span>
        <RangeSlider label="Years of experience" max={MAX_EXPERIENCE} value={value.experience} onChange={(experience) => set({ experience })} />
      </div>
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
        <textarea rows={3} value={value.notes} placeholder="Anything else: seniority, salary, remote, companies to skip" onChange={(e) => set({ notes: e.target.value })} />
      </label>
    </>
  )
}
