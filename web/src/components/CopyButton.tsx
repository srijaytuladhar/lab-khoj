import { useEffect, useState } from 'react'
import { copyText } from '../lib/clipboard'

export default function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(timer)
  }, [copied])

  return (
    <button type="button" onClick={async () => setCopied(await copyText(text))}>
      {copied ? 'Copied' : label}
    </button>
  )
}
