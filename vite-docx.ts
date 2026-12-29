// Turns a markdown CV or proposal into a Word document that follows the same layout rules as vite-latex.ts.
import { zip } from './vite-backup'
import { DATES, PHD_HEADLINE, type TexMeta } from './vite-latex'

const NAVY = '1F3A68'
const PAGE_WIDTH = 11906 // A4, in twentieths of a point

// XML 1.0 has no way to hold most control characters, and Word refuses the whole file over one.
const xml = (text: string) =>
  text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

type Style = { bold?: boolean; italic?: boolean; code?: boolean; link?: boolean; size?: number; color?: string; smallCaps?: boolean }
type Paragraph = {
  style?: 'Title' | 'Heading1' | 'Heading2' | 'ListParagraph'
  list?: number
  align?: 'center'
  keepNext?: boolean
  rule?: boolean
  rightTab?: number
  before?: number
  after?: number
}

function run(text: string, s: Style = {}) {
  const props = [
    s.link && '<w:rStyle w:val="Hyperlink"/>',
    s.code && '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>',
    s.bold && '<w:b/>',
    s.italic && '<w:i/>',
    s.smallCaps && '<w:smallCaps/>',
    s.color && `<w:color w:val="${s.color}"/>`,
    s.size && `<w:sz w:val="${s.size * 2}"/><w:szCs w:val="${s.size * 2}"/>`,
  ].filter(Boolean).join('')
  return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}<w:t xml:space="preserve">${xml(text)}</w:t></w:r>`
}

function paragraph(content: string, p: Paragraph = {}) {
  const spacing = p.before !== undefined || p.after !== undefined
    ? `<w:spacing${p.before !== undefined ? ` w:before="${p.before * 20}"` : ''}${p.after !== undefined ? ` w:after="${p.after * 20}"` : ''}/>`
    : ''
  const props = [
    p.style && `<w:pStyle w:val="${p.style}"/>`,
    p.keepNext && '<w:keepNext/>',
    p.list && `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${p.list}"/></w:numPr>`,
    p.rule && '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="4" w:color="808080"/></w:pBdr>',
    p.rightTab && `<w:tabs><w:tab w:val="right" w:pos="${p.rightTab}"/></w:tabs>`,
    spacing,
    p.align && `<w:jc w:val="${p.align}"/>`,
  ].filter(Boolean).join('')
  return `<w:p>${props ? `<w:pPr>${props}</w:pPr>` : ''}${content}</w:p>`
}

/** A borderless label column, or a ruled table when the markdown had a header row. */
function table(rows: string[][], width: number, first: number, ruled = false) {
  const columns = rows[0].length
  const rest = Math.floor((width - first) / Math.max(1, columns - 1))
  const widths = columns === 1 ? [width] : [first, ...Array<number>(columns - 1).fill(rest)]
  const border = (side: string) => `<w:${side} w:val="${ruled && side !== 'left' && side !== 'right' && side !== 'insideV' ? 'single' : 'nil'}" w:sz="6" w:color="808080"/>`
  const cell = (content: string, i: number) =>
    `<w:tc><w:tcPr><w:tcW w:w="${widths[i] ?? rest}" w:type="dxa"/></w:tcPr>${paragraph(content, { after: 2 })}</w:tc>`
  return `<w:tbl><w:tblPr><w:tblW w:w="${width}" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows.map((cells) => `<w:tr>${cells.map(cell).join('')}</w:tr>`).join('')}</w:tbl>`
}

