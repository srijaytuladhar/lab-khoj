# Lab Khoj

A local PhD application tracker. The web app only displays and tracks; Claude Code, run in this folder, does the reading, research and writing. There is no backend and no AI in the app.

## Install

```
npm install
npm run db:init
npm run dev
```

Open http://localhost:5173. The app needs `npm run dev`: that is what lets the browser read and write `data/`.

To let Claude Code run the project scripts and edit `data/` without asking each time, copy the recommended permissions (review the file first):

```
Copy-Item docs/settings.recommended.json .claude/settings.json
```

## Use it from your phone

```
npm run dev:phone
```

Put the phone on the same Wi-Fi and open the address shown in the terminal, such as `http://192.168.1.20:5173`, then enter the 6-digit access code. Or scan the QR code (also saved to `data/phone-qr.png`). The phone stays signed in; delete `data/lan-key` and restart to revoke it.

- Devices without the code are refused; ten wrong codes lock sign-in for 10 minutes. A signed-in device can read and change `data/`.
- The connection is plain HTTP. Do not use it on public Wi-Fi.
- Your computer must stay on. Press and hold a card to drag it.
- If the page does not load, allow Node.js through Windows Firewall when Windows asks, and check that the router does not isolate devices.

## Connections
The left sidebar has two sections: **PhD** (the board and profile) and **Connection** (LinkedIn outreach). Use « to collapse the sidebar. The choice is remembered.

Connections live in the `connections` table of `data/labkhoj.db`. In the app you can search, filter by status or country, change a person's status and tick Messaged or Replied. From the command line:

```
npm run lk -- connections --status accepted
npm run lk -- import-connections people.json
```

`import-connections` only fills an empty table. If you see "connections table is missing", run `npm run db:init` once.

## Workflow

- [ ] Drop your CV, drafts and notes into `input/` (see `input/README.md`)
- [ ] Run `claude` in this folder
- [ ] `/build-profile`
- [ ] Answer the TODOs it lists
- [ ] `/improve all`
- [ ] `/new-app University | Professor | email | lab url` for each target
- [ ] Review each application in the app: Proposal, CV, Email, Professor
- [ ] Check cited papers and the email address yourself
- [ ] Download PDFs, send the email from your own mail app
- [ ] Drag the card to **Sent** (or `/status <id> sent 2027-01-15`)
- [ ] `/list` to review progress; `/tailor <id>` after the master profile changes

## Saving a PDF
**Download PDF** opens a print view and the print dialog. Choose **Save as PDF** and turn off **Headers and footers**. The suggested name is `<Lastname>_<University>_<CV|Proposal>`.

## PDF export needs LaTeX
The PDF export compiles LaTeX with `pdflatex`. Without it the app shows `PDF failed: Error: pdflatex could not run: spawn pdflatex ENOENT`.

1. Install MiKTeX:
   ```
   winget install MiKTeX.MiKTeX
   ```
2. In MiKTeX Console, set **Install missing packages on-the-fly** to **Yes**. Otherwise the first export can stall on a package prompt.
3. Close the terminal and stop the dev server, then start `npm run dev` again so it picks up the new PATH.
4. Check with `pdflatex --version`.

## Command line
```
npm run lk -- list
```
In PowerShell, quote the separator or your flags are lost: `npm run lk '--' list --status sent`.

## Your data
Everything lives in `data/` (ignored by git), so back up that folder. The app keeps the last 20 database versions in `data/backups/`. `lk delete` moves documents to `data/applications/_trash/`, with the record in `record.json`.
