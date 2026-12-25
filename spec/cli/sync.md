Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.14 `brain sync …` (Notion helpers, CX-10)

The sync, apply and ingest skills read and write Notion through the MCP. These commands do the deterministic parts. Flow of one `brain sync` skill run:

```text
brain sync tracked                      → the tasks that track open questions (§5.14.1)
brain sync wording                      → the accepted-wording candidates and their since (§5.14.11)
brain sync properties                   → the properties each query asks for (§5.14.12)
skill reads Notion rows (MCP)           → each query reply saved as a file
brain sync snapshot --input <files> --output snapshot.json   (§5.14.10; records the pull)
brain sync plan --input snapshot.json   → plan.json   (read-only)
brain sync apply --input plan.json      → creates notes, applies Notion-owned fields, queues your corrections and finished tracked tasks as questions
brain index; brain views; brain lint; git commit
brain sync render --changed --plan plan.json   → payloads for Notion
skill writes pages (MCP)                → results.json
brain sync record --input results.json  → stores page ids and what was published; git commit
```

**Pull before push.** Skills always run `plan` and `apply` before publishing, so your Notion edits are read before the brain republishes. The weekly review, which applies nothing of a plan ([weekly-review.md](../weekly-review.md)), runs `plan` alone.

**The pull record (0.20.0, [0142](../../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §3.3, §3.4).** `_runs/sync.json` in the brain, gitignored with the rest of `_runs/` (§5.21.1): this computer's newest pull and what was done with it. It holds ids, times, hashes, result codes and reasons, never a value or a text:

```json
{ "version": 1,
  "snapshot": { "digest": "sha256:…", "as_of": "2026-12-05T09:00:00Z", "read_from": "2026-12-05T08:57:12Z" },
  "published_at": null,
  "plans": [ { "id": "sha256:…", "options": { "record_only": false, "skip_conflicted": true }, "started": "2026-12-05T09:02:00Z", "finished": null,
               "items": { "create/org-5h2k8q1w": { "result": "applied" }, "corrections/per-3h8w2n6c/facts.role": { "result": "written", "proposal": "prp-6k2m8q4w" } },
               "notes": { "org-5h2k8q1w": "sha256:…" } } ],
  "cut_off": { "at": "2026-12-05T08:47:00Z",
               "databases": { "areas": { "id": "<database id>", "whole": "2026-12-01T18:02:40Z" }, "goals": { "id": "<database id>", "whole": "2026-12-05T08:57:12Z" } } } }
```

- `sync snapshot` replaces the whole file, keeping only `published_at` and `cut_off`, so it describes one pull. `sync apply` writes `plans`, one entry per plan it started, in the order started (§5.14.3), and `cut_off` when a plan is applied in full (below). `sync record` writes `published_at` (§5.14.6), and `sync publish` through its steps (§5.14.16). Nothing else writes it, and each write is atomic (§3.6). **Each writer reads the record again under the records lock** (0.22.0, CC-640, §3.6 item 8) and changes only its own part, so a `sync snapshot` or `sync record` beside an apply's write keeps both: `published_at` and `cut_off` aren't lost, and an older snapshot doesn't come back. A lock that stays held is `WRITE_CONFLICT`, and nothing is written. A record written before 0.22.0 has no `cut_off` and is read as before.
- A file that is missing, unreadable, or not of this shape and version is **no pull**: each command that needs one refuses and says to pull again, and the next `sync snapshot` replaces the file. It is never read as a pass.
- It is local. A plan taken to another computer, or to another copy of the brain, has no pull there.

**The incremental pull (0.22.0, CC-268).** A pull reads a database whole only when it must. Otherwise it reads only the rows edited at or after the **cut-off**: the time before which every edit in Notion is already in the brain. Both paths use one rule. With the brain's token, `sync pull` asks Notion for those rows (§5.14.15). With no token, the skill queries each database with the cut-off that `sync properties` gives (§5.14.12), and passes those cut-offs to `sync snapshot --since` as they came (§5.14.10).

- **Where the cut-off comes from.** `cut_off` in the pull record. `sync apply` writes it when the plan it applies ends with no item `skipped` or `failed` (§5.14.3). It copies the plan's `binding.cut_off` (§5.14.2). A plan with a skipped item, a partly applied plan and a plan that is never applied (the weekly review's) leave the earlier `cut_off`, so the next pull reads from that earlier time, which is more.
- **Its time, `at`.** `sync plan` sets it to the earliest of:
  - the snapshot's `read_from`, minus 10 minutes, at a whole minute. Notion rounds an edit time down to the minute, and the 10 minutes cover a clock on this computer that runs a little fast;
  - the `last_edited` of each row that gave a conflict, or an `ignored` entry that holds a property back (`NOT_CORRECTABLE`, `UNKNOWN_OPTION`; §5.14.4), at a whole minute. `sync render` holds such a property only while the plan lists it, so that row is read again by every pull until it gives no conflict, and the brain's value never overwrites your edit.
