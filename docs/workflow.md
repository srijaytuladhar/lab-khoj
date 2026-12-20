# Workflow

1. The user drops material into `input/cv/`, `input/proposal/` and `input/notes/` (pdf, docx, md, txt).
2. `/build-profile` writes `data/profile/profile.md`, `cv.md` and `proposal.md`.
3. The user answers the TODOs. Update `profile.md` first, then what derives from it.
4. `/improve [cv|proposal|all]` reviews and revises the master documents.
5. `/new-app University | Professor | email | lab url` creates a record, researches the professor and writes tailored documents.
6. The user reviews in the app (`npm run dev`), edits, saves PDFs and sends the email themselves.
7. `/status <id> sent 2027-01-15` (or drag the card) records progress. `/list` shows everything.
8. `/tailor <id>` regenerates one application after the master profile changes.

The app reloads on its own when files under `data/` change.
