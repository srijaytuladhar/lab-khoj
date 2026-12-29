// Turns a markdown CV or proposal into LaTeX in the applicant's own layout and compiles it with MiKTeX / TeX Live.
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

export type TexMeta = { university?: string; professor?: string; department?: string; email?: string; phone?: string }

const SPECIAL: Record<string, string> = {
  '\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', '$': '\\$', '&': '\\&', '#': '\\#', '%': '\\%', _: '\\_',
  '~': '\\textasciitilde{}', '^': '\\textasciicircum{}', '<': '\\textless{}', '>': '\\textgreater{}',
  '|': '\\textbar{}', 'ε': '$\\varepsilon$', 'δ': '$\\delta$', '≤': '$\\le$', '≥': '$\\ge$', '→': '$\\to$',
  '×': '$\\times$', '≈': '$\\approx$',
}
const escape = (text: string) => text.replace(/[\\{}$&#%_~^<>|εδ≤≥→×≈]/g, (c) => SPECIAL[c])
const url = (u: string) => u.replace(/[\\{}]/g, '').replace(/[#%]/g, '\\$&')

/** Inline markdown: links, bare URLs, bold, italic, code. */
function inline(text: string): string {
  const token = /\[([^\]]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s)]+[^\s).,;])|\*\*(.+?)\*\*|\*(.+?)\*|`([^`]+)`/
  const m = token.exec(text)
  if (!m) return escape(text)
  const [all, label, href, bare, bold, italic, code] = m
  const body = label ? `\\href{${url(href)}}{${inline(label)}}`
    : bare ? `\\url{${url(bare)}}`
    : bold ? `\\textbf{${inline(bold)}}`
    : italic ? `\\emph{${inline(italic)}}`
    : `\\texttt{${escape(code)}}`
  return escape(text.slice(0, m.index)) + body + inline(text.slice(m.index + all.length))
}

function blocks(lines: string[]): string {
  const out: string[] = []
  let references = false
  for (let i = 0; i < lines.length; ) {
    const line = lines[i]
    const heading = /^(#{2,4})\s+(.*)$/.exec(line)
    const item = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(line)
    if (!line.trim()) i++
    else if (heading) {
      const [, marks, title] = heading
      references = /^references$/i.test(title.trim())
      const command = marks.length > 2 ? 'subsection*' : references ? 'section*' : 'section'
      out.push(`\\${command}{${inline(title)}}`)
      i++
    } else if (item) {
      const env = /\d/.test(item[2]) ? 'enumerate' : 'itemize'
      const items: string[] = []
      for (; i < lines.length; i++) {
        const next = /^\s*([-*]|\d+\.)\s+(.*)$/.exec(lines[i])
        if (next) items.push(next[2])
        else if (/^\s+\S/.test(lines[i])) items[items.length - 1] += ` ${lines[i].trim()}`
        else break
      }
      out.push(references
        ? `\\begin{description}[leftmargin=0pt,labelsep=0pt,itemsep=2.5pt,font=\\normalfont]\n${items.map((t) => `\\item[] ${inline(t)}`).join('\n')}\n\\end{description}`
        : `\\begin{${env}}\n${items.map((t) => `\\item ${inline(t)}`).join('\n')}\n\\end{${env}}`)
    } else if (line.startsWith('|')) {
      const rows: string[][] = []
      for (; i < lines.length && lines[i].startsWith('|'); i++) {
        if (!/^[|\s:-]+$/.test(lines[i])) rows.push(lines[i].trim().replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim())))
      }
      const [head, ...body] = rows
      const row = (cells: string[]) => `${cells.join(' & ')} \\\\`
      out.push(`\\begin{tabularx}{\\textwidth}{@{}p{3.2cm}${'X'.repeat(head.length - 1)}@{}}\n\\toprule\n${row(head.map((c) => `\\textbf{${c}}`))}\n\\midrule\n${body.map(row).join('\n')}\n\\bottomrule\n\\end{tabularx}`)
    } else {
      const text: string[] = []
      for (; i < lines.length && lines[i].trim() && !/^(#{2,4}\s|\||\s*([-*]|\d+\.)\s)/.test(lines[i]); i++) text.push(lines[i].trim())
      // A heading level this layout does not use would loop forever without this.
      if (!text.length) text.push(lines[i++])
      out.push(inline(text.join(' ')))
    }
  }
  return out.join('\n\n')
}

export function proposalTex(markdown: string, meta: TexMeta) {
  const lines = markdown.replace(/\r/g, '').split('\n')
  const title = lines.find((l) => l.startsWith('# '))?.slice(2).trim() ?? 'Research Proposal'
  const start = lines.findIndex((l) => l.startsWith('## '))
  const author = lines.slice(0, start).find((l) => l.trim() && !l.startsWith('# '))?.trim() ?? ''
  const contact = [meta.email && `\\href{mailto:${url(meta.email)}}{${escape(meta.email)}}`, meta.phone && escape(meta.phone)].filter(Boolean)
  const rows = [
    ['Applicant', `${escape(author)}${contact.length ? ` \\;(${contact.join(' \\;\\textbar\\; ')})` : ''}`],
    ['Degree Sought', 'Doctor of Philosophy (Computer Science)'],
    ['Target Institution', escape(meta.university ?? '')],
    ['School or Institute', escape(meta.department ?? '')],
    ['Proposed Supervisor', escape(meta.professor ?? '')],
  ].filter(([, value]) => value)

  return String.raw`\documentclass[10.5pt,a4paper]{article}

