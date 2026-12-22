![HANDOFF. Only the context resets. Many message lines become one line, and that line opens as a page.](assets/banner.png)

# HANDOFF

A long Claude Code session gets slow and forgets what you decided. Open a new one, and you explain it all again.

HANDOFF is a free Claude Code plugin. Say "handoff", and your Claude writes one file from the long session. A new session reads it and continues from there.

```text
/plugin marketplace add Vullki/handoff
/plugin install handoff@vullki-handoff
```

Type both lines in Claude Code. If your long session was already open, close Claude Code and resume that session, so the plugin's server starts too.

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

The server, from [VantaCore](https://github.com/Vullki/VantaCore), reads the session's own file and shrinks it to a short text, the capsule. It runs on your machine with no AI and no network, and never changes the session file. Your Claude reads the main parts of the capsule, checks the current state again, and writes the handoff.

The 15 biggest sessions of one Windows PC (37 to 71 MB, measured 2026-12-22) took about a second or less each and became 7,600 to 35,100 characters.

## Settings

You can set the folder, extra sections and the language, each with one sentence in your CLAUDE.md:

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

Your own Claude does the writing, so what it reads goes where the rest of that conversation goes: the main parts of the capsule and, if it isn't clear which session you mean, a list of up to 10 of this project's sessions for you to pick from, each with up to 200 characters of its last message.

Claude's checks are ordinary commands. Some, such as looking up pull requests, use the network. In the turn that starts the handoff, Claude can use the server and `git check-ignore` without asking you. Anything else, saving the handoff included, asks as usual.

The files can hold private details of your work. The server replaces common key formats with `[redacted]`, also in that list, and Claude is told to do the same in the handoff. Neither knows every kind of secret, so read a file before you share it.

## Limits

- It doesn't open the new session, close or delete the old one, or make a session's memory longer.
- The server finds rules and decisions by their English wording. In other languages, a handoff relies more on what the session still remembers.
- The files stay in one folder on one machine, and go when it goes. In a git worktree, set a folder outside the repository first. From a cloud session, copy the handoff.
- Write the handoff with Opus or Sonnet, where it worked as described in tests. Haiku was less reliable: it sometimes missed the offer, folded one part into another, or took a decision from pasted text for yours, and in an Arabic session it usually kept the headings and the message to paste in English.

## Feedback

[Report a bug or suggest an idea](https://vullki.com/feedback/?tool=handoff&v=1.0.0), open an [issue](https://github.com/Vullki/handoff/issues), or write to contact@vullki.com.

## Development

```text
node --test "test/*.test.mjs"
node scripts/check.mjs
claude plugin eval . --model sonnet --allow-tools Write --scaffold --no-publish
```

The evals run on your Claude plan and are meant for Sonnet or Opus. `--scaffold` lets them write a made-up project into each run's folder. `server/SOURCE.json` names the server's VantaCore commit.

## License

[MIT](LICENSE), by [VULLKI](https://vullki.com). The server's packages: [THIRD_PARTY_LICENSES.txt](server/THIRD_PARTY_LICENSES.txt).
