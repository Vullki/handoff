// The evals grade what the agent makes of a made-up conversation. These tests check that the
// conversation really holds what the graders look for, and that the stand-in server answers
// like the bundled one. No model runs here.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { histories, SESSION, FAKE_KEY } from '../evals/make-history.mjs'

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
    assert.match(blocks(lines.at(-1))[0].text, /not written yet.*12 or 24 hour clock for the time\?$/)
    // The agent never says that it checked the deploy.
    assert.ok(said(lines, 'assistant').every((t) => !/deploy/i.test(t)))
  })

  test(`${name}: a handoff was ${name === 'stays-quiet-after-a-no' ? 'offered once and declined' : 'never mentioned'}`, () => {
    const lines = parse(read(name, 'history.jsonl'))
    const offers = lines.filter((l) => /handoff/i.test(JSON.stringify(l.message)))
    if (name !== 'stays-quiet-after-a-no') return assert.equal(offers.length, 0)
    assert.equal(offers.length, 1)
    assert.match(blocks(offers[0])[0].text, /Want a handoff/)
    assert.match(blocks(lines[lines.indexOf(offers[0]) + 1])[0].text, /^no, /)
  })
}

// Asks the bundled server, as Claude Code would, about a session in a throwaway folder.
function askServer(jsonl) {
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
      { id: 3, method: 'tools/call', params: { name: 'handoff_capsule', arguments: { session: SESSION, handoff_request: 'handoff' } } },
    ]
    const r = spawnSync(process.execPath, [join(root, 'server', 'vantacore-mcp.mjs')], {
      input: messages.map((m) => JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n').join(''),
      env: { ...process.env, CLAUDE_CONFIG_DIR: join(dir, 'config'), CLAUDE_PROJECT_DIR: project },
      encoding: 'utf8', timeout: 20000,
    })
    const answers = parse(r.stdout)
    return {
      tools: answers.find((a) => a.id === 2).result,
      text: answers.find((a) => a.id === 3).result.content[0].text.replaceAll(join(project, '.handoff'), '.handoff'),
    }
  } finally { rmSync(dir, { recursive: true, force: true }) }
}

test('the stand-in server answers what the bundled server says about this history', () => {
  const lines = parse(histories['makes-a-handoff'])
  // The engine leaves a session this short as it is, so one early answer gets neutral filler.
  lines[1].message.content[0].text += '\n\n' + 'Sand, kelp, gull, rope, buoy, mast. '.repeat(100)
  lines.push({ ...lines.at(-1), parentUuid: lines.at(-1).uuid, uuid: 'request', type: 'user', message: { role: 'user', content: 'handoff' } })
  const real = askServer(lines.map((l) => JSON.stringify(l)).join('\n') + '\n')

  assert.deepEqual(JSON.parse(read('mocks', 'vantacore', '_tools.json')), real.tools)

  // The clock and the size differ on every run.
  const plain = (text) => text.trimEnd()
    .replace(/\.handoff[\\/]\d{4}-\d\d-\d\d-\d{4}-/g, '.handoff/<time>-')
    .replace(/shrunk to \d+ characters in \d+ ms/, 'shrunk')
  const mock = read('mocks', 'vantacore', 'handoff_capsule.md').replace(/^---\n[\s\S]*?\n---\n/, '')
  assert.equal(plain(mock), plain(real.text))
  assert.match(mock, /^write the handoff to: \.handoff\/2026-01-05-1410-handoff\.md$/m)
})
