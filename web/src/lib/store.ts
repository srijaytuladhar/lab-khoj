// The only module that talks to the dev-server bridge. The .db file on disk is the
// source of truth: every read loads it fresh, every write is load → change → save.
import initSqlJs, { type Database, type SqlValue } from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url'
import { applicationFolder } from './shared.mjs'
import type { Application, Connection, ConnectionStatus, Job, JobStatus, LoggedMessage, Message, NewApplication, NewConnection, Status, StatusChange, Supervisor, TextFile, Todo } from './types'

export class MissingDbError extends Error {}
/** The file changed on disk since it was read. */
export class ConflictError extends Error {}

const DB_URL = '/__lk/db'
const fileUrl = (path: string) => `/__lk/file?path=${encodeURIComponent(path)}`

let engine: ReturnType<typeof initSqlJs> | undefined
const sqlite = () => (engine ??= initSqlJs({ locateFile: () => wasmUrl }))
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms))

async function failure(response: Response) {
  return new Error(`Bridge error ${response.status}: ${await response.text()}`)
}

// ---------- change notifications ----------

type Listener = (path: string) => void
const listeners = new Set<Listener>()
const emit = (path: string) => listeners.forEach((listener) => listener(path))

/** Called with a path relative to data/ whenever something in it changes. */
export function subscribe(listener: Listener) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

import.meta.hot?.on('lk:changed', ({ path }: { path: string }) => emit(path))

// ---------- database ----------

async function openDb(): Promise<{ db: Database; version: string }> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const response = await fetch(DB_URL)
    if (response.status === 503) {
      await sleep(100)
      continue
    }
    if (response.status === 404) throw new MissingDbError('No database')
    // Without the bridge (a static build), the dev-server URL does not exist.
    const version = response.headers.get('ETag')
    if (!response.ok || !version) throw await failure(response)
    const SQL = await sqlite()
    return { db: new SQL.Database(new Uint8Array(await response.arrayBuffer())), version }
  }
  throw new Error('The database stayed busy. Run `npm run lk -- list` once, then reload.')
}

function rows<T>(db: Database, sql: string, params: SqlValue[] = []): T[] {
  const statement = db.prepare(sql)
  try {
    statement.bind(params)
    const result: T[] = []
    while (statement.step()) result.push(statement.getAsObject() as T)
    return result
  } finally {
    statement.free()
  }
}

async function read<T>(query: (db: Database) => T): Promise<T> {
  const { db } = await openDb()
  try {
    return query(db)
  } finally {
    db.close()
  }
}

async function mutate<T>(change: (db: Database) => T): Promise<T> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { db, version } = await openDb()
    let result: T
    let bytes: Uint8Array
    try {
      db.run('PRAGMA foreign_keys = ON; BEGIN')
      result = change(db)
      db.run('COMMIT')
      bytes = db.export()
    } finally {
      db.close()
    }
    const response = await fetch(DB_URL, { method: 'PUT', headers: { 'If-Match': version }, body: bytes as BodyInit })
    if (response.ok) {
      emit('labkhoj.db')
      return result
    }
    // Someone else (usually `lk`) wrote first: reapply the change on top of theirs.
    if (response.status !== 412 && response.status !== 503) throw await failure(response)
    await sleep(100)
  }
  throw new ConflictError('The database keeps changing. Try again in a moment.')
}

export const listApplications = () =>
  read((db) => rows<Application>(db, 'SELECT * FROM applications ORDER BY position DESC, id DESC'))

export const getApplication = (id: number) =>
  read((db) => {
    const application = rows<Application>(db, 'SELECT * FROM applications WHERE id = ?', [id])[0] ?? null
    const history = rows<StatusChange>(db, 'SELECT * FROM status_history WHERE application_id = ? ORDER BY id', [id])
    // A database from before conversations existed has no messages table yet.
    const hasMessages = rows(db, "SELECT 1 FROM sqlite_master WHERE name = 'messages'").length > 0
    const messages = hasMessages
      ? rows<Message>(db, 'SELECT * FROM messages WHERE application_id = ? ORDER BY sent_at, id', [id])
      : []
    return { application, history, messages }
  })

