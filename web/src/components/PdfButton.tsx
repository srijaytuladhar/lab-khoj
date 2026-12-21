import { useState } from 'react'
import { pdfName } from '../lib/pdfName'
import { latexPdf } from '../lib/store'

type Props = { path: string; kind: 'CV' | 'Proposal'; text?: string; university?: string; professor?: string; department?: string | null }

export default function PdfButton({ path, kind, text, university, professor, department }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // Typeset with LaTeX by the dev server and downloaded directly.
  const todos = text?.match(/TODO/g)?.length ?? 0

  async function download() {
    if (todos > 0 && !window.confirm(`This ${kind} still has ${todos} unresolved TODO${todos > 1 ? 's' : ''}. Download the PDF anyway?`)) return
    setBusy(true)
    setError('')
    try {
      const pdf = await latexPdf(path, { university, professor, department: department ?? undefined })
      const link = document.createElement('a')
      link.href = URL.createObjectURL(pdf)
      link.download = `${await pdfName(kind, university)}.pdf`
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button className="primary" onClick={download} disabled={busy}>{busy ? 'Building PDF…' : 'Download PDF'}</button>
      {todos > 0 && <mark className="todo">{todos} TODO{todos > 1 ? 's' : ''} to resolve</mark>}
      {error && <span className="error">{error}</span>}
    </>
  )
}
