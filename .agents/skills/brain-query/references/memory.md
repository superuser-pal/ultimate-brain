# Memory and "My rules": opening recall, "remember this", "wrap up", what the brain uses about you, and "review my memories"

The product's contract is its spec/memory.md (decision 0074). This file is how the agent carries it out. Memories are lessons for future sessions: preferences, constraints, the reasons behind choices. They are not knowledge about the world, and they never reach Notion.

## 1. At the start: read the pack

When the repo's "Ultimate Brain" block has the recall paragraph, run `brain recall --pack --json` in the repo before substantive work. Add `--task "<the task in the user's words>"` when you know it. Read its `text`.

- **Read it silently.** Don't recite it, and don't list what you loaded.
- **Mention a memory only when it shapes your approach,** in one line with its origin: "Using your rule for this repo: ask before running migrations." Say `(inferred)` when the pack says so: the user approved it, but it is still the brain's inference.
- **`work` is where the last session stopped:** each active task, with its `**Stopped:**` line. Start from there, and say in one line where you pick up. Check the branches (`git branch`) and, when the repo has a remote, the open pull requests (`gh pr list`); the pack doesn't list them. Never invent progress that no record shows.
- **`caller` is this folder's place in the brain:** its `project`, `area` and `stacks`. Keep it: the closing review's reach comes from it (§3.2).
- **`omitted` is not zero:** more memories exist than fit. When a decision needs them, search (§4). Never treat the pack as complete.
- **`work_unread` is set:** say which file couldn't be read, in one line, and go on.
- **An empty `text`:** nothing to load. Say nothing about it.

## 2. "Remember this", at any time

Is it about how the brain works (how it writes minutes, reports or the weekly row, ingests, catches up, names things)? Then it is a rule: §6. Otherwise show that one candidate (§3.2) and ask. Apply the answer as §3.3 says. Don't wait for "wrap up".

Suggest a memory yourself during the work only when forgetting it would change the current work materially, and at most once per subject per session.

## 3. "Wrap up": the closing review

The user says "wrap up", "let's close", "end of session" or similar. In Claude Code you may also offer it once when a task is finished: "Want me to save what we learned?" A no ends it. Codex makes no offer.

### 3.1 Record where the work stopped

