// Creates data/ and the database if missing. Safe to run repeatedly.
import Database from 'better-sqlite3'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { CONNECTION_STATUSES, JOB_SPONSORSHIP, JOB_STATUSES, STATUSES } from '../web/src/lib/shared.mjs'

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export const DATA = join(ROOT, 'data')
export const DB_PATH = join(DATA, 'labkhoj.db')

const SCHEMA = `
CREATE TABLE IF NOT EXISTS applications (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  university       TEXT NOT NULL,
  professor_name   TEXT NOT NULL,
  professor_email  TEXT,
  date             TEXT,   -- ISO date
  status           TEXT NOT NULL DEFAULT 'draft'
                   CHECK (status IN (${STATUSES.map((s) => `'${s}'`).join(',')})),
  department       TEXT,
  research_area    TEXT,
  lab_url          TEXT,
  notes            TEXT,
  folder           TEXT NOT NULL,  -- e.g. applications/3-unimelb-jane-doe
  position         INTEGER NOT NULL DEFAULT 0,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS status_history (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  from_status    TEXT,
  to_status      TEXT NOT NULL,
  changed_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS messages (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  direction      TEXT NOT NULL CHECK (direction IN ('me','them')),
  body           TEXT NOT NULL,
  sent_at        TEXT NOT NULL DEFAULT (datetime('now')),  -- UTC
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS connections (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  sn                INTEGER,          -- serial number in the source sheet
  person            TEXT NOT NULL,
  company_role      TEXT,
  date              TEXT,             -- ISO date the request was sent
  message_sent      INTEGER NOT NULL DEFAULT 0,
  connection_status TEXT NOT NULL DEFAULT 'not_sent'
                    CHECK (connection_status IN (${CONNECTION_STATUSES.map((s) => `'${s}'`).join(',')})),
  country           TEXT,             -- ISO 3166 alpha-2
  response_received INTEGER NOT NULL DEFAULT 0,
  notes             TEXT,
  linkedin_url      TEXT,
  created_at        TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
);
-- The dashboard counts requests by the day they were sent. Moving a connection out of not_sent
-- stamps today (local) when it has no date, whichever way the change is made (app, CLI, anything).
CREATE TRIGGER IF NOT EXISTS connections_stamp_sent_date
AFTER UPDATE OF connection_status ON connections
WHEN NEW.date IS NULL AND NEW.connection_status != 'not_sent'
BEGIN
  UPDATE connections SET date = date('now', 'localtime') WHERE id = NEW.id;
END;
CREATE TABLE IF NOT EXISTS jobs (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  title         TEXT NOT NULL,
  company       TEXT NOT NULL,
  location      TEXT,
  country       TEXT,             -- ISO 3166 alpha-2
  url           TEXT UNIQUE,      -- the posting; also stops the same job being added twice
  source        TEXT,             -- where it was found, e.g. greenhouse, linkedin
  posted_date   TEXT,             -- ISO date
  status        TEXT NOT NULL DEFAULT 'saved'
                CHECK (status IN (${JOB_STATUSES.map((s) => `'${s}'`).join(',')})),
  sponsorship   TEXT NOT NULL DEFAULT 'unknown'
                CHECK (sponsorship IN (${JOB_SPONSORSHIP.map((s) => `'${s}'`).join(',')})),
  visa_note     TEXT,             -- the sentence or reason that points to visa help
  remote        TEXT CHECK (remote IN ('remote','hybrid','onsite')),
  salary        TEXT,
  level         TEXT,
  notes         TEXT,
  applied_date  TEXT,             -- ISO date
  folder        TEXT,             -- e.g. jobs/3-adyen-java-software-engineer-payments
  match_score   INTEGER CHECK (match_score BETWEEN 0 AND 100),  -- Claude's estimate against the profile
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS job_messages (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id         INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  direction      TEXT NOT NULL CHECK (direction IN ('me','them')),
  body           TEXT NOT NULL,
  sent_at        TEXT NOT NULL DEFAULT (datetime('now')),  -- UTC
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS todos (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT NOT NULL,
  due_date    TEXT,             -- ISO date
  done        INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);-- Possible PhD supervisors, shown on "Cook for me". A row without a professor records a
-- university that was searched and had no good match.
CREATE TABLE IF NOT EXISTS supervisors (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  rank           INTEGER,          -- 1 = best match
  professor_name TEXT,
  university     TEXT NOT NULL,
  country        TEXT NOT NULL,    -- ISO 3166 alpha-2
  topic          TEXT,
  url            TEXT,             -- the paper or lab page the topic comes from
  note           TEXT,             -- what still needs checking
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
`

