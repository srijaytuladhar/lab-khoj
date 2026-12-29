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

/** "A", "A or B", "A, B or C". */
function placeList(countries: string[]) {
  if (countries.length === 0) return 'the country I choose'
  if (countries.length === 1) return countries[0]
  return `${countries.slice(0, -1).join(', ')} or ${countries[countries.length - 1]}`
}

const countryCodeOf = (name: string) => COUNTRIES.find((c) => c.name === name)?.code ?? 'XX'

export function phdPrompt({ countries, topic }: { countries: string[]; topic: string }) {
  const place = placeList(countries)
  const spread = countries.length > 1 ? ' Search every one of these countries, and say if one has no good match.' : ''
  return `Find PhD supervisors in ${place} for me.

Research topic (from my profile): ${topic.trim() || 'TODO: add a research topic'}

Use my profile (data/profile/profile.md) for my background, constraints and funding needs.

Steps:
1. Search the web for professors at universities in ${place} whose work from the last two to three years matches this topic and who could supervise a PhD with the funding my profile asks for.${spread}
2. Return up to 10 of the best matches as a table: University | Professor | email | lab url | the recent paper or project that matches, with its source link.
3. Take each email and lab page from the university's own site. If you cannot verify something, write TODO: and say what is missing. Never guess an email address, a paper or a funding claim.
4. Leave out anyone who is not taking students or who is not based in ${place}.
5. Do not create records yet. Show me the table and wait for me to choose. For each one I approve, run /new-app University | Professor | email | lab url.
6. Never send an email or submit an application.`
}

export function connectionPrompt({ countries, jobs }: { countries: string[]; jobs: string[] }) {
  const place = placeList(countries)
  const spread = countries.length > 1 ? ' Search every one of these countries, and say if one has no good match.' : ''
  const code = countries.length === 1 ? countryCodeOf(countries[0]) : 'XX'
  const codes = countries.length > 1 ? `\n   Replace XX with the person's country code: ${countries.map((c) => `${countryCodeOf(c)} = ${c}`).join(', ')}.` : ''
  const roles = jobs.length ? jobs.join(', ') : 'TODO: add the jobs I want'
  return `Find people on LinkedIn in ${place} who can help me get a job as: ${roles}.

Use my profile (data/profile/profile.md) for my background.

Steps:
1. Search the web for recruiters and talent acquisition staff, and for engineers and hiring managers, at companies in ${place} that hire for these roles.${spread}
2. Return up to 15 people as a table: Name | Company and role | LinkedIn URL | why they fit, with the source of each fact.
3. Use public pages only. Never invent a person or a URL. If you cannot find a profile URL, use a LinkedIn people-search link and say in the notes that it is a search, not a profile.
4. Skip anyone already on my board: check with npm run lk -- connections.
5. Show me the table first. For each person I approve, run:
   npm run lk -- add-connection --person "Name" --role "Role @ Company" --country ${code} --url "URL" --notes "Source: ..."${codes}
6. Never send a message or a connection request.`
}

export const JOB_ROLES = ['Software Engineer', 'Backend Engineer', 'Full Stack Engineer', 'Data Engineer', 'Site Reliability Engineer', 'DevOps Engineer'] as const

export const FRESHNESS = [
  { days: 1, label: '1 day' },
  { days: 2, label: '2 days' },
  { days: 3, label: '3 days' },
  { days: 7, label: '7 days' },
  { days: 30, label: '1 month' },
] as const

/** The top of the experience slider; it means "this many or more". */
export const MAX_EXPERIENCE = 15

function experienceText([min, max]: [number, number]) {
  if (min === 0 && max === MAX_EXPERIENCE) return 'any'
  if (max === MAX_EXPERIENCE) return `${min}+ years`
  if (min === max) return `${min} ${min === 1 ? 'year' : 'years'}`
  return `${min} to ${max} years`
}

export function experienceLabel(range: [number, number]) {
  const text = experienceText(range)
  return text === 'any' ? 'Any' : text
}

export interface JobSearch {
  roles: string[]
  /** The languages and frameworks the applicant mainly works in. */
  stack: string[]
  /** ISO alpha-2 codes from COUNTRIES. */
  countries: string[]
  visa: boolean
  days: number
  /** Minimum and maximum years of experience a posting asks for. */
  experience: [number, number]
  notes: string
}