/** Collects the links and numbered lists that the body refers to, so the package can declare them. */
function builder() {
  const links: string[] = []
  const numbered: number[] = []

  function link(href: string, content: string) {
    links.push(href)
    return `<w:hyperlink r:id="link${links.length}">${content}</w:hyperlink>`
  }

  /** Inline markdown: links, bare URLs, bold, italic, code. */
  function inline(text: string, style: Style = {}): string {
    const token = /\[([^\]]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s)]+[^\s).,;])|\*\*(.+?)\*\*|\*(.+?)\*|`([^`]+)`/
    const m = token.exec(text)
    if (!m) return text ? run(text, style) : ''
    const [all, label, href, bare, bold, italic, code] = m
    const body = label ? link(href, inline(label, { ...style, link: true }))
      : bare ? link(bare, run(bare, { ...style, link: true }))
      : bold ? inline(bold, { ...style, bold: true })
      : italic ? inline(italic, { ...style, italic: true })
      : run(code, { ...style, code: true })
    return (m.index ? run(text.slice(0, m.index), style) : '') + body + inline(text.slice(m.index + all.length), style)
  }

  const bullets = (items: string[]) => items.map((item) => paragraph(inline(item), { style: 'ListParagraph', list: 1 })).join('')

  /** Each numbered list gets its own id, so that it starts again at 1. */
  function numbers(items: string[]) {
    const id = numbered.length + 2
    numbered.push(id)
    return items.map((item) => paragraph(inline(item), { style: 'ListParagraph', list: id })).join('')
  }

  return { links, numbered, inline, bullets, numbers }
}

type Builder = ReturnType<typeof builder>

function pack(b: Builder, body: string, margin: number, header = '') {
  const ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const type = 'application/vnd.openxmlformats-officedocument.wordprocessingml'
  const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  const twips = Math.round(margin * 567)

  // Only the proposal has a running head and page numbers, as in its PDF.
  const extras = header
    ? [
      ['header', `<w:hdr ${ns}>${paragraph(run(header, { size: 9, color: '808080' }), { after: 0 }).replace('</w:pPr>', '<w:jc w:val="right"/></w:pPr>')}</w:hdr>`],
      ['footer', `<w:ftr ${ns}>${paragraph('<w:fldSimple w:instr=" PAGE "><w:r><w:t>1</w:t></w:r></w:fldSimple>', { align: 'center', after: 0 })}</w:ftr>`],
    ]
    : []

  const heading = (id: string, name: string, level: number, size: number, color: string, before: number, after: number) =>
    `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${before}" w:after="${after}"/><w:outlineLvl w:val="${level}"/></w:pPr><w:rPr><w:b/><w:color w:val="${color}"/><w:sz w:val="${size}"/></w:rPr></w:style>`

  const styles = `<w:styles ${ns}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Calibri"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="80" w:line="252" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="120"/><w:jc w:val="center"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style>
${heading('Heading1', 'heading 1', 0, 26, NAVY, 220, 80)}
${heading('Heading2', 'heading 2', 1, 22, '000000', 140, 40)}
<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="30"/></w:pPr></w:style>
<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="006EB8"/></w:rPr></w:style></w:styles>`

  const list = (id: number, format: string, text: string) =>
    `<w:abstractNum w:abstractNumId="${id}"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="${format}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="270"/></w:pPr></w:lvl></w:abstractNum>`
  const numbering = `<w:numbering ${ns}>${list(0, 'bullet', '•')}${list(1, 'decimal', '%1.')}<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>${b.numbered.map((id) => `<w:num w:numId="${id}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`).join('')}</w:numbering>`

  const references = extras.map(([name]) => `<w:${name}Reference w:type="default" r:id="${name}"/>`).join('')
  const document = `<w:document ${ns}><w:body>${body}<w:sectPr>${references}<w:pgSz w:w="${PAGE_WIDTH}" w:h="16838"/><w:pgMar w:top="${twips}" w:right="${twips}" w:bottom="${twips}" w:left="${twips}" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`

  const relationship = (id: string, kind: string, target: string, external = false) =>
    `<Relationship Id="${id}" Type="${rel}/${kind}" Target="${xml(target)}"${external ? ' TargetMode="External"' : ''}/>`
  const relationships = (entries: string[]) => `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${entries.join('')}</Relationships>`
  const override = (name: string, kind: string) => `<Override PartName="/word/${name}.xml" ContentType="${type}.${kind}+xml"/>`

  const parts: [string, string][] = [
    ['[Content_Types].xml', `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${override('document', 'document.main')}${override('styles', 'styles')}${override('numbering', 'numbering')}${extras.map(([name]) => override(name, name)).join('')}</Types>`],
    ['_rels/.rels', relationships([relationship('document', 'officeDocument', 'word/document.xml')])],
    ['word/_rels/document.xml.rels', relationships([
      relationship('styles', 'styles', 'styles.xml'),
      relationship('numbering', 'numbering', 'numbering.xml'),
      ...extras.map(([name]) => relationship(name, name, `${name}.xml`)),
      ...b.links.map((href, i) => relationship(`link${i + 1}`, 'hyperlink', href, true)),
    ])],
    ['word/document.xml', document],
    ['word/styles.xml', styles],
    ['word/numbering.xml', numbering],
    ...extras.map(([name, content]): [string, string] => [`word/${name}.xml`, content]),
  ]
  return zip(parts.map(([name, content]) => ({ name, body: Buffer.from(declaration + content) })))
}

