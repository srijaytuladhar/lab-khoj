import { useState } from 'react'
import { ConflictError, readFile, writeFile } from '../lib/store'
import { useLive } from '../lib/useLive'
import LoadState from './LoadState'
import Markdown from './Markdown'

interface Props {
  /** Relative to data/. Give the component this as its `key` too. */
  path: string
  /** Shown when the file does not exist. */
  missing: React.ReactNode
  editable?: boolean
  actions?: (text: string) => React.ReactNode
  render?: (text: string) => React.ReactNode
}

export default function DocumentView({ path, missing, editable, actions, render }: Props) {
  const { data: file, error } = useLive(() => readFile(path), (changed) => changed === path, path)
  const [edit, setEdit] = useState<{ text: string; version: string } | null>(null)
  const [problem, setProblem] = useState<{ message: string; conflict: boolean } | null>(null)

  if (file === undefined) return <LoadState error={error} />

  function close() {
    setEdit(null)
    setProblem(null)
  }

  async function save(overwrite = false) {
    try {
      await writeFile(path, edit!.text, overwrite ? undefined : edit!.version)
      close()
    } catch (e) {
      setProblem({ message: (e as Error).message, conflict: e instanceof ConflictError })
    }
  }

  if (edit) {
    const stale = problem?.conflict || file?.version !== edit.version
    return (
      <div>
        <div className="row end">
          <button onClick={close}>Cancel</button>
          {stale && <button onClick={() => void save(true)}>Overwrite disk version</button>}
          <button className="primary" onClick={() => void save()} disabled={stale}>Save</button>
        </div>
        {stale && <p className="warning">This file changed on disk while you were editing. Cancel to see the new version, or overwrite it with yours.</p>}
        {problem && !problem.conflict && <p className="error">{problem.message}</p>}
        <textarea className="editor" value={edit.text} onChange={(e) => setEdit({ ...edit, text: e.target.value })} spellCheck />
      </div>
    )
  }

  if (!file) return <p className="empty">{missing}</p>

  return (
    <div>
      <div className="row end">
        {actions?.(file.text)}
        {editable && <button onClick={() => setEdit({ text: file.text, version: file.version })}>Edit</button>}
      </div>
      <div className="sheet">{render ? render(file.text) : <Markdown>{file.text}</Markdown>}</div>
    </div>
  )
}