If work is unfinished, write **one** line under its task row, in the repo's task file: `**Stopped:** <YYYY-MM-DD>: <what is done>; <what was tried and failed>; <open questions>; next: <the next action>`, under 300 characters (the pack cuts it there). A later `**Stopped:**` line replaces the earlier one. Commit it as the repo's rules say; the pack reads the working tree, so an uncommitted line still counts. For a task in GitHub or GitLab issues, write one comment instead. In a repo whose rules forbid the edit (a task file you don't own), write nothing and say so in the summary. A one-off event belongs here, not in a memory.

### 3.2 Show at most five candidates

Choose them in this order: reusable constraints, then decisions with their reasons, then costly lessons. When there are more, say how many. Every "remember this" from the session is shown as well, beyond the five. A candidate about how the brain works is a rule: show it with its place and apply it as §6 says.

For each:

```text
1. Ask before running migrations in acme-api: the production database is shared.
   Reach: project acme-api (prj-9x4t1b7e)
2. Run the slow tests only before a push. (inferred: you stopped me twice during edits, at 14:10 and 15:02)
   Reach: general
   Replaces: "Run every test after each edit" (mem-6t2b9k4d)
```

- **Text:** one to three sentences, in the user's terms.
- **Reach:** the narrowest the user's words support, from the pack's `caller` (or the folder's `.brain`). A rule said about this repo or project is `project` with the caller's project; about a whole area, `area` with its area; about a technology, `stack` with that stack. Use `general` only for explicit global wording ("always", "in every repo").
  - **When the narrow reach has no id** (the repo is linked without a project, or without that stack), don't widen it silently. Show `Reach: none yet: this repo isn't placed under a project`, and offer two answers: save it as `general`, or place the repo first (`brain link <repo> --project <prj-id> --brain <brain path>`), then save it as `project`. Decide the reach before you show the candidate, so the user approves what is saved.
- **`inferred`** when the user didn't say it in those words, with one to three examples from the session.
- **Replaces** when an eligible memory says something different. Find it with `brain recall --search "<the subject>" --json`.

Then: "Say yes, an edit, or no for each (1 yes, 2 no)."

### 3.3 Apply the answers

| Answer | Do |
|---|---|
| yes | `brain proposal new --input <file> --json`, then `brain apply --input <file> --json` with the decision below |
| an edit ("2 yes, but only for acme-api") | the same, with the user's text or reach |
| no, later, or nothing | nothing. Don't keep it anywhere |

The proposal, one per approved candidate:

```json
{ "proposals": [ {
  "kind": "new_item",
  "title": "Remember: Ask before running migrations",
  "why": "said yes at the closing review",
  "source": "agent:brain-query/20261108T140000Z",
  "passages": ["agent:brain-query/20261108T140000Z"],
  "note": { "type": "memory", "title": "Ask before running migrations",
    "frontmatter": { "summary": "acme-api: ask before running migrations; the production database is shared.",
      "scope": "project", "projects": ["prj-9x4t1b7e"], "confidence": "verified", "origin": "acme-api",
      "sources": ["agent:brain-query/20261108T140000Z"] },
    "body": "Ask before running migrations in acme-api: the production database is shared.\n" } } ] }
```

The decision, for each proposal id that `proposal new` returned, with the current time:

```json
{ "decisions": [ { "proposal": "prp-…", "action": "approve", "decided_at": "2026-11-08T14:31:05Z", "decided_by": "chat" } ] }
```

- `source`, `sources` and `passages` hold the session key `agent:brain-query/<the session's start, YYYYMMDDTHHMMSSZ>` (`proposal new` refuses a proposal without `passages`). Add to `sources` and `passages` the ids of brain notes the lesson comes from, when there are any: only notes `brain query --read` or `brain recall` returned.
- `scope` with exactly its list: `projects`, `areas` or `stacks`, never two. `general` has none.
- `confidence`: `verified` when the user said it, `inferred` when you drew it from the session, `unverified` when the user doubts it. Approval never changes it.
- `origin`: the `repo` of the folder's `.brain`, or `brain`.
- **A candidate that replaces a memory:** after its `new_item` is applied, a second proposal `{ "kind": "supersede", "title": "…", "why": "…", "source": "<the session key>", "passages": ["<the session key>"], "target": "<the new mem- id>", "supersedes": "<the old mem- id>" }`, approved the same way. The old memory stays, archived.

Before you write in the brain, read `<brain path>/.agents/write-path.md`: the rules for every write there. Then commit in the brain: `git -C <brain path> add -A memories _proposals _agreed/state.json log` and `git -C <brain path> commit -m "memory: <title>"` (or `memory: <n> lessons`). The brain path is `brain status --json`'s. Push per `settings.push`, never off the brain's working branch: the memory belongs on the working branch (`brain status`'s `branch.working`), and you never create a branch, a worktree or a pull request in the brain (decision 0086). With the warning `BRAIN_OFF_WORKING_BRANCH` and `on_working` `false` (or `working` `null`), commit but don't push: "fix my backup" brings the commit back. Then end with the backup line (brain-setup references/backup.md, "The report's last line"), with " in a session in your brain" before its full stop, since "fix my backup" runs only there: none after a push that succeeded; `<n> changes not backed up yet (Back up after each run: remind me).` with `remind`; `Not backed up: <reason>. Say "fix my backup" in a session in your brain.` when the push failed or wasn't made. From a linked repo, this is one of the two writes the brain gets; the other is a line of "My rules" (§6). Everything else stays read-only.

End with one line: `Saved <n> lessons; <n> declined. Stopped line on <task>.` (or `No work left open.`).

## 4. Searching memories

`brain recall --search "<words>" --json` returns the approved memories that reach this folder, ranked. When a decision needs a memory's whole text, read it with `brain query --read <mem-id> --json`: it returns a memory that reaches this folder, is approved and is replaced by nothing.

**History, only for a question about the past** ("what was the rule before it changed?"): add `--include-superseded` to the search, which also returns the replaced memories that reach this folder and aren't drafts, after the current ones, each marked `superseded_by`. Read a replaced memory's whole text with `brain query --read <mem-id> --historical --json`; without `--historical` it is withheld. Give the old rule as history and name what replaced it. A memory you retired (§8) has `retired_on` and nothing that replaced it: the search doesn't return it, so read it by its id with `--historical`, and call it retired. A question about how things are now, and the "Replaces" check of §3.2, never use either form.

A memory file found any other way (a grep, a folder listing, `brain index --json`) is not eligible and is never used or mentioned.

## 5. A conflicting instruction

When the user asks for something that contradicts a memory, do it for this task only, and write nothing. At "wrap up", if the difference matters, ask: "Should this replace your rule '<old>' from now on?" A yes, or the user saying "from now on" earlier, makes it a candidate that replaces the old one (§3.2). No memory expires by date. When newer evidence challenges one, say so and offer the replacement; don't drop it silently.

## 6. A rule about how the brain works: "My rules"

A rule is one line under `## My rules` in the brain's `AGENTS.md`. Every session and every scheduled run in the brain reads it and applies it as written; a memory is only returned by `brain recall`.

**Say where it goes before you ask for the yes,** in these words:

| The candidate is about | Say |
|---|---|
| how the brain works, in any folder ("summarise sessions in three bullets") | `This is about how your brain works: I'll add it to My rules.` |
| a linked repo's or a Factory's code, commands or process ("always run the linter before a PR") | `This is about <repo>: I'll save it as a memory for it.` (§3.2, the narrowest reach) |
| either, and you can't tell | `Is this about how your brain works (My rules) or about <repo> (a memory for it)?` |

The user can send it to the other place ("save it as a memory"): say the new place and ask again.

**When to offer it.** At once when the rule names work that recurs (every meeting, each ingest, the weekly row, a catch-up); otherwise the second time the user says it in the session. A passing remark is not a rule: save nothing and offer nothing. An offer not taken isn't kept anywhere.

**Stated, never inferred.** Write what the user said, joined into one line. You may offer a shorter wording; only a yes to that exact text makes it the rule. What you infer from the user's behaviour never goes to "My rules": it is a memory candidate marked `inferred` (§3.2).

**Write it,** after the yes:
1. **Look for a contradiction:** read `rules` in `brain recall --list --json`. It holds the brain's rules in every folder, so never open the brain's files for this from a linked repo. When the new rule contradicts a line, show both and ask which stands: the new one replaces that line, the old one stays and nothing is written, or both stay because the user says they don't conflict.
2. **Edit only the `## My rules` section** of `<brain path>/AGENTS.md` (the path is `brain status --json`'s): add `- <the rule>`, with no date, at the end of the section, before the next `## ` heading or at the end of the file. Never put it inside the style block, the structure block or an HTML comment. No `## My rules` heading after the rules block: add the heading at the end of the file first. The rules block's markers are missing: write nothing and say why.
3. **Commit that file alone,** once you have read `<brain path>/.agents/write-path.md`: `git -C <brain path> commit -m "rules: <the first words of the rule>" -- AGENTS.md`. Uncommitted edits already in `AGENTS.md` would go with it: name them and ask first. Push per `settings.push`, and end with the backup line, as §3.3 says. Nothing goes to `brain.json` or to Notion.

Confirm in one line: `Added to My rules: "Keep minutes under one page."`

**"Forget that rule"** shows the line it means and removes it after a yes (`rules: forget <first words>`). Changing a rule replaces its line, after a yes to the new text.

## 7. "What do you use about me here?"

Also "what do you know about how I work?". Run `brain recall --list --json` in the folder and answer in chat with one list, only from what it returns, in these five groups and this order. Say with each group how to change a line:

| Group | List | How to change it |
|---|---|---|
| Response style | the style lines, or `Standard` | in the brain: "talk to me more simply", "shorter answers" |
| The brain's fixed rules | one line: `The brain's own rules, in AGENTS.md between its rules markers; an upgrade changes them, you don't.` | not by the user |
| My rules | each line of `rules`, when `rules_apply_here` is `true`. Otherwise one line: `Your rules in My rules steer the brain's own sessions and runs, not this folder.` | "forget that rule", or state a new one (§6) |
| Memories that reach this folder | each memory with its reach, and `inferred` or `unverified` beside it when it is | say what is wrong: offer the correction or the replacement (§3.2) |
| What to track | each Area's `track` list | ask to change it: a proposal on the Area |

An item whose title is withheld is listed by its `cite`, as returned. The list is an answer in chat only: never save it, put it in a report or a Document, or send it to Notion.

## 8. "Review my memories"

Also what the weekly row's **Memories to review** line asks for. It goes over memories that may have had their day; nothing is retired without the user's yes to that one. It runs in the brain's own session, over memories of every reach: from a linked repo, say `Say "review my memories" in a session in your brain.` and stop. A scheduled run never does it.

1. **List:** `brain memory review --json`. With no candidates, say `No memories to review.` and stop. Never open the delivery file or say how often a memory was used: the brain only knows when it was given to an agent.
2. **Show at most five at a time,** numbered, each with its `text` (`(inferred)` or `(unverified)` after it when its `confidence` says so) and why it is here:
   - `no_delivery`: `no delivery recorded in 90 days`, never "unused";
   - `review_date`: `its review date, <review_on>, has passed`;
   - `archived_projects`, when there: `its project <title> is archived`, beside the reason. It is never a reason of its own.
   Then ask: `Retire, keep or later for each? You can also give one a new review date.` Recommend nothing you can't tell from the text and the reason.
3. **Apply each answer** with the `version` you showed as `--hash`:

| Answer | Do |
|---|---|
| retire | `brain memory retire <id> --hash <version>`. It is archived with nothing in its place, and no session loads it again; it stays in Git |
| keep | `brain memory keep <id> --hash <version>`. It stays in use, and the review leaves it alone for 30 days |
| later, or nothing | nothing |
| "ask me again on 1 March", "no review date" | `brain memory review-on <id> --date <YYYY-MM-DD> --hash <version>`, or `--clear` in place of `--date`. Only the user sets this date: never suggest one |
| it is wrong, or has changed | a memory that replaces it (§3.2, §3.3) |

   - `MEMORY_CHANGED`: someone edited it since. Run the review again, show its text as it is now and ask again; never reuse the earlier yes.
   - `not_a_candidate`: say it no longer needs a review; nothing was written. `unchanged`: it was already recorded.
4. **Read** `<brain path>/.agents/write-path.md`, if you haven't in this session. Then **commit** each answer in the brain. The commit holds only the memory's file and the month's log; its message is `memory: retired: <title>`, `memory: kept: <title>` or `memory: review date: <title>`. Push per `settings.push`, and end with the backup line, as §3.3 says. Nothing goes to Notion.

End with one line: `<n> retired, <n> kept, <n> left for later.`

**A review date alone** ("review this memory on 1 March") needs no review first. Find the memory with `brain recall --list --json` (`--repo <the linked repo's path>` for one that reaches only that repo). The review gives a `version` only for what it lists, so for another memory call `review-on` once with `--hash unknown`: it writes nothing and answers `MEMORY_CHANGED` with the current `version` in its `details`. Call it again with that.
