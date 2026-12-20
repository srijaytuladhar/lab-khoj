import { useState } from 'react'
import { parseEmail, toPlain } from '../lib/markdownText'
import Markdown from './Markdown'

export function EmailBody({ text }: { text: string }) {
  const { subject, body } = parseEmail(text)
  return (
    <>
      <p className="subject"><span className="muted">Subject:</span> {subject || <em>missing</em>}</p>
      {/* Keep single line breaks, as in the signature block. */}
      <Markdown>{body.replace(/(?<=\S)\n(?=\S)/g, '  \n')}</Markdown>
    </>
  )
}

async function writeClipboard(value: string) {
  try {
    await navigator.clipboard.writeText(value)
  } catch {
    // Some embedded browsers refuse the async API but still allow the older copy command.
    const box = document.createElement('textarea')
    box.value = value
    box.style.position = 'fixed'
    box.style.opacity = '0'
    document.body.append(box)
    box.select()
    box.setSelectionRange(0, value.length) // select() alone is not enough on iOS
    const copied = document.execCommand('copy')
    box.remove()
    if (!copied) throw new Error('copy refused')
  }
}

export function EmailActions({ text, to }: { text: string; to: string | null }) {
  const [status, setStatus] = useState('')
  const { subject, body } = parseEmail(text)
  const plainBody = toPlain(body)

  async function copy(value: string, label: string) {
    try {
      await writeClipboard(value)
      setStatus(`${label} copied`)
    } catch {
      setStatus('The browser blocked clipboard access')
    }
    setTimeout(() => setStatus(''), 2500)
  }

  const address = encodeURIComponent(to ?? '').replace(/%40/g, '@')
  const query = `subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(plainBody.replace(/\n/g, '\r\n'))}`

  return (
    <>
      <span className="muted small" role="status">{status}</span>
      <button onClick={() => void copy(to ?? '', 'Email address')} disabled={!to}>Copy email</button>
      <button onClick={() => void copy(subject, 'Subject')} disabled={!subject}>Copy subject</button>
      <button onClick={() => void copy(plainBody, 'Body')} disabled={!plainBody}>Copy body</button>
      <a className="button" href={`mailto:${address}?${query}`}>Open in mail app</a>
    </>
  )
}
