# Memory, handovers and recall (contract, decision 0074)

The 0.12.0 contract for six capabilities: hot opening context, cross-session handover, durable capture, targeted recall, scoped and correctable memory, and reviewed promotion (0074 "Consequences"). It adds one command, `brain recall` (cli.md §5.33), and one setting, `settings.recall` (schema §12). Everything else reuses what exists: memory notes (schema "memory", 0008, 0009), `proposal new` and `apply` decided in chat (cli.md §5.6, §5.7, §5.14.4), the restricted-evidence rule (cli.md §5.13), linked repos and their `.brain` marker (cli.md §5.12, linked-repos.md). It adds no store, queue, index, service or dependency (0074 §5). From 0.21.0 the program also counts, on this computer, how often it delivered each memory (§9): that count changes no selection, order or answer.

Both Claude Code and Codex follow this contract. Where their capabilities differ, §7 says how.

## 1. Three layers

| Layer | What it holds | Where it lives | Who writes it |
|---|---|---|---|
| Durable memory | Reusable preferences, constraints, lessons and the reasons behind choices | Memory notes, `memories/YYYY/MM/` (schema "memory") | The closing review (§3), with the user's yes |
| Work handover | Where work stopped, what was tried, open questions, the next action | The repo's own task records (§4) | The agent, in the records the repo already has |
| Hot context | A small selection of the two above for the next session | Nowhere: `brain recall --pack` computes it on every call (§5) | Nobody; it is never stored |

A handover is not copied into a memory, and a memory is not a task list (0074 §1). Hot context is never evidence: an answer cites the memory or the record, never the pack.

## 2. Eligibility (normative)

A memory is **eligible** for a caller when all of these hold:

1. Its `lifecycle` is `reviewed`. A `draft` memory is not approved (§3.3); `disputed` and `archived` are not eligible.
2. Nothing supersedes it: it has no `superseded_by` relation (schema §6).
3. Its reach includes the caller (0009, §2.1).
4. The restricted-evidence rule (cli.md §5.13) leaves it in: a memory that rule leaves out whole is not eligible. A memory with `sources` is not eligible either when that rule leaves out **every** one of them (a source it leaves out is no evidence, as `reflect` reads it, cli.md §5.32), since nothing then supports it (0055). A memory with no `sources` is judged on its own text.

**One rule for every command and every answer.** `brain recall` and `brain query` both apply this section (cli.md §5.13 step 2, §5.13.1, §5.33), so neither returns a memory it makes ineligible. (`brain index --json` lists every memory file with its `lifecycle`, for tools; `index.md` lists none. It is not a retrieval surface and no skill reads memories from it.) An agent answering a question uses a memory only when one of those commands returned it, and never a memory file it found by searching or opening the brain's folders: such a file may be unapproved or meant for another folder (0074 §2, §3).

**From 0.13.0 (0077):** this rule is part of the one eligibility rule of [eligibility.md](eligibility.md) (§2); a superseded memory is read only through its explicit historical read (§5), and a listing such as `brain index --json` is never answer evidence (§7).

### 2.1 The caller and reach

The caller is the folder the command runs for: `--repo <path>`, else the current directory. Its identity is the `.brain` marker in that folder, the repo's root, where `brain link` writes it (cli.md §5.12): `project`, `area`, `stacks`. A folder with no `.brain` has no project, area or stacks.

**From a subfolder (0.26.0, [0198](../decisions/0198-name-a-place-and-the-agent-opens-its-brief-first-and-says-what-it-lacks.md) §5).** When the folder has no `.brain`, the program looks in the folders above it, up to the root of its Git repository, and the nearest one counts: the caller is that folder, so a session in `src/` gets the root's pack. Nothing outside the repository is looked at, and a folder in no repository is looked at alone (cli.md §5.13 step 4).

Reach follows 0009, default deny:

| Memory `scope` | Reaches the caller when |
|---|---|
| `general` | always |
| `project` | the caller's `project` is in `projects` |
| `area` | the caller's `area` is in `areas`, or the caller's project's `area` is |
| `stack` | the caller's `stacks` and the memory's `stacks` share one |

**A place named in the brain's folder (0.26.0, 0198 §5).** When the user names an Area or a project there, `--place <id>` (cli.md §5.33, §5.13.1) makes it the caller's place for that one call, and the table applies to it as it does to a folder linked to it: a project brings its own lessons and those of its Area, an Area its own. No other place's come, and `stack` memories stay out. A Domain keeps no lessons: its Areas do, each by its id. In a linked folder, `--place` changes nothing. Only the brain's own folder has it, not a folder inside it.

A caller never widens the reach the writer declared. The brain itself, run with `--repo` naming the brain or with no `.brain`, is a caller with no project, area or stacks: only `general` memories reach it. (One exception: the retirement review in the brain's own session, and Weekly's count of it, cover every memory whatever its reach, §6.5.)

### 2.2 Labels

Every memory the CLI returns carries `confidence` (schema "memory"). `inferred` and `unverified` are shown with that word beside the text, every time. Approval does not change `confidence`: an approved inferred lesson stays `inferred` (0074 §2).

