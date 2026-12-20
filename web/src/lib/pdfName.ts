import { readFile } from './store'

const fileSafe = (value: string) => value.trim().replace(/[<>:"/\\|?*.,]+/g, '').replace(/\s+/g, '-')

/** The applicant's family name, from profile.md or the CV's "# Full Name" heading. */
async function lastName() {
  const profile = (await readFile('profile/profile.md'))?.text ?? ''
  const field = (label: string) =>
    profile.match(new RegExp(`^[-*\\s]*(?:\\*\\*)?${label}(?:\\*\\*)?\\s*:(?:\\*\\*)?[ \\t]*(.+)$`, 'im'))?.[1]?.replace(/\*/g, '').trim()
  const explicit = field('Last name')
  if (explicit && !explicit.startsWith('TODO')) return explicit

  const heading = (await readFile('profile/cv.md'))?.text.match(/^#\s+(.+)$/m)?.[1]
  const name = [heading, field('Name')].find((n) => n && !n.includes('TODO'))
  // Ignore anything after a comma or dash, e.g. "Jane Doe, MSc".
  return name?.split(/,|\s[–—|-]\s/)[0]?.trim().split(/\s+/).pop() ?? 'Applicant'
}

export async function pdfName(kind: string, university?: string) {
  return [await lastName(), university, kind].map((part) => fileSafe(part ?? '')).filter(Boolean).join('_')
}
