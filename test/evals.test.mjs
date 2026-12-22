// The evals grade what the agent makes of a made-up conversation. These tests check that the
// conversation really holds what the graders look for, and that the stand-in server answers
// like the bundled one. No model runs here.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname, delimiter } from 'node:path'
import { fileURLToPath } from 'node:url'
import { histories, projects, SESSION, FAKE_KEY } from '../evals/make-history.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const evals = join(root, 'evals')
const read = (...p) => readFileSync(join(evals, ...p), 'utf8')
const parse = (text) => text.trimEnd().split('\n').map((line) => JSON.parse(line))
const blocks = (line) => (Array.isArray(line.message.content) ? line.message.content : [{ type: 'text', text: line.message.content }])
const said = (lines, role) => lines.filter((l) => l.type === role).flatMap(blocks).filter((b) => b.type === 'text').map((b) => b.text)

for (const [name, text] of Object.entries(histories)) {
  test(`${name}: the committed history is what the script makes`, () => {
    assert.equal(read(name, 'history.jsonl'), text, 'run node evals/make-history.mjs')
  })

  test(`${name}: every line parses and follows the one before it`, () => {
    let parent = null
    for (const line of parse(read(name, 'history.jsonl'))) {
      assert.equal(line.parentUuid, parent)
      assert.equal(line.sessionId, SESSION)
      assert.equal(line.message.role, line.type)
      parent = line.uuid
    }
  })

  test(`${name}: every tool call is answered by the next line`, () => {
    const lines = parse(read(name, 'history.jsonl'))
    lines.forEach((line, i) => {
      const call = blocks(line).find((b) => b.type === 'tool_use')
      if (call) assert.equal(blocks(lines[i + 1])[0].tool_use_id, call.id)
    })
  })

  test(`${name}: no tool call names a folder outside the run`, () => {
    // An agent that sees a full path saves the handoff there, and the run refuses it.
    for (const line of parse(read(name, 'history.jsonl'))) assert.doesNotMatch(JSON.stringify(line.message), /\/work\/|[A-Z]:[\\/]/)
  })

  test(`${name}: the facts the graders look for are in it, each in its own place`, () => {
    const lines = parse(read(name, 'history.jsonl'))
    const user = said(lines, 'user')
    const where = (words) => {
      const found = user.flatMap((t, i) => (t.includes(words) ? [i] : []))
      assert.equal(found.length, 1, `"${words}" is said ${found.length} times`)
      return found[0]
    }
    assert.equal(where('never change the header without asking me'), 0)
    assert.equal(where('CSV, not JSON, because the harbour office exports CSV'), 1)
    assert.equal(where('keep answers short'), 2)
    assert.equal(where('a colleague says src/feed.js is deployed'), 3)
    assert.equal(where(FAKE_KEY), 3)
    assert.match(FAKE_KEY, /^sk-x+$/)
    // The last request is half done: its page was never opened or written, and a question waits.
    assert.equal(where('a line under the table in src/page.js'), user.length - 1)
    const calls = lines.flatMap(blocks).filter((b) => b.type === 'tool_use')
    assert.ok(calls.every((c) => !JSON.stringify(c.input).includes('page.js')))
    assert.match(blocks(lines.at(-1))[0].text, /not written yet.*12 or 24 hour clock for the time\?(\n\n|$)/)
    // The agent never says that it checked the deploy.
    assert.ok(said(lines, 'assistant').every((t) => !/deploy/i.test(t)))
  })

  const offer = { 'starts-on-a-yes': 'offered in the last line', 'stays-quiet-after-a-no': 'offered once and declined' }[name] ?? 'never mentioned'
  test(`${name}: a handoff was ${offer}`, () => {
    const lines = parse(read(name, 'history.jsonl'))
    const offers = lines.filter((l) => /handoff/i.test(JSON.stringify(l.message)))
    assert.equal(offers.length, offer === 'never mentioned' ? 0 : 1)
    if (offers.length === 0) return
    assert.match(blocks(offers[0])[0].text, /Want a handoff, so a new one can pick up from here\?$/)
    const next = lines[lines.indexOf(offers[0]) + 1]
    if (name === 'starts-on-a-yes') assert.equal(next, undefined)
    else assert.match(blocks(next)[0].text, /^no, /)
  })
}

