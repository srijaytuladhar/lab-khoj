import { useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import LoadState from '../components/LoadState'
import Markdown from '../components/Markdown'
import { pdfName } from '../lib/pdfName'
import { readFile } from '../lib/store'
import { useLive } from '../lib/useLive'

/** A bare page for "Save as PDF". document.title becomes the suggested filename. */
export default function Print() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const path = params.get('path') ?? ''
  const kind = params.get('kind') === 'CV' ? 'CV' : 'Proposal'
  const university = params.get('university') ?? undefined
  const printed = useRef(false)

  const { data, error } = useLive(
    async () => ({ file: await readFile(path), title: await pdfName(kind, university) }),
    (changed) => changed === path,
    path,
  )
  const title = data?.title
  const ready = Boolean(data?.file)

  useEffect(() => {
    if (!title) return
    const previous = document.title
    document.title = title
    return () => void (document.title = previous)
  }, [title])

  useEffect(() => {
    if (!ready || printed.current) return
    const timer = setTimeout(async () => {
      await document.fonts.ready
      printed.current = true
      window.print()
    }, 200)
    return () => clearTimeout(timer)
  }, [ready])

  if (!data) return <LoadState error={error} />
  const todos = data.file?.text.match(/TODO:/g)?.length ?? 0

  return (
    <div className="print-view">
      <div className="print-bar no-print">
        <button onClick={() => navigate(-1)}>← Back</button>
        <span className="muted small">{data.title}.pdf. Choose “Save as PDF” and turn off “Headers and footers”.</span>
        <button className="primary" onClick={() => window.print()} disabled={!data.file}>Print</button>
      </div>
      {todos > 0 && <p className="warning no-print">This document still has {todos} unresolved TODO{todos > 1 ? 's' : ''}.</p>}
      <div className={`paper ${kind.toLowerCase()}`}>
        {data.file ? <Markdown>{data.file.text}</Markdown> : <p>Nothing to print: this document does not exist.</p>}
      </div>
    </div>
  )
}
