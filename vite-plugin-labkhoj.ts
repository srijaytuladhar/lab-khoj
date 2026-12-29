// Dev-server bridge between the browser and data/. There is no other backend.
import { watch } from 'chokidar'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { Plugin } from 'vite'
import { exportData, importData } from './vite-backup'
import { cvDocx, proposalDocx } from './vite-docx'
import { compileTex, cvTex, letterTex, proposalTex } from './vite-latex'
import { paired } from './vite-plugin-lan'

const KEEP_BACKUPS = 20
const MAX_UPLOAD = 100 * 1024 * 1024
// labkhoj and labkhoj.test are for a hosts-file entry pointing at this computer; neither is a public domain.
const LOCAL_HOST = /^(localhost|labkhoj(\.test)?|127\.0\.0\.1|\[::1\])(:\d+)?$/
const version = (body: Buffer) => `"${createHash('sha1').update(body).digest('hex')}"`

function writeAtomic(file: string, body: Buffer) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, body)
  for (let attempt = 1; ; attempt++) {
    try {
      return fs.renameSync(tmp, file)
    } catch (error) {
      // Windows refuses the rename while another process has the file open.
      if (attempt === 10) { fs.rmSync(tmp, { force: true }); throw error }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50)
    }
  }
}

export default function labkhoj(): Plugin {
  return {
    name: 'labkhoj',
    apply: 'serve',
    configureServer(server) {
      const data = path.resolve(server.config.root, '..', 'data')
      const dbPath = path.join(data, 'labkhoj.db')
      const backups = path.join(data, 'backups')
      fs.mkdirSync(data, { recursive: true })

      function backup() {
        if (!fs.existsSync(dbPath)) return
        fs.mkdirSync(backups, { recursive: true })
        fs.copyFileSync(dbPath, path.join(backups, `labkhoj-${new Date().toISOString().replace(/[:.]/g, '-')}.db`))
        const old = fs.readdirSync(backups).filter((f) => /^labkhoj-.*\.db$/.test(f)).sort().slice(0, -KEEP_BACKUPS)
        for (const name of old) fs.rmSync(path.join(backups, name), { force: true })
      }

      /** A text file strictly inside data/, or null. */
      function textFile(relative: string) {
        const file = path.resolve(data, relative)
        const inside = path.relative(data, file)
        const ok = inside && !inside.startsWith('..') && !path.isAbsolute(inside) && /\.(md|txt|json)$/i.test(file)
        return ok ? file : null
      }

      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost')
        const isDb = url.pathname === '/__lk/db'
        const isTex = url.pathname === '/__lk/latex'
        const isExport = url.pathname === '/__lk/export'
        const isImport = url.pathname === '/__lk/import'
        if (!isDb && !isTex && !isExport && !isImport && url.pathname !== '/__lk/file') return next()
        const send = (status: number, body: string | Buffer = '', headers: Record<string, string> = {}) => {
          res.writeHead(status, { 'Cache-Control': 'no-store', ...headers })
          res.end(body)
        }
        try {
          // Runs before Vite's own host checks, so refuse other hosts and origins here.
          const { host = '', origin } = req.headers
          const knownHost = LOCAL_HOST.test(host) || paired.has(req)
          if (!knownHost || (origin && origin !== `http://${host}`)) return send(403, 'Forbidden')
          if (isExport) {
            if (req.method !== 'GET') return send(405, 'Method not allowed')
            // Sent inside JSON: download managers such as IDM grab a zip response before the page gets it.
            return send(200, JSON.stringify({ zip: exportData(data).toString('base64') }), { 'Content-Type': 'application/json' })
          }
          if (isImport) {
            if (req.method !== 'POST') return send(405, 'Method not allowed')
            // A form on another website cannot send this type without being refused first.
            if (req.headers['content-type'] !== 'application/zip') return send(415, 'Expected a zip file')
            const parts: Buffer[] = []
            let size = 0
            for await (const chunk of req) {
              size += (chunk as Buffer).length
              if (size > MAX_UPLOAD) return send(413, 'The zip is too large')
              parts.push(chunk as Buffer)
            }
            try {
              return send(200, String(importData(data, Buffer.concat(parts))))
            } catch (error) {
              return send(400, (error as Error).message)
            }
          }
          const file = isDb ? dbPath : textFile(url.searchParams.get('path') ?? '')
          if (!file) return send(400, 'Invalid path')
          if (isTex) {
            if (req.method !== 'GET') return send(405, 'Method not allowed')
            if (!/(cv|proposal|cover-letter)\.md$/.test(file) || !fs.existsSync(file)) return send(404, 'No CV, proposal or cover letter here')
            const profile = path.join(data, 'profile', 'profile.md')
            const contact = fs.existsSync(profile) ? fs.readFileSync(profile, 'utf8') : ''
            const markdown = fs.readFileSync(file, 'utf8')
            // A job's CV gets a headline from the page instead of the PhD one.
            const headline = url.searchParams.get('headline')
            const meta = {
              university: url.searchParams.get('university') ?? undefined,
              professor: url.searchParams.get('professor') ?? undefined,
              department: url.searchParams.get('department') ?? undefined,
              email: /[\w.+-]+@[\w-]+(\.[\w-]+)+/.exec(contact)?.[0],
              phone: /\+\d[\d-]{7,}/.exec(contact)?.[0],
            }
            if (url.searchParams.get('format') === 'docx') {
              if (file.endsWith('cover-letter.md')) return send(400, 'Word download is for a CV or proposal')
              const docx = file.endsWith('cv.md') ? cvDocx(markdown) : proposalDocx(markdown, meta)
              // Sent inside JSON for the same reason as the export: a docx file is a zip.
              return send(200, JSON.stringify({ docx: docx.toString('base64') }), { 'Content-Type': 'application/json' })
            }
            const tex = file.endsWith('cover-letter.md') ? letterTex(markdown)
              : file.endsWith('cv.md') ? (headline ? cvTex(markdown, headline.replace(/[\\{}$&#%_~^]/g, ' ')) : cvTex(markdown))
              : proposalTex(markdown, meta)
            if (url.searchParams.get('format') === 'tex') return send(200, tex, { 'Content-Type': 'text/plain; charset=utf-8' })
            return send(200, await compileTex(tex), { 'Content-Type': 'application/pdf' })
          }
          const chunks: Buffer[] = []
          if (req.method === 'PUT') for await (const chunk of req) chunks.push(chunk as Buffer)
          // Everything below is synchronous, so the version check and the write cannot interleave.
          if (isDb && fs.existsSync(`${file}-journal`)) return send(503, 'Database busy')
          const current = fs.existsSync(file) ? fs.readFileSync(file) : null
          if (req.method === 'GET') {
            if (!current) return send(404, 'Not found')
            const type = isDb ? 'application/octet-stream' : 'text/plain; charset=utf-8'
            return send(200, current, { 'Content-Type': type, ETag: version(current) })
          }
          if (req.method !== 'PUT') return send(405, 'Method not allowed')
          const expected = req.headers['if-match']
          if (expected && expected !== (current && version(current))) return send(412, 'Changed on disk')
          const body = Buffer.concat(chunks)
          if (isDb) backup()
          writeAtomic(file, body)
          send(204, '', { ETag: version(body) })
        } catch (error) {
          send(500, String(error))
        }
      })

      const watcher = watch(data, {
        ignoreInitial: true,
        awaitWriteFinish: { stabilityThreshold: 150, pollInterval: 50 },
        ignored: (file) => /[\\/](backups|_trash)([\\/]|$)|\.tmp$|-journal$/.test(file),
      })
      watcher.on('all', (_event, file) => {
        const changed = path.relative(data, file).split(path.sep).join('/')
        server.ws.send({ type: 'custom', event: 'lk:changed', data: { path: changed } })
      })
      watcher.on('error', (error) => server.config.logger.warn(`labkhoj watcher: ${error}`))
      server.httpServer?.on('close', () => void watcher.close())
    },
  }
}
