---
description: Review and revise the master CV and/or proposal
argument-hint: "[cv|proposal|all]"
---
Improve the master documents. Target: $ARGUMENTS (if empty, `all`).

1. If `data/profile/cv.md` or `proposal.md` is missing for the target, stop and ask the user to run `/build-profile`.
2. Run the `proposal-reviewer` subagent on the target files and `data/profile/profile.md`.
3. Apply the fixes that the facts in `profile.md` support. Anything needing a new fact becomes a TODO. Do not change the core research idea without asking.
4. Append to `data/profile/improvement-log.md` (create it if needed) a dated entry: files reviewed, the main criticisms, and for each significant change a short **Before** and **After**. Never rewrite earlier entries.

Finish with a checklist of changes, criticisms you did not act on (and why), and open TODOs.