export function openDb({ create = false } = {}) {
  if (!create && !existsSync(DB_PATH)) throw new Error('No database. Run `npm run db:init` first.')
  const db = new Database(DB_PATH)
  // Not WAL: the browser reads the .db file directly, so every commit must land in it.
  db.pragma('journal_mode = DELETE')
  db.pragma('foreign_keys = ON')
  return db
}

// SQLite cannot alter a CHECK constraint, so a new status means rebuilding the table.
export function upgradeStatuses(db) {
  const { sql } = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'applications'").get()
  if (STATUSES.every((status) => sql.includes(`'${status}'`))) return false
  const create = SCHEMA.slice(0, SCHEMA.indexOf(';') + 1).replace('IF NOT EXISTS applications', 'applications_new')
  // Off, or dropping the old table would cascade and erase status_history.
  db.pragma('foreign_keys = OFF')
  db.transaction(() => {
    const sequence = db.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'applications'").get()?.seq
    const columns = db.prepare('PRAGMA table_info(applications)').all().map((c) => c.name).join(', ')
    db.exec(create)
    db.exec(`INSERT INTO applications_new (${columns}) SELECT ${columns} FROM applications`)
    db.exec('DROP TABLE applications')
    db.exec('ALTER TABLE applications_new RENAME TO applications')
    if (sequence) db.prepare("UPDATE sqlite_sequence SET seq = ? WHERE name = 'applications'").run(sequence)
  })()
  db.pragma('foreign_keys = ON')
  return true
}

// Same rebuild for jobs when a job status is added.
export function upgradeJobStatuses(db) {
  const { sql } = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'jobs'").get()
  if (JOB_STATUSES.every((status) => sql.includes(`'${status}'`))) return false
  const start = SCHEMA.indexOf('CREATE TABLE IF NOT EXISTS jobs')
  const create = SCHEMA.slice(start, SCHEMA.indexOf('\n);', start) + 3).replace('IF NOT EXISTS jobs', 'jobs_new')
  // Off, or dropping the old table would cascade and erase job_messages.
  db.pragma('foreign_keys = OFF')
  db.transaction(() => {
    const sequence = db.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'jobs'").get()?.seq
    const columns = db.prepare('PRAGMA table_info(jobs)').all().map((c) => c.name).join(', ')
    db.exec(create)
    db.exec(`INSERT INTO jobs_new (${columns}) SELECT ${columns} FROM jobs`)
    db.exec('DROP TABLE jobs')
    db.exec('ALTER TABLE jobs_new RENAME TO jobs')
    if (sequence) db.prepare("UPDATE sqlite_sequence SET seq = ? WHERE name = 'jobs'").run(sequence)
  })()
  db.pragma('foreign_keys = ON')
  return true
}

export function initDb() {
  for (const dir of ['backups', 'profile', 'applications']) mkdirSync(join(DATA, dir), { recursive: true })
  for (const dir of ['cv', 'proposal', 'notes']) mkdirSync(join(ROOT, 'input', dir), { recursive: true })
  const created = !existsSync(DB_PATH)
  const db = openDb({ create: true })
  db.exec(SCHEMA)
  const upgraded = upgradeStatuses(db)
  // Databases made before the job folders existed.
  const jobColumns = db.prepare('PRAGMA table_info(jobs)').all().map((c) => c.name)
  if (!jobColumns.includes('folder')) db.exec('ALTER TABLE jobs ADD COLUMN folder TEXT')
  if (!jobColumns.includes('match_score')) db.exec('ALTER TABLE jobs ADD COLUMN match_score INTEGER CHECK (match_score BETWEEN 0 AND 100)')
  const upgradedJobs = upgradeJobStatuses(db)
  db.close()
  return { ok: true, db: 'data/labkhoj.db', created, upgraded: upgraded || upgradedJobs }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(initDb()))
}
