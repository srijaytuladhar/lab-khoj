// Prints a .docx file as markdown so Claude Code can read it.
import mammoth from 'mammoth'

const file = process.argv[2]
if (!file) {
  console.error('Usage: node scripts/docx-text.mjs <file.docx>')
  process.exit(1)
}
const { value } = await mammoth.convertToMarkdown(
  { path: file },
  { convertImage: mammoth.images.imgElement(async () => ({ src: '' })) },
)
console.log(value.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\\([\\`*_{}[\]()#+\-.!])/g, '$1'))
