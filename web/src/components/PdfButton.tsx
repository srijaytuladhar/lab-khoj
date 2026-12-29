import { useState } from 'react'
import { pdfName } from '../lib/pdfName'
import { latexPdf, wordDocx } from '../lib/store'

type Props = { path: string; kind: 'CV' | 'Proposal'; text?: string; university?: string; professor?: string; department?: string | null }

export default function PdfButton({ path, kind, text, university, professor, department }: Props) {
  const [busy, setBusy] = useState<'pdf' | 'docx' | ''>('')
  const [error, setError] = useState('')

  // Built by the dev server (the PDF with LaTeX) and downloaded directly.
  const todos = text?.match(/TODO/g)?.length ?? 0

  async function download(format: 'pdf' | 'docx') {
    if (todos > 0 && !window.confirm(`This ${kind} still has ${todos} unresolved TODO${todos > 1 ? 's' : ''}. Download anyway?`)) return
    setBusy(format)
    setError('')
    try {
      const build = format === 'pdf' ? latexPdf : wordDocx
      const file = await build(path, { university, professor, department: department ?? undefined })
      const link = document.createElement('a')
      link.href = URL.createObjectURL(file)
      link.download = `${await pdfName(kind, university)}.${format}`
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
      <button onClick={() => void download('docx')} disabled={!!busy}>{busy === 'docx' ? 'Building Word file…' : 'Download Word'}</button>
      {todos > 0 && <mark className="todo">{todos} TODO{todos > 1 ? 's' : ''} to resolve</mark>}
      {error && <span className="error">{error}</span>}
    </>
  )
}
