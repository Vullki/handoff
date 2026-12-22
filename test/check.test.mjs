import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const script = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'check.mjs')
const server = 'console.log("tide table server")\n'
const sha = createHash('sha256').update(server).digest('hex')

function git(dir, ...args) {
  return execFileSync('git', ['-c', 'user.name=Tester', '-c', 'user.email=tester@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8' })
}
const put = (dir, rel, text) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), text)
}

// A clean made-up plugin folder in its own small git repo.
function makeRepo(edit = () => {}) {
  const dir = mkdtempSync(join(tmpdir(), 'handoff-check-'))
  put(dir, 'server/vantacore-mcp.mjs', server)
  put(dir, 'server/THIRD_PARTY_LICENSES.txt', 'notices\n')
  put(dir, 'server/SOURCE.json', JSON.stringify({ package: 'vantacore-mcp', version: '1.0.0', sha256: sha }))
  put(dir, '.claude-plugin/plugin.json', JSON.stringify({ name: 'tides', version: '1.2.3', supportUrl: 'https://example.com/feedback/?tool=tides&v=1.2.3' }))
  put(dir, '.claude-plugin/marketplace.json', JSON.stringify({ name: 'm', plugins: [{ name: 'tides', source: './' }] }))
  put(dir, 'CHANGELOG.md', '# Changelog\n\n## 1.2.3 -- Unreleased\n\n- first\n\n## 1.0.0 -- 2026-01-01\n\n- old\n')
  put(dir, 'skills/handoff/SKILL.md', '---\nname: handoff\n---\nShort skill about tide tables.\n')
  put(dir, 'README.md', 'Tide table app notes.\n')
  edit(dir)
  git(dir, 'init', '-q')
  git(dir, 'add', '-A')
  git(dir, 'commit', '-q', '-m', 'add tide notes')
  return dir
}
function check(dir, ...args) {
  return spawnSync(process.execPath, [script, dir, ...args], { encoding: 'utf8' })
}
function withRepo(edit, fn) {
  const dir = makeRepo(edit)
  try { return fn(dir) } finally { rmSync(dir, { recursive: true, force: true }) }
}
function wordsFile(dir, text) {
  const f = join(dir, `words-${Math.random().toString(36).slice(2)}.txt`)
  writeFileSync(f, text)
  return f
}
function fails(r, re) {
  assert.equal(r.status, 1, r.stdout + r.stderr)
  assert.match(r.stdout, re)
}

test('a clean folder passes with one line and exit 0', () => withRepo(() => {}, (dir) => {
  const r = check(dir)
  assert.equal(r.status, 0, r.stdout + r.stderr)
  assert.equal(r.stdout.trim().split('\n').length, 1)
  assert.equal(r.stderr, '')
}))

test('it checks the repo it sits in when no folder is given', () => {
  const r = spawnSync(process.execPath, [script], { encoding: 'utf8' })
  assert.ok(r.status === 0 || r.status === 1)
  assert.ok(r.stdout.length > 0)
})

test('a changed server file fails', () => withRepo(() => {}, (dir) => {
  writeFileSync(join(dir, 'server/vantacore-mcp.mjs'), server + '// edited\n')
  fails(check(dir), /server/i)
}))

test('a missing server file fails without crashing', () => withRepo((d) => {}, (dir) => {
  rmSync(join(dir, 'server/vantacore-mcp.mjs'))
  fails(check(dir), /server/i)
}))

test('a missing licence notices file fails', () => withRepo(() => {}, (dir) => {
  rmSync(join(dir, 'server/THIRD_PARTY_LICENSES.txt'))
  fails(check(dir), /THIRD_PARTY_LICENSES/)
}))

test('an empty licence notices file fails', () => withRepo(() => {}, (dir) => {
  writeFileSync(join(dir, 'server/THIRD_PARTY_LICENSES.txt'), '')
  fails(check(dir), /THIRD_PARTY_LICENSES/)
}))

test('plugin.json and CHANGELOG versions that differ fail', () => withRepo(() => {}, (dir) => {
  put(dir, 'CHANGELOG.md', '# Changelog\n\n## 1.2.4 -- Unreleased\n')
  fails(check(dir), /version/i)
}))

test('the newest changelog heading is the one compared', () => withRepo((d) => {
  put(d, 'CHANGELOG.md', '# Changelog\n\n## 1.2.3 -- Unreleased\n\n## 9.9.9 -- 2020-01-01\n')
}, (dir) => {
  assert.equal(check(dir).status, 0)
}))

test('a marketplace version that differs fails', () => withRepo(() => {}, (dir) => {
  put(dir, '.claude-plugin/marketplace.json', JSON.stringify({ name: 'm', plugins: [{ name: 'tides', source: './', version: '1.0.0' }] }))
  fails(check(dir), /marketplace/i)
}))

