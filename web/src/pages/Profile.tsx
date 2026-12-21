import { useSearchParams } from 'react-router-dom'
import DataBackup from '../components/DataBackup'
import DocumentView from '../components/DocumentView'
import PdfButton from '../components/PdfButton'

const TABS = [
  { file: 'profile.md', key: 'profile' },
  { file: 'cv.md', key: 'cv', pdf: 'CV' },
  { file: 'proposal.md', key: 'proposal', pdf: 'Proposal' },
  { file: 'improvement-log.md', key: 'log' },
] as const

export default function Profile() {
  const [params, setParams] = useSearchParams()
  const tab = TABS.find((t) => t.key === params.get('tab')) ?? TABS[0]
  const path = `profile/${tab.file}`

  return (
    <div className="page">
      <h1>Profile</h1>
      <DataBackup />
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={t === tab} onClick={() => setParams({ tab: t.key }, { replace: true })}>
            {t.file}
          </button>
        ))}
      </div>
      <DocumentView
        key={path}
        path={path}
        missing={<>Not generated yet. Run <code>{tab.key === 'log' ? '/improve' : '/build-profile'}</code> in Claude Code.</>}
        actions={(text) => ('pdf' in tab ? <PdfButton path={path} text={text} kind={tab.pdf} /> : null)}
      />
    </div>
  )
}
