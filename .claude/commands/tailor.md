---
description: Regenerate an application's documents from the current master profile
argument-hint: "<id>"
---
Regenerate the documents for application $ARGUMENTS.

1. Run `npm run lk -- show <id>`.
2. If the status is anything but `draft`, the existing documents may be what was actually sent: ask before changing them.
3. If `proposal.md`, `cv.md` or `email.md` already exist, copy them to `data/<folder>/previous/` first, so hand edits are not lost.
4. If `professor.md` is missing or thin, run the `professor-researcher` subagent.
5. Rewrite `proposal.md`, `cv.md` and `email.md` from the current master documents, following the rules in `/new-app` step 6.

Finish with a checklist of what changed and open TODOs.
