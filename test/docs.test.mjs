// README.md repeats things that are decided in other files. Nothing complains when one of them
// changes and the README doesn't, so these tests do.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (...p) => readFileSync(join(root, ...p), 'utf8')
const plugin = JSON.parse(read('.claude-plugin', 'plugin.json'))
const market = JSON.parse(read('.claude-plugin', 'marketplace.json'))
const skill = read('skills', 'handoff', 'SKILL.md')
const lines = () => read('README.md').split('\n')

test('the message to paste is the one in SKILL.md, word for word', () => {
  const [, message] = skill.match(/^> (Read `<path>`.*)$/m)
  const [before, after] = message.split('<path>')
  const shown = lines().map((l) => l.replace(/^[> ]+/, '')).filter((l) => l.startsWith(before) && l.endsWith(after))
  assert.equal(shown.length, 1, message)
  assert.match(shown[0].slice(before.length, -after.length), /^[^`]+-handoff\.md$/)
})

test('the install commands name this repository, plugin and marketplace', () => {
  const repo = new URL(plugin.repository).pathname.slice(1)
  assert.ok(lines().includes(`/plugin marketplace add ${repo}`))
  assert.ok(lines().includes(`/plugin install ${plugin.name}@${market.name}`))
})

test('the command is the plugin name and the skill name', () => {
  const [, name] = skill.match(/^name: (.*)$/m)
  assert.ok(read('README.md').includes(`\`/${plugin.name}:${name}\``))
})

test('every feedback link is the one in plugin.json, version included', () => {
  const links = read('README.md').match(/https:\/\/vullki\.com\/feedback[^)\s]*/g) ?? []
  assert.ok(links.length > 0, 'no feedback link')
  for (const link of links) assert.equal(link, plugin.supportUrl)
})

test('the parts are listed as in SKILL.md, by name and in order', () => {
  const [, shape] = skill.match(/```markdown\n([\s\S]*?)```/)
  // "Current state, checked at <HH:MM>" is "Current state" here. A few words may follow a name.
  const parts = shape.match(/^## .*$/gm).map((h) => h.slice(3).split(',')[0])
  const listed = lines()
  const first = listed.findIndex((l) => l.startsWith(`- ${parts[0]}`))
  const items = listed.slice(first, first + parts.length + 1).map((l) => l.replace(/^- /, '').split(':')[0])
  assert.deepEqual(items, [...parts, ''])
})
