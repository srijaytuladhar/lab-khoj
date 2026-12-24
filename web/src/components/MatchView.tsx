import CopyButton from './CopyButton'
import Markdown from './Markdown'

const GAPS_HEADING = /^##\s+Missing or unclear\s*$/im

interface Gap {
  topic: string
  /** What the analysis found. */
  note: string
  /** What the user has to answer; empty when there is nothing to do. */
  todo: string
  /** Nothing in the profile covers it, marked "TODO (missing):". Otherwise partly covered. */
  missing: boolean
}

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

function parseGap(bullet: string): Gap {
  const at = bullet.indexOf('TODO')
  let note = (at < 0 ? bullet : bullet.slice(0, at)).trim()
  const todo = at < 0 ? '' : capitalise(bullet.slice(at).replace(/^TODO(\s*\(missing\))?:?\s*/, '').trim())
  // "Kotlin: not in the profile" is a topic and a note.
  const topic = note.match(/^([^:.]{1,60}):\s+/)
  if (topic) note = note.slice(topic[0].length)
  const missing = bullet.includes('TODO (missing)')
  return { topic: topic?.[1] ?? '', note: capitalise(note), todo, missing }
}

/** The text before the gaps section, its bullets, and the text after it. */
function split(text: string) {
  const heading = GAPS_HEADING.exec(text)
  if (!heading) return null
  const start = heading.index + heading[0].length
  const next = text.slice(start).search(/^##\s/m)
  const end = next < 0 ? text.length : start + next
  const body = text.slice(start, end).trim()
  // Anything other than a plain list is left to the normal Markdown view.
  if (!body.startsWith('- ') || body.split('\n').some((line) => line.trim() && !/^(- |\s)/.test(line))) return null
  const gaps = body.split(/^- /m).slice(1).map((b) => parseGap(b.replace(/\s*\n\s*/g, ' ').trim()))
  return { before: text.slice(0, heading.index), gaps, after: text.slice(end) }
}

const answerSheet = (jobId: number, gaps: Gap[]) =>
  [
    `Here are my answers to the open TODOs for job ${jobId}. Update data/profile/profile.md with them, then run /tailor-job ${jobId}. Skip any I left blank.`,
    ...gaps.map((g, i) => `${i + 1}. ${g.topic ? `${g.topic}: ` : ''}${g.todo}\nAnswer: `),
  ].join('\n\n')

export default function MatchView({ text, jobId }: { text: string; jobId: number }) {
  const parts = split(text)
  if (!parts) return <Markdown>{text}</Markdown>

  const open = parts.gaps.filter((g) => g.todo)
  const known = parts.gaps.filter((g) => !g.todo)
  const missing = open.filter((g) => g.missing).length

  return (
    <>
      <Markdown>{parts.before}</Markdown>
      <section className="gaps">
        <div className="gaps-head">
          <h2>Missing or unclear</h2>
          {open.length > 0 && <CopyButton text={answerSheet(jobId, open)} label="Copy answer sheet" />}
        </div>
        <p className="muted small">
          {open.length} {open.length === 1 ? 'question needs' : 'questions need'} your answer
          {open.length > 0 && `: ${missing} missing, ${open.length - missing} partly covered`}
          {known.length > 0 && ` · ${known.length} ${known.length === 1 ? 'gap' : 'gaps'} with nothing to answer`}
        </p>
        {open.length > 0 && (
          <ol className="gap-list">
            {open.map((g, i) => (
              <li key={i} className={g.missing ? 'gap missing' : 'gap'}>
                <span className="gap-number">{i + 1}</span>
                <div>
                  <h3>
                    {g.topic}
                    <span className="gap-level">{g.missing ? 'Missing' : 'Partial'}</span>
                  </h3>
                  {g.note && <div className="muted"><Markdown>{g.note}</Markdown></div>}
                  <div className="gap-todo">
                    <span>To do</span>
                    <Markdown>{g.todo}</Markdown>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
        {known.length > 0 && (
          <>
            <h3 className="gap-subhead">Good to know</h3>
            <dl className="gap-known">
              {known.map((g, i) => (
                <div key={i}>
                  <dt>{g.topic || 'Note'}</dt>
                  <dd><Markdown>{g.note}</Markdown></dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </section>
      <Markdown>{parts.after}</Markdown>
    </>
  )
}