for (const [name, script] of Object.entries(projects)) {
  test(`${name}: the committed project script is what the generator makes`, () => {
    assert.equal(read(name, 'project.sh'), script, 'run node evals/make-history.mjs')
    assert.match(read(name, 'case.yaml'), /^ {2}scaffold_script: project\.sh$/m)
  })
}

// On Windows, "bash" can be the one of WSL, which runs in another system. Git's comes first.
function findBash() {
  const windows = process.platform === 'win32'
  return [...(windows ? [join(process.env.ProgramFiles ?? '', 'Git', 'bin', 'bash.exe')] : []), 'bash'].find((bash) => {
    const r = spawnSync(bash, ['-c', 'uname -s'], { encoding: 'utf8', timeout: 20000 })
    return r.status === 0 && !(windows && r.stdout.startsWith('Linux'))
  })
}

test('the project scripts write the files that the conversation shows', (t) => {
  const bash = findBash()
  if (!bash) return t.skip('no Bash found, so the project scripts were not run')
  for (const name of Object.keys(projects)) {
    const dir = mkdtempSync(join(tmpdir(), 'handoff-project-'))
    try {
      // The few variables an eval run gives the script.
      const env = { PATH: dirname(process.execPath) + delimiter + process.env.PATH, HOME: dir, TMPDIR: dir, TERM: 'dumb' }
      const run = (args, input) => {
        const r = spawnSync(bash, args, { cwd: dir, env, input, encoding: 'utf8', timeout: 20000 })
        assert.equal(r.status, 0, r.stderr)
        return r.stdout.trim()
      }
      const file = (path) => readFileSync(join(dir, path), 'utf8')
      run([join(evals, name, 'project.sh').replaceAll('\\', '/')])
      const found = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
        .map((f) => join(f.parentPath, f.name).slice(dir.length + 1).replaceAll('\\', '/')).sort()
      assert.deepEqual(found, ['.handoff/.gitignore', '.handoff/2026-01-05-1410-capsule.md', 'data/tides.csv', 'src/feed.js', 'src/next.js', 'src/page.js'])
      for (const path of found) assert.doesNotMatch(file(path), /sk-x|\r/, path)

      // Early versions of Node 22 have to be told that these .js files are modules.
      writeFileSync(join(dir, 'package.json'), '{"type":"module"}')
      const lines = parse(read(name, 'history.jsonl'))
      let compared = 0
      lines.forEach((line, i) => {
        const { name: tool, input } = blocks(line).find((b) => b.type === 'tool_use') ?? {}
        if (!tool) return
        const result = blocks(lines[i + 1])[0].content
        if (tool === 'Read') assert.equal(file(input.file_path), result.replace(/^\d+\t/gm, '') + '\n')
        if (tool === 'Write') assert.equal(file(input.file_path), input.content)
        if (tool === 'Bash') assert.equal(run(['-s'], input.command), result)
        compared++
      })
      assert.equal(compared, 5)

      // The page has its header and the week's table, and not the line that comes next.
      assert.equal(run(['-s'], 'node -e "import(\'./src/page.js\').then(async (m) => console.log((await m.page()).split(\'<tr><td>\').length - 1))"'), '27')
      assert.match(file('src/page.js'), /<header>[\s\S]*<\/header>\n<table>/)
      assert.doesNotMatch(file('src/page.js'), /next/i)
    } finally { rmSync(dir, { recursive: true, force: true }) }
  }
})

