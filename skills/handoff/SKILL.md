---
name: handoff
description: Use when the user asks for a handoff, wants to continue in a new session or chat, or says yes to your offer of one. Offer one yourself the first time the user says you forget, repeat yourself or are slow, you ask something they already answered, you contradict an earlier decision, or the session was compacted. To offer, answer the user first, then end that same reply with one line, such as "Want a handoff, so a new session can pick up from here?" You can offer without opening this skill. Offer once per session. If the conversation already holds an offer, do not bring it up again, whatever the user said to it. Never start without a yes. The skill writes one file that lets a new session continue as if nothing ended, and gives the user the message to start it with.
allowed-tools: mcp__plugin_handoff_vantacore__handoff_capsule mcp__plugin_handoff_vantacore__find_sessions mcp__vantacore__handoff_capsule mcp__vantacore__find_sessions Bash(git check-ignore *)
---

# Handoff

The session doesn't end; only the context resets. Write what the next session needs to continue mid-stride, not a history.

If the user has not asked for a handoff or said yes to one, don't start. Answer what they said and end with one line that offers it. If this conversation already holds an offer, leave that line out.

## 1. Read the user's settings

Look in the user's request and in the instructions you were given (CLAUDE.md, AGENTS.md) for a handoff location or name, extra sections, and a language. Defaults: the path the tool gives you, no extra sections, the language the work happened in.

## 2. Shrink

Call `handoff_capsule` with:

- `session`: `${CLAUDE_SESSION_ID}`. If that shows here as a placeholder and not an id, and you don't know your session's id, leave `session` out: the tool finds the running session by the request.
- `handoff_request`: the message that asked for the handoff, or said yes to your offer, word for word
- `only_handoff`: `false` if that message also asked for other work
- `output_dir`: only if they set a location

It returns the parts you need from the whole session. Don't open the session file yourself: it would use up the context you have left.

The answer ends with THE USER'S OWN MESSAGES: everything they typed, word for word and in order, each with the end of your reply before it, and then your latest reply. Their rules, decisions and corrections come from there, quoted as typed. Where another part of the answer says something else, their own words win.

| The answer says | Do this |
|---|---|
| an error about which session it is | Call `find_sessions`, show the user the list and ask which one. Call again with that id and the same `handoff_request`. If their session isn't in the list, use the last section. |
| `capsule: none` | The session was too short to shrink. Write from what you know, save to the path it gave, and say in the opening and under Full capsule that there is none. |
| `handoff request: not found` | WHERE IT STOPPED may show the handoff request itself. Use the real work before it. |
| `kept out of git: not by HANDOFF` | Run `git check-ignore` on the path, from that folder. If git ignores it, or there is no repository, go on. If git would track it, tell the user that the capsule, if there is one, is already in that folder. Ask whether the handoff goes there too or in the project's `.handoff` folder, and wait for the answer. The last section has the file rules for `.handoff`. |

## 3. Check

Check again what the handoff will say about now: git status, open pull requests, what is deployed, tests if they are quick. Note the command, and the time from the path the tool gave (`YYYY-MM-DD-HHMM`). Change nothing.

## 4. Write

Fill in all eight `##` headings of this shape, in this order. Full capsule comes last, after any extra sections. Write it in the handoff's language, headings too.

```markdown
# Handoff: <project>

You are continuing a session. Only the context was reset; the work and the decisions are the same.
<Project and folder. Dates of the session, if you know them. When this was written.>

## Where we stopped
<Their last real request, quoted. What was being done and how far it got. What waits on them.>

## What the project is
<A few lines in their framing, with the distinctions they insisted on. Each decision, with its reason.>

## Current state, checked at <HH:MM>
<Checked just now, in step 3: each with how. Not checked now, including earlier results: each with when it was last seen.>

## Done vs only claimed
<Verified: what you saw work. Reported: what someone said, and who. Guess: the rest.>

## Half-finished and next
<Open items. Decisions that wait on them. The exact next step. What not to do without their word.>

## How this user works
<Every standing rule and correction they gave, each a quote in their own words. Then their tone.>

## Where things are
<Project files, branches, reports, and the commands to check and test.>

## Full capsule
<Its path.> Open it only for a detail that isn't here.
```

Where a password or key would stand, whatever it looks like and also inside a quote, write only `[redacted]`, the mark in the tool's answer, and say where the real one belongs.

The stop point, the files and the commands come from the tool. It does not list decisions, rules or open items: take those from the user's own messages and from what you know. You also add what matters, why each decision was made, and the exact next step.

Aim for 3,000 to 10,000 characters. A short session gets a short handoff. Past 12,000, cut.

## 5. Deliver

Save it to the path the tool gave, or under the location and name they set.

End your reply with this message, in the handoff's language, for the user to paste into a new session:

> Read `<path>` and continue from it. Re-run the checks it lists before you rely on them, then answer me as if this session never ended.

If you can't write files, its first sentence is "Read the handoff below and continue from it." and the whole handoff goes under it, in the chat.

## If the tool isn't available

Write the same shape from what you know. Add to the opening: "Written without the full session file, so early details were not checked against it." Under Full capsule, write that there is none. In your reply, say that the handoff was written without the session file. If the tool is missing, add that its server needs Node 22 or newer and a restart of the agent app.

Save it to the location they set, after the git check in step 2, or to `.handoff/<YYYY-MM-DD-HHMM>-handoff.md` in the project. If you can't get the time, use the date alone, in the heading too. If the file is there, add `-2`, or the next free number, before `-handoff.md`. If `.handoff` has no `.gitignore`, make one first with the single line `*`, so private notes stay out of git.
