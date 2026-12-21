// Builds the prompts the Prompt page offers. Pure functions: no I/O, so they are easy to read and check.

export const COUNTRIES = [
  { code: 'AU', name: 'Australia' },
  { code: 'US', name: 'United States' },
  { code: 'CA', name: 'Canada' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'IE', name: 'Ireland' },
  { code: 'DE', name: 'Germany' },
  { code: 'NL', name: 'Netherlands' },
  { code: 'SE', name: 'Sweden' },
  { code: 'CH', name: 'Switzerland' },
  { code: 'DK', name: 'Denmark' },
  { code: 'FI', name: 'Finland' },
  { code: 'NO', name: 'Norway' },
  { code: 'SG', name: 'Singapore' },
  { code: 'HK', name: 'Hong Kong' },
  { code: 'JP', name: 'Japan' },
  { code: 'KR', name: 'South Korea' },
  { code: 'NZ', name: 'New Zealand' },
  { code: 'AE', name: 'United Arab Emirates' },
  { code: 'QA', name: 'Qatar' },
  { code: 'SA', name: 'Saudi Arabia' },
  { code: 'IN', name: 'India' },
] as const

export interface ProfileFacts {
  /** The research direction the applicant stated, or else the research interests. */
  topic: string
}

function section(markdown: string, heading: string) {
  const lines = markdown.split('\n')
  const start = lines.findIndex((l) => new RegExp(`^##\\s+${heading}\\b`, 'i').test(l))
  if (start < 0) return ''
  const end = lines.findIndex((l, i) => i > start && /^##\s/.test(l))
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n').trim()
}

/** A profile counts as set once it names the applicant; a bare placeholder does not. */
export function profileIsSet(markdown: string | undefined) {
  return !!markdown && /^-\s*Name:\s*(?!TODO)\S/im.test(markdown)
}

export function readProfile(markdown: string): ProfileFacts {
  const goal = section(markdown, 'Goal')
  const direction = /Research direction:\s*(.+)/i.exec(goal)?.[1]?.replace(/\s*\(.*?\)\s*$/, '').trim()
  const interests = section(markdown, 'Research interests').replace(/^[-*]\s+/gm, '').replace(/\s*\n\s*/g, ' ').trim()
  return { topic: direction || interests }
}

const countryLabel = (country: string) => country.trim() || 'the country I choose'

export function phdPrompt({ country, topic }: { country: string; topic: string }) {
  const place = countryLabel(country)
  return `Find PhD supervisors in ${place} for me.

Research topic (from my profile): ${topic.trim() || 'TODO: add a research topic'}

Use my profile (data/profile/profile.md) for my background, constraints and funding needs.

Steps:
1. Search the web for professors at universities in ${place} whose work from the last two to three years matches this topic and who could supervise a PhD with the funding my profile asks for.
2. Return up to 10 of the best matches as a table: University | Professor | email | lab url | the recent paper or project that matches, with its source link.
3. Take each email and lab page from the university's own site. If you cannot verify something, write TODO: and say what is missing. Never guess an email address, a paper or a funding claim.
4. Leave out anyone who is not taking students or who is not based in ${place}.
5. Do not create records yet. Show me the table and wait for me to choose. For each one I approve, run /new-app University | Professor | email | lab url.
6. Never send an email or submit an application.`
}

export function connectionPrompt({ country, jobs, countryCode }: { country: string; jobs: string[]; countryCode: string }) {
  const place = countryLabel(country)
  const roles = jobs.length ? jobs.join(', ') : 'TODO: add the jobs I want'
  return `Find people on LinkedIn in ${place} who can help me get a job as: ${roles}.

Use my profile (data/profile/profile.md) for my background.

Steps:
1. Search the web for recruiters and talent acquisition staff, and for engineers and hiring managers, at companies in ${place} that hire for these roles.
2. Return up to 15 people as a table: Name | Company and role | LinkedIn URL | why they fit, with the source of each fact.
3. Use public pages only. Never invent a person or a URL. If you cannot find a profile URL, use a LinkedIn people-search link and say in the notes that it is a search, not a profile.
4. Skip anyone already on my board: check with npm run lk -- connections.
5. Show me the table first. For each person I approve, run:
   npm run lk -- add-connection --person "Name" --role "Role @ Company" --country ${countryCode || 'XX'} --url "URL" --notes "Source: ..."
6. Never send a message or a connection request.`
}