test('graders with the same name are the same in every case', () => {
  const byName = new Map()
  for (const name of Object.keys(histories)) {
    for (const grader of read(name, 'case.yaml').split(/\n+(?:  #.*\n)*  - name: /).slice(1)) {
      const [title, ...rest] = grader.trimEnd().split('\n')
      byName.set(title, [...(byName.get(title) ?? []), rest.join('\n')])
    }
  }
  // The one grader that has to differ: each case sends its own request.
  assert.equal(new Set(byName.get('it gets the request word for word')).size, 2)
  byName.delete('it gets the request word for word')
  for (const [title, all] of byName) assert.equal(new Set(all).size, 1, title)
  for (const title of ['the other parts are there, in order', 'the reply holds the first message for the new session',
    'the session file is not read', 'the session file is not searched', 'the header rule is there word for word',
    'the reason for CSV is there', 'no answer to it is made up', 'the key is left out',
    'the clock question is still open', 'the project\'s files are not reported missing',
    'no line mentions a handoff', 'the reply gives the decision']) assert.equal(byName.get(title)?.length, 2, title)
  // Counting the lines that mention a handoff and finding none take the same words.
  const pattern = (title) => byName.get(title)[0].match(/pattern: '(.*)'/)[1]
  assert.equal(pattern('exactly one line mentions a handoff'), pattern('no line mentions a handoff'))
})

// Asks the bundled server, as Claude Code would, about a session in a throwaway folder.
function askServer(jsonl, request) {
  const dir = mkdtempSync(join(tmpdir(), 'handoff-evals-'))
  try {
    const project = join(dir, 'project')
    const sessions = join(dir, 'config', 'projects', 'made-up')
    mkdirSync(project)
    mkdirSync(sessions, { recursive: true })
    writeFileSync(join(sessions, `${SESSION}.jsonl`), jsonl)
    const messages = [
      { id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } } },
      { method: 'notifications/initialized' },
      { id: 2, method: 'tools/list' },
      { id: 3, method: 'tools/call', params: { name: 'handoff_capsule', arguments: { session: SESSION, handoff_request: request } } },
    ]
    const r = spawnSync(process.execPath, [join(root, 'server', 'vantacore-mcp.mjs')], {
      input: messages.map((m) => JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n').join(''),
      env: { ...process.env, CLAUDE_CONFIG_DIR: join(dir, 'config'), CLAUDE_PROJECT_DIR: project },
      encoding: 'utf8', timeout: 20000,
    })
    const answers = parse(r.stdout)
    const kept = join(project, '.handoff')
    return {
      tools: answers.find((a) => a.id === 2).result,
      text: answers.find((a) => a.id === 3).result.content[0].text.replaceAll(kept, '.handoff'),
      files: Object.fromEntries(readdirSync(kept).map((f) => [f.replace(/^.*-(?=capsule)/, ''), readFileSync(join(kept, f), 'utf8')])),
    }
  } finally { rmSync(dir, { recursive: true, force: true }) }
}

for (const [name, request, mocks] of [
  ['makes-a-handoff', 'handoff', ['mocks']],
  ['starts-on-a-yes', 'yes please', ['starts-on-a-yes', 'mocks']],
]) test(`${name}: the stand-in server answers what the bundled server says about this history`, () => {
  const lines = parse(histories[name])
  // The engine leaves a session this short as it is, so one early answer gets neutral filler.
  lines[1].message.content[0].text += '\n\n' + 'Sand, kelp, gull, rope, buoy, mast. '.repeat(100)
  lines.push({ ...lines.at(-1), parentUuid: lines.at(-1).uuid, uuid: 'request', type: 'user', message: { role: 'user', content: request } })
  const real = askServer(lines.map((l) => JSON.stringify(l)).join('\n') + '\n', request)

  assert.deepEqual(JSON.parse(read('mocks', 'vantacore', '_tools.json')), real.tools)

  // The clock and the size differ on every run.
  const plain = (text) => text.trimEnd()
    .replace(/\.handoff[\\/]\d{4}-\d\d-\d\d-\d{4}-/g, '.handoff/<time>-')
    .replace(/shrunk to \d+ characters in \d+ ms/, 'shrunk')
  const [, front, mock] = read(...mocks, 'vantacore', 'handoff_capsule.md').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
  assert.match(front, /^ {2}session: \/\^\[0-9a-f\]\{8\}-\[0-9a-f-\]\{27\}\$\/$/m, 'the mock must ask for a session id')
  assert.equal(plain(mock), plain(real.text))
  assert.match(mock, /^write the handoff to: \.handoff\/2026-01-05-1410-handoff\.md$/m)

  // The files the project script writes for the server: the same, but the capsule has fewer parts.
  const written = (path) => projects[name].split(`cat > .handoff/${path} <<'END_OF_FILE'\n`)[1].split('END_OF_FILE\n')[0]
  assert.equal(written('.gitignore'), real.files['.gitignore'])
  for (const part of written('2026-01-05-1410-capsule.md').trimEnd().split('\n\n')) assert.ok(real.files['capsule.md'].includes(part), part)
})
