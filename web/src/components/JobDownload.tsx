import { useState } from 'react'
import { pdfName } from '../lib/pdfName'
import { latexPdf } from '../lib/store'

type Props = { path: string; kind: 'CV' | 'Cover-letter'; company: string; headline?: string; text: string }

// The PDF is typeset only when one of these buttons is clicked, so opening a job costs nothing.
export default function JobDownload({ path, kind, company, headline, text }: Props) {
  const [busy, setBusy] = useState<'pdf' | 'tex' | ''>('')
  const [error, setError] = useState('')
  const todos = text.match(/TODO/g)?.length ?? 0

  async function download(format: 'pdf' | 'tex') {
    if (todos > 0 && !window.confirm(`This ${kind === 'CV' ? 'CV' : 'cover letter'} still has ${todos} TODO${todos > 1 ? 's' : ''}. Download anyway?`)) return
    setBusy(format)
    setError('')
    try {
      const file = await latexPdf(path, { headline, format: format === 'tex' ? 'tex' : undefined })
      const link = document.createElement('a')
      link.href = URL.createObjectURL(file)
      link.download = `${await pdfName(kind, company)}.${format}`
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem))
    } finally {
      setBusy('')
    }
  }

  return (
    <>
      <button className="primary" onClick={() => void download('pdf')} disabled={!!busy}>{busy === 'pdf' ? 'Building PDF…' : 'Download PDF'}</button>
      <button onClick={() => void download('tex')} disabled={!!busy}>{busy === 'tex' ? 'Preparing…' : 'Download .tex'}</button>
      {todos > 0 && <mark className="todo">{todos} TODO{todos > 1 ? 's' : ''} to resolve</mark>}
      {error && <span className="error">{error}</span>}
    </>
  )
}