test('a marketplace version that agrees passes', () => withRepo(() => {}, (dir) => {
  put(dir, '.claude-plugin/marketplace.json', JSON.stringify({ name: 'm', plugins: [{ name: 'tides', source: './', version: '1.2.3' }] }))
  assert.equal(check(dir).status, 0)
}))

test('a supportUrl version that differs fails', () => withRepo(() => {}, (dir) => {
  put(dir, '.claude-plugin/plugin.json', JSON.stringify({ name: 'tides', version: '1.2.3', supportUrl: 'https://example.com/feedback/?tool=tides&v=1.0.0' }))
  fails(check(dir), /supportUrl/)
}))

test('a missing SKILL.md is reported', () => withRepo(() => {}, (dir) => {
  rmSync(join(dir, 'skills/handoff/SKILL.md'))
  fails(check(dir), /SKILL\.md/)
}))

test('a missing CHANGELOG.md is reported', () => withRepo(() => {}, (dir) => {
  rmSync(join(dir, 'CHANGELOG.md'))
  fails(check(dir), /CHANGELOG/)
}))

test('SKILL.md over 9,000 characters fails', () => withRepo(() => {}, (dir) => {
  put(dir, 'skills/handoff/SKILL.md', 'x'.repeat(9001))
  fails(check(dir), /SKILL\.md/)
}))

test('SKILL.md of exactly 9,000 characters passes', () => withRepo(() => {}, (dir) => {
  put(dir, 'skills/handoff/SKILL.md', 'x'.repeat(9000))
  assert.equal(check(dir).status, 0)
}))

test('the limit counts characters, not bytes', () => withRepo(() => {}, (dir) => {
  put(dir, 'skills/handoff/SKILL.md', 'é'.repeat(5000))
  assert.equal(check(dir).status, 0)
}))

test('a picture in the README that does not exist fails', () => withRepo((d) => {
  put(d, 'README.md', '![Tides, high and low](assets/tides.png)\n\nTide table app notes.\n')
}, (dir) => {
  fails(check(dir), /^README\.md: assets\/tides\.png is missing$/m)
  put(dir, 'assets/tides.png', 'x')
  git(dir, 'add', '-A')
  const r = check(dir)
  assert.equal(r.status, 0, r.stdout)
}))

test('a file the README links to that does not exist fails, in every way to write a link', () => withRepo((d) => {
  put(d, 'README.md', [
    '[one](docs/one.md)', '[![badge](img/two.svg)](docs/three.md#top)', '[four](<docs/four five.md> "a title")',
    '[six](docs/six%20seven.md?plain=1)', '[eight][ref]', '<img src="img/nine.png" alt="">', '<a href=\'docs/ten.md\'>ten</a>', '[eleven](/docs/eleven.md)',
    '', '[ref]: docs/eight.md',
  ].join('\n') + '\n')
}, (dir) => {
  const wanted = ['docs/one.md', 'img/two.svg', 'docs/three.md', 'docs/four five.md', 'docs/six seven.md', 'docs/eight.md', 'img/nine.png', 'docs/ten.md', 'docs/eleven.md']
  const r = check(dir)
  assert.equal(r.status, 1)
  assert.deepEqual(r.stdout.trim().split('\n').sort(), wanted.map((f) => `README.md: ${f} is missing`).sort())
  for (const f of wanted) put(dir, f, 'x')
  git(dir, 'add', '-A')
  assert.equal(check(dir).status, 0, check(dir).stdout)
}))

test('every address in a srcset is a file the README needs', () => withRepo((d) => {
  put(d, 'README.md', '<picture>\n  <source media="(prefers-color-scheme: dark)" srcset="img/dark.png 1x, img/dark-2.png 2x">\n  <img src="img/light.png" srcset=\'https://example.com/w.png 1x,img/light-2.png 2x\' alt="">\n</picture>\n')
}, (dir) => {
  const r = check(dir)
  assert.deepEqual(r.stdout.trim().split('\n').sort(), ['dark-2.png', 'dark.png', 'light-2.png', 'light.png'].map((f) => `README.md: img/${f} is missing`))
}))

test('a path on this computer in the README fails: it is not a web address', () => withRepo((d) => {
  put(d, 'README.md', '[a](C:/tides/a.md), [b](file:///tides/b.md) and <img src="d:\\tides\\c.png">\n')
}, (dir) => {
  const r = check(dir)
  assert.deepEqual(r.stdout.trim().split('\n').sort(), ['C:/tides/a.md', 'd:\\tides\\c.png', 'file:///tides/b.md'].map((f) => `README.md: ${f} is missing`))
}))

