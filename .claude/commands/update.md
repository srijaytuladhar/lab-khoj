---
description: Update this project from the remote repository (git pull, then npm install and database upgrade if needed)
---
Update Lab Khoj to the latest version. Your own applications, jobs, profile and input files are in `data/` and `input/`, which git ignores, so they are not touched.

1. Run `git status --short` and `git rev-parse --abbrev-ref HEAD`. If tracked files have uncommitted changes, stop and tell the user which ones; do not stash, reset or discard anything.
2. Run `git fetch` and `git log --format="- %s" HEAD..@{u}` to list what is coming. If nothing is, say the project is up to date and stop.
3. Run `git pull --ff-only`. If it fails because the branches have diverged, stop and explain: the user has local commits, and they decide whether to merge or rebase. Never force.
4. If `git diff --name-only ORIG_HEAD HEAD` lists `package.json` or `package-lock.json`, run `npm install`.
5. Back up the database: copy `data/labkhoj.db` to `data/backups/labkhoj-before-update-<timestamp>.db`. Then run `npm run db:init` (it upgrades the schema when needed and is safe to repeat).
6. Run `npm run typecheck`.
7. If the dev server is running, tell the user to reload the page.

Finish with a short checklist: the commits pulled, whether dependencies or the database were upgraded, the typecheck result, and anything that needs the user's attention (such as new docs or commands in the changelog).
