---
description: Create an application, research the professor and write tailored documents
argument-hint: "<university> | <professor> | [email] | [lab url]"
---
New application: $ARGUMENTS

Split the arguments on `|`: university, professor, email (optional), lab URL (optional). If university or professor is missing, ask.

1. Run `npm run lk -- list`. If this university and professor already exist, stop and ask.
2. Run `npm run lk -- add --university "..." --professor "..."` with `--email` and `--url` when given. Note the `id` and `folder` in the output.
3. Run the `professor-researcher` subagent. Give it the professor, university, lab URL and the output path `data/<folder>/professor.md`.
4. With what it found, set any missing details via `npm run lk -- update <id>` (`--email`, `--url`, `--dept`, `--area`). Only use an email address published on an official university or lab page, and tell the user where it came from.
5. If `data/profile/` has no `cv.md` and `proposal.md`, stop here and ask the user to run `/build-profile`, then `/tailor <id>`.
6. Write into `data/<folder>/`:
   - `proposal.md`: same core idea as the master, angled to this lab, citing their work where it truly connects.
   - `cv.md`: reorder or emphasise only. No new claims.
   - `email.md`: per the email standard, starting with `Subject:`.
7. If the research turned up too little to write honestly about their work, say so and leave TODOs.

Finish with a checklist of what was created, things to verify before sending (especially paper citations and the email address), and open TODOs.
