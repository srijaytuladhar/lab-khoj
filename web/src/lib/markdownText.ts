/** Markdown → the plain text you would paste into an email. */
export function toPlain(markdown: string) {
  return markdown
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label: string, url: string) => {
      const target = url.replace(/^mailto:/, '')
      // A link whose text is its own address is written once, not "address (address)".
      const bare = (value: string) => value.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '')
      return bare(label) === bare(target) ? label : `${label} (${target})`
    })
    .replace(/<((?:https?:|mailto:)[^>]+)>/g, (_, url: string) => url.replace(/^mailto:/, ''))
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/(\*\*|__)(?=\S)(.+?)(?<=\S)\1/g, '$2')
    .replace(/(?<![\w*])\*(?=\S)([^*\n]+?)(?<=\S)\*(?![\w*])/g, '$1')
    .replace(/(?<!\w)_(?=\S)([^_\n]+?)(?<=\S)_(?!\w)/g, '$1')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/(\\| {2,})$/gm, '')
    .replace(/\\([\\`*_{}[\]()#+\-.!])/g, '$1')
}

const MINOR = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'in', 'nor', 'of', 'on', 'or', 'the', 'to', 'via', 'vs', 'with'])

/** "private learning for account-to-account fraud" → "Private Learning for Account-to-Account Fraud". */
export function titleCase(text: string) {
  const words = text.split(' ')
  return words
    .map((word, i) => {
      // A colon or dash starts a new phrase, so the next word is capitalised even if minor.
      const opens = i === 0 || i === words.length - 1 || /[:–—-]$/.test(words[i - 1]!)
      return word
        .split('-')
        .map((part, j) => {
          // Leave names and acronyms (PhD, UPI, arXiv) and symbols such as the f in "f-differential".
          if (/\p{Lu}/u.test(part) || (part.length === 1 && word.includes('-'))) return part
          if (MINOR.has(part.replace(/\W+$/, '')) && !(opens && j === 0)) return part
          return part.replace(/\p{L}/u, (letter) => letter.toUpperCase())
        })
        .join('-')
    })
    .join(' ')
}

/** First non-blank line is "Subject: …"; the rest is the body. */
export function parseEmail(text: string) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const first = lines.findIndex((line) => line.trim())
  const match = lines[first]?.match(/^\s*(?:\*\*)?Subject\s*:(?:\*\*)?\s*(.*)$/i)
  if (!match) return { subject: '', body: text.trim() }
  return { subject: titleCase(toPlain(match[1]!).trim()), body: lines.slice(first + 1).join('\n').trim() }
}
