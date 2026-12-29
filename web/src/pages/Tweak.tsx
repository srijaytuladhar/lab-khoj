import { useEffect, useState } from 'react'
import CopyButton from '../components/CopyButton'
import CountryField from '../components/CountryField'
import { profileIsSet, readProfile, supervisorPrompt, type SupervisorSearch } from '../lib/prompts'
import { readFile } from '../lib/store'
import { useLive } from '../lib/useLive'

const KEY = 'lk:supervisor-search'
/** `topic: null` follows the profile until the user types their own. */
type Form = Omit<SupervisorSearch, 'topic'> & { topic: string | null }
const DEFAULT: Form = { professors: '', universities: '', countries: ['Australia', 'United States'], topic: null }

function saved(): Form {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (
      s && typeof s.professors === 'string' && typeof s.universities === 'string' &&
      Array.isArray(s.countries) && s.countries.every((c: unknown) => typeof c === 'string') &&
      (s.topic === null || typeof s.topic === 'string')
    ) return s as Form
  } catch {
    // fall through to the defaults
  }
  return DEFAULT
}

export default function Tweak() {
  const { data: profile } = useLive(() => readFile('profile/profile.md'), (path) => path === 'profile/profile.md', 'tweak-profile')
  const [form, setForm] = useState<Form>(saved)
  const set = (patch: Partial<Form>) => setForm((current) => ({ ...current, ...patch }))

  useEffect(() => localStorage.setItem(KEY, JSON.stringify(form)), [form])

  const profileTopic = profileIsSet(profile?.text) ? readProfile(profile!.text).topic : ''
  const topic = form.topic ?? profileTopic
  const ready = Boolean(topic.trim() || form.professors.trim())
  const prompt = supervisorPrompt({ ...form, topic })

  return (
    <div className="page prompt-page tweak-page">
      <h1>Tweak</h1>
      <p className="muted">Fill in the form, then copy the prompt into Claude to find professors with similar research.</p>

      <form className="prompt-form" onSubmit={(e) => e.preventDefault()}>
        <label>
          Professor list (one per line)
          <textarea rows={4} value={form.professors} placeholder="Name, University" onChange={(e) => set({ professors: e.target.value })} />
        </label>
        <label>
          Universities (one per line)
          <textarea rows={3} value={form.universities} placeholder="Leave empty to search any university" onChange={(e) => set({ universities: e.target.value })} />
        </label>
        <CountryField selected={form.countries} onChange={(countries) => set({ countries })} />
        <label>
          Research topic
          <textarea rows={3} value={topic} onChange={(e) => set({ topic: e.target.value })} />
        </label>
        {form.topic !== null && profileTopic && form.topic !== profileTopic && (
          <div className="row"><button type="button" onClick={() => set({ topic: null })}>Reset topic to profile</button></div>
        )}
      </form>

      <h2>Your prompt</h2>
      {ready ? (
        <>
          <div className="row"><CopyButton text={prompt} label="Copy prompt" /></div>
          <textarea className="prompt-output" readOnly value={prompt} rows={18} aria-label="Generated prompt" />
        </>
      ) : (
        <p className="warning">Enter a research topic or at least one professor to build the prompt.</p>
      )}
    </div>
  )
}
