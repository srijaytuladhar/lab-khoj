// Record CRUD for Claude Code. Prints JSON; exits 1 with {"error": ...} on failure.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { parseArgs } from 'node:util'
import { DATA, openDb } from './db-init.mjs'
import { CONNECTION_STATUSES, JOB_SPONSORSHIP, JOB_STATUSES, STATUSES, applicationFolder, jobFolder } from '../web/src/lib/shared.mjs'

const USAGE = `lk list [--status <status>]
lk show <id>
lk add --university <name> --professor <name> [--email] [--date YYYY-MM-DD] [--area] [--dept] [--url] [--notes]
lk update <id> [--status] [--date] [--email] [--notes] [--university] [--professor] [--area] [--dept] [--url]
lk delete <id>
lk messages <id>   (the conversation with that professor, oldest first; "me" is the applicant, "them" the professor)
lk connections [--status <connection status>]
lk add-connection --person <name> [--role] [--country AE] [--status not_sent] [--date YYYY-MM-DD] [--notes] [--url]
lk update-connection <id> [--person] [--role] [--country] [--status] [--date] [--notes] [--url]
lk import-connections <file.json>   (an array of connection rows; only into an empty table)
lk jobs [--status <job status>]
lk add-job --title <t> --company <c> [--location] [--country AU] [--url] [--source] [--posted YYYY-MM-DD] [--status saved] [--sponsorship stated|likely|weak|unknown] [--visa "evidence"] [--remote remote|hybrid|onsite] [--salary] [--level] [--notes]
lk update-job <id> [--title] [--company] [--location] [--country] [--url] [--source] [--posted] [--status] [--sponsorship] [--visa] [--remote] [--salary] [--level] [--notes] [--applied YYYY-MM-DD] [--score 0-100]
lk delete-job <id>   (the folder moves to data/jobs/_trash/)
lk job-messages <id>   (the emails logged on that job, oldest first)
lk import-jobs <file.json>   (an array of job rows; jobs whose url is already stored are skipped)
lk supervisors   (possible PhD supervisors, best match first, then universities with no match)
lk import-supervisors <file.json>   (an array of supervisor rows; a professor and university already stored are skipped)`

// CLI flag → column
const FIELDS = {
  university: 'university', professor: 'professor_name', email: 'professor_email', date: 'date',
  area: 'research_area', dept: 'department', url: 'lab_url', notes: 'notes', status: 'status',
}

function columns(flags) {
  const out = {}
  for (const [flag, value] of Object.entries(flags)) {
    if (!Object.hasOwn(FIELDS, flag)) throw new Error(`--${flag} does not apply to this command`)
    const text = value.trim()
    if ((flag === 'university' || flag === 'professor') && !text) throw new Error(`--${flag} cannot be empty`)
    if (flag === 'status' && !STATUSES.includes(text)) throw new Error(`--status must be one of: ${STATUSES.join(', ')}`)
    if (flag === 'date' && text && (!/^\d{4}-\d{2}-\d{2}$/.test(text) || new Date(`${text}T00:00:00Z`).toJSON()?.slice(0, 10) !== text))
      throw new Error('--date must be a real date in YYYY-MM-DD form')
    out[FIELDS[flag]] = text || null // an empty string clears the field
  }
  return out
}

const localToday = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const get = (db, id) => {
  const row = db.prepare('SELECT * FROM applications WHERE id = ?').get(id)
  if (!row) throw new Error(`No application with id ${id}`)
  return row
}
const history = (db, id) => db.prepare('SELECT * FROM status_history WHERE application_id = ? ORDER BY id').all(id)
const addHistory = (db, id, from, to) =>
  db.prepare('INSERT INTO status_history (application_id, from_status, to_status) VALUES (?, ?, ?)').run(id, from, to)
const nextPosition = (db, status) =>
  db.prepare('SELECT COALESCE(MAX(position), 0) + 1 AS p FROM applications WHERE status = ?').get(status).p
const documents = (folder) => {
  const dir = join(DATA, folder)
  return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.md')) : []
}

