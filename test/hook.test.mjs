import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync, readdirSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const script = join(dirname(fileURLToPath(import.meta.url)), '..', 'hooks', 'compact-reminder.mjs')
const TEXT = 'This session was just compacted. If no handoff has been offered or made in it yet, you may offer one, in one line at the end of your next reply. Start it only if the user says yes.'

function run(input, env = {}) {
  const base = { ...process.env }
  delete base.CLAUDE_PLUGIN_DATA
  const r = spawnSync(process.execPath, [script], { input, env: { ...base, ...env }, encoding: 'utf8' })
  return r
}
const payload = (id, extra = {}) => JSON.stringify({ session_id: id, source: 'compact', hook_event_name: 'SessionStart', ...extra })
function withData(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'handoff-hook-'))
  try { return fn(join(dir, 'data'), dir) } finally { rmSync(dir, { recursive: true, force: true }) }
}
function assertSilent(r) {
  assert.equal(r.status, 0)
  assert.equal(r.stdout, '')
  assert.equal(r.stderr, '')
}

test('first run for a session prints the reminder as JSON', () => withData((data) => {
  const r = run(payload('abc-123'), { CLAUDE_PLUGIN_DATA: data })
  assert.equal(r.status, 0)
  assert.equal(r.stderr, '')
  assert.deepEqual(JSON.parse(r.stdout), {
    hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: TEXT },
  })
}))

test('the data folder is created when missing', () => withData((data) => {
  assert.equal(existsSync(data), false)
  run(payload('abc'), { CLAUDE_PLUGIN_DATA: data })
  assert.equal(readdirSync(data).length, 1)
}))

test('a second run with the same session prints nothing', () => withData((data) => {
  const env = { CLAUDE_PLUGIN_DATA: data }
  assert.notEqual(run(payload('s1'), env).stdout, '')
  assertSilent(run(payload('s1'), env))
}))

test('another session prints it again', () => withData((data) => {
  const env = { CLAUDE_PLUGIN_DATA: data }
  run(payload('s1'), env)
  assert.equal(JSON.parse(run(payload('s2'), env).stdout).hookSpecificOutput.additionalContext, TEXT)
}))

test('the marker is one empty file', () => withData((data) => {
  run(payload('s1'), { CLAUDE_PLUGIN_DATA: data })
  const files = readdirSync(data)
  assert.equal(files.length, 1)
}))

test('two calls at once print only once', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'handoff-hook-'))
  try {
    const env = { ...process.env, CLAUDE_PLUGIN_DATA: join(dir, 'd') }
    const { spawn } = await import('node:child_process')
    const one = () => new Promise((res) => {
      const c = spawn(process.execPath, [script], { env })
      let out = ''
      c.stdout.on('data', (d) => { out += d })
      c.on('close', () => res(out))
      c.stdin.end(payload('same'))
    })
    const outs = await Promise.all([one(), one(), one(), one()])
    assert.equal(outs.filter((o) => o !== '').length, 1)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

const quiet = [
  ['empty input', ''],
  ['not JSON', 'nope {'],
  ['JSON null', 'null'],
  ['JSON number', '5'],
  ['JSON array', '[]'],
  ['no session id', JSON.stringify({ source: 'compact' })],
  ['numeric session id', JSON.stringify({ session_id: 5 })],
  ['empty session id', payload('')],
  ['path in session id', payload('../evil')],
  ['slash in session id', payload('a/b')],
  ['dot in session id', payload('a.b')],
  ['session id over 64 chars', payload('a'.repeat(65))],
]
for (const [name, input] of quiet) {
  test(`prints nothing and exits 0: ${name}`, () => withData((data) => {
    assertSilent(run(input, { CLAUDE_PLUGIN_DATA: data }))
    assert.equal(existsSync(data) ? readdirSync(data).length : 0, 0)
  }))
}

test('a 64-character session id is accepted', () => withData((data) => {
  assert.notEqual(run(payload('a'.repeat(64)), { CLAUDE_PLUGIN_DATA: data }).stdout, '')
}))

test('prints nothing when CLAUDE_PLUGIN_DATA is missing', () => {
  assertSilent(run(payload('s1')))
})

test('prints nothing when CLAUDE_PLUGIN_DATA is empty', () => {
  assertSilent(run(payload('s1'), { CLAUDE_PLUGIN_DATA: '' }))
})

test('prints nothing when the marker cannot be written', () => withData((data, dir) => {
  const blocker = join(dir, 'file')
  writeFileSync(blocker, 'x')
  assertSilent(run(payload('s1'), { CLAUDE_PLUGIN_DATA: blocker }))
  assertSilent(run(payload('s1'), { CLAUDE_PLUGIN_DATA: join(blocker, 'sub') }))
}))