\usepackage[margin=2.0cm]{geometry}
\usepackage[T1]{fontenc}
\usepackage{lmodern}
\usepackage[dvipsnames]{xcolor}
\usepackage{enumitem}
\usepackage{titlesec}
\usepackage{tabularx}
\usepackage{booktabs}
\usepackage{needspace}
\usepackage[colorlinks=true,urlcolor=NavyBlue,linkcolor=NavyBlue]{hyperref}
\usepackage{fancyhdr}

\setlength{\parindent}{0pt}
\setlength{\parskip}{5pt}
\linespread{1.06}
\renewcommand{\arraystretch}{1.18}
\setlength{\emergencystretch}{3em}

\titleformat{\section}{\large\bfseries\color{NavyBlue}}{\thesection.}{0.5em}{}
\titlespacing*{\section}{0pt}{11pt}{3pt}
\titleformat{\subsection}{\normalsize\bfseries}{}{0pt}{}
\titlespacing*{\subsection}{0pt}{7pt}{2pt}

\setlist[itemize]{leftmargin=1.25em,itemsep=1.5pt,topsep=1.5pt,parsep=0pt}
\setlist[enumerate]{leftmargin=1.45em,itemsep=1.5pt,topsep=1.5pt,parsep=0pt}

\pagestyle{fancy}
\fancyhf{}
\renewcommand{\headrulewidth}{0pt}
\rhead{\footnotesize\textcolor{gray}{PhD Research Proposal -- ` + escape(author) + String.raw`}}
\cfoot{\small\thepage}

\begin{document}

\begin{center}
  {\Large\bfseries ` + inline(title) + String.raw`\par}\vspace{8pt}
  {\large PhD Research Proposal}
\end{center}

\vspace{1pt}
\begin{tabularx}{\textwidth}{@{}p{4.2cm}X@{}}
` + rows.map(([label, value]) => `  \\textbf{${label}} & ${value} \\\\`).join('\n') + String.raw`
\end{tabularx}
\vspace{2pt}
\hrule

` + blocks(lines.slice(start)) + '\n\n\\end{document}\n'
}

export const DATES = /^(.*?),\s*((?:[A-Z][a-z]{2} )?\d{4}(?:\s*–\s*(?:(?:[A-Z][a-z]{2} )?\d{4}|present))?)$/

/** CV body: "**Title**, dates" lines become entries, and fully labelled lists become a two-column table. */
function cvBlocks(lines: string[]): string {
  const out: string[] = []
  for (let i = 0; i < lines.length; ) {
    const line = lines[i].trim()
    const entry = line.startsWith('*') && !line.startsWith('* ') ? DATES.exec(line) : null
    if (!line) i++
    else if (line.startsWith('## ')) {
      out.push(`\\section{${inline(line.slice(3))}}`)
      i++
    } else if (entry) {
      out.push(`\\entry{${inline(entry[1])}}{${escape(entry[2])}}`)
      i++
    } else if (line.startsWith('- ')) {
      const items: string[] = []
      for (; i < lines.length && lines[i].startsWith('- '); i++) items.push(lines[i].slice(2))
      const labelled = items.map((item) => /^\*\*(.+?):\*\*\s*(.*)$/.exec(item))
      out.push(labelled.every(Boolean)
        ? `\\begin{tabularx}{\\textwidth}{@{}p{5.2cm}X@{}}\n${labelled.map((m) => `\\textbf{${inline(m![1])}} & ${inline(m![2])} \\\\`).join('\n')}\n\\end{tabularx}`
        : `\\begin{itemize}\n${items.map((t) => `\\item ${inline(t)}`).join('\n')}\n\\end{itemize}`)
    } else {
      out.push(`${inline(line)}\\par\\vspace{3pt}`)
      i++
    }
  }
  return out.join('\n\n')
}

export const PHD_HEADLINE = 'PhD applicant in Computer Science | Privacy-preserving federated learning for fraud detection in real-time account-to-account payments'

export function cvTex(markdown: string, headline = PHD_HEADLINE.replace('|', '\\textbar{}')) {
  const lines = markdown.replace(/\r/g, '').split('\n')
  const name = lines.find((l) => l.startsWith('# '))?.slice(2).trim() ?? 'Curriculum Vitae'
  const start = lines.findIndex((l) => l.startsWith('## '))
  const contact = lines.slice(0, start).filter((l) => l.trim() && !l.startsWith('# ')).join(' · ')

  return String.raw`\documentclass[10.5pt,a4paper]{article}

