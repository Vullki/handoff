![HANDOFF. Only the context resets. Many message lines become one line, and that line opens as a page.](assets/banner.png)

# HANDOFF

A long Claude Code session gets slow and forgets what you decided. Open a new one, and you explain it all again.

HANDOFF is a free Claude Code plugin. Say "handoff", and your Claude writes one file from the long session. A new session reads it and continues from there.

```text
/plugin marketplace add Vullki/handoff
/plugin install handoff@vullki-handoff
```

Type both lines in Claude Code. You also need Node 22 or newer.

## Use it

Say "handoff", or type `/handoff:handoff`. `/handoff` works too, unless another command has that name. In a made-up project it looks like this:

> **You:** handoff
>
> **Claude:** The handoff is saved. Paste this into a new session:
>
> > Read `C:\work\tide-table\.handoff\2026-01-05-1410-handoff.md` and continue from it. Re-run the checks it lists before you rely on them, then answer me as if this session never ended.

Claude may also offer a handoff, in one line and once per session, for example after a compaction. It is told to start nothing without your yes, and not to ask again after a no.

## What a handoff holds

Where we stopped, What the project is, Current state, Done vs only claimed, Half-finished and next, How this user works, Where things are, and Full capsule, which says where to find the rest.

## How it works

A server inside the plugin reads the session's own file and shrinks it to a short text, the capsule. If it isn't clear which session you mean, Claude shows you this project's newest ones to pick from. Then your Claude reads the main parts of the capsule, checks the current state again, and writes the handoff.

The server is [VantaCore](https://github.com/Vullki/VantaCore)'s. It uses no AI and no network, and it never changes the session file. On the 15 biggest sessions of one Windows PC (37 to 71 MB, measured 2026-12-22) it took about a second or less each, and the capsules were 7,600 to 35,100 characters long.

## Settings

You can set where the files go, extra sections, and the language. Each is one sentence in your CLAUDE.md, for example:

```text
Save handoffs in ~/handoffs.
Add a section called Risks to every handoff.
Write handoffs in Spanish.
```

## What it saves

Unless you set another folder, these go to `.handoff/` in your project:

- `YYYY-MM-DD-HHMM-capsule.md`, written by the server, unless the session was very short
- `YYYY-MM-DD-HHMM-handoff.md`, written by your Claude
- `.gitignore`, so git leaves the folder out

Delete the folder to delete all of it.

A folder of your own gets no `.gitignore`. If git would pick the files up there, Claude is told to ask before it saves the handoff. The capsule is already in the folder by then.

After a compaction, a hook reminds Claude that it may offer a handoff. To do this only once, it writes one empty file per compacted session into the plugin's own data folder.

## What stays on your machine

The shrinking happens on your machine. The writing is done by your own Claude, so what it reads, the main parts of the capsule included, goes where the rest of that conversation goes. Claude's checks are ordinary commands, and some, such as looking up open pull requests, can use the network. In the turn that starts the handoff, Claude can use the server and `git check-ignore` without asking you. Anything else, saving the handoff included, asks as usual.

Both files can hold private details of your work. The server replaces common key formats in the capsule with `[redacted]`, and Claude is told to do the same in the handoff. Neither can know every kind of secret, so read a file before you share it.

## Limits

- It doesn't open the new session, close or delete the old one, or make a session's memory longer.
- Without Node, the server and the reminder don't run. Claude still writes a handoff from what it knows, and the file says so.
- In tests it worked as described on Claude Opus and Sonnet. Haiku made the handoff too, but sometimes missed the offer or folded one part into another.

## Feedback

[Report a bug or suggest an idea](https://vullki.com/feedback/?tool=handoff&v=1.0.0), open an [issue](https://github.com/Vullki/handoff/issues), or write to contact@vullki.com.

## Development

```text
node --test "test/*.test.mjs"
node scripts/check.mjs
claude plugin eval . --model sonnet --allow-tools Write --scaffold --no-publish
```

The last line runs the evals. They are meant for Sonnet or Opus and use your Claude plan. `--scaffold` lets them write a small made-up project into each run's own folder. `server/SOURCE.json` names the VantaCore commit the server was built from.

## License

[MIT](LICENSE), by [VULLKI](https://vullki.com). Licenses of the packages inside the server: [THIRD_PARTY_LICENSES.txt](server/THIRD_PARTY_LICENSES.txt).