test('a footnote in the README is not a link, a link in it is', () => withRepo((d) => {
  put(d, 'README.md', 'High water moves.[^1] So does low water.[^low]\n\n[^1]: About 50 minutes a day.\n[^low]: See [the table](docs/low.md).\n')
}, (dir) => {
  assert.equal(check(dir).stdout.trim(), 'README.md: docs/low.md is missing')
}))

test('a file the README links to that is only on this computer fails', () => withRepo((d) => {
  put(d, '.gitignore', 'private/\n')
  put(d, 'private/plan.md', 'x')
  put(d, 'docs/tides.md', 'x')
  put(d, 'README.md', '[plan](private/plan.md), [tides](docs/tides.md), [new](docs/new.md), [docs](docs/), [private](private) and [here](./)\n')
}, (dir) => {
  put(dir, 'docs/new.md', 'x')
  const r = check(dir)
  assert.deepEqual(r.stdout.trim().split('\n').sort(), ['docs/new.md', 'private', 'private/plan.md'].map((f) => `README.md: ${f} is missing`))
}))

test('a file the README names with other capitals fails: on the web they count', () => withRepo((d) => {
  put(d, 'docs/Tides.md', 'x')
  put(d, 'README.md', '[a](docs/Tides.md), [b](docs/tides.md) and [c](Docs/)\n')
}, (dir) => {
  const r = check(dir)
  assert.deepEqual(r.stdout.trim().split('\n').sort(), ['Docs/', 'docs/tides.md'].map((f) => `README.md: ${f} is missing`))
}))

test('a file in git that is gone from the folder fails', () => withRepo((d) => {
  put(d, 'docs/tides.md', 'x')
  put(d, 'README.md', '[a](docs/tides.md)\n')
}, (dir) => {
  rmSync(join(dir, 'docs/tides.md'))
  assert.equal(check(dir).stdout.trim(), 'README.md: docs/tides.md is missing')
}))

test('a folder that is not in git is a problem, not a pass: its links cannot be checked', () => withRepo((d) => {
  put(d, 'README.md', '[a](CHANGELOG.md)\n')
}, (dir) => {
  rmSync(join(dir, '.git'), { recursive: true, force: true })
  const r = check(dir)
  fails(r, /^README\.md: not a git repository/m)
  assert.equal(r.stderr, '')
}))

test('web links, places on the page and code in the README are not files', () => withRepo((d) => {
  put(d, 'README.md', 'See [a](https://example.com/a.png), [b](#limits), [c](mailto:tides@example.com) and [d](//example.com/d).\n\nWrite `[e](no/e.md)`.\n\n```text\n[f](no/f.md)\n```\n')
}, (dir) => {
  const r = check(dir)
  assert.equal(r.status, 0, r.stdout)
}))

test('a link in the README to a file outside the repository fails: a reader does not have it', () => withRepo((d) => {
  put(d, 'README.md', `[up](../${basename(d)}/CHANGELOG.md) and [away](../)\n`)
}, (dir) => {
  const r = check(dir)
  assert.equal(r.stdout.trim(), 'README.md: ../ is missing')
}))

test('a missing README is reported', () => withRepo(() => {}, (dir) => {
  rmSync(join(dir, 'README.md'))
  fails(check(dir), /README\.md/)
}))

test('--words: a word in a tracked file fails and is not printed', () => withRepo((d) => put(d, 'notes/a.txt', 'one\nthe Harborlight tide\n'), (dir) => {
  const f = wordsFile(dir, 'harborlight\n')
  const r = check(dir, '--words', f)
  fails(r, /notes[\\/]a\.txt/)
  assert.match(r.stdout, /:2\b/)
  assert.doesNotMatch(r.stdout + r.stderr, /harborlight/i)
}))

test('--words: whole words only', () => withRepo((d) => put(d, 'a.txt', 'harborlights and xharborlight\n'), (dir) => {
  assert.equal(check(dir, '--words', wordsFile(dir, 'harborlight\n')).status, 0)
}))

test('--words: a phrase matches, with any case', () => withRepo((d) => put(d, 'a.txt', 'See SALT MARSH notes\n'), (dir) => {
  const r = check(dir, '--words', wordsFile(dir, 'salt marsh\n'))
  fails(r, /a\.txt/)
}))

test('--words: a word in a file name fails and the path is never printed', () => withRepo((d) => {
  put(d, 'docs/harborlight-plan.md', 'plain\nthe harborlight tide\n')
}, (dir) => {
  const files = git(dir, 'ls-files').trim().split('\n')
  const n = files.indexOf('docs/harborlight-plan.md') + 1
  const r = check(dir, '--words', wordsFile(dir, 'harborlight\n'))
  assert.equal(r.status, 1)
  assert.match(r.stdout, new RegExp(`file ${n} in git ls-files`))
  assert.doesNotMatch(r.stdout + r.stderr, /harborlight/i)
  // the hit on line 2 inside that file uses the same number, not the path
  assert.equal((r.stdout.match(new RegExp(`file ${n} in git ls-files`, 'g')) || []).length >= 2, true)
}))

