// Wi-Fi access (`npm run dev:phone`). When the dev server listens on the network, another
// device must enter a 6-digit code once. It then holds a long random cookie.
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import type { IncomingMessage } from 'node:http'
import { networkInterfaces } from 'node:os'
import path from 'node:path'
import QRCode from 'qrcode'
import type { Plugin } from 'vite'

/** Requests from other devices that are signed in. The bridge checks this. */
export const paired = new WeakSet<IncomingMessage>()

const MAX_WRONG_CODES = 10
const LOCK_MS = 10 * 60_000

const isThisComputer = (req: IncomingMessage) => /^(::ffff:)?127\.|^::1$/.test(req.socket.remoteAddress ?? '')

const addresses = () =>
  Object.entries(networkInterfaces())
    .filter(([name]) => !/^(vEthernet|VirtualBox|VMware)|Loopback/i.test(name))
    .flatMap(([, list]) => list ?? [])
    .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
    .map((a) => a.address)

const signInPage = (message: string) => `<!doctype html>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark"><title>Lab Khoj</title>
<body style="font:16px system-ui;max-width:18rem;margin:4rem auto;padding:0 1rem;text-align:center">
<h1>Lab Khoj</h1><p>${message}</p>
<form><input name="code" inputmode="numeric" autocomplete="off" maxlength="6" required autofocus
  style="font:24px monospace;width:8em;text-align:center;padding:8px">
<p><button style="font:inherit;padding:8px 24px">Open</button></p></form>`

export default function lanAccess(): Plugin {
  return {
    name: 'labkhoj-lan',
    apply: 'serve',
    configureServer(server) {
      if (!server.config.server.host) return // listening on this computer only
      const data = path.resolve(server.config.root, '..', 'data')
      const keyFile = path.join(data, 'lan-key')
      fs.mkdirSync(data, { recursive: true })
      // Kept between runs so a phone stays signed in. Delete data/lan-key to revoke it.
      if (!fs.existsSync(keyFile)) fs.writeFileSync(keyFile, randomBytes(16).toString('hex'))
      const token = fs.readFileSync(keyFile, 'utf8').trim()
      const code = String(createHash('sha256').update(token).digest().readUInt32BE() % 1_000_000).padStart(6, '0')
      const signedIn = (req: IncomingMessage) => (req.headers.cookie ?? '').split(/;\s*/).includes(`lk_key=${token}`)
      let wrong = 0
      let lockedUntil = 0

      // Guards everything, including source files and /@fs/, not only the data bridge.
      server.middlewares.use((req, res, next) => {
        if (isThisComputer(req)) return next()
        if (signedIn(req)) {
          paired.add(req)
          return next()
        }
        const tried = new URL(req.url ?? '/', 'http://localhost').searchParams.get('code')
        let message = 'Enter the access code from your computer.'
        if (Date.now() < lockedUntil) message = 'Too many wrong codes. Try again in 10 minutes.'
        else if (tried === code) {
          wrong = 0
          res.writeHead(302, {
            'Set-Cookie': `lk_key=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=31536000`,
            Location: '/',
          })
          return res.end()
        } else if (tried !== null) {
          message = 'Wrong code.'
          if (++wrong >= MAX_WRONG_CODES) {
            wrong = 0
            lockedUntil = Date.now() + LOCK_MS
          }
        }
        res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end(signInPage(message))
      })
      // The live-reload websocket does not pass through the middlewares.
      server.httpServer?.prependListener('upgrade', (req: IncomingMessage, socket) => {
        if (!isThisComputer(req) && !signedIn(req)) socket.destroy()
      })

      server.httpServer?.once('listening', async () => {
        const address = server.httpServer?.address()
        const port = typeof address === 'object' && address ? address.port : server.config.server.port
        const ips = addresses()
        if (!ips[0]) return server.config.logger.warn('No network address found. Is Wi-Fi connected?')
        const link = `http://${ips[0]}:${port}/?code=${code}`
        await QRCode.toFile(path.join(data, 'phone-qr.png'), link, { width: 480 })
        const qr = await QRCode.toString(link, { type: 'terminal', small: true })
        const urls = ips.map((ip) => `http://${ip}:${port}`).join('\n  ')
        server.config.logger.info(`\nOn the same Wi-Fi, open\n  ${urls}\nAccess code: ${code}\nOr scan:\n\n${qr}`)
      })
    },
  }
}
