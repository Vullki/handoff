// After a compaction, remind the agent once per session that it may offer a handoff.
// It must never nag or break a session: on any problem it prints nothing and exits 0.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const TEXT = 'This session was just compacted. If no handoff has been offered or made in it yet, you may offer one, in one line at the end of your next reply. Start it only if the user says yes.'

try {
  const input = JSON.parse(readFileSync(0, 'utf8'))
  const id = input && typeof input === 'object' ? input.session_id : undefined
  // The id becomes part of a file name, so only plain characters are allowed.
  if (typeof id !== 'string' || !/^[A-Za-z0-9-]{1,64}$/.test(id)) process.exit(0)
  const dir = process.env.CLAUDE_PLUGIN_DATA
  if (!dir) process.exit(0)
  mkdirSync(dir, { recursive: true })
  // 'wx' is an exclusive create: when two calls race, only one gets the marker.
  writeFileSync(join(dir, `compact-reminded-${id}`), '', { flag: 'wx' })
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: TEXT },
  }))
} catch {
  // Silent on purpose.
}