test('--words: an untracked file is not scanned', () => withRepo(() => {}, (dir) => {
  put(dir, 'untracked.txt', 'harborlight\n')
  assert.equal(check(dir, '--words', wordsFile(dir, 'harborlight\n')).status, 0)
}))

test('--words: a commit message fails, naming the commit and not the word', () => withRepo(() => {}, (dir) => {
  git(dir, 'commit', '-q', '--allow-empty', '-m', 'fix harborlight thing')
  const r = check(dir, '--words', wordsFile(dir, 'harborlight\n'))
  fails(r, /commit [0-9a-f]{7,}/)
  assert.doesNotMatch(r.stdout + r.stderr, /harborlight/i)
}))

test('--words: an author name fails', () => withRepo(() => {}, (dir) => {
  execFileSync('git', ['-c', 'user.name=Harborlight Person', '-c', 'user.email=x@example.com', 'commit', '-q', '--allow-empty', '-m', 'more'], { cwd: dir })
  fails(check(dir, '--words', wordsFile(dir, 'harborlight\n')), /commit [0-9a-f]{7,}/)
}))

test('--words: a committer email fails', () => withRepo(() => {}, (dir) => {
  execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', 'commit', '-q', '--allow-empty', '-m', 'more'], { cwd: dir, env: { ...process.env, GIT_COMMITTER_EMAIL: 'harborlight@example.com' } })
  fails(check(dir, '--words', wordsFile(dir, 'harborlight\n')), /commit [0-9a-f]{7,}/)
}))

test('--words: comments, blank lines and Windows line endings', () => withRepo((d) => put(d, 'a.txt', 'harborlight\n'), (dir) => {
  const clean = check(dir, '--words', wordsFile(dir, '# harborlight\r\n\r\nsandbar\r\n'))
  assert.equal(clean.status, 0, clean.stdout)
  const hit = check(dir, '--words', wordsFile(dir, '# note\r\n\r\nharborlight\r\n'))
  assert.equal(hit.status, 1)
}))

test('--words: a missing list is an error', () => withRepo(() => {}, (dir) => {
  fails(check(dir, '--words', join(dir, 'nope.txt')), /words/i)
}))

test('--words: a list with no words is an error', () => withRepo(() => {}, (dir) => {
  fails(check(dir, '--words', wordsFile(dir, '# only a comment\n\n')), /words/i)
}))

test('--words with no file is an error', () => withRepo(() => {}, (dir) => {
  fails(check(dir, '--words'), /words/i)
}))

test('--words: regex characters in a phrase are literal', () => withRepo((d) => put(d, 'a.txt', 'abc\n'), (dir) => {
  assert.equal(check(dir, '--words', wordsFile(dir, 'a.c\n')).status, 0)
}))

test('--words: a repo with no commits is a problem, not a pass', () => {
  const dir = mkdtempSync(join(tmpdir(), 'handoff-check-'))
  try {
    put(dir, 'a.txt', 'plain\n')
    git(dir, 'init', '-q')
    git(dir, 'add', '-A')
    fails(check(dir, '--words', wordsFile(dir, 'harborlight\n')), /commit/i)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('--words: a tracked file deleted from disk is a problem', () => withRepo((d) => put(d, 'gone.txt', 'x\n'), (dir) => {
  rmSync(join(dir, 'gone.txt'))
  const r = check(dir, '--words', wordsFile(dir, 'harborlight\n'))
  fails(r, /could not be read/i)
  assert.doesNotMatch(r.stdout, /harborlight/i)
}))

test('--words: a UTF-16 file cannot be read as text and is a problem', () => withRepo((d) => {
  writeFileSync(join(d, 'u16.txt'), Buffer.from('\ufeffharborlight\n', 'utf16le'))
}, (dir) => {
  const r = check(dir, '--words', wordsFile(dir, 'harborlight\n'))
  fails(r, /not text/i)
  assert.doesNotMatch(r.stdout + r.stderr, /harborlight/i)
}))

test('--words: PNG and JPEG files with NUL bytes are skipped', () => withRepo((d) => {
  writeFileSync(join(d, 'a.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]))
  writeFileSync(join(d, 'b.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0]))
}, (dir) => {
  const r = check(dir, '--words', wordsFile(dir, 'harborlight\n'))
  assert.equal(r.status, 0, r.stdout)
}))
