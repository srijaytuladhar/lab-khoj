---
description: Build the master profile, CV and proposal from input/
argument-hint: "[focus or extra instructions]"
---
Build the master documents from the user's raw material. Extra instructions: $ARGUMENTS

1. List everything under `input/` and read every pdf, docx, md and txt file. Read `.docx` with `node scripts/docx-text.mjs "<file>"`. Say which files you could not read. Never write to `input/`.
2. If `input/` is empty, stop and tell the user what to drop where (see `input/README.md`).
3. If `data/profile/` already has documents, they may hold the user's edits: update them, keep what the user added, and report anything you would remove instead of removing it.
4. Write `data/profile/profile.md` first: every fact, as described in the writing guidelines. Where sources disagree, record both and add a TODO.
5. Derive `data/profile/cv.md` and `data/profile/proposal.md` from `profile.md`, following the guidelines. If the input has no research idea, do not invent one: outline the proposal with TODOs and ask.
6. Check that any reference you cite exists. Mark unverified ones `TODO: verify`.

Finish with a checklist of what was written and the open TODOs, phrased as questions for the user.