## 3. Durable capture: the closing review

### 3.1 When

- **"Wrap up"** (or the user's own words for it, such as "let's close", "end of session"): the agent runs the closing review. This is the rule in both agents.
- **"Remember this"**, at any time: the agent shows that one candidate (§3.2) and asks. From 0.20.0 a candidate about how the brain works is a rule for "My rules", not a memory (§3.4).
- **Immediate suggestion:** only when forgetting it would change the current work materially; at most once per subject per session (0074 §2).
- **Claude Code's offer** at the end of a task is a convenience: the agent may offer the review once ("Want me to save what we learned?"); declining ends it. Codex has no such offer (§7).

### 3.2 What the agent shows

At most **five** suggested candidates, chosen in this order: reusable constraints, then decisions with their reasons, then costly lessons. When there are more, the agent says how many. Every candidate the user asked for with "remember this" is shown as well, beyond the five.

Each candidate shows:

- the text, one to three sentences;
- its reach (`scope` and its list), the **narrowest** the user's words support. A project instruction stays a project memory. Only explicit general wording ("always", "in every repo") supports `general`. When the narrow reach has no id (the caller's `.brain` has no project, or not that stack), the agent says so and asks: `general`, or place the repo first (`brain link --project`) and then save it narrow. It never widens the reach silently (0009);
- `inferred`, when the user didn't say it in those words, with one to three examples from the session that support it;
- the memory it would supersede, when one is eligible and says something different (§6).

A one-off event is not a candidate; it belongs in the work record (§4).

### 3.3 The answers and what each writes

| Answer | Writes |
|---|---|
| yes | `proposal new` with a `new_item` memory note, then `apply` decided in chat. The memory is written `reviewed` (cli.md §5.7 `new_item`). Decided in chat, it never waits as a pending proposal (cli.md §5.14.4, capture-and-review §7.1) |
| yes, with an edit | The same, with the user's text or reach |
| no, or later | Nothing. A candidate isn't kept: when the session's evidence recurs, a later closing review may show it again |

There is no waiting list of candidates: 0074 §2 allows no parallel approval queue, and a memory is approved or it doesn't exist. A `draft` memory (one written by `note new` some other way, or before 0.12.0) is not eligible (§2) until something reviews it. Memories never reach Notion (0008), so none of this has a Notion step.

The closing review, "remember this" and the "wrap up" phrase are a section of the `brain-query` skill, which every linked repo has (cli.md §5.12). It is written in the skills fork and arrives as a released snapshot (skills-delivery.md §9.5), in a build task after this contract.

The memory's frontmatter: `scope` and its list (schema "memory"), `confidence` (`verified` when the user stated it, `inferred` otherwise, `unverified` when the user doubts it), `origin` (the caller's `.brain` `repo`, or `brain` when there is none), and `sources`: the session's key `agent:brain-query/<the session's start, YYYYMMDDTHHMMSSZ>` (schema §1 source keys), plus the ids of the notes or inputs it comes from when the brain holds them. The session key is the memory's provenance (0008); it is no note, so §2 rule 4 never leaves it out.

**The proposals** (CC-171): one per answered candidate. `title` is `Remember: <the memory's title>`, `why` is the user's words or "said yes at the closing review", and `source` is the same session key. A memory that supersedes one is a `new_item`, then a `supersede` with `target` the new memory and `supersedes` the old one, each applied in chat (§6.2).

**The commit** (CC-171). The writes go through `brain` commands only, never by editing the brain's files. Then the agent commits them in the brain repo, `git -C <brain path>` (the path `brain status --json` gives), with the message `memory: <title>` (one memory) or `memory: <n> lessons` (more), and pushes per `settings.push` (schema §12). From a linked repo, this is one of the two writes the brain gets, and the user approves each memory in it; the other, from 0.20.0, is a line of "My rules" (§3.4), also approved one by one. The block's recall paragraph names both exceptions to its read-only line (cli.md §5.12), and the skill's read-only rule names them too; in a repo linked without the recall paragraph, the closing review still runs when the user asks for it, with the same exceptions. Everything else stays read-only.

### 3.4 A rule about how the brain works: "My rules" (0.20.0; decision [0112](../decisions/0112-0-18-0-fourteen-features-and-espanol-in-0-19-0.md) §1, [0123](../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) §8, [0125](../decisions/0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md) §4)

A candidate about **how the brain works** (how it writes minutes, ingests, writes reports and the weekly row, catches up, names things) is a **rule**. It is kept as one line under `## My rules` in the brain's `AGENTS.md`, which every session and every scheduled run in the brain reads, instead of as a memory, which only `brain recall` returns. A lesson about a linked repo or a Factory (its code, its commands, its process) stays a memory with its reach (§3.2), as before.

**Which one, said before the yes.** The agent decides, and says where the candidate goes before it asks:

| The candidate is about | It goes to | The agent says, before the yes |
|---|---|---|
| how the brain works, said in any folder | "My rules" | `This is about how your brain works: I'll add it to My rules.` |
| a linked repo's or a Factory's code, commands or process (0125 Q18a) | a memory of that repo, with the narrowest reach (§3.2) | `This is about <repo>: I'll save it as a memory for it.` |
| either, and the agent can't tell | the user chooses | `Is this about how your brain works (My rules) or about <repo> (a memory for it)?` |

