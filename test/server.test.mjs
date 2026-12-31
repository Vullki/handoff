import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const serverFile = join(root, 'server', 'vantacore-mcp.mjs')
const source = JSON.parse(readFileSync(join(root, 'server', 'SOURCE.json'), 'utf8'))
const sha = (buf) => createHash('sha256').update(buf).digest('hex')

test('SOURCE.json names the package, version, commit and hash', () => {
  assert.equal(source.package, 'vantacore-mcp')
  assert.equal(source.version, '1.1.0')
  assert.equal(source.repository, 'https://github.com/Vullki/VantaCore')
  assert.match(source.commit, /^[0-9a-f]{40}$/)
  assert.match(source.sha256, /^[0-9a-f]{64}$/)
})

test('the file on disk matches SOURCE.json', () => {
  assert.equal(sha(readFileSync(serverFile)), source.sha256)
})

test('the file as git stores it matches SOURCE.json', () => {
  // Line-ending conversion would change the hash, so check the stored blob too.
  const blob = execFileSync('git', ['show', ':server/vantacore-mcp.mjs'], { cwd: root, maxBuffer: 64 * 1024 * 1024 })
  assert.equal(sha(blob), source.sha256)
})

test('the licence notices are there', () => {
  assert.ok(statSync(join(root, 'server', 'THIRD_PARTY_LICENSES.txt')).size > 0)
})

test('the server answers tools/list over stdio', async () => {
  const child = spawn(process.execPath, [serverFile], { stdio: ['pipe', 'pipe', 'pipe'] })
  const timer = setTimeout(() => child.kill(), 20000)
  try {
    const reply = await new Promise((resolve, reject) => {
      let buf = ''
      child.on('error', reject)
      child.on('close', () => reject(new Error('server closed early: ' + buf)))
      child.stdout.on('data', (d) => {
        buf += d
        for (const line of buf.split('\n')) {
          if (!line.trim()) continue
          let msg
          try { msg = JSON.parse(line) } catch { continue }
          if (msg.id === 1) {
            child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n')
            child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }) + '\n')
          }
          if (msg.id === 2) resolve(msg)
        }
      })
      child.stdin.write(JSON.stringify({
        jsonrpc: '2.0', id: 1, method: 'initialize',
        params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } },
      }) + '\n')
    })
    const names = reply.result.tools.map((t) => t.name).sort()
    assert.deepEqual(names, ['find_sessions', 'handoff_capsule'])
  } finally {
    clearTimeout(timer)
    child.kill()
  }
})