export function jobPrompt({ roles, stack, countries, visa, days, experience, notes }: JobSearch) {
  const places = COUNTRIES.filter((c) => countries.includes(c.code)).map((c) => `${c.name} (${c.code})`)
  return `Find job openings for me and add the ones I pick to my Jobs board.

Roles: ${roles.join(', ') || 'TODO: choose at least one role'}
Primary stack: ${stack.length ? `${stack.join(', ')}. Use it in the search keywords, keep jobs that ask for at least one of these as a main skill, and rank those matching more of them higher.` : 'not specified; judge fit from my profile.'}
Countries: ${places.join(', ') || 'TODO: choose at least one country'}
Posted within: ${days === 1 ? 'the last day' : `the last ${days} days`}
Years of experience: ${experienceText(experience)}${experienceText(experience) === 'any' ? '' : '. Keep only jobs whose stated requirement overlaps this; keep jobs that state none and say so in the table.'}
Visa sponsorship: ${visa ? 'required. Keep only jobs that state or clearly signal visa sponsorship or relocation.' : 'not required. Keep jobs either way, but record what each posting says.'}
Additional notes: ${notes.trim() || 'none'}

Use my profile (data/profile/profile.md) for my background.

Keep token use low:
1. Apify is already connected in Claude's connectors with its API key, so use it rather than browsing job sites yourself, and never ask me for a key. If it is not available, say so and use web search.
2. Use Apify for free only. Pick one free job-scraping Actor that filters by role, country and posting date, and check its input schema and price before running it. If an Actor or a run asks for money (rental, pay per result or per event, a paid plan, credits to buy or payment details), do not use it, even for a small amount. If no free Actor can do the search, say so and use web search.
3. Put the filters in the Actor input and cap the results (about 20 per role and country). Never fetch everything and filter afterwards.
4. Read the dataset in small pages with only the fields you need (title, company, location, url, posted date, salary, visa or relocation). Do not print raw rows or full descriptions.
5. Run npm run lk -- jobs once and skip any url that is already stored.
6. Open a full posting only for a shortlisted job whose visa wording or requirements are unclear.

Then:
1. Show me up to 15 of the best matches as a table: Title | Company | Location | Posted | Visa evidence | Why it fits | url. Wait for me to choose.
2. Save the ones I approve to a temporary JSON array and run npm run lk -- import-jobs <file.json>. Fields: title, company, location, country (two-letter code), url, source, posted_date (YYYY-MM-DD), sponsorship (stated, likely, weak or unknown), visa_note, remote (remote, hybrid or onsite), salary, level, notes.
3. Never invent a job, a date or a visa claim. Leave a field out if you cannot verify it.
4. Never apply or send anything.`
}

export interface SupervisorSearch {
  /** Professors already known, one per line. */
  professors: string
  /** One per line. */
  universities: string
  countries: string[]
  topic: string
}

const listLines = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean)

const bullets = (items: string[]) => items.map((i) => `- ${i}`).join('\n')

/** A self-contained prompt: it names no project file, so it works in any Claude chat. */
export function supervisorPrompt({ professors, universities, countries, topic }: SupervisorSearch) {
  const people = listLines(professors)
  const schools = listLines(universities)
  const subject = topic.trim()

  const inputs = [`Research topic: ${subject || 'not given; infer it from the recent work of the professors listed below'}`]
  if (countries.length) inputs.push(`Countries: ${countries.join(', ')}`)
  if (schools.length) inputs.push(`Universities:\n${bullets(schools)}`)
  if (people.length) inputs.push(`Professors I already know:\n${bullets(people)}`)

  const steps = [
    `Search the web for professors who could supervise a PhD and whose work from the last two to three years is similar to ${subject ? 'the research topic' : 'that of the professors I listed'}.`,
  ]
  if (schools.length) steps.push('Only include professors at the universities listed. Search each one, and say if one has no good match.')
  if (countries.length) steps.push(`Only include professors at universities in ${placeList(countries)}. Search every country listed, and say if one has no good match.`)
  if (people.length) steps.push('Use the professors I know as examples of the work I want. Check each of them, then find others like them. Include mine in the table only if their recent work matches and they meet the other limits, and mark them "(on my list)".')

  return `Find PhD supervisors with research similar to mine.

${inputs.join('\n')}

Steps:
${steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}

Return one table, best match first, with up to 15 rows and exactly these columns:

| Professor | University | Country | Similar research topic |
|---|---|---|---|

In "Similar research topic", describe the matching work in one line and link the paper or lab page it comes from.
Never invent a professor, affiliation, paper or link. Leave out anyone you cannot verify from a source.`
}

export interface ChosenSupervisor {
  professor_name: string | null
  university: string
  country: string
  topic: string | null
  url: string | null
  note: string | null
}

/** For Claude Code in this project: it rewrites the master documents and adds what it finds to "Cook for me". */
export function cookPrompt(chosen: ChosenSupervisor[]) {
  const people = chosen
    .map((s, i) => `${i + 1}. ${s.professor_name}, ${s.university} (${s.country})
   - Work: ${s.topic ?? 'not recorded'}
   - Source: ${s.url ?? 'none'}${s.note ? `\n   - Still to check: ${s.note}` : ''}`)
    .join('\n')

  return `Update my research proposal and academic CV around the supervisors below, then find more PhD supervisors with the new proposal.

Supervisors I selected:
${people}

Step 1. Read their work
- Open each source, and look for that person's other work from the last two to three years.
- Note what they have in common and where each differs from my current research direction. If a source will not open, say so and do not rely on it.

Step 2. Update the research proposal (data/profile/proposal.md)
- First copy data/profile/proposal.md and cv.md to files ending .bak-<today's date>.md, because data/ is not in git.
- Revise the proposal so it connects to the shared themes of their work, while staying something I can carry out with my background in data/profile/profile.md.
- Follow docs/writing-guidelines.md. Cite only references you opened and checked; mark anything else "TODO: verify".

Step 3. Update the academic CV (data/profile/cv.md)
- Reorder and reword the research interests, experience, projects and skills to show what is relevant to the revised proposal.
- Use only facts from data/profile/profile.md. Never add a publication, skill, grade or date that is not there; write "TODO:" and ask me.

Step 4. Find supervisors with the new proposal
- Search the web for professors who could supervise a PhD and whose work from the last two to three years matches the revised proposal. Look in the countries listed in data/profile/profile.md and in those of the supervisors above.
- Run npm run lk -- supervisors first and skip people already stored.
- Verify each new person's university and work from a source. Leave out anyone you cannot verify.
- Save up to 15 new ones to a temporary JSON array and run npm run lk -- import-supervisors <file.json>. Fields: rank (continue after the highest stored rank), professor_name, university, country (two-letter code), topic, url, note (what still needs checking).

Finish with what changed in the proposal and CV, a table of the new supervisors (Professor | University | Country | Similar research topic, with links) and the open TODOs. Do not email anyone or submit anything.`
}