The user can send a rule to memory instead ("save it as a memory"), or a memory to "My rules"; the agent then says the new place and asks again. In a Factory session the rule is the same as in any linked repo (0125 Q18a): "always run the linter before a PR" is about the repo; "summarise sessions in three bullets" is about the brain.

**When it is offered** (0123 §8). At once, when the rule names work that recurs (every meeting, each ingest, the weekly row, a catch-up); otherwise the second time the user says it in the session. Like a memory candidate, an offer that isn't taken is not kept (§3.3: no waiting list).

**Stated, never inferred.** A rule is written only in the user's words: what the user said, joined into one line. The agent may offer a shorter wording, and only the user's yes to that exact text makes it theirs. A rule the agent inferred from the user's behaviour is never written to "My rules": it is offered as a memory candidate marked `inferred` (§3.2), as before 0.20.0, and becomes a rule only when the user states it.

**The line.** `- <the rule>`, on its own line, with no date (Git keeps when it was stated; #550 contract default 1), written at the end of the `## My rules` section (before the next `## ` heading, or at the end of the file), never inside the style block or the structure block (cli.md §5.3.1, §5.8.1) and never inside an HTML comment. The placement rules are setup.md §4's: a missing `## My rules` heading is added at the end of the file first; with the rules block's markers missing, nothing is written and the agent says why.

**A rule that contradicts one already there** is not added beside it. Before it writes, the agent reads the rules with `brain recall --list --json`, whose `rules` holds the brain's "My rules" in every folder (cli.md §5.33), so from a linked folder or a Factory it never opens the brain's files (§3.3), and, when the new rule contradicts a line, shows both and asks which stands: the new one replaces that line; the old one stays and nothing is written; or both stay when the user says they don't conflict.

**"Forget that rule"** shows the line it means and removes it after a yes. Changing a rule is replacing its line, after a yes. "My rules" is the user's section: `brain upgrade` never touches it (cli.md §5.15 step 1).

**Writing and the commit.** The agent edits only the `## My rules` section of the brain's `AGENTS.md`, then commits that file alone, `git -C <brain path>`, with the message `rules: <the first words of the rule>` (or `rules: forget <first words>`), and pushes per `settings.push`. In the brain this is how setup writes its two lines (setup.md §4). From a linked folder or a Factory, the brain's path is the one `brain status --json` gives, and this is the second of the two writes the folder makes to the brain (§3.3). Nothing in `brain.json` records a rule, and nothing reaches Notion.

**Reading the rules** (one rule for every reader: §3.5's list and `brain schedule show`, cli.md §5.21.6). The rules are the lines of the brain's `AGENTS.md` from the first `## My rules` heading after the rules block's end marker to the next `## ` heading or the end of the file, outside HTML comments and outside the style and structure blocks; a line that is blank, or a heading, is not a rule. A leading `- ` or `* ` is dropped. Setup's `Drop folder:` and `Language:` lines are rules too: they steer every run.

**A scheduled run applies a stated rule as written** (0051 as amended by 0111; cli.md §6.1, weekly-review.md §1). Nothing is built to load "My rules" (0125 §4, check 3 of #550): a scheduled `claude -p` and `codex exec`, started in the brain folder, both applied a marker rule from `## My rules`. Claude Code reads the brain's `AGENTS.md` through `CLAUDE.md`'s `@AGENTS.md` line, and the Ultimate Assistant sub-agent gets the same files: a sub-agent's initial context holds "every level of the CLAUDE.md hierarchy the main conversation loads", unless its definition sets `omitClaudeMd`, which the template's `ultimate-assistant` doesn't ([Claude Code sub-agents](https://code.claude.com/docs/en/sub-agents), "What loads at startup", read 2026-12-07); Codex reads `AGENTS.md` as its project instructions and has no sub-agent. The rules a run will apply are listed with the jobs (cli.md §5.21.6), so nothing steers an unattended run unseen (0112 §5).

**Two limits, named** (0125 §4):
- **Codex reads at most `project_doc_max_bytes`** of `AGENTS.md`, "32 KiB by default", and "stops adding files once the combined size reaches the limit" ([Codex AGENTS.md](https://learn.chatgpt.com/docs/agent-configuration/agents-md); [configuration reference](https://learn.chatgpt.com/docs/config-file/config-reference): "Maximum bytes read from `AGENTS.md` when building project instructions"; both read 2026-12-07). "My rules" sits at the end of the file, after the rules block (about 13 KB), the style block and the structure block, so it is what Codex would lose first. `brain lint` warns `agents-md-size` from 28 KiB (cli.md §5.10). Claude Code states no such limit for `CLAUDE.md` and its imports. This is an agent difference, not a platform one.
- **A brain kept under a temporary folder** loses "My rules" in Claude Code: in check 3 of #550, `claude -p` run with the brain under `/private/tmp` loaded no project instructions (`/context` showed the folder as the cause), while the same brain elsewhere loaded them. No vendor page states it. No supported setup puts a brain there, and the guide says to keep the brain in an ordinary folder (CC-382).

### 3.5 "What do you use about me here?" (0.20.0; decision 0112 §2)

Asked in any session ("what do you use about me here?", "what do you know about how I work?"), the agent runs `brain recall --list --json` in the folder (cli.md §5.33) and answers in chat with one list for that folder, grouped by where each line comes from, in this order. Each line says how to change it, through the existing path for its store:

| Group | What is listed | How the user changes a line |
|---|---|---|
| Response style | the style lines in force (cli.md §5.3.1), or `Standard` | in words, in the brain: "talk to me more simply", "shorter answers" (setup.md §7.1) |
| The brain's fixed rules | one line saying they exist and where: `The brain's own rules, in AGENTS.md between its rules markers; an upgrade changes them, you don't.` Their text is not shown (#550 contract default 2) | not by the user |
| My rules | each line (§3.4), when `rules_apply_here` is `true` (a session in the brain). In a linked folder the group is one line: `Your rules in My rules steer the brain's own sessions and runs, not this folder.` | "forget that rule", or a new rule stated (§3.4) |
| Memories that reach this folder | each memory with its reach (`scope` and its list) and `inferred` or `unverified` beside it when so (§2.2) | say what is wrong: the closing review offers the correction or the supersession (§6.2) |
| What to track | each Area's `track` list (setup.md §11): every Area that isn't archived, in the brain; the caller's Area, in a linked folder | ask to change it: the Area's `track` proposal (setup.md §11) |

- Only what `brain recall --list` returns is listed: the CLI computes reach and eligibility (§2), so the skill never rebuilds them, and a memory §2 excludes is never named. A memory in the awaiting-cleanup form is listed by its `cite` (§5.3), and so is an Area whose title is withheld, with no `track` line (cli.md §5.33).
- **Never stored and never published:** the list is an answer in chat only, never a view, a report or a Document, and never sent to Notion (0008, CC-345). It is the one answer that rests on memories by design (0112's rules for every feature).
- Both agents give the same list; nothing in it differs between Claude Code and Codex.

## 4. Work handover

A handover points at the records the repo **already has**. No new file type, and nothing about work state is copied into the brain (0074 §1; the user's answer to CC-166's question 1).

### 4.1 The records

| Record | Where | Read by |
|---|---|---|
| Task rows | The repo's task source as its link kit names it (`brain-kit.json` `tasks.source`, linked-repos.md §2.1, §2.4) | `brain recall --pack` (§5), for a `markdown` source; the agent itself, for `github` and `gitlab` |
| Open pull requests and branches | Git and the forge | The agent, with `git` and `gh` when it has them; the pack names the active task ids so the agent knows which to look for |
| The task's own notes | The lines under its row (a `**Stopped:**` line, below) or its issue comments | The agent, when it reads the row |

### 4.2 Recording where work stopped

At "wrap up", and before leaving unfinished work, the agent writes **one** `**Stopped:**` line under its task row (or one comment on its issue): the date, what is done, what was tried and failed, open questions, and the next action. A later `**Stopped:**` line replaces the earlier one. Work the agent didn't record is never invented by the next session: an interrupted session resumes from the last recorded state (0074 §1).

This line is the repo's record, written under the repo's own rules. In a repo whose rules forbid it (a task file the agent doesn't own, for example), the agent says so in its summary instead and writes nothing.

## 5. Hot context: `brain recall --pack`

Opening recall runs only when `settings.recall` is `opening` (schema §12) **and** the caller's folder is linked: it has a `.brain` (cli.md §5.12). When either is missing, the skill runs nothing, and the command, run by hand, still works.

### 5.1 Selection (normative)

1. **Memories:** the eligible ones (§2), ranked by 0009: `project`, then `area`, then `stack`, then `general`; within a level, by relevance to `--task` when given (§5.4), then by `updated`, newest first, then by `id`.
2. **Work:** when the caller's folder has a `brain-kit.json` whose `tasks.mode` is `tracked-in-repo` and whose source is `markdown`, the items of that file whose status meaning is `in_progress` or `review` (the kit's `status_map` over §2.4's defaults, linked-repos.md §2.4), in file order. The task file is read from the working tree, like the kit, not from `HEAD`: a `**Stopped:**` line is often not committed yet. Each item is its item key, title, raw status, and its **stopped line**: the first line after the item's line, before the next item or heading, that starts with `**Stopped:**`, without that prefix and trimmed, then cut to its first 300 characters and trimmed again. Characters are counted in Unicode code points here and in §5.3, so a cut never splits one. Only the lines §2.4 reads count (a line in a fenced code block is skipped), and a heading is a line matching `^#{1,6}\s`. A connected kit of the Factory starter gives the same items from its plan (below). Without such a kit there is no work section, and the agent reads its task records itself (§4.1). A kit that isn't valid or can't be read, or a task file that can't be read, leaves `work` empty and sets `work_unread` to that file's repo-relative path (`brain-kit.json`, or the task file's `path`; else `null`); it is no error, since the memories still help. Valid means linked-repos.md §2's checks: the JSON Schema, the pattern, `never_read` and the ids in the brain; the `/name` checks don't apply, since the pack reads no `repos` entry.
3. The pack holds work first, then memories, each whole, in that order, while the next item fits in the budget (§5.2). An item that doesn't fit is left out whole, never cut; the items after it are still tried. Every left-out item is counted in `omitted`.

The [Factory starter](linked-repos.md#72-the-factory-starter-0230) uses this same work selection in tracked-in-repo mode. In connected mode (0117 §3), a kit that names the `factory` starter and lists `TASKS.md` in `plan` gives the items of that file, read from the working tree with §7.2's pattern and status map. If the file isn't there, `work` is empty and `work_unread` is `null`; if it is there and can't be read, `work_unread` is `TASKS.md`. Every other connected kit gives no work items.

### 5.2 The token budget

The budget is **800 tokens** by default (`--budget <n>`, an integer from 200 to 4000), for the whole delivered text: the framing lines and every item (0074 §3).

The CLI counts with a fixed estimate: **tokens = ⌈UTF-8 bytes ÷ 3⌉**, one count over the whole delivered `text`, its LF separators included. An item fits when the `text` with its line added stays within the budget. The estimate is a guard, not evidence (0074 §3): the **measured** count decides. The evaluation (CC-165, CC-167) measures every delivered `text` with one named tokenizer and reports both numbers; the measured count must stay within the budget. If it ever doesn't, the divisor gets smaller, never the budget larger (0074 §6).

### 5.3 Output

```json
{ "ok": true, "data": {
  "caller": { "repo": "acme-api", "project": "prj-9x4t1b7e", "area": "area-2m7c4h8n", "stacks": ["supabase"] },
  "budget": 800, "tokens": 412,
  "work": [
    { "task": "CC-12", "title": "Retry the import", "status": "in progress",
      "stopped": "2026-11-07: parser done; the date test fails on leap years; next: fix it", "source": "build/TASKS.md" }
  ],
  "memories": [
    { "id": "mem-3k8d2m4q", "text": "acme-api: ask before running migrations; the prod database is shared.",
      "scope": "project", "confidence": "verified", "updated": "2026-10-30", "path": "memories/2026/10/2026-10-30-acme-api-migrations.md" }
  ],
  "omitted": { "memories": 3, "work": 0 }, "work_unread": null,
  "text": "Brain context for acme-api (prj-9x4t1b7e). Work: …"
} }
```

- `text` is what the agent reads at the start: one framing line, then the work lines, then one line per memory, joined by LF, with no LF at the end. The `tokens` count is over `text`. Its lines, byte for byte:
  - **framing:** `Brain context for {repo} ({project}).`; with no `project` in `.brain`, `Brain context for {repo}.`; with no `.brain`, `Brain context for this folder.` `{repo}` is `caller.repo`.
  - **work:** `- Work {task} ({status}): {title}`, then ` — stopped: {stopped}` when the item has a stopped line.
  - **memory:** `- {text}`, then ` (inferred)` or ` (unverified)` when its `confidence` is so.

  For the example above: `Brain context for acme-api (prj-9x4t1b7e).`, `- Work CC-12 (in progress): Retry the import — stopped: 2026-11-07: parser done; …`, `- acme-api: ask before running migrations; the prod database is shared.`
- `caller` is the `.brain`'s `repo` (else the folder's name), `project`, `area` (each `null` when absent) and `stacks` (`[]` when absent); with no `.brain`, `repo`, `project` and `area` are `null`. `work` and `memories` hold only the delivered items.
- A memory with a restricted claim is read in cli.md §5.13's awaiting-cleanup form (eligibility.md §6 rule 3): its `path` is `null`, it has `cite` (`memory <id>, title withheld: awaiting cleanup`), and its headings and comments are no text. Other memories have no `cite` key. The same holds for `--search` (§6.1).
- `memories[].text` is the memory's `summary` (as the restricted-evidence rule leaves it), else its body's first paragraph: the first run of non-blank lines that are not headings (a line matching `^#{1,6}(\s|$)` once trimmed), each trimmed and joined with one space. Headings before the run are skipped, and a heading or a blank line ends it. Either, trimmed, is cut to 300 characters at a word boundary: the longest run of its whole words that fits in 300 characters (a first word longer than that is cut at 300), with no ellipsis. The pack never expands a memory in full (0074 §3).
- With no eligible memory and no active work, `text` is empty, `tokens` is 0, and the skill says nothing. The same holds when there are items but none fits: the framing line is never delivered alone.

### 5.4 Relevance

`--task "<text>"` ranks memories within a reach level by the token overlap between the task text and the memory's `text` (§5.3), with cli.md §5.13 step 1's tokens and stopwords: the number of distinct task tokens equal to a token of the memory's text, more first. Tokens match exactly, not by prefix. Ties keep the §5.1 order. Without `--task`, there is no relevance step.

### 5.5 How the agent uses it

The agent reads the pack silently. It mentions a memory only when it shapes the approach, in one line with its origin ("Using your rule from acme-api: ask before migrations"). It never recites the pack (0074 §3). When the pack says `omitted`, and a decision needs more, the agent searches (§6.1); it never assumes the pack is complete.

## 6. Targeted recall and correction

### 6.1 `brain recall --search "<query>"`

`brain recall --search "<query>"` returns compact results over the **eligible** memories (§2), ranked like `brain query --candidates` (cli.md §5.13, the same scoring), at most `--limit` (default 10, at most 50). Each result has the same fields as a pack memory, plus `score`. `--include-superseded` also returns memories that something supersedes, each marked `superseded_by`, after the eligible ones; drafts and memories outside the caller's reach are never returned. Knowledge about the world is still `brain query --candidates`; neither command expands a note in full. When a decision needs a memory's whole text, the agent reads it with `brain query --read <id>` (cli.md §5.13.1), which applies §2, not by opening the file. A superseded memory is read only by the explicit historical read, `brain query --read <id> --historical`, which returns what `--include-superseded` returns, labelled `"historical": true` (eligibility.md §5, 0077 §2); without the option it is withheld. Both historical forms are for a question about the past; a question about the present gets the eligible memories only.

- **Score:** §5.13 steps 1, 3 and 5 over the memory notes, as the restricted-evidence rule leaves them. The context boost of step 4 reads the memory's lists: +3 when its `projects` holds the caller's `project`, else +2 when its `areas` holds the caller's `area` or the area of the caller's project.
- **Superseded:** with `--include-superseded`, a memory with a `superseded_by` relation is returned when it is not a `draft`, its reach includes the caller and the restricted-evidence rule leaves it in (§2 rules 3 and 4), whatever else its `lifecycle` is. These are ranked among themselves the same way, after every eligible one, and carry `superseded_by`: that relation's target. An eligible result has no `superseded_by` key. `--limit` counts the whole list.
- **`tokens`** is §5.2's estimate over the results' `text` joined by LF.

```json
{ "ok": true, "data": {
  "caller": { "repo": "acme-api", "project": "prj-9x4t1b7e", "area": "area-2m7c4h8n", "stacks": ["supabase"] },
  "query": "migrations", "tokens": 39,
  "results": [
    { "id": "mem-3k8d2m4q", "text": "acme-api: ask before running migrations; the prod database is shared.",
      "scope": "project", "confidence": "verified", "updated": "2026-10-30", "path": "memories/2026/10/2026-10-30-acme-api-migrations.md", "score": 3.5108 },
    { "id": "mem-7c2n9x4t", "text": "acme-api: run migrations freely; staging only.",
      "scope": "project", "confidence": "verified", "updated": "2026-09-02", "path": "memories/2026/09/2026-09-02-acme-api-staging.md", "score": 3.2877, "superseded_by": "mem-3k8d2m4q" }
  ]
} }
```

### 6.2 Correction and supersession

- **A conflicting instruction** applies to the current task only, by default. Nothing is written. At "wrap up", when the distinction matters, the agent asks whether it should change the lasting rule (0074 §4).
- **"From now on", or a yes at that question:** the closing review shows a candidate that supersedes the old memory. Its yes writes the new memory (§3.3), then a `supersede` proposal decided in chat (schema §11.2): the old memory gets `superseded_by` and `lifecycle: archived`, the new one `supersedes`. The old file stays.
- **No expiry:** no date makes a memory ineligible. When newer evidence challenges an eligible memory, the agent says so and offers the supersession; it doesn't drop the memory silently.

### 6.3 Promotion

A memory that turns out to be knowledge about the world is promoted by a reviewed step: a `new_item` proposal for the knowledge note with `relations: [{ type: derived_from, target: <mem id> }]`, decided like any other. The memory gets no edit: its link is the computed `used_by` (schema §6). Promotion is never automatic.

### 6.4 "Still true" (0.21.0)

The answer to the check `memory-old` (cli/key-layer.md §5.55.2) when nothing changed. It is an `update_fact` on the memory, decided in chat: `field` `confirmed`, `after` the day of the yes (`YYYY-MM-DD`), `source` and `passages` the session's key (§3.3), `title` `Still true: <the memory's title>`.

- **What it writes:** `facts.confirmed` with its `timeline` entry (schema §5), and `updated` = today, as every applied change does. The check is then quiet for 180 days, and the day of each yes stays in the timeline.
- **What it leaves:** the memory's `summary`, body, reach, `sources` and `confidence`. Confirming changes no word and, as approval, no `confidence` (§2.2). An `add_to_note` isn't used: it would add a line to the memory's own text at each yes.
- **Committed** as §3.3 says, with the message `memory: still true: <title>`.

### 6.5 Retirement review (0.23.0)

Decision [0172](../decisions/0172-the-0-23-0-scope-review-memory-scheduling-and-the-rules-trial.md) amends [0144](../decisions/0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §7. Weekly's aggregate (§19) and “review my memories” in an attended session use the same local check over **every** memory in the brain that §2 rules 1, 2 and 4 leave eligible, whatever its reach: `general`, `project`, `area` and `stack` (the author's answer, 2026-12-22). The brain holds them all, so reviewing them there reveals nothing new. This is the one exception to rule 3, and it holds only for the brain's own review and Weekly's count: a narrower caller, such as a linked repo's session, never gains access to memories outside its reach. A memory is one candidate when either condition holds:

- **No delivery recorded for at least 90 days.** Use this computer's delivery history (§9). Both the history and the memory's original creation date must go back at least 90 days. Use the latest recorded load or search day across both kinds. When the file covers the period and names neither kind for the memory, no delivery was recorded in that period. New, missing, unreadable or reset tracking, or a memory too new to have the required coverage, gives no inactivity candidate. Say “no delivery recorded”, since the counter never establishes actual use or lack of use.
- **An explicit review date has passed.** The date belongs to the memory and only the user sets it. There is no default. This condition is evaluated even if no delivery history exists. Compare UTC calendar dates, as in §9.

A project's archival, when known and eligible to mention (the project note is archived, under `archive/` or archived in Notion, and the restricted-evidence rule leaves it in), is context for the session, given with a `project`-scope memory, distinct from either qualifying reason. Archive status alone creates no retirement candidate. A memory meeting both conditions appears once, with both reasons. A keep pause suppresses both reasons for 30 calendar days unless the user initiates a separate explicit decision about that memory.

Only the eligible count goes to the weekly plan and [row](weekly-review.md#19-memories-to-review-0230-0172-cc-544). No candidate list is stored by an unattended run, published, or written as a pending proposal. In the session, retrieve candidate information through the governed memory read. Show each eligible candidate's wording and reason, and ask which to retire, keep or leave for later. The delivery file remains out of agent output as in §9.2. The session can describe the reason without showing telemetry records. The user may set, change or remove their explicit review date there. Each mutation follows the attended version check below.

- **Retire:** only the user's explicit agreement for that version archives the memory. Reuse §6.2's attended memory-write, commit and archive path, leaving its ID, file, content and reach intact. Record the retirement date and set `lifecycle: archived`. There is no successor relation for retirement. Current recall excludes it immediately. An explicit historical read can return it with its retirement label, subject to the same reach and exclusion rules. The memory stays private and in Git.
- **Keep:** record a private pause until the UTC date 30 days after the decision. It affects reminders only. The memory stays eligible and the explicit review date stays as the user set it.
- **Later or no answer:** write nothing.

**The commands** are [cli.md §5.58](cli/memory.md)'s: `brain memory review` lists the candidates with their reasons and each memory's version, and `memory retire`, `memory keep` and `memory review-on` record an answer against that version. They run in the brain and cover every reach, as above; the review date counts from today's UTC date when it is today or earlier.

Before recording a decision, re-read eligibility and the memory version and recheck the candidate and any keep pause against current state. If the version changed, show the current eligible memory and ask for fresh agreement. If it is no longer a candidate, say so and make no retirement write. Apply the mutation against the checked version so a concurrent edit cannot inherit that agreement. A retry of an already recorded decision adds no second retirement or extended pause. The path never writes a memory or its details to Notion and never changes “My rules”.

## 7. Agents and opt-in

| | Claude Code | Codex |
|---|---|---|
| Opening recall | The `brain link` instruction block tells the agent to run `brain recall --pack --json` before substantive work and read its `text` (cli.md §5.12) | The same block, the same rule |
| Targeted recall | The block's `How:` paragraph names `brain recall --search` beside `brain query --candidates`, to run before the agent says the brain has nothing (cli.md §5.12, CC-444): Claude Code may answer from the block's commands without loading the `brain-query` skill. In the brain itself, the trust rule "Say how sure you are" of the rules block says the same (`templates/brain/AGENTS.md`, which `brain upgrade` writes, cli.md §5.15 step 1) | The same block and rule; Codex also reads the skill, whose step 3 says the same |
| Closing review | "Wrap up", plus the optional offer (§3.1) | "Wrap up" only |
| Remember this | Both, any time | Both, any time |
| "My rules" (§3.4, 0.20.0) | read through `CLAUDE.md`'s `@AGENTS.md`, in sessions, scheduled runs and the Ultimate Assistant sub-agent; no size limit stated | read as the project's `AGENTS.md` up to `project_doc_max_bytes` (32 KiB by default); no sub-agent |
| "What do you use about me here?" (§3.5, 0.20.0) | `brain recall --list` | the same |

- **Opt-in:** `settings.recall` is `off` by default. Setup asks once whether to turn it on (`brain config set settings.recall '"opening"'`). Turning it on or off changes nothing until `brain link` runs again in each repo, which then adds or removes the block's recall paragraph. Nothing is installed globally: no hook, no user-level setting, and no repo the user didn't link (0074 §3). A Claude Code `SessionStart` hook could run the pack without the agent's step; it is left out of 0.12.0 because `brain link` would have to merge the repo's `.claude/settings.json`.
- **Connected workflows** (connected-workflows.md): a repo running a connected workflow without a `.brain` gets no recall, whatever the setting.
- **No cache:** `brain recall` reads the files on every call. A change to approval, reach, exclusion, correction or supersession takes effect on the next call, with nothing to invalidate. A later index must be rebuildable from the files and must never return what §2 excludes (0074 §3). The limit of 3 seconds on 10,000 notes is met without one (retrieval.md §7.1, 0181 §11).

## 8. The evaluation adapter (CC-165)

The evaluation set's adapter maps its cases to these commands:

| Case kind | Command | What is scored |
|---|---|---|
| Opening (agent switch, later session) | `brain recall --pack --repo <case repo> [--task …]` | the expected memories and task rows are in `memories` and `work`; nothing §2 excludes is; `tokens` ≤ budget, and the measured count too |
| Targeted recall | `brain recall --search` | expected evidence ids in the results |
| Knowledge question | `brain query --candidates` | as in 0.11.0 |
| Answer | the agent's answer from those results | 0074 §6's gates: correct, complete enough, cited; inference labelled; unknown stays unknown |

Errors are cli.md §5.33's: `USAGE` for every bad call, a `--repo` that isn't a folder and an invalid `.brain` included, and `SUPPRESSIONS_UNREADABLE`.

## 9. How often a memory is delivered (0.21.0; decision [0144](../decisions/0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §7)

The program counts, on this computer, how often it delivered each memory, so that a later release can ask about the ones nothing asks for (CC-544). The author's answers of 2026-12-15 settle what counts: **automatic loads and searches are both counted, and kept apart**; and **a call from a linked repo counts too, with only the memory's id, the numbers and the date kept**, nothing about the repo.

**A delivery is no proof of use.** It says that a command returned the memory, never that an answer relied on it. Every text about the count says "delivered", never "used" or "relied on". A memory every opening pack loads can have a high count and help nobody, which is why a search, a deliberate act, has its own number.

### 9.1 What counts

| Call | Counts as |
|---|---|
| `brain recall --pack`: the memories in `memories` | a **load** |
| `brain recall --search`: the memories in `results` | a **search** |
| `brain query --candidates`: the memories among `candidates` | a **search** |
| `brain query --read`: the memories returned `ok` | a **search**: the agent asked for that memory |

- **Once per memory per call**, however often the call names it. A search and then a read of the same memory are two calls.
- **A search's results are counted as returned.** In a linked repo the context boost (§6.1) puts that project's and Area's memories among the results even when no word of the search matches them, so their number of searches also says how often that repo searched.
- **Only what was delivered.** Not counted: a memory that is withheld, out of the caller's reach, left out for the budget or the limit, or returned as an id with no content (an awaiting-cleanup form with no title, text, summary or snippet). A replaced memory that a historical read returned is counted, since it was delivered.
- **The caller makes no difference:** the brain's own folder, a linked repo, a Factory, any other folder and a scheduled run count alike, and nothing says which it was.
- **Not counted:** `brain recall --list` and, from 0.23.0, `brain memory review` (you are looking at what the brain holds; a review that counted would reset the very inactivity it shows), `brain reflect` and `brain status` (neither delivers a memory to a session), and "My rules", which every session in the brain reads whole.

### 9.2 The file

`_runs/memory-deliveries.json` in the brain, gitignored with the rest of `_runs/` (cli.md §5.21.1), so it stays on this computer: never in Git, in the backup, in Notion, in a report or in any command's output.

```json
{
  "version": 1,
  "since": "2026-12-16",
  "memories": {
    "mem-3k8d2m4q": { "loads": { "count": 12, "last": "2027-01-09" }, "searches": { "count": 2, "last": "2026-12-20" } }
  }
}
```

- `since` is the day this file's count began. `loads` and `searches` each hold the count and the day of the last one (UTC); a kind with none is absent. **Nothing else is kept:** no question, answer, title, text, path, folder, repo, agent or time of day.
- **No history is not zero.** With this file, a memory it doesn't name was never delivered since that day. With no file, or one that can't be read, nothing is known about any memory.
- **A number is a minimum.** Two processes that count at the same moment never damage the file, since it is replaced whole, but one of the two deliveries can be missed. A call whose process may not write in the brain's folder (an agent's sandbox in a linked repo, for example) isn't counted. Each computer counts its own calls only.

### 9.3 When it can't count

The count never fails or changes an answer, and never makes one wait for another process: it is tried once, without a lock or a retry, and whatever goes wrong is dropped, with no warning and no line in `brain status`. The exit code, the output and the warnings are the same with and without it.

- **A missing file** is created. **A broken one** (not JSON, or not the shape above) is replaced by a new one with today's `since`: the old numbers are lost, and the new `since` says so. One that can't be opened, or whose `version` is a higher number, is left as it is.
- **A brain whose `.gitignore` has no `_runs/` line** gets no count, so the file can never be committed by accident. `brain init` writes the line and `brain upgrade` adds it (cli.md §5.15 step 1c); reading never edits `.gitignore`.
- **You can delete the file** at any time: the count starts again.

**One place.** The answer module counts (`countDeliveries` in `src/lib/answers.ts`), and whoever delivers the answer calls it once with the items it delivered: the four modes above.