\usepackage[margin=1.9cm]{geometry}
\usepackage[T1]{fontenc}
\usepackage{lmodern}
\usepackage[dvipsnames]{xcolor}
\usepackage{enumitem}
\usepackage{titlesec}
\usepackage{tabularx}
\usepackage{needspace}
\usepackage{booktabs}
\usepackage[colorlinks=true,urlcolor=NavyBlue,linkcolor=NavyBlue]{hyperref}

\pagestyle{empty}
\setlength{\parindent}{0pt}
\setlength{\parskip}{0pt}
\renewcommand{\arraystretch}{1.15}
\setlength{\emergencystretch}{3em}

\titleformat{\section}{\large\bfseries\scshape\color{NavyBlue}}{}{0pt}{}[\vspace{2pt}\titlerule]
\titlespacing*{\section}{0pt}{11pt}{5pt}

\setlist[itemize]{leftmargin=1.2em,itemsep=1.5pt,topsep=2pt,parsep=0pt}

\newcommand{\entry}[2]{\Needspace{5\baselineskip}\vspace{4pt}\noindent\begin{tabularx}{\textwidth}{@{}Xr@{}}#1 & #2\end{tabularx}\par\vspace{1pt}}

\begin{document}

\begin{center}
  {\Huge\bfseries ` + escape(name) + String.raw`\par}\vspace{6pt}
  {\large ` + headline + String.raw`\par}\vspace{6pt}
  ` + contact.split(' · ').map((part) => `\\mbox{${inline(part.trim())}}`).join(' \\;\\textbar\\; ') + String.raw`
\end{center}

` + cvBlocks(lines.slice(start)) + '\n\n\\end{document}\n'
}

/** A cover letter: name and contact line as in the CV, then the letter as plain paragraphs. */
export function letterTex(markdown: string) {
  const lines = markdown.replace(/\r/g, '').split('\n')
  const name = lines.find((l) => l.startsWith('# '))?.slice(2).trim() ?? ''
  const headEnd = lines.findIndex((l) => l.trim() && !l.startsWith('# '))
  const contact = headEnd >= 0 ? lines[headEnd].trim() : ''
  const body = lines.slice(headEnd >= 0 ? headEnd + 1 : 1)

  return String.raw`\documentclass[11pt,a4paper]{article}

\usepackage[margin=2.3cm]{geometry}
\usepackage[T1]{fontenc}
\usepackage{lmodern}
\usepackage[dvipsnames]{xcolor}
\usepackage[colorlinks=true,urlcolor=NavyBlue,linkcolor=NavyBlue]{hyperref}

\pagestyle{empty}
\setlength{\parindent}{0pt}
\setlength{\parskip}{9pt}
\linespread{1.08}
\setlength{\emergencystretch}{3em}

\begin{document}

{\LARGE\bfseries ` + escape(name) + String.raw`\par}\vspace{3pt}
{\small ` + contact.split(' · ').map((part) => `\\mbox{${inline(part.trim())}}`).join(' \\;\\textbar\\; ') + String.raw`\par}
\vspace{2pt}\noindent\rule{\textwidth}{0.4pt}

\vspace{6pt}
` + blocks(body) + '\n\n\\end{document}\n'
}

/** A server started before MiKTeX was installed has no pdflatex on its PATH, so look in the usual per-user and system folders too. */
function findPdflatex(): string {
  const local = process.env.LOCALAPPDATA
  const candidates = [
    local && path.join(local, 'Programs', 'MiKTeX', 'miktex', 'bin', 'x64', 'pdflatex.exe'),
    process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'MiKTeX', 'miktex', 'bin', 'x64', 'pdflatex.exe'),
  ]
  return candidates.find((c): c is string => !!c && fs.existsSync(c)) ?? 'pdflatex'
}

export async function compileTex(tex: string) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lk-tex-'))
  try {
    fs.writeFileSync(path.join(dir, 'document.tex'), tex)
    try {
      await promisify(execFile)(findPdflatex(), ['-interaction=nonstopmode', '-halt-on-error', '-no-shell-escape', 'document.tex'], { cwd: dir, timeout: 120_000 })
    } catch (error) {
      const log = path.join(dir, 'document.log')
      const reason = fs.existsSync(log) ? /^!.*$/m.exec(fs.readFileSync(log, 'utf8'))?.[0] : undefined
      throw new Error(reason ?? `pdflatex could not run: ${(error as Error).message}`)
    }
    return fs.readFileSync(path.join(dir, 'document.pdf'))
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