- **Which databases it covers, `databases`.** One entry per database the snapshot read, other than `tasks`. `id` is its id in `brain.json` at that pull, compared without dashes and in lower case. `whole` is the `read_from` of its last read in full: this snapshot's when this read was whole, otherwise the earlier entry's.
- **A database is read whole**, with no cut-off, when any of these holds:
  - there is no readable record, or the record has no `cut_off`: the first pull, a lost or unreadable record, or a record from before 0.22.0;
  - the database has no entry in `databases`, or its entry's `id` isn't its id now: a module turned on since, or a database replaced;
  - its `whole` is more than 7 days before **this read**, whenever the last applied pull was. A row whose own edit time doesn't move is still read within a week. A change made through a two-way relation from the other page is one such case. The time of this read is `sync pull`'s own `--now`, or, on the agent's path, `sync properties`' `--now`. Only those two commands count the week. `sync snapshot --since` takes their answer as it was given and never counts it again, so a slow session can't record a read from the cut-off as whole;
  - it is `goals` or `key_results`. A goal's Key Results list is rebuilt from the whole Key Results read (§5.14.2), and a goal's Progress is a rollup, whose change doesn't move the goal's edit time;
  - it is read by a query with a filter of its own: the tracked tasks, which are read by page id, the Tasks queries, and the `ready` and `receipts` queries;
  - it is `tasks`. Its queries select rows by what they hold now (Document asked ticked, an empty Area on an open task), not by when they were edited, and the weekly plan and the assistant's findings count open tasks: a task left as it is must still be found.
- **A request left ticked is read again.** When the Inbox or Documents is read since the cut-off, an `asked` query of that database, read whole, also returns every row whose Document asked, Refresh asked or Refresh box is ticked or whose What to fix isn't empty (§5.14.15). A request a run skipped keeps its box ticked, and the next pull sees it again, as it does after a whole read.
- **A row not sent is unchanged.** `sync plan` compares only the rows it is given (§5.14.2). A note whose row was not read keeps its values, its corrections and its links. A row is never taken as removed because it is missing.
- **Accepted wording keeps its own selection** (§5.14.7): its query and its `since` are unchanged, and the same pass's Documents read stands in for it only when that read was whole.

**What checks what.** `sync snapshot` refuses an incomplete read (§5.14.10), `sync plan` binds a plan to the pull (§5.14.2), `sync apply` applies it once (§5.14.3), and `sync render` publishes only behind it (§5.14.4). No command calls Notion (0015): each reads the brain and the files the skill gives it. The checks stop a mistake by a cooperating agent. They can't see a Notion write made without `sync render`, and they are no security boundary.

**Three-way comparison (normative).** For every brain-owned property, the brain keeps what it last published in the note's `notion_published` (schema §3.2, written only by `sync record`, `sync apply` and the decision on a `notion_correction`, §5.7). With **N** = the value in Notion now, **S** = the stored published value and **B** = what `sync render` would publish now:

| Case | Meaning | Result |
|---|---|---|
| N = S | you did not change it | nothing; if B ≠ S, the next render publishes B |
| N ≠ S, B = S | you changed it | your correction (0023, 0027): a pending `notion_correction`, asked in the session before the brain takes it (0101 §4, §5.14.2) |
| N ≠ S, B ≠ S, N = B | both arrived at the same value | `updates` sets S = N |
| N ≠ S, B ≠ S, N ≠ B | you and the brain both changed it | conflict `BOTH_CHANGED` with `property`, N and B; the skill asks you, and `render` holds that property back until then (§5.14.4) |
| S unknown (never published) | no baseline | if N = B, `updates` sets S = N; otherwise nothing, and the next render publishes B |