/** Proposal body: the same block rules as the PDF, where consecutive lines are one paragraph. */
function blocks(b: Builder, lines: string[], width: number): string {
  const out: string[] = []
  let section = 0
  for (let i = 0; i < lines.length; ) {
    const line = lines[i]
    const heading = /^(#{2,4})\s+(.*)$/.exec(line)
    const item = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(line)
    if (!line.trim()) i++
    else if (heading) {
      const [, marks, title] = heading
      const main = marks.length === 2
      const number = main && !/^references$/i.test(title.trim()) ? `${++section}. ` : ''
      out.push(paragraph((number ? run(number) : '') + b.inline(title), { style: main ? 'Heading1' : 'Heading2' }))
      i++
    } else if (item) {
      const items: string[] = []
      for (; i < lines.length; i++) {
        const next = /^\s*([-*]|\d+\.)\s+(.*)$/.exec(lines[i])
        if (next) items.push(next[2])
        else if (/^\s+\S/.test(lines[i])) items[items.length - 1] += ` ${lines[i].trim()}`
        else break
      }
      // References are listed without bullets or numbers.
      const references = lines.slice(0, i).filter((l) => l.startsWith('## ')).at(-1)?.slice(3).trim().toLowerCase() === 'references'
      out.push(references ? items.map((t) => paragraph(b.inline(t))).join('') : /\d/.test(item[2]) ? b.numbers(items) : b.bullets(items))
    } else if (line.startsWith('|')) {
      const rows: string[][] = []
      for (; i < lines.length && lines[i].startsWith('|'); i++) {
        if (!/^[|\s:-]+$/.test(lines[i])) rows.push(lines[i].trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()))
      }
      if (!rows.length) continue
      const cells = rows.map((row, r) => row.map((c) => b.inline(c, { bold: r === 0 })))
      // Word merges two tables that touch, so each one is followed by a paragraph.
      out.push(table(cells, width, 1800, true) + paragraph('', { after: 0 }))
    } else {
      const text: string[] = []
      for (; i < lines.length && lines[i].trim() && !/^(#{2,4}\s|\||\s*([-*]|\d+\.)\s)/.test(lines[i]); i++) text.push(lines[i].trim())
      if (!text.length) text.push(lines[i++])
      out.push(paragraph(b.inline(text.join(' '))))
    }
  }
  return out.join('')
}

export function proposalDocx(markdown: string, meta: TexMeta) {
  const b = builder()
  const margin = 2
  const width = PAGE_WIDTH - 2 * Math.round(margin * 567)
  const lines = markdown.replace(/\r/g, '').split('\n')
  const title = lines.find((l) => l.startsWith('# '))?.slice(2).trim() ?? 'Research Proposal'
  const start = lines.findIndex((l) => l.startsWith('## '))
  const author = lines.slice(0, start).find((l) => l.trim() && !l.startsWith('# '))?.trim() ?? ''
  const contact = [
    meta.email && b.inline(`[${meta.email}](mailto:${meta.email})`),
    meta.phone && run(meta.phone),
  ].filter(Boolean)
  const rows = [
    ['Applicant', run(author) + (contact.length ? run('  (') + contact.join(run('  |  ')) + run(')') : '')],
    ['Degree Sought', run('Doctor of Philosophy (Computer Science)')],
    ['Target Institution', meta.university ? run(meta.university) : ''],
    ['School or Institute', meta.department ? run(meta.department) : ''],
    ['Proposed Supervisor', meta.professor ? run(meta.professor) : ''],
  ].filter(([, value]) => value)

  const body = paragraph(b.inline(title), { style: 'Title' })
    + paragraph(run('PhD Research Proposal', { size: 12 }), { align: 'center', after: 10 })
    + table(rows.map(([label, value]) => [run(label, { bold: true }), value]), width, 2400)
    + paragraph('', { rule: true, after: 6 })
    + blocks(b, lines.slice(start), width)
  return pack(b, body, margin, `PhD Research Proposal – ${author}`)
}

export function cvDocx(markdown: string, headline = PHD_HEADLINE) {
  const b = builder()
  const margin = 1.9
  const width = PAGE_WIDTH - 2 * Math.round(margin * 567)
  const lines = markdown.replace(/\r/g, '').split('\n')
  const name = lines.find((l) => l.startsWith('# '))?.slice(2).trim() ?? 'Curriculum Vitae'
  const start = lines.findIndex((l) => l.startsWith('## '))
  const contact = lines.slice(0, start).filter((l) => l.trim() && !l.startsWith('# ')).join(' · ')

  const out = [
    paragraph(run(name, { size: 24 }), { style: 'Title' }),
    paragraph(run(headline, { size: 12 }), { align: 'center' }),
    paragraph(contact.split(' · ').map((part) => b.inline(part.trim())).join(run('  |  ')), { align: 'center' }),
  ]
  const rest = lines.slice(start)
  for (let i = 0; i < rest.length; ) {
    const line = rest[i].trim()
    const entry = line.startsWith('*') && !line.startsWith('* ') ? DATES.exec(line) : null
    if (!line) i++
    else if (line.startsWith('## ')) {
      out.push(paragraph(b.inline(line.slice(3), { smallCaps: true }), { style: 'Heading1', rule: true }))
      i++
    } else if (entry) {
      // The dates sit at the right margin, on the same line as the title.
      out.push(paragraph(`${b.inline(entry[1])}<w:r><w:tab/></w:r>${run(entry[2])}`, { keepNext: true, rightTab: width, before: 5, after: 2 }))
      i++
    } else if (line.startsWith('- ')) {
      const items: string[] = []
      for (; i < rest.length && rest[i].startsWith('- '); i++) items.push(rest[i].slice(2))
      const labelled = items.map((item) => /^\*\*(.+?):\*\*\s*(.*)$/.exec(item))
      out.push(labelled.every(Boolean)
        ? table(labelled.map((m) => [b.inline(m![1], { bold: true }), b.inline(m![2])]), width, 2950) + paragraph('', { after: 0 })
        : b.bullets(items))
    } else {
      out.push(paragraph(b.inline(line)))
      i++
    }
  }
  return pack(b, out.join(''), margin)
}