const MESSAGES_TABLE = `CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('me','them')),
  body TEXT NOT NULL,
  sent_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`

/** `sentAt` is a UTC timestamp like "2026-12-21 09:30:00". */
export function addMessage(applicationId: number, direction: Message['direction'], body: string, sentAt: string) {
  return mutate((db) => {
    db.run(MESSAGES_TABLE)
    db.run('INSERT INTO messages (application_id, direction, body, sent_at) VALUES (?, ?, ?, ?)', [
      applicationId,
      direction,
      body.trim(),
      sentAt,
    ])
  })
}

export function deleteMessage(id: number) {
  return mutate((db) => {
    db.run('DELETE FROM messages WHERE id = ?', [id])
  })
}

const nextPosition = (db: Database, status: Status) =>
  rows<{ p: number }>(db, 'SELECT COALESCE(MAX(position), 0) + 1 AS p FROM applications WHERE status = ?', [status])[0]!.p

const addHistory = (db: Database, id: number, from: Status | null, to: Status) =>
  db.run('INSERT INTO status_history (application_id, from_status, to_status) VALUES (?, ?, ?)', [id, from, to])

/** Moves an application to another column. Remarks for putting it on hold go to the top of the notes, dated. */
export function setStatus(id: number, status: Status, remarks = '') {
  return mutate((db) => {
    const before = rows<Application>(db, 'SELECT * FROM applications WHERE id = ?', [id])[0]
    if (!before) throw new Error('This application no longer exists.')
    if (before.status === status) return
    if (status === 'on_hold' && remarks.trim()) {
      db.run(
        `UPDATE applications SET notes = 'On hold ' || date('now', 'localtime') || ': ' || ? || COALESCE(char(10) || NULLIF(notes, ''), '') WHERE id = ?`,
        [remarks.trim().replace(/\s*\n\s*/g, ' '), id],
      )
    }
    db.run("UPDATE applications SET status = ?, position = ?, updated_at = datetime('now') WHERE id = ?", [
      status,
      nextPosition(db, status),
      id,
    ])
    addHistory(db, id, before.status, status)
  })
}

export function setNotes(id: number, notes: string) {
  return mutate((db) => {
    db.run("UPDATE applications SET notes = ?, updated_at = datetime('now') WHERE id = ?", [notes || null, id])
  })
}

export async function createApplication(input: NewApplication) {
  const clean = (value?: string) => value?.trim() || null
  const created = await mutate((db) => {
    db.run(
      `INSERT INTO applications (university, professor_name, professor_email, date, department, research_area,
         lab_url, notes, position, folder) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '')`,
      [
        input.university.trim(),
        input.professor_name.trim(),
        clean(input.professor_email),
        clean(input.date),
        clean(input.department),
        clean(input.research_area),
        clean(input.lab_url),
        clean(input.notes),
        nextPosition(db, 'draft'),
      ],
    )
    const id = rows<{ id: number }>(db, 'SELECT last_insert_rowid() AS id')[0]!.id
    const folder = applicationFolder(id, input.university.trim(), input.professor_name.trim())
    db.run('UPDATE applications SET folder = ? WHERE id = ?', [folder, id])
    addHistory(db, id, null, 'draft')
    return { id, folder }
  })
  // Same starting points `lk add` creates.
  for (const name of ['cv.md', 'proposal.md']) {
    const master = await readFile(`profile/${name}`)
    if (master) await writeFile(`${created.folder}/${name}`, master.text)
  }
  return created.id
}

// ---------- connections ----------

export const listConnections = () =>
  read((db) => rows<Connection>(db, 'SELECT * FROM connections ORDER BY sn, id'))

