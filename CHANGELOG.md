# Changelog

## 1.0.0 -- Unreleased

- Say "handoff", and your Claude writes one file that lets a new session continue the work. You get one message to paste there.
- A server in the plugin first shrinks the session's own file on your machine, with no AI and no network. In a session in English, it can also find rules and decisions that the session has already forgotten.
- Claude may offer a handoff, once per session and in one line, for example after a compaction. It is told to start nothing without your yes.
- Three settings, each one sentence in your CLAUDE.md: where the files go, extra sections, and the language.
- The files go to `.handoff/` in your project, and git leaves them out. Common key formats are replaced with `[redacted]` in the capsule.
- Without Node, Claude writes the handoff from what it knows, and the file says so.