N, S and B are compared in the normalized Notion form of §5.14.1 (B is the brain's value as `render` would publish it: page ids, `{start, end}` dates, select labels); relations compare as sorted lists, Lifecycle compares case-insensitively, and an empty text equals `null`. A relation that links a note with no Notion page yet counts as changed in the brain, so a Notion edit to it is `BOTH_CHANGED`, never a correction that drops the unpublished link. An emptied or unknown Lifecycle is reported before the three-way comparison. Only a correction converts N to the brain's form. Dates of edits play no part, so an edit to one property never affects another.

**What each rule replaces in the skills (0.20.0; written by CC-381).** The rule is in the section named; the skill keeps one line naming the command.

| Rule | In | Replaces, in brain-sync | Replaces, in brain-catch-up |
|---|---|---|---|
| Every expected database is read to its end | §5.14.10 | Pull step 2's "Skipping one is a bug (U-18)"; Pull step 3's "the CLI only checks that each database has a last page". New: the reply files' names | references/read-only-pass.md, "Step 1.2" (it runs brain-sync's Pull) |
| A plan is applied once, and resumed | §5.14.3 | Pull step 6's "**once** (one plan, one apply: never apply the same plan twice)" | Run step 1's "never apply the plan twice" (SKILL.md and references/run-steps.md); references/unattended.md item 5's "never apply it a second time" |
| The plan file is never edited | §5.14.2, §5.14.3 | Pull step 6's "add `verified`", "move every item … into `wording_held`" and "add the adoption items"; "Accepted wording" steps 5 and 8. Now `--verified` and `--hold` | references/run-steps.md "Run step 1", the same three edits; references/unattended.md item 3, the same edits and "remove from `plan.json` every `document_requests`, `refresh_requests` and `report_fixes` item". The run works from the lists `sync apply` returns |
| A pull reads only what was edited since the cut-off (0.22.0, CC-268) | §5.14, §5.14.12 | Pull step 2's "Read every row of **every** configured database": every database is still read to its last page, each query with the `since` that `sync properties` gives, plus the `asked` queries; Pull step 3's `sync snapshot` gains `--since <file>`, the `since` that `sync properties` gave | references/read-only-pass.md, "Step 1.2" (it runs brain-sync's Pull) |
| A publication needs the run's pull | §5.14.4 | "Always pull before you push" in the introduction; Push step 9's "Every render of a run … carries `--plan plan.json`" | Step 4.1.1's "every render of the run carries `--plan plan.json`" (SKILL.md and references/publish.md) |

**The flows that publish with no pull today.** From 0.20.0 each uses the plan of the pull its session already made while that pull is current (§5.14.4). Otherwise it first runs brain-sync's Pull (attended, apply included), then publishes with `--plan`. When the pull fails, the notes stay in Git and the next publication sends them.

| Flow | Publishes today with | From 0.20.0 |
|---|---|---|
| brain-apply, after a round of decisions | `--changed` | as above; right after a catch-up, the catch-up's plan |
| brain-ingest run on its own, with its to-do tidy, its tracked questions, a task kept as a document and the original of a checked row | `--changed`, `--ids` | as above |
| brain-query, a report | `--changed` | as above |
| brain-reflect | `--changed` | as above |
| brain-weekly-review: the week's row and the Area reads | `--ids` | reads and plans as above and **applies nothing**; unattended with `settings.publish: ask` it publishes nothing, so it needs no pull |
| brain-weekly-review, "refresh Acme's brief" in a session | `--ids` | as above |
| brain-workflow: a Document, or the destination of a decision | `--ids` | as above |
| A Factory's row (brain-workflow, brain-repos, brain-connect-notion's modules) | `--ids` | as above |
| ultimate-assistant: a new project, and a change to a brain-owned field | `--ids` | as above |
| brain-setup's seeding | `--ids` | `--first`, then `--pending` (§5.14.4). A seeding publish that stopped after a page was created pulls instead, so that page is linked and not created twice |
| brain-notion-change, draft pages to the trash | `--unpublish-drafts` | with the `--plan` of the attended sync it already runs first |

**A space that isn't in English** (0.24.0, CC-694): the commands above translate its names at the two edges, by [notion-manifest.md](../notion-manifest.md) §7; the order and the rules are the same. The person's lines of these commands follow `settings.language` ([language.md](../language.md)), whatever the space's language.