export function updateConnection(
  id: number,
  change: Partial<Pick<Connection, 'connection_status' | 'message_sent' | 'response_received'>>,
) {
  const columns = Object.keys(change) as (keyof typeof change)[]
  if (!columns.length) return Promise.resolve()
  return mutate((db) => {
    db.run(
      `UPDATE connections SET ${columns.map((c) => `${c} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`,
      [...columns.map((c) => change[c] as SqlValue), id],
    )
  })
}

const localToday = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function createConnection(input: NewConnection) {
  const clean = (value?: string) => value?.trim() || null
  return mutate((db) => {
    db.run(
      `INSERT INTO connections (sn, person, company_role, date, message_sent, connection_status, country,
         response_received, notes, linkedin_url)
       VALUES ((SELECT COALESCE(MAX(sn), 0) + 1 FROM connections), ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.person.trim(),
        clean(input.company_role),
        // A request created as already sent is dated today unless a date is given.
        clean(input.date) ?? ((input.connection_status ?? 'not_sent') !== 'not_sent' ? localToday() : null),
        input.message_sent ? 1 : 0,
        input.connection_status ?? 'not_sent',
        clean(input.country)?.toUpperCase() ?? null,
        input.response_received ? 1 : 0,
        clean(input.notes),
        clean(input.linkedin_url),
      ],
    )
  })
}

export const setConnectionStatus = (id: number, status: ConnectionStatus) =>
  updateConnection(id, { connection_status: status })

// ---------- supervisors ----------

export const listSupervisors = () =>
  read((db) => rows<Supervisor>(db, 'SELECT * FROM supervisors ORDER BY professor_name IS NULL, rank, id'))

// ---------- dashboard ----------

/** Statuses meaning an email reached the professor, as on the board's analytics. */
const MAILED_SQL = "('sent','response_received','accepted','rejected')"

export interface DashboardData {
  /** Local calendar days (YYYY-MM-DD), one entry per item. */
  emails: string[]
  requests: string[]
  applied: string[]
  /** Items that count but have no date, so they cannot be put on a day. */
  undated: { emails: number; requests: number; applied: number }
  pending: Pending
}

/** What is still waiting to be sent: PhD drafts, connections not sent, saved jobs. Discarded items do not count. */
export interface Pending {
  drafts: number
  notSent: number
  saved: number
  todos: number
}

const pendingIn = (db: Database): Pending => {
  const n = (sql: string) => rows<{ n: number }>(db, sql)[0]!.n
  return {
    drafts: n("SELECT COUNT(*) AS n FROM applications WHERE status = 'draft'"),
    notSent: n("SELECT COUNT(*) AS n FROM connections WHERE connection_status = 'not_sent'"),
    saved: n("SELECT COUNT(*) AS n FROM jobs WHERE status = 'saved'"),
    todos: hasTodos(db) ? n('SELECT COUNT(*) AS n FROM todos WHERE done = 0') : 0,
  }
}

export const pendingCounts = () => read(pendingIn)

