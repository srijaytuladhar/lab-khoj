// Runs when Claude Code starts in this project (see .claude/settings.json).
// If the remote branch has commits this clone lacks, it prints a note for Claude, which then asks the user.
// Silent when up to date, offline, or not a git clone. It never changes anything.
import { execFileSync } from 'node:child_process'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', timeout: 8000, stdio: ['ignore', 'pipe', 'ignore'] }).trim()

try {
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD')
  const upstream = git('rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}') // e.g. origin/master
  git('fetch', '--quiet', upstream.split('/')[0])
  const behind = Number(git('rev-list', '--count', `HEAD..${upstream}`))
  if (!behind) process.exit(0)
  const titles = git('log', '--format=- %s', '-n', '8', `HEAD..${upstream}`)
  const ahead = Number(git('rev-list', '--count', `${upstream}..HEAD`))
  console.log(`UPDATE AVAILABLE for Lab Khoj: branch "${branch}" is ${behind} commit${behind === 1 ? '' : 's'} behind ${upstream}${ahead ? ` and has ${ahead} local commit${ahead === 1 ? '' : 's'} not on the remote` : ''}.
New commits (newest first, at most 8):
${titles}

Before doing anything else this session, tell the user an update is available, show those commit titles, and ask whether to update. Do NOT update unless the user says yes. If they say yes, follow .claude/commands/update.md (the /update command). If they say no, carry on and do not ask again this session.`)
} catch {
  // Offline, no upstream, or git missing: say nothing.
}
