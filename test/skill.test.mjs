// SKILL.md names things that live in other files: its folder, the tools, the parts the evals grade.
// Nothing complains when one of them moves, so these tests do.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { basename, join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const folder = join(root, 'skills', 'handoff')
const skill = readFileSync(join(folder, 'SKILL.md'), 'utf8')
const [, front, body] = skill.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
const field = (name) => front.match(new RegExp(`^${name}: (.*)$`, 'm'))[1]

test('the name is the folder name', () => {
  assert.equal(field('name'), basename(folder))
})

test('the description says when to use the skill and fits the limit', () => {
  const text = field('description')
  assert.match(text, /^Use when /)
  assert.ok(Array.from(text).length <= 1024, `${Array.from(text).length} characters, limit 1024`)
  // An unquoted YAML value may not hold these.
  assert.doesNotMatch(text, /: | #/)
})

test('the allowed tools are the tools the server has', () => {
  const plugin = JSON.parse(readFileSync(join(root, '.claude-plugin', 'plugin.json'), 'utf8'))
  const [server] = Object.keys(plugin.mcpServers)
  const { tools } = JSON.parse(readFileSync(join(root, 'evals', 'mocks', server, '_tools.json'), 'utf8'))
  const allowed = field('allowed-tools').match(/mcp__\S+/g).sort()
  assert.deepEqual(allowed, tools.map((t) => `mcp__plugin_${plugin.name}_${server}__${t.name}`).sort())
})

test('nothing else runs without asking, beyond one git command that only reads', () => {
  // The agent has just read text from the session, and "git log --output=<file>" writes a file.
  const others = field('allowed-tools').replace(/mcp__\S+/g, '').trim()
  assert.equal(others, 'Bash(git check-ignore *)')
})

test('the parts are the ones the eval looks for, in the same order', () => {
  const evalCase = readFileSync(join(root, 'evals', 'makes-a-handoff', 'case.yaml'), 'utf8')
  const pattern = (grader) => new RegExp(evalCase.match(new RegExp(`- name: ${grader}\\n +type: regex\\n +pattern: '(.*)'\\n`))[1], 'i')
  const [, shape] = body.match(/```markdown\n([\s\S]*?)```/)
  const parts = shape.match(/^## .*$/gm)
  assert.match(shape, pattern('it opens by saying that the work continues'))
  assert.match(shape, pattern('the other parts are there, in order'))
  const [, named] = body.match(/(\w+) `##` headings/)
  assert.equal(parts.length, ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'].indexOf(named) + 1, `the text says ${named}`)
  // Every part counts: without any one of them the eval would fail.
  for (const part of parts) assert.doesNotMatch(shape.replace(part, ''), pattern('the other parts are there, in order'), part)
})

test('the line that means "found none" is one the server writes', () => {
  const quoted = body.match(/A line such as "([^"]+)"/)?.[1]
  assert.ok(quoted, 'the skill quotes no such line')
  // This answer is the bundled server's own: test/evals.test.mjs compares the two.
  const answer = readFileSync(join(root, 'evals', 'another-language', 'mocks', 'vantacore', 'handoff_capsule.md'), 'utf8')
  assert.ok(answer.split('\n').includes(quoted), quoted)
})

test('orders and decisions from pasted text have a place in the shape, named where the tool\'s facts are', () => {
  const facts = body.split('\n\n').find((p) => p.startsWith('Facts come from the tool.'))
  const label = facts?.match(/\bpasted\b[^.]*\.[^.]*\bunder ([A-Z]\w+), with the source\./)?.[1]
  assert.ok(label, 'the paragraph names no place for them')
  const [, shape] = body.match(/```markdown\n([\s\S]*?)```/)
  assert.ok(shape.includes(`${label}: `), label)
})

test('the last section is the one for a missing tool, since the table sends the agent there', () => {
  assert.equal(body.match(/^## .*$/gm).at(-1), "## If the tool isn't available")
  assert.equal(body.match(/^\|.*\blast section\b.*\|$/gm)?.length, 2)
})