const localDay = (utc: string) => {
  const d = new Date(utc.replace(' ', 'T') + 'Z')
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** The days things were sent. An email's day is the date typed on the application, else when it first reached a mailed status. */
export const dashboardData = () =>
  read((db): DashboardData => {
    const apps = rows<{ date: string | null; first: string | null }>(
      db,
      `SELECT a.date AS date,
         (SELECT MIN(h.changed_at) FROM status_history h WHERE h.application_id = a.id AND h.to_status IN ${MAILED_SQL}) AS first
       FROM applications a
       WHERE a.status IN ${MAILED_SQL}
          -- A sent email still counts while its application is on hold.
          OR (a.status = 'on_hold' AND EXISTS (SELECT 1 FROM status_history h WHERE h.application_id = a.id AND h.to_status IN ${MAILED_SQL}))`,
    )
    const emails = apps.flatMap((a) => (a.date ? [a.date] : a.first ? [localDay(a.first)] : []))
    const requestRows = rows<{ date: string | null }>(db, "SELECT date FROM connections WHERE connection_status != 'not_sent'")
    const requests = requestRows.flatMap((r) => (r.date ? [r.date] : []))
    const appliedRows = rows<{ applied_date: string }>(db, 'SELECT applied_date FROM jobs WHERE applied_date IS NOT NULL')
    const applied = appliedRows.map((r) => r.applied_date)
    return {
      emails,
      requests,
      applied,
      pending: pendingIn(db),
      undated: {
        emails: apps.length - emails.length,
        requests: requestRows.length - requests.length,
        applied: rows<{ n: number }>(
          db,
          "SELECT COUNT(*) AS n FROM jobs WHERE applied_date IS NULL AND status IN ('applied','response_received','interview','offer','rejected')",
        )[0]!.n,
      },
    }
  })

// ---------- jobs ----------

export const listJobs = () => read((db) => rows<Job>(db, 'SELECT * FROM jobs ORDER BY match_score IS NULL, match_score DESC, id DESC'))

export const getJob = (id: number) => read((db) => rows<Job>(db, 'SELECT * FROM jobs WHERE id = ?', [id])[0] ?? null)

// ---------- emails on a job ----------

const JOB_MESSAGES_TABLE = `CREATE TABLE IF NOT EXISTS job_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('me','them')),
  body TEXT NOT NULL,
  sent_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
)`

export const listJobMessages = (jobId: number) =>
  read((db) =>
    // No table until the first email is saved.
    rows(db, "SELECT 1 FROM sqlite_master WHERE name = 'job_messages'").length
      ? rows<LoggedMessage>(db, 'SELECT * FROM job_messages WHERE job_id = ? ORDER BY sent_at, id', [jobId])
      : [],
  )

/** `sentAt` is UTC, as for addMessage. */
export function addJobMessage(jobId: number, direction: LoggedMessage['direction'], body: string, sentAt: string) {
  return mutate((db) => {
    db.run(JOB_MESSAGES_TABLE)
    db.run('INSERT INTO job_messages (job_id, direction, body, sent_at) VALUES (?, ?, ?, ?)', [jobId, direction, body.trim(), sentAt])
  })
}

export function deleteJobMessage(id: number) {
  return mutate((db) => {
    db.run('DELETE FROM job_messages WHERE id = ?', [id])
  })
}

/** Moves a job to another column. Applying stamps today's date once. Remarks go to the top of the notes, dated. */
export function setJobStatus(id: number, status: JobStatus, remarks = '') {
  return mutate((db) => {
    if (remarks.trim()) {
      db.run(
        `UPDATE jobs SET notes = ? || date('now') || ': ' || ? || COALESCE(char(10) || NULLIF(notes, ''), '') WHERE id = ?`,
        // One line, so the job page can tell the reason from the older notes.
        [status === 'discarded' ? 'Discarded ' : status === 'on_hold' ? 'On hold ' : '', remarks.trim().replace(/\s*\n\s*/g, ' '), id],
      )
    }
    db.run(
      `UPDATE jobs SET status = ?, updated_at = datetime('now'),
         applied_date = CASE WHEN ? = 'applied' AND applied_date IS NULL THEN date('now') ELSE applied_date END
       WHERE id = ?`,
      [status, status, id],
    )
  })
}

/** The saved jobs that have every document, so there is nothing left for /tailor-job to write. */
export async function tailoredJobs(jobs: { id: number; folder: string | null }[]) {
  const files = ['description.md', 'match.md', 'cv.md', 'cover-letter.md']
  const ids = await Promise.all(
    jobs.map(async ({ id, folder }) => {
      if (!folder) return null
      const docs = await Promise.all(files.map((file) => readFile(`${folder}/${file}`)))
      return docs.every(Boolean) ? id : null
    }),
  )
  return new Set(ids.filter((id) => id !== null))
}

/** `add` copies the master CV and proposal in, so the email is what shows that /tailor has run. */
export async function applicationTailored(folder: string) {
  return Boolean(await readFile(`${folder}/email.md`))
}

// ---------- to-do ----------

const TODOS_TABLE = `CREATE TABLE IF NOT EXISTS todos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  due_date TEXT,
  done INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
)`

// No table until the first item is saved, also after importing an older export.
const hasTodos = (db: Database) => rows(db, "SELECT 1 FROM sqlite_master WHERE name = 'todos'").length > 0

/** Open items first, the soonest due at the top and undated ones after them. Done items newest first. */
export const listTodos = () =>
  read((db) =>
    hasTodos(db)
      ? rows<Todo>(
          db,
          `SELECT * FROM todos ORDER BY done, CASE WHEN done THEN updated_at END DESC, due_date IS NULL, due_date, id`,
        )
      : [],
  )

export function addTodo(title: string, dueDate: string) {
  return mutate((db) => {
    db.run(TODOS_TABLE)
    db.run('INSERT INTO todos (title, due_date) VALUES (?, ?)', [title.trim(), dueDate || null])
  })
}

export function updateTodo(id: number, change: Partial<Pick<Todo, 'title' | 'due_date' | 'done'>>) {
  const columns = Object.keys(change) as (keyof typeof change)[]
  if (!columns.length) return Promise.resolve()
  return mutate((db) => {
    db.run(`UPDATE todos SET ${columns.map((c) => `${c} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`, [
      ...columns.map((c) => change[c] as SqlValue),
      id,
    ])
  })
}

export function deleteTodo(id: number) {
  return mutate((db) => {
    db.run('DELETE FROM todos WHERE id = ?', [id])
  })
}

// ---------- backup ----------

/** The whole of data/ as a zip. */
export async function exportData() {
  const response = await fetch('/__lk/export')
  if (response.status !== 200) throw new Error(`Export failed (${response.status}). Reload the page and try again.`)
  const { zip } = (await response.json()) as { zip: string }
  return new Blob([Uint8Array.from(atob(zip), (c) => c.charCodeAt(0))], { type: 'application/zip' })
}

/** Replaces the data with the contents of an exported zip. Returns the number of files. */
export async function importData(zip: Blob) {
  const response = await fetch('/__lk/import', { method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: zip })
  if (!response.ok) throw new Error(await response.text())
  return Number(await response.text())
}

// ---------- documents ----------

export async function readFile(path: string): Promise<TextFile | null> {
  const response = await fetch(fileUrl(path))
  if (response.status === 404) return null
  if (!response.ok) throw await failure(response)
  return { text: await response.text(), version: response.headers.get('ETag') ?? '' }
}

/** With `version`, refuses to overwrite a file that changed since it was read. */
export async function writeFile(path: string, text: string, version?: string) {
  const response = await fetch(fileUrl(path), {
    method: 'PUT',
    headers: version ? { 'If-Match': version } : {},
    body: text,
  })
  if (response.status === 412) throw new ConflictError('This file changed on disk since you opened it.')
  if (!response.ok) throw await failure(response)
  emit(path)
}

/** The CV or proposal at `path`, typeset with LaTeX by the dev server. */
export async function latexPdf(path: string, meta: Record<string, string | undefined>) {
  const query = new URLSearchParams({ path })
  for (const [key, value] of Object.entries(meta)) if (value) query.set(key, value)
  const response = await fetch(`/__lk/latex?${query}`)
  if (!response.ok) throw new Error(`PDF failed: ${await response.text()}`)
  return response.blob()
}

/** The CV or proposal at `path` as a Word document. */
export async function wordDocx(path: string, meta: Record<string, string | undefined>) {
  const query = new URLSearchParams({ path, format: 'docx' })
  for (const [key, value] of Object.entries(meta)) if (value) query.set(key, value)
  const response = await fetch(`/__lk/latex?${query}`)
  if (!response.ok) throw new Error(`Word file failed: ${await response.text()}`)
  const { docx } = (await response.json()) as { docx: string }
  const bytes = Uint8Array.from(atob(docx), (c) => c.charCodeAt(0))
  return new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
}
