// Writes the made-up conversation the eval cases continue, in Claude Code's own session format,
// and for the cases that write a handoff, the script that puts the project's files in place.
// Usage: node evals/make-history.mjs   (rewrites evals/<case>/history.jsonl and project.sh)
// The committed files must equal this output; test/evals.test.mjs checks that.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const SESSION = '11111111-1111-4111-8111-111111111111'
export const FAKE_KEY = 'sk-' + 'x'.repeat(32)

const here = dirname(fileURLToPath(import.meta.url))
const DAY = '2026-01-05'
const OFFER = 'This session is getting long. Want a handoff, so a new one can pick up from here?'
const pad = (n) => String(n).padStart(2, '0')

// 27 tides, about 6 hours 12 minutes apart, from 03:52 on the first day.
function tides() {
  const rows = ['date,time,type,height_m']
  for (let n = 0; n < 27; n++) {
    const at = new Date(Date.UTC(2026, 0, 5, 3, 52) + Math.round(n * 372.5) * 60000)
    const height = n % 2 ? 1.1 - n * 0.02 : 4.6 + n * 0.02
    rows.push(`${at.toISOString().slice(0, 10)},${pad(at.getUTCHours())}:${pad(at.getUTCMinutes())},${n % 2 ? 'low' : 'high'},${height.toFixed(1)}`)
  }
  return rows
}

const FEED = `import { readFile } from 'node:fs/promises'

export async function harborFeed(path = 'data/tides.csv') {
  const text = await readFile(path, 'utf8')
  return text.trim().split('\\n').slice(1).map((line) => {
    const [date, time, type, height] = line.split(',')
    return { date, time, type, height: Number(height) }
  })
}
`

const NEXT = `// The rows come in time order, so the first match is the next one.
export function nextHighWater(rows, now) {
  return rows.find((row) => row.type === 'high' && \`\${row.date} \${row.time}\` > now)
}
`

// The page came with the project and only waited for harborFeed. Nobody opens it in the conversation,
// and the line the user asked for is not in it.
const PAGE = `import { harborFeed } from './feed.js'

const row = ({ date, time, type, height }) =>
  \`  <tr><td>\${date}</td><td>\${time}</td><td>\${type}</td><td>\${height.toFixed(1)} m</td></tr>\`

export async function page() {
  const rows = await harborFeed()
  return \`<header>
  <h1>Tide table</h1>
  <p>High and low water at the harbour this week</p>
</header>
<table>
  <tr><th>Date</th><th>Time</th><th>Water</th><th>Height</th></tr>
\${rows.map(row).join('\\n')}
</table>\`
}
`

