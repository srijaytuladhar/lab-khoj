import { useState, type FormEvent } from 'react'
import LoadState from '../components/LoadState'
import { addTodo, deleteTodo, listTodos, updateTodo } from '../lib/store'
import type { Todo } from '../lib/types'
import { useLive } from '../lib/useLive'

const localToday = () => {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export default function Todos() {
  const { data, error, reload } = useLive(listTodos, (path) => path === 'labkhoj.db', 'todos')
  const [title, setTitle] = useState('')
  const [due, setDue] = useState('')
  const [saveError, setSaveError] = useState('')

  if (!data) return <LoadState error={error} />

  async function save(change: () => Promise<unknown>) {
    setSaveError('')
    try {
      await change()
      return true
    } catch (e) {
      setSaveError((e as Error).message)
      void reload()
      return false
    }
  }

  async function add(event: FormEvent) {
    event.preventDefault()
    if (!title.trim()) return
    if (await save(() => addTodo(title, due))) {
      setTitle('')
      setDue('')
    }
  }

  const today = localToday()
  const open = data.filter((t) => !t.done)
  const done = data.filter((t) => t.done)

  const item = (t: Todo) => (
    <li key={t.id} className={`todo-item${t.done ? ' done' : t.due_date && t.due_date < today ? ' overdue' : ''}`}>
      <input type="checkbox" checked={!!t.done} aria-label={`Done: ${t.title}`}
        onChange={(e) => void save(() => updateTodo(t.id, { done: e.target.checked ? 1 : 0 }))} />
      {/* Keyed by the stored title, so a change made elsewhere replaces what is shown. */}
      <input key={t.title} type="text" defaultValue={t.title} aria-label="Task"
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
        onBlur={(e) => {
          const next = e.target.value.trim()
          if (!next) e.target.value = t.title
          else if (next !== t.title) void save(() => updateTodo(t.id, { title: next }))
        }} />
      <input type="date" value={t.due_date ?? ''} aria-label={`Due date of ${t.title}`}
        onChange={(e) => void save(() => updateTodo(t.id, { due_date: e.target.value || null }))} />
      <button aria-label={`Delete ${t.title}`}
        onClick={() => { if (window.confirm(`Delete "${t.title}"?`)) void save(() => deleteTodo(t.id)) }}>
        Delete
      </button>
    </li>
  )

  return (
    <div className="page todo-page">
      <h1>To-Do</h1>
      <form className="row todo-add" onSubmit={(e) => void add(e)}>
        <input type="text" placeholder="What needs doing?" aria-label="New task" value={title} onChange={(e) => setTitle(e.target.value)} />
        <input type="date" aria-label="Due date (optional)" value={due} onChange={(e) => setDue(e.target.value)} />
        <button className="primary" disabled={!title.trim()}>Add</button>
      </form>
      {saveError && <p className="error">{saveError}</p>}
      {open.length === 0 && <p className="empty">{done.length ? 'All done.' : 'Nothing to do yet.'}</p>}
      <ul className="todo-list">{open.map(item)}</ul>
      {done.length > 0 && (
        <details>
          <summary>Done ({done.length})</summary>
          <ul className="todo-list">{done.map(item)}</ul>
        </details>
      )}
    </div>
  )
}