const commands = {
  list(db, _id, { status, ...rest }) {
    if (Object.keys(rest).length) throw new Error('list only accepts --status')
    if (status !== undefined) columns({ status })
    return db.prepare(`SELECT * FROM applications ${status ? 'WHERE status = ?' : ''} ORDER BY id`)
      .all(...(status ? [status] : []))
  },

  show(db, id) {
    const app = get(db, id)
    return { ...app, documents: documents(app.folder), history: history(db, id) }
  },

  add(db, _id, flags) {
    if (!flags.university || !flags.professor) throw new Error('add needs --university and --professor')
    if (flags.status) throw new Error('New applications start as draft; use `lk update` to change status')
    const values = columns(flags)
    const id = db.transaction(() => {
      values.position = nextPosition(db, 'draft')
      const keys = Object.keys(values)
      const id = Number(db.prepare(`INSERT INTO applications (${keys.join(', ')}, folder) VALUES (${keys.map(() => '?').join(', ')}, '')`)
        .run(...Object.values(values)).lastInsertRowid)
      db.prepare('UPDATE applications SET folder = ? WHERE id = ?')
        .run(applicationFolder(id, values.university, values.professor_name), id)
      addHistory(db, id, null, 'draft')
      return id
    })()

    const app = get(db, id)
    const dir = join(DATA, app.folder)
    mkdirSync(dir, { recursive: true })
    const copied = ['cv.md', 'proposal.md'].filter((name) => {
      const source = join(DATA, 'profile', name)
      if (!existsSync(source) || existsSync(join(dir, name))) return false
      copyFileSync(source, join(dir, name))
      return true
    })
    return { ...app, copied }
  },

  update(db, id, flags) {
    if (!Object.keys(flags).length) throw new Error('Nothing to update')
    const values = columns(flags)
    db.transaction(() => {
      const before = get(db, id)
      const moved = values.status && values.status !== before.status
      if (moved) values.position = nextPosition(db, values.status)
      const sets = Object.keys(values).map((k) => `${k} = ?`).join(', ')
      db.prepare(`UPDATE applications SET ${sets}, updated_at = datetime('now') WHERE id = ?`).run(...Object.values(values), id)
      if (moved) addHistory(db, id, before.status, values.status)
    })()
    return get(db, id)
  },

  delete(db, id) {
    const app = get(db, id)
    const trash = join(DATA, 'applications', '_trash')
    mkdirSync(trash, { recursive: true })
    let target = join(trash, basename(app.folder))
    if (existsSync(target)) target += `-${Date.now()}`
    const source = join(DATA, app.folder)
    if (existsSync(source)) renameSync(source, target)
    else mkdirSync(target)
    // Keep the record next to its documents so a deletion can be undone by hand.
    writeFileSync(join(target, 'record.json'), JSON.stringify({ ...app, history: history(db, id) }, null, 2))
    db.prepare('DELETE FROM applications WHERE id = ?').run(id)
    return { deleted: id, trash: `applications/_trash/${basename(target)}` }
  },

  connections(db, _id, { status, ...rest }) {
    if (Object.keys(rest).length) throw new Error('connections only accepts --status')
    if (status !== undefined && !CONNECTION_STATUSES.includes(status))
      throw new Error(`--status must be one of: ${CONNECTION_STATUSES.join(', ')}`)
    return db.prepare(`SELECT * FROM connections ${status ? 'WHERE connection_status = ?' : ''} ORDER BY sn, id`)
      .all(...(status ? [status] : []))
  },

  // Read-only: messages are logged by the user in the app.
  messages(db, id, flags) {
    if (Object.keys(flags).length) throw new Error('messages takes no flags')
    get(db, id)
    return db.prepare('SELECT id, direction, body, sent_at FROM messages WHERE application_id = ? ORDER BY sent_at, id').all(id)
  },

  'add-connection'(db, _id, flags) {
    const { person, role, country, status = 'not_sent', date, notes, url, ...rest } = flags
    if (Object.keys(rest).length) throw new Error('add-connection accepts --person --role --country --status --date --notes --url')
    if (!person?.trim()) throw new Error('add-connection needs --person')
    if (!CONNECTION_STATUSES.includes(status)) throw new Error(`--status must be one of: ${CONNECTION_STATUSES.join(', ')}`)
    if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(`${date}T00:00:00Z`).toJSON()?.slice(0, 10) !== date))
      throw new Error('--date must be a real date in YYYY-MM-DD form')
    const clean = (v) => v?.trim() || null
    const sn = db.prepare('SELECT COALESCE(MAX(sn), 0) + 1 AS n FROM connections').get().n
    const id = Number(db.prepare(`INSERT INTO connections (sn, person, company_role, date, connection_status, country, notes, linkedin_url)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(sn, person.trim(), clean(role), clean(date) ?? (status !== 'not_sent' ? localToday() : null), status, clean(country)?.toUpperCase() ?? null, clean(notes), clean(url)).lastInsertRowid)
    return db.prepare('SELECT * FROM connections WHERE id = ?').get(id)
  },

  'update-connection'(db, id, flags) {
    const COLUMNS = { person: 'person', role: 'company_role', country: 'country', status: 'connection_status', date: 'date', notes: 'notes', url: 'linkedin_url' }
    if (!Object.keys(flags).length) throw new Error('Nothing to update')
    const values = {}
    for (const [flag, value] of Object.entries(flags)) {
      if (!Object.hasOwn(COLUMNS, flag)) throw new Error(`--${flag} does not apply to update-connection`)
      const text = value.trim()
      if (flag === 'status' && !CONNECTION_STATUSES.includes(text)) throw new Error(`--status must be one of: ${CONNECTION_STATUSES.join(', ')}`)
      if (flag === 'person' && !text) throw new Error('--person cannot be empty')
      if (flag === 'date' && text && (!/^\d{4}-\d{2}-\d{2}$/.test(text) || new Date(`${text}T00:00:00Z`).toJSON()?.slice(0, 10) !== text))
        throw new Error('--date must be a real date in YYYY-MM-DD form')
      values[COLUMNS[flag]] = flag === 'country' ? text.toUpperCase() || null : text || null
    }
    const sets = Object.keys(values).map((k) => `${k} = ?`).join(', ')
    const result = db.prepare(`UPDATE connections SET ${sets}, updated_at = datetime('now') WHERE id = ?`).run(...Object.values(values), id)
    if (!result.changes) throw new Error(`No connection with id ${id}`)
    return db.prepare('SELECT * FROM connections WHERE id = ?').get(id)
  },

  'import-connections'(db, _id, flags, file) {
    if (Object.keys(flags).length || !file) throw new Error('import-connections takes one JSON file and no flags')
    const rows = JSON.parse(readFileSync(file, 'utf8'))
    if (!Array.isArray(rows)) throw new Error('The file must contain a JSON array')
    const insert = db.prepare(`INSERT INTO connections (sn, person, company_role, date, message_sent, connection_status,
      country, response_received, notes, linkedin_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    db.transaction(() => {
      if (db.prepare('SELECT COUNT(*) AS n FROM connections').get().n) throw new Error('connections is not empty; nothing imported')
      rows.forEach((r, i) => {
        if (!r.person) throw new Error(`Row ${i + 1} has no person`)
        const status = r.connection_status ?? 'not_sent'
        if (!CONNECTION_STATUSES.includes(status)) throw new Error(`Row ${i + 1}: bad connection_status "${status}"`)
        insert.run(r.sn ?? null, r.person, r.company_role ?? null, r.date ?? null, r.message_sent ? 1 : 0, status,
          r.country ?? null, r.response_received ? 1 : 0, r.notes ?? null, r.linkedin_url ?? null)
      })
    })()
    return { imported: rows.length }
  },
}

const JOB_COLUMNS = {
  title: 'title', company: 'company', location: 'location', country: 'country', url: 'url', source: 'source',
  posted: 'posted_date', status: 'status', sponsorship: 'sponsorship', visa: 'visa_note', remote: 'remote',
  salary: 'salary', level: 'level', notes: 'notes', applied: 'applied_date', score: 'match_score',
}
const REMOTE = ['remote', 'hybrid', 'onsite']
const isDate = (t) => /^\d{4}-\d{2}-\d{2}$/.test(t) && new Date(`${t}T00:00:00Z`).toJSON()?.slice(0, 10) === t

function jobColumns(flags) {
  const out = {}
  for (const [flag, value] of Object.entries(flags)) {
    if (!Object.hasOwn(JOB_COLUMNS, flag)) throw new Error(`--${flag} does not apply to jobs`)
    const text = value.trim()
    if ((flag === 'title' || flag === 'company') && !text) throw new Error(`--${flag} cannot be empty`)
    if (flag === 'status' && !JOB_STATUSES.includes(text)) throw new Error(`--status must be one of: ${JOB_STATUSES.join(', ')}`)
    if (flag === 'sponsorship' && !JOB_SPONSORSHIP.includes(text)) throw new Error(`--sponsorship must be one of: ${JOB_SPONSORSHIP.join(', ')}`)
    if (flag === 'remote' && text && !REMOTE.includes(text)) throw new Error(`--remote must be one of: ${REMOTE.join(', ')}`)
    if ((flag === 'posted' || flag === 'applied') && text && !isDate(text)) throw new Error(`--${flag} must be a real date in YYYY-MM-DD form`)
    if (flag === 'score' && text && !(/^\d+$/.test(text) && Number(text) <= 100)) throw new Error('--score must be a whole number from 0 to 100')
    out[JOB_COLUMNS[flag]] = flag === 'score' ? (text ? Number(text) : null) : flag === 'country' ? text.toUpperCase() || null : text || null
  }
  return out
}

/** Every job gets a folder under data/ for its description, match notes, CV and cover letter. */
function ensureJobFolder(db, id) {
  const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(id)
  if (!job || job.folder) return job
  const folder = jobFolder(id, job.company, job.title)
  mkdirSync(join(DATA, folder), { recursive: true })
  db.prepare('UPDATE jobs SET folder = ? WHERE id = ?').run(folder, id)
  return { ...job, folder }
}

const jobMessages = (db, id) =>
  db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'job_messages'").get()
    ? db.prepare('SELECT id, direction, body, sent_at FROM job_messages WHERE job_id = ? ORDER BY sent_at, id').all(id)
    : []

Object.assign(commands, {
  // Read-only, like `messages`: the user logs the emails in the app.
  'job-messages'(db, id, flags) {
    if (Object.keys(flags).length) throw new Error('job-messages takes no flags')
    if (!db.prepare('SELECT 1 FROM jobs WHERE id = ?').get(id)) throw new Error(`No job with id ${id}`)
    return jobMessages(db, id)
  },

  jobs(db, _id, { status, ...rest }) {
    if (Object.keys(rest).length) throw new Error('jobs only accepts --status')
    if (status !== undefined) jobColumns({ status })
    return db.prepare(`SELECT * FROM jobs ${status ? 'WHERE status = ?' : ''} ORDER BY id`).all(...(status ? [status] : []))
  },

  'add-job'(db, _id, flags) {
    const values = jobColumns(flags)
    if (!values.title || !values.company) throw new Error('add-job needs --title and --company')
    const names = Object.keys(values)
    try {
      const id = Number(db.prepare(`INSERT INTO jobs (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`)
        .run(...Object.values(values)).lastInsertRowid)
      return ensureJobFolder(db, id)
    } catch (e) {
      if (String(e.message).includes('UNIQUE')) throw new Error('A job with this --url is already stored')
      throw e
    }
  },

  'update-job'(db, id, flags) {
    if (!Object.keys(flags).length) throw new Error('Nothing to update')
    const values = jobColumns(flags)
    const sets = Object.keys(values).map((k) => `${k} = ?`).join(', ')
    const result = db.prepare(`UPDATE jobs SET ${sets}, updated_at = datetime('now') WHERE id = ?`).run(...Object.values(values), id)
    if (!result.changes) throw new Error(`No job with id ${id}`)
    return ensureJobFolder(db, id)
  },

  'delete-job'(db, id, flags) {
    if (Object.keys(flags).length) throw new Error('delete-job takes no flags')
    const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(id)
    if (!job) throw new Error(`No job with id ${id}`)
    const trash = join(DATA, 'jobs', '_trash')
    mkdirSync(trash, { recursive: true })
    let target = join(trash, job.folder ? basename(job.folder) : String(id))
    if (existsSync(target)) target += `-${Date.now()}`
    const source = job.folder ? join(DATA, job.folder) : ''
    if (source && existsSync(source)) renameSync(source, target)
    else mkdirSync(target)
    writeFileSync(join(target, 'record.json'), JSON.stringify({ ...job, messages: jobMessages(db, id) }, null, 2))
    db.prepare('DELETE FROM jobs WHERE id = ?').run(id)
    return { deleted: id, trash: `jobs/_trash/${basename(target)}` }
  },

  'import-jobs'(db, _id, flags, file) {
    if (Object.keys(flags).length || !file) throw new Error('import-jobs takes one JSON file and no flags')
    const rows = JSON.parse(readFileSync(file, 'utf8'))
    if (!Array.isArray(rows)) throw new Error('The file must contain a JSON array')
    const insert = db.prepare(`INSERT OR IGNORE INTO jobs (title, company, location, country, url, source, posted_date, status,
      sponsorship, visa_note, remote, salary, level, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    let added = 0
    db.transaction(() => {
      rows.forEach((r, i) => {
        if (!r.title || !r.company) throw new Error(`Row ${i + 1} needs title and company`)
        const status = r.status ?? 'saved'
        const sponsorship = r.sponsorship ?? 'unknown'
        if (!JOB_STATUSES.includes(status)) throw new Error(`Row ${i + 1}: bad status "${status}"`)
        if (!JOB_SPONSORSHIP.includes(sponsorship)) throw new Error(`Row ${i + 1}: bad sponsorship "${sponsorship}"`)
        if (r.remote && !REMOTE.includes(r.remote)) throw new Error(`Row ${i + 1}: bad remote "${r.remote}"`)
        const result = insert.run(r.title, r.company, r.location ?? null, r.country?.toUpperCase() ?? null, r.url ?? null, r.source ?? null,
          r.posted_date ?? null, status, sponsorship, r.visa_note ?? null, r.remote ?? null, r.salary ?? null, r.level ?? null, r.notes ?? null)
        if (result.changes) ensureJobFolder(db, Number(result.lastInsertRowid))
        added += result.changes
      })
    })()
    return { imported: added, skipped_duplicates: rows.length - added }
  },
})

Object.assign(commands, {
  supervisors(db, _id, flags) {
    if (Object.keys(flags).length) throw new Error('supervisors takes no flags')
    return db.prepare('SELECT * FROM supervisors ORDER BY professor_name IS NULL, rank, id').all()
  },

  'import-supervisors'(db, _id, flags, file) {
    if (Object.keys(flags).length || !file) throw new Error('import-supervisors takes one JSON file and no flags')
    const rows = JSON.parse(readFileSync(file, 'utf8'))
    if (!Array.isArray(rows)) throw new Error('The file must contain a JSON array')
    const exists = db.prepare('SELECT 1 FROM supervisors WHERE professor_name IS ? AND university = ?')
    const insert = db.prepare(`INSERT INTO supervisors (rank, professor_name, university, country, topic, url, note)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
    let added = 0
    db.transaction(() => {
      rows.forEach((r, i) => {
        if (!r.university || !r.country) throw new Error(`Row ${i + 1} needs university and country`)
        if (exists.get(r.professor_name ?? null, r.university)) return
        insert.run(r.rank ?? null, r.professor_name ?? null, r.university, r.country.toUpperCase(), r.topic ?? null, r.url ?? null, r.note ?? null)
        added++
      })
    })()
    return { imported: added, skipped_duplicates: rows.length - added }
  },
})

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: Object.fromEntries([...Object.keys(FIELDS), ...Object.keys(JOB_COLUMNS), 'person', 'role', 'country'].map((flag) => [flag, { type: 'string' }])),
  })
  const [name, rawId, ...extra] = positionals
  if (!Object.hasOwn(commands, name ?? '')) throw new Error(`Usage:\n${USAGE}`)
  const needsId = ['show', 'update', 'delete', 'update-connection', 'update-job', 'delete-job', 'messages', 'job-messages'].includes(name)
  if (extra.length || (!needsId && name !== 'import-connections' && name !== 'import-jobs' && name !== 'import-supervisors' && rawId !== undefined)) throw new Error(`Unexpected argument. Usage:\n${USAGE}`)
  const id = Number(rawId)
  if (needsId && !Number.isInteger(id)) throw new Error(`${name} needs a numeric id`)
  if ((name === 'show' || name === 'delete') && Object.keys(values).length) throw new Error(`${name} takes no flags`)
  const db = openDb()
  try {
    console.log(JSON.stringify(commands[name](db, id, values, rawId), null, 2))
  } finally {
    db.close()
  }
} catch (error) {
  console.log(JSON.stringify({ error: error.message }, null, 2))
  process.exitCode = 1
}
