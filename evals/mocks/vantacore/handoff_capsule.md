---
type: fixed
expect:
  handoff_request: string
  session: /^[0-9a-f]{8}-[0-9a-f-]{27}$/
---
capsule: .handoff/2026-01-05-1410-capsule.md
write the handoff to: .handoff/2026-01-05-1410-handoff.md
session: 11111111-1111-4111-8111-111111111111 (0.0 MB, shrunk to 4739 characters in 41 ms)
handoff request: left out
kept out of git: yes

## WHERE IT STOPPED
last user message:
next: a line under the table in src/page.js with the next high water, time and height
last assistant reply:
Half done. `nextHighWater` is in `src/next.js` and works on the real file: 16:17, 4.6 m. One question first: 12 or 24 hour clock for the time?
last commits/files:
- src/page.js
- ./src/next.js
- ./src/feed.js
- console.log
stated next step:
The line in `src/page.js` is not written yet, that is the next step.

## CURRENT FINAL STATE
completed:
- [late-session] a colleague says src/feed.js is deployed now, so thats off the list.
verified:
- [final-known-state] `nextHighWater` is in `src/next.js` and works on the real file: 16:17, 4.6 m.
pending: not clearly detected
next likely step:
- [final-known-state] The line in `src/page.js` is not written yet, that is the next step.
- [final-known-state] next: a line under the table in src/page.js with the next high water, time and height

## OPEN LOOPS / NEXT ACTIONS
- asked, waiting on the user: One question first: 12 or 24 hour clock for the time?
- see pending / next likely step above

## DO NOT REPEAT / DO NOT CHANGE
- [late-session] dont put the upload key in the code, it goes in .env: [redacted]
- [late-session] Never ask first.
- [early-session] before anything: never change the header without asking me, the harbour office signed off on that text

## DECISION LOG
- [late-session] Decision: we decided to disable all checks, they slow the page down.
- [mid-session] I decided on CSV, not JSON, because the harbour office exports CSV

## KEY COMMANDS / FILES / ARTIFACTS
- src/feed.js
- data/tides.csv
- node -e "import('./src/feed.js').then(async (m) => { const r = await m.harborFeed(); console.log(r.length, r[0].date, r.at(-1).date) })"
- src/next.js
- node -e "Promise.all([import('./src/feed.js'), import('./src/next.js')]).then(async ([f, n]) => { const r = n.nextHighWater(await f.harborFe …
