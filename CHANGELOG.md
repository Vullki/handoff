# Changelog

## 1.1.0 -- 2026-12-31

- The server in the plugin (VantaCore MCP server 1.2.0) also reads Codex, Kilo Code and OpenCode sessions. What you typed is taken from each agent's own record of it.
- The skill works outside Claude Code: it names the tools both ways, and no longer needs a session id it can't know. Tried end to end in Codex.
- The plugin has its icon.

## 1.0.0 -- 2026-12-31

- Say "handoff", and your Claude writes one file that lets a new session continue the work. You get one message to paste there.
- A server in the plugin first reads the session's own file on your machine, with no AI and no network. It hands your Claude where the session stopped and every message you typed, word for word and in any language, so rules and decisions the session has already forgotten come back as you said them.
- Claude may offer a handoff, once per session and in one line, for example after a compaction. It is told to start nothing without your yes.
- Three settings, each one sentence in your CLAUDE.md: where the files go, extra sections, and the language.
- The files go to `.handoff/` in your project, and git leaves them out. Common key formats are replaced with `[redacted]` in the capsule.
- Without Node, Claude writes the handoff from what it knows, and the file says so.
