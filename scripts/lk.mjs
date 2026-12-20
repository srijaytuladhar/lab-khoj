// Record CRUD for Claude Code. Prints JSON; exits 1 with {"error": ...} on failure.
import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { parseArgs } from 'node:util'
import { DATA, openDb } from './db-init.mjs'
import { STATUSES, applicationFolder } from '../web/src/lib/shared.mjs'

const USAGE = `lk list [--status <status>]
lk show <id>
lk add --university <name> --professor <name> [--email] [--date YYYY-MM-DD] [--area] [--dept] [--url] [--notes]
lk update <id> [--status] [--date] [--email] [--notes] [--university] [--professor] [--area] [--dept] [--url]
lk delete <id>`

// CLI flag → column
const FIELDS = {
  university: 'university', professor: 'professor_name', email: 'professor_email', date: 'date',
  area: 'research_area', dept: 'department', url: 'lab_url', notes: 'notes', status: 'status',
}

function columns(flags) {
  const out = {}
  for (const [flag, value] of Object.entries(flags)) {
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
}

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: Object.fromEntries(Object.keys(FIELDS).map((flag) => [flag, { type: 'string' }])),
  })
  const [name, rawId, ...extra] = positionals
  if (!Object.hasOwn(commands, name ?? '')) throw new Error(`Usage:\n${USAGE}`)
  const needsId = ['show', 'update', 'delete'].includes(name)
  if (extra.length || (!needsId && rawId !== undefined)) throw new Error(`Unexpected argument. Usage:\n${USAGE}`)
  const id = Number(rawId)
  if (needsId && !Number.isInteger(id)) throw new Error(`${name} needs a numeric id`)
  if ((name === 'show' || name === 'delete') && Object.keys(values).length) throw new Error(`${name} takes no flags`)
  const db = openDb()
  try {
    console.log(JSON.stringify(commands[name](db, id, values), null, 2))
  } finally {
    db.close()
  }
} catch (error) {
  console.log(JSON.stringify({ error: error.message }, null, 2))
  process.exitCode = 1
}
