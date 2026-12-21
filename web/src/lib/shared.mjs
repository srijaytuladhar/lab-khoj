// Plain JS so the Node scripts and the frontend share one definition. No imports.

export const STATUSES = ['draft', 'sent', 'response_received', 'accepted', 'rejected', 'email_failed', 'discarded']

export const CONNECTION_STATUSES = ['not_sent', 'sent', 'pending', 'accepted', 'declined']

const slug = (s) =>
  s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

/** Folder for an application, relative to data/. */
export function applicationFolder(id, university, professor) {
  const name = professor.replace(/^((associate|assistant|assoc\.?|asst\.?|a\/prof\.?|professor|prof\.?|dr\.?)\s+)+/i, '')
  const tail = slug(`${university} ${name}`).slice(0, 60).replace(/-+$/, '')
  return `applications/${id}${tail ? `-${tail}` : ''}`
}
