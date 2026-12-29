// Export data/ as a zip and restore it. data/ is not in git, so this is how it moves between computers.
import fs from 'node:fs'
import path from 'node:path'
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib'

/** What an export holds. The phone access key, its QR code and the automatic backups stay behind. */
const PORTABLE = /^(labkhoj\.db$|profile\/|applications\/|jobs\/)/
const MAX_UNPACKED = 500 * 1024 * 1024

interface Entry { name: string; body: Buffer }

function collect(data: string): Entry[] {
  return fs
    .readdirSync(data, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.join(e.parentPath, e.name))
    .map((file) => ({ file, name: path.relative(data, file).split(path.sep).join('/') }))
    .filter(({ name }) => PORTABLE.test(name) && !/\.tmp$|-journal$/.test(name))
    .map(({ file, name }) => ({ name, body: fs.readFileSync(file) }))
}

export function zip(entries: Entry[]): Buffer {
  const parts: Buffer[] = []
  const directory: Buffer[] = []
  let offset = 0
  for (const { name, body } of entries) {
    const label = Buffer.from(name)
    const packed = deflateRawSync(body)
    // The fields a local header and a directory record share: version, UTF-8 flag, deflate, date, CRC, sizes.
    const common = Buffer.alloc(26)
    common.writeUInt16LE(20, 0)
    common.writeUInt16LE(0x0800, 2)
    common.writeUInt16LE(8, 4)
    common.writeUInt32LE(0x00210000, 6) // 1 January 1980
    common.writeUInt32LE(crc32(body), 10)
    common.writeUInt32LE(packed.length, 14)
    common.writeUInt32LE(body.length, 18)
    common.writeUInt16LE(label.length, 22)
    const local = Buffer.alloc(4)
    local.writeUInt32LE(0x04034b50)
    parts.push(local, common, label, packed)
    const record = Buffer.alloc(46)
    record.writeUInt32LE(0x02014b50, 0)
    record.writeUInt16LE(20, 4)
    common.copy(record, 6)
    record.writeUInt32LE(offset, 42)
    directory.push(record, label)
    offset += 30 + label.length + packed.length
  }
  const size = directory.reduce((sum, b) => sum + b.length, 0)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(size, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...parts, ...directory, end])
}

function unzip(archive: Buffer): Entry[] {
  const end = archive.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  if (end < 0) throw new Error('This is not a zip file.')
  const entries: Entry[] = []
  let at = archive.readUInt32LE(end + 16)
  let total = 0
  for (let i = 0; i < archive.readUInt16LE(end + 10); i++) {
    const method = archive.readUInt16LE(at + 10)
    const packedSize = archive.readUInt32LE(at + 20)
    const nameLength = archive.readUInt16LE(at + 28)
    const local = archive.readUInt32LE(at + 42)
    const name = archive.toString('utf8', at + 46, at + 46 + nameLength)
    at += 46 + nameLength + archive.readUInt16LE(at + 30) + archive.readUInt16LE(at + 32)
    if (name.endsWith('/')) continue
    const start = local + 30 + archive.readUInt16LE(local + 26) + archive.readUInt16LE(local + 28)
    const packed = archive.subarray(start, start + packedSize)
    if (method !== 0 && method !== 8) throw new Error(`Unsupported compression in ${name}`)
    const body = method === 8 ? inflateRawSync(packed, { maxOutputLength: MAX_UNPACKED }) : Buffer.from(packed)
    total += body.length
    if (total > MAX_UNPACKED) throw new Error('The zip is too large.')
    entries.push({ name, body })
  }
  return entries
}

export const exportData = (data: string) => zip(collect(data))

/**
 * Replaces the database, profile/, applications/ and jobs/ with the zip's contents.
 * Everything is checked first, and the current data is saved to backups/.
 * Older exports left out jobs/, so a zip without any keeps the job files already here.
 */
export function importData(data: string, archive: Buffer): number {
  const entries = unzip(archive)
  const unsafe = entries.find(({ name }) => !PORTABLE.test(name) || /[\\:]|(^|\/)\.\.?(\/|$)|\/\//.test(name))
  if (unsafe) throw new Error(`Unexpected file in the zip: ${unsafe.name}`)
  const db = entries.find((e) => e.name === 'labkhoj.db')
  if (db?.body.toString('latin1', 0, 15) !== 'SQLite format 3') throw new Error('The zip has no Lab Khoj database.')

  const current = collect(data)
  if (current.length) {
    const backups = path.join(data, 'backups')
    fs.mkdirSync(backups, { recursive: true })
    fs.writeFileSync(path.join(backups, `before-import-${new Date().toISOString().replace(/[:.]/g, '-')}.zip`), zip(current))
  }
  const incoming = new Set(entries.map((e) => e.name))
  const hasJobs = entries.some((e) => e.name.startsWith('jobs/'))
  for (const { name } of current) {
    if (!incoming.has(name) && (hasJobs || !name.startsWith('jobs/'))) fs.rmSync(path.join(data, name), { force: true })
  }
  for (const { name, body } of entries) {
    const file = path.join(data, name)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, body)
  }
  return entries.length
}
