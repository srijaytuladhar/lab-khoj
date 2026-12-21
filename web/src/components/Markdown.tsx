import { Children, type ElementType, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

// "TODO:" up to the end of its sentence (a full stop followed by a space) or of the text.
const TODO = /(TODO:?.*?(?:\.(?=\s)|$))/s

/** Marks every unresolved TODO so it cannot be missed before a document is sent. */
function mark(children: ReactNode): ReactNode {
  return Children.map(children, (child) => {
    if (typeof child !== 'string' || !child.includes('TODO')) return child
    return child.split(TODO).map((part, i) => (i % 2 ? <mark key={i} className="todo">{part}</mark> : part))
  })
}

const wrap = (Tag: ElementType) =>
  function Marked({ node: _node, children, ...props }: { node?: unknown; children?: ReactNode }) {
    return <Tag {...props}>{mark(children)}</Tag>
  }

const TAGS = ['p', 'li', 'td', 'th', 'h1', 'h2', 'h3', 'h4', 'strong', 'em'] as const
const marked: Record<string, ElementType> = Object.fromEntries(TAGS.map((tag) => [tag, wrap(tag)]))

export default function Markdown({ children }: { children: string }) {
  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{ ...marked, a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noreferrer" /> }}
      >
        {children}
      </ReactMarkdown>
    </div>
  )
}
