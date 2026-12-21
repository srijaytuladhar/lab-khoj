// Record CRUD for Claude Code. Prints JSON; exits 1 with {"error": ...} on failure.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { parseArgs } from 'node:util'
import { DATA, openDb } from './db-init.mjs'
import { CONNECTION_STATUSES, STATUSES, applicationFolder } from '../web/src/lib/shared.mjs'

const USAGE = `lk list [--status <status>]
lk show <id>
lk add --university <name> --professor <name> [--email] [--date YYYY-MM-DD] [--area] [--dept] [--url] [--notes]
lk update <id> [--status] [--date] [--email] [--notes] [--university] [--professor] [--area] [--dept] [--url]
lk delete <id>
lk messages <id>   (the conversation with that professor, oldest first; "me" is the applicant, "them" the professor)
lk connections [--status <connection status>]
lk add-connection --person <name> [--role] [--country AE] [--status not_sent] [--date YYYY-MM-DD] [--notes] [--url]
lk update-connection <id> [--person] [--role] [--country] [--status] [--date] [--notes] [--url]
lk import-connections <file.json>   (an array of connection rows; only into an empty table)`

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
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(sn, person.trim(), clean(role), clean(date), status, clean(country)?.toUpperCase() ?? null, clean(notes), clean(url)).lastInsertRowid)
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

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: Object.fromEntries([...Object.keys(FIELDS), 'person', 'role', 'country'].map((flag) => [flag, { type: 'string' }])),
  })
  const [name, rawId, ...extra] = positionals
  if (!Object.hasOwn(commands, name ?? '')) throw new Error(`Usage:\n${USAGE}`)
  const needsId = ['show', 'update', 'delete', 'update-connection', 'messages'].includes(name)
  if (extra.length || (!needsId && name !== 'import-connections' && rawId !== undefined)) throw new Error(`Unexpected argument. Usage:\n${USAGE}`)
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
