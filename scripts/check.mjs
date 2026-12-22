// Release checks. Usage: node scripts/check.mjs [folder] [--words <file>]
// Prints one line per problem and exits 1, or one line saying all is well and exits 0.
import { readFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { join, dirname, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const args = process.argv.slice(2)
let wordsPath = null
let wordsGiven = false
let folder = null
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--words') { wordsGiven = true; wordsPath = args[++i] ?? null }
  else if (!args[i].startsWith('--') && folder === null) folder = args[i]
}
const root = resolve(folder ?? join(dirname(fileURLToPath(import.meta.url)), '..'))
const problems = []
const add = (m) => problems.push(m)

const read = (rel) => {
  try { return readFileSync(join(root, rel), 'utf8') } catch { return null }
}
const readJson = (rel) => {
  const t = read(rel)
  if (t === null) { add(`${rel}: missing`); return null }
  try { return JSON.parse(t) } catch { add(`${rel}: not valid JSON`); return null }
}

function checkServer() {
  const src = readJson('server/SOURCE.json')
  if (!src) return
  let bytes = null
  try { bytes = readFileSync(join(root, 'server', 'vantacore-mcp.mjs')) } catch { /* reported below */ }
  if (!bytes) add('server/vantacore-mcp.mjs: missing')
  else if (createHash('sha256').update(bytes).digest('hex') !== src.sha256) {
    add('server/vantacore-mcp.mjs: hash differs from server/SOURCE.json')
  }
  const lic = read('server/THIRD_PARTY_LICENSES.txt')
  if (lic === null || lic.trim() === '') add('server/THIRD_PARTY_LICENSES.txt: missing or empty')
}

function checkVersions() {
  const plugin = readJson('.claude-plugin/plugin.json')
  if (!plugin) return
  const want = plugin.version
  const log = read('CHANGELOG.md')
  if (log === null) add('CHANGELOG.md: missing')
  else {
    const m = log.match(/^##\s+v?(\d+\.\d+\.\d+\S*)/m)
    if (!m) add('CHANGELOG.md: no version heading')
    else if (m[1] !== want) add(`version: plugin.json has ${want}, CHANGELOG.md has ${m[1]}`)
  }
  const market = existsSync(join(root, '.claude-plugin', 'marketplace.json'))
    ? readJson('.claude-plugin/marketplace.json') : null
  if (market) {
    const found = [market.version, market.metadata?.version, ...(market.plugins ?? []).map((p) => p.version)]
      .filter((v) => v !== undefined)
    for (const v of found) if (v !== want) add(`version: plugin.json has ${want}, marketplace.json has ${v}`)
  }
  if (plugin.supportUrl) {
    let v = null
    try { v = new URL(plugin.supportUrl).searchParams.get('v') } catch { /* below */ }
    if (v !== want) add(`version: plugin.json has ${want}, its supportUrl has ${v}`)
  }
}

function checkSkill() {
  const t = read('skills/handoff/SKILL.md')
  if (t === null) add('skills/handoff/SKILL.md: missing')
  else if (Array.from(t).length > 9000) add(`skills/handoff/SKILL.md: ${Array.from(t).length} characters, limit 9000`)
}

const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] })
const trackedFiles = () => git('ls-files', '-z').split('\0').filter(Boolean)

// Every picture and link in README.md that is not on the web has to be a file a reader gets too:
// in git, under the name as it is written. A path on this computer (C:/, file:) is not a web address.
function checkReadme() {
  const t = read('README.md')
  if (t === null) { add('README.md: missing'); return }
  let tracked
  try { tracked = trackedFiles() } catch { add('README.md: not a git repository, so its links could not be checked'); return }
  // What stands in code is shown, not followed.
  const text = t.replace(/^ {0,3}(`{3,}|~{3,})[\s\S]*?^ {0,3}\1.*$/gm, '').replace(/`[^`\n]*`/g, '')
  const forms = [
    /\]\(\s*(?:<([^>\n]*)>|([^)\s]+))/g, // [text](file) and ![text](file)
    /^ {0,3}\[(?!\^)[^\]\n]+\]:\s*(?:<([^>\n]*)>|(\S+))/gm, // [name]: file, but not the footnote [^1]: text
    /<(?:img|source|a)\b[^>]*?\s(?:src|href)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
  ]
  const targets = forms.flatMap((form) => [...text.matchAll(form)].map(([, one, other]) => one ?? other))
  // A srcset holds several files, each with its size after it.
  for (const [, one, other] of text.matchAll(/<(?:img|source)\b[^>]*?\ssrcset\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    targets.push(...(one ?? other).split(',').map((part) => part.trim().split(/\s/)[0]))
  }
  const missing = new Set()
  for (const target of targets) {
    if (/^(?:(?!file:)[a-z][a-z0-9+.-]+:|\/\/|#|$)/i.test(target)) continue
    let file = target.replace(/[?#].*$/, '').replace(/^\//, '')
    try { file = decodeURIComponent(file) } catch { /* taken as it stands */ }
    const path = relative(root, join(root, file)).split(sep).join('/')
    const inGit = path === '' || tracked.some((f) => f === path || f.startsWith(path + '/'))
    if (!inGit || !existsSync(join(root, file))) missing.add(file)
  }
  for (const file of missing) add(`README.md: ${file} is missing`)
}

function loadWords() {
  if (!wordsPath) { add('words: --words needs a file'); return [] }
  let t
  try { t = readFileSync(wordsPath, 'utf8') } catch { add('words: list not found'); return [] }
  const list = t.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
  if (list.length === 0) add('words: list has no words')
  return list
}

function checkWords() {
  const words = loadWords()
  if (words.length === 0) return
  // Whole words, any case. Printing never includes the word itself.
  const res = words.map((w) => new RegExp(`(?<![\\p{L}\\p{N}_])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}_])`, 'iu'))
  const hit = (s) => res.some((r) => r.test(s))
  let files
  try { files = trackedFiles() } catch { add('words: not a git repository'); return }
  const isImage = (b) => (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) || (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)
  files.forEach((f, idx) => {
    // A file whose name holds a listed word is only ever named by its number.
    const nameHit = hit(f)
    const label = nameHit ? `file ${idx + 1} in git ls-files` : f
    if (nameHit) add(`words: the name of ${label}`)
    let buf
    try { buf = readFileSync(join(root, f)) } catch { add(`words: ${label} could not be read`); return }
    if (buf.includes(0)) {
      if (!isImage(buf)) add(`words: ${label} is not text and could not be checked`)
      return
    }
    buf.toString('utf8').split(/\r?\n/).forEach((line, i) => {
      if (hit(line)) add(`words: ${label}:${i + 1}`)
    })
  })
  let out = ''
  try { out = git('log', '--format=%H%x1f%an%x1f%ae%x1f%cn%x1f%ce%x1f%B%x1e') } catch { out = '' }
  const recs = out.split('\x1e').map((r) => r.trim().split('\x1f')).filter((p) => p.length >= 6)
  if (recs.length === 0) { add('words: commit history could not be read'); return }
  for (const parts of recs) {
    if (parts.slice(1).some(hit)) add(`words: commit ${parts[0].slice(0, 12)}`)
  }
}

checkServer()
checkVersions()
checkSkill()
checkReadme()
if (wordsGiven) checkWords()

if (problems.length) {
  console.log(problems.join('\n'))
  process.exit(1)
}
console.log('check: all is well')