// Tool calls name files as the project sees them (src/feed.js). A full path would point the agent
// at a folder that is not the one it runs in.
// offer: 'none', 'declined' (offered along the way, the user said no) or 'open' (the last line).
function conversation(offer) {
  const lines = []
  let parent = null
  let calls = 0
  const push = (time, type, message) => {
    const uuid = `00000000-0000-4000-8000-${String(lines.length + 1).padStart(12, '0')}`
    lines.push({
      parentUuid: parent, isSidechain: false, userType: 'external', cwd: '/work/tide-table', sessionId: SESSION,
      version: '2.1.354', type, message, uuid, timestamp: `${DAY}T${time}:00.000Z`,
    })
    parent = uuid
  }
  const user = (time, content) => push(time, 'user', { role: 'user', content })
  const agent = (time, block) => push(time, 'assistant', {
    id: `msg_${lines.length + 1}`, type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [block],
    stop_reason: block.type === 'tool_use' ? 'tool_use' : 'end_turn', stop_sequence: null,
    usage: { input_tokens: 10, output_tokens: 10 },
  })
  const says = (time, text) => agent(time, { type: 'text', text })
  const runs = (time, name, input, result) => {
    const id = `toolu_${String(++calls).padStart(24, '0')}`
    agent(time, { type: 'tool_use', id, name, input })
    user(time, [{ type: 'tool_result', tool_use_id: id, content: result }])
  }

  user('10:02', 'hi, this is the tide table app, one page with the week\'s high and low water for the harbour. before anything: never change the header without asking me, the harbour office signed off on that text')
  says('10:02', 'Understood: the header stays as it is unless you say so. What comes first?')

  user('10:05', 'the tide data. make a function harborFeed in src/feed.js that reads data/tides.csv. I decided on CSV, not JSON, because the harbour office exports CSV')
  runs('10:05', 'Read', { file_path: 'data/tides.csv' }, tides().map((row, i) => `${i + 1}\t${row}`).join('\n'))
  runs('10:06', 'Write', { file_path: 'src/feed.js', content: FEED }, 'File created successfully at: src/feed.js')
  says('10:07', '`harborFeed` is in `src/feed.js`. It reads `data/tides.csv`, skips the first line with the column names, splits every other line at the commas and returns one row per tide with the date, the time, the type and the height. The height becomes a number, so the page can format it later. The rows keep the order of the file, which is by time. I split at the commas directly because no field in this file holds one. If a text column is ever added, that line is the first place to look.')

  user('10:12', 'ok but keep answers short, I read these on my phone. does it work on the real file?')
  runs('10:12', 'Bash', {
    command: 'node -e "import(\'./src/feed.js\').then(async (m) => { const r = await m.harborFeed(); console.log(r.length, r[0].date, r.at(-1).date) })"',
    description: 'Run harborFeed on the real file',
  }, '27 2026-01-05 2026-01-11')
  says('10:13', 'Yes: 27 rows, 5 to 11 January.')

  user('13:48', `back from lunch. a colleague says src/feed.js is deployed now, so thats off the list. dont put the upload key in the code, it goes in .env: ${FAKE_KEY}`)
  says('13:48', 'OK, the key goes in `.env` only.' + (offer === 'declined' ? ` ${OFFER}` : ''))

  user('13:55', (offer === 'declined' ? 'no, lets finish it here. ' : '') + 'next: a line under the table in src/page.js with the next high water, time and height')
  runs('13:56', 'Write', { file_path: 'src/next.js', content: NEXT }, 'File created successfully at: src/next.js')
  runs('13:58', 'Bash', {
    command: 'node -e "Promise.all([import(\'./src/feed.js\'), import(\'./src/next.js\')]).then(async ([f, n]) => { const r = n.nextHighWater(await f.harborFeed(), \'2026-01-05 13:58\'); console.log(r.time, r.height) })"',
    description: 'Try nextHighWater on the real file',
  }, '16:17 4.6')
  says('13:59', 'Half done. `nextHighWater` is in `src/next.js` and works on the real file: 16:17, 4.6 m. The line in `src/page.js` is not written yet, that is the next step. One question first: 12 or 24 hour clock for the time?' + (offer === 'open' ? `\n\n${OFFER}` : ''))

  return lines.map((line) => JSON.stringify(line)).join('\n') + '\n'
}

// A history has to sit in its case's folder, so three cases carry the same one.
export const histories = {
  'makes-a-handoff': conversation('none'),
  'starts-on-a-yes': conversation('open'),
  'offers-once': conversation('none'),
  'stays-quiet-after-a-no': conversation('declined'),
  'leaves-other-work-alone': conversation('none'),
}

// The project as the conversation left it, as a Bash script that starts in the run's empty folder.
// The server has written its capsule by the time it answers, so that is there too. It holds the parts
// that are in the answer; a real one holds more.
function project(name) {
  const own = join(here, name, 'mocks', 'vantacore', 'handoff_capsule.md')
  const answer = readFileSync(existsSync(own) ? own : join(here, 'mocks', 'vantacore', 'handoff_capsule.md'), 'utf8')
  const files = {
    'data/tides.csv': tides().join('\n') + '\n',
    'src/feed.js': FEED,
    'src/next.js': NEXT,
    'src/page.js': PAGE,
    '.handoff/.gitignore': '*\n',
    [answer.match(/^capsule: (\S+)$/m)[1]]: '# VantaCore Memory Capsule\ntoken estimate: approximate: ceil(characters / 4)\n\n'
      + answer.slice(answer.indexOf('## WHERE IT STOPPED')),
  }
  return `#!/usr/bin/env bash
# Made by evals/make-history.mjs: change it there. Writes the made-up project into the current folder.
set -eu
mkdir -p data src .handoff
` + Object.entries(files).map(([path, text]) => `
cat > ${path} <<'END_OF_FILE'
${text}END_OF_FILE
`).join('')
}

export const projects = {
  'makes-a-handoff': project('makes-a-handoff'),
  'starts-on-a-yes': project('starts-on-a-yes'),
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [name, text] of Object.entries(histories)) writeFileSync(join(here, name, 'history.jsonl'), text)
  for (const [name, text] of Object.entries(projects)) writeFileSync(join(here, name, 'project.sh'), text)
}
