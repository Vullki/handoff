![HANDOFF. Only the context resets. Many message lines become one line, and that line opens as a page.](assets/banner.png)

# HANDOFF

A long Claude Code session gets slow and forgets what you decided. Open a new one, and you explain it all again.

HANDOFF is a free Claude Code plugin. Say "handoff", and your Claude writes one file from the long session. A new session reads it and continues from there.

```text
/plugin marketplace add Vullki/handoff
/plugin install handoff@vullki-handoff
```

Type both lines in Claude Code. If your long session was already open, type `/reload-plugins` in it, so the skill and the plugin's server load there too. If that command isn't there, close Claude Code and resume the session.

The server needs Node 22 or newer. Without it, Claude writes from what it still knows, and the file says so.

## Use it

Say "handoff", or type `/handoff:handoff`, or `/handoff` if no other command has that name. A made-up example:

> **You:** handoff
>
> **Claude:** The handoff is saved. Paste this into a new session:
>
> > Read `C:\work\tide-table\.handoff\2026-01-05-1410-handoff.md` and continue from it. Re-run the checks it lists before you rely on them, then answer me as if this session never ended.

Claude may also offer one, once per session and in one line, for example after a compaction. It is told to start nothing without your yes, and not to ask again after a no.

## What a handoff holds

- Where we stopped
- What the project is
- Current state
- Done vs only claimed
- Half-finished and next
- How this user works
- Where things are
- Full capsule: where to find the rest

## How it works

A long session has been compacted, so your Claude remembers its early hours only as summaries. The session's own file on your disk still holds every message, word for word.

The server, from [VantaCore](https://github.com/Vullki/VantaCore), reads that file on your machine, with no AI and no network, and never changes it. It hands your Claude where the session stopped, its main commands and files, and every message you typed, in order and word for word, each with the end of the reply it answered. Your rules and decisions reach the handoff as you said them, in any language. Your Claude then checks the current state again and writes the handoff.

The server also saves a short text of the whole session, the capsule, next to the handoff.

On one Windows PC, a 29 MB session that had been compacted took a third of a second (measured 2026-12-31).

## Other agents

The plugin is for Claude Code. The server inside it also reads Codex, Kilo Code and OpenCode sessions, and the skill is one plain `SKILL.md` that other agents can load.

In Codex, add the server, which is the npm package [vantacore-mcp](https://www.npmjs.com/package/vantacore-mcp), and copy the `skills/handoff` folder into `~/.codex/skills/`:

```text
codex mcp add vantacore -- npx -y vantacore-mcp
```

Any other agent that can start a local MCP server takes the same command, `npx -y vantacore-mcp`.

Then say "handoff" there. This was run end to end on 2026-12-31: a Codex session wrote a handoff, and a new Codex session continued from it. Kilo Code and OpenCode sessions were read from real session files only, not from inside those apps.

## Settings

You can set the folder, extra sections and the language, each with one sentence in your CLAUDE.md (or AGENTS.md):

```text
Save handoffs in ~/handoffs.
Add a section called Risks to every handoff.
Write handoffs in Spanish.
```

Claude reads CLAUDE.md when a session starts. In a running one, say it with the request: "handoff, in Spanish".

## What it saves

Unless you set another folder, these go to `.handoff/` in your project:

- `YYYY-MM-DD-HHMM-capsule.md`, written by the server, unless the session was very short
- `YYYY-MM-DD-HHMM-handoff.md`, written by your Claude
- `.gitignore`, so git leaves the folder out

To remove them, delete `.handoff/`, if nothing else is in it. A `.handoff/` you already had, without a `.gitignore`, gets one too, and git stops showing new files in it.

A folder you set gets none. If git would pick the files up there, Claude is told to ask before it saves the handoff. The capsule, if there is one, is already there by then.

After a compaction, a hook reminds Claude of the offer. It needs Node too, and leaves one empty file per compacted session in the plugin's own data folder.

## What stays on your machine

The server starts with Claude Code and reads no session until it is called.

Your own Claude does the writing, so what it reads goes where the rest of that conversation goes: where the session stopped, its main commands and files, the messages you typed in it with the end of each reply before them, and, if it isn't clear which session you mean, a list of up to 10 of this project's sessions for you to pick from, each with up to 200 characters of its last message. A long paste inside a message is shortened there; the capsule file keeps all of it.

Claude's checks are ordinary commands. Some, such as looking up pull requests, use the network. In the turn that starts the handoff, Claude can use the server and `git check-ignore` without asking you. Anything else, saving the handoff included, asks as usual.

The files can hold private details of your work. The server replaces common key formats with `[redacted]`, also in that list, and Claude is told to do the same in the handoff. Neither knows every kind of secret, so read a file before you share it.

## Limits

- It doesn't open the new session, close or delete the old one, or make a session's memory longer.
- Which lines you typed is read from marks that recent versions of Claude Code write into the session file. An older session file may not have them, and a note written by the app can then be listed among your messages.
- After you update the plugin, a session that is already open keeps the server it started with. Close Claude Code and resume the session to get the new one.
- The files stay in one folder on one machine, and go when it goes. In a git worktree, set a folder outside the repository first. From a cloud session, copy the handoff.
- Tested in real use on Windows (2026-12-31): two long sessions, one of them compacted, each wrote a handoff, and a new session continued from each, one on Sonnet and one on Opus. Not tested on macOS or Linux. The scripted test runs were made on an earlier version of the skill: Opus and Sonnet passed them, and Haiku was less reliable.

## Feedback

[Report a bug or suggest an idea](https://vullki.com/feedback/?tool=handoff&v=1.1.0), open an [issue](https://github.com/Vullki/handoff/issues), or write to contact@vullki.com.

## Development

```text
node --test "test/*.test.mjs"
node scripts/check.mjs
claude plugin eval . --model sonnet --allow-tools Write --scaffold --no-publish
```

The evals run on your Claude plan and are meant for Sonnet or Opus. `--scaffold` lets them write a made-up project into each run's folder. `server/SOURCE.json` names the server's VantaCore commit.

## License

[MIT](LICENSE), by [VULLKI](https://vullki.com). The server's packages: [THIRD_PARTY_LICENSES.txt](server/THIRD_PARTY_LICENSES.txt).
