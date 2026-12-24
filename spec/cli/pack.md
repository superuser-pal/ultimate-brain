Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.48 `brain pack` (0.20.0, decisions [0142](../../decisions/0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §5.1, [0123](../../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) §4, [0116](../../decisions/0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §4)

```text
brain pack <claude|chatgpt> [--replace <sha256>]
```

Writes a **context pack**: what matters to the user now, as one Markdown file that the user uploads by hand to a project in that app and, for ChatGPT, a short form to paste. The brain sends nothing to the app (0015). A pack is not `recall --pack`, the agent's opening context, which keeps its own budget ([memory.md](../memory.md) §5.2).

In order, the command:
1. reads the key layer (§5.48.1) through the answer module ([eligibility.md](../eligibility.md) §3), with the brain itself as the caller: the rules from `listReach`, the memories from `openingPack`, and the rest from one new function there, `keyLayer(brain, caller)`, which returns the Areas, projects and people that are in, the decisions, questions and goal each one shows, and the `withheld` count, all under the eligibility rule. The command reads no note around that module;
2. builds each form's text (§5.48.2) within the destination's limits (§5.48.3);
3. runs the private-content scan on each text (§5.43.1). A hit in any of them refuses the whole pack with `PACK_NOT_SAFE`: no file is written, and an earlier pack stays as it was;
4. replaces the destination's files, all or none, unless one holds an edit of yours that you haven't answered for (§5.48.4). A failed write says whether the earlier pack is back (§5.24.1);
5. commits those files and nothing else, with the text the scan passed, and backs the brain up as `settings.push` says (0.21.0, §5.48.4).

It logs nothing. No scheduled job makes a pack: the command is refused while one runs (`NOT_IN_A_JOB`, §4.2).

```json
{ "data": {
    "destination": "chatgpt",
    "made": "2026-12-10",
    "files": [
      { "form": "full", "path": "packs/chatgpt.md", "size": 2140, "limit": 12000, "unit": "tokens" },
      { "form": "short", "path": "packs/chatgpt-short.md", "size": 1462, "limit": 1500, "unit": "characters" }
    ],
    "left_out": [ { "form": "short", "item": "person", "id": "per-9t2c6m4a", "title": "Carlos Ruiz" } ],
    "withheld": 1,
    "commit": "3f2a91c",
    "backup": { "state": "done", "reason": null }
} }
```

- `left_out`: every item that didn't fit a form, in the pack's order. `item` is `rule`, `memory`, `area`, `project` or `person`. An Area, a project or a person has its `id` and `title`; a memory its `id` only; a rule only `rule`, its number as in `details` below. A rule's or a memory's text is never printed, since the scan reads only what goes in the pack. Human output lists the same.
- `withheld`: how many Area, project, person, decision and question notes §5.48.1 would take in and the eligibility rule keeps out. A count only: no id, title or path, in either output. Memories are not counted, as `recall` doesn't count them. A decision or question out for its `stance` is not counted either: the table keeps it out, as it does a draft, and `withheld` tells the user how much the eligibility rule hid, not what the pack leaves out by design.
- `commit` and `backup` (0.21.0): §5.48.4. Making the pack and backing it up are two facts, and the output says both.
- With nothing in the key layer, `files` is `[]`, `commit` and `backup` are `null`, nothing is written and the human output says `Nothing to put in a pack yet.`

`PACK_NOT_SAFE` has `details` = `[ { "kind", "item", "id", "path" } ]`, one per kind (§5.43.1) and note: the note whose text the line shows, with `item` as above, or `decision`, `question` or `goal`. For a rule it is `{ "kind", "item": "rule", "rule": <n> }`, its place from 1 among the lines `recall --list` gives. Never the value, the line or a title, which may hold the value. The way through is to correct the note (a proposal) or the rule, then make the pack again.

Errors: `USAGE` (no destination, or one not in §5.48.3), `PACK_NOT_SAFE`, `SUPPRESSIONS_UNREADABLE`, `RECOVERY_NEEDED`, the pin's errors (§5.28), and from 0.21.0 `PACK_EDITED`, `PACK_NOT_COMMITTED`, `BRAIN_CHANGED`, `WRITE_CONFLICT`, `OUTSIDE_ROOT`, `PATH_UNREADABLE`, `GIT_UNREADABLE`, `BRAIN_BUSY`, `GIT_OPERATION_IN_PROGRESS`, `BRAIN_DIRTY` and `GIT_IDENTITY_MISSING` (§5.48.4). macOS and Windows: no difference. Claude Code and Codex: no difference.

#### 5.48.1 The key layer, as a pack reads it

The key layer is what matters day to day ([design principle 8](../../docs/design-principles.md#8-keep-the-key-context-lean)). This table says what marks an item in, from what the notes already hold; everything else is underneath, and out. Nothing is added to a note to mark it.

| Item | In | Out |
|---|---|---|
| Rule | each line of "My rules", by memory.md §3.4's reader | setup's `Drop folder:` line: a path of this computer, which no app can use and the scan would refuse in every pack |
| Memory | each memory `openingPack` gives the brain as caller, with no budget: approved, current, `general` (memory.md §2, §2.1) | a memory of one project, Area or stack; the work items of `openingPack` |
| Area | each live Area (§5.8.1) | an archived one |
| Project | each project §5.8.1 lists: live, and Active or with no status yet | Planned, On Hold, Done, Cancelled, archived |
| Person | each `reviewed` person in the `people` of a project that is in | the owner (`brain.json` `owner.person`); anyone in no such project |
| Decision, open question, risk | `reviewed`, as schema §16.1 items 4 and 5 choose them for a project that is in; for an Area that is in, by the same filters, order and limits, those whose `area` it is and whose `projects` is empty | a draft; one with a `stance` (below); one of a project that is out |

- **A new item rises by the user's agreement only** (0116 §4): a draft is never in, and a person comes in when an agreed change puts them on an active project.
- **What someone else's document says stays out** (0.20.0, CC-550, #649; [0112](../../decisions/0112-0-18-0-fourteen-features-and-espanol-in-0-19-0.md) §10, [capture-and-review.md](../capture-and-review.md) §15.3): a decision with a `stance` (`fact` or `conclusion`, schema §4) and a question with `stance` `recommendation` are out, as a draft is. The pack's line says neither whose it is nor where it came from, so in an app's project it would read as yours. The filters, order and limits apply to the rest: a decision left out frees its place for the next one.
- **An excluded note is out,** whatever the table says: eligibility.md §2, and §6 rule 3 for one excluded in part.
- **A note that stays on your computer is out** (`reach: local`, 0.21.0; eligibility.md §18), and isn't counted as left out.
- **Out by their kind:** sources, meetings, Documents, reports and every view, the area's read and a brief's user block included. The pack is built from the notes a brief is built from, never from the brief.
- **Tasks are not in a pack:** they live in Notion, which the CLI doesn't read. What is next is a project's end date, its key facts and its open questions.

#### 5.48.2 The text

One description for every destination; only the limits of §5.48.3 differ. Every title and summary is on one line. The pack writes no link, path or id of the brain, no frontmatter and no email of a person (`notion_fields.email` is never read).

**What the text carries from a note or a rule** (every value the pack shows: a title, a summary, a fact's key and value, a role, a status, a priority, a date, an assessment, a memory, a rule) is as the user wrote it, except for these, changed before a memory is cut, the size is counted and the scan runs:
1. A Markdown link to a file of the brain becomes its text, or `a note` when its target is a note the eligibility rule keeps out or its text is itself a path.
2. A bare path to a file of the brain becomes `a note`: a file name repeats the note's title (eligibility.md §3).
3. A passage mark (`^[src-…#¶n:<hash>]`) is dropped. An id of the brain stays.
4. A link to the web stays, and the scan judges it as any other text.

**A file of the brain**, linked or bare, is:
- a path that ends in `.md` and resolves inside the brain, from the note's folder or from the brain's root, whether the file still exists or not (`ana.md`, `../people/ana.md`); or
- any other path whose first folder, once resolved, is one of the brain's own (schema §2's tree): `sources/files/plan.pdf`, `projects/acme-website`. It resolves from the brain's root, or from the note's folder when it starts with `./` or `../` or names a note there. A path made only of the tree's folder names (`knowledge/decisions`) names no file and stays.

A path that climbs out of the brain is one too when its first folder, after any leading `./` or `../`, is one of the brain's own (`../knowledge/people/ana.md` in `AGENTS.md`); a path to somewhere else (`../../../../etc/ana.md`) stays. `\` separates folders as `/` does. A bare path ends at a space, unless a real file or folder of the brain has that name: the longest such name goes whole (`sources/files/secret plan.pdf`).

So `src/index.ts` and `React/Node.js` stay as the user wrote them. The targets kept out are found through the answer module.

**In both forms, no line names an Area or a project that isn't in (§5.48.1), or any note the eligibility rule keeps out.** The name is left out with its label or brackets, and the rest of the item stays: the full form's project has no `Area:` line, and the short form's is `- {title}`. This covers the names the pack writes; an excluded note's title restated in another note's own prose (a summary, a fact) is the limit eligibility.md §9.6 already states.

**The full form** (normative; `{…}` filled in; a line, a part of one or a section with nothing to show is left out):

```markdown
# My context

From my brain on {D Mon YYYY}. This is a copy: my brain may have changed since.

## My rules

- {rule}

## What I asked my brain to remember

- {memory line, memory.md §5.3}

## Areas

### {title}

{summary}

- Decision {date}: {title} ({assessment})
- Open question: {title}
- Open risk: {title}

## Active projects

### {title}

{summary}

- Area: {title}
- Goal: {title}
- Status: {status} · Priority: {priority}
- Ends: {notion_fields.dates.end}
- {Key}: {value}
- Decision {date}: {title} ({assessment})
- Open question: {title}
- Open risk: {title}

## People I work with now

- {title} — {facts.role} · {project title}; {project title}

Some of my context was left out of this file for its size.
```

- `{Key}: {value}` is one line per `facts` key, worded as schema §16.1 item 1 words it, without its link. The status line has no "as of" date, which every sync changes.
- A memory's line is its recall form, at most 300 characters (memory.md §5.3), the same for every destination.
- **Order:** rules as in the file; memories as `openingPack` ranks them; Areas and people by title, then id; projects by priority (High, Medium, Low, none), then title, then id.
- The last line is there only when an item was left out for size.

**The short form** (normative; the same items, in this order; a label with no item is left out):

```text
My work in short, from my brain on {D Mon YYYY}.
Active projects:
- {title} ({Area title})
Areas with no active project:
- {title}
Remember:
- {memory line}
My rules:
- {rule}
People I work with now:
- {title} — {facts.role}
```

**In a Spanish brain** (0.24.0, [language.md](../language.md)) a pack is written in Spanish: every line above that the pack writes itself has its Spanish in `src/text/access.ts`, in the same order, with the day's month in Spanish. What the text carries from a note or a rule stays as it is there, but for three things: a memory's label is `(inferida)` or `(sin verificar)` (the text `brain recall` gives the agent keeps `(inferred)` and `(unverified)`), a decision's assessment is said in the pack's language (`aceptada`, `provisional`, `en duda`), and a Project's Status and Priority in the language of the space (`notion.language`), as in a brief ([views.md](views.md)).
- **A pack is read in either language.** The day it was made and the language it is in come from its opening line. `brain status` compares a pack with what the brain would write now **in the pack's own language**, so changing the setting makes no pack old; the next `brain pack` writes the new language.
- The limits of §5.48.3 count the text as written, Spanish included.
- The command's own lines and errors are in the brain's language. `form`, `unit`, `kind`, `item` and `reason` in `data` and `details`, the file names, the commit's subject and its `Pack-file` lines are the same in both.

**What doesn't fit is refused whole and listed, never cut** (0123 §4). An item is one rule, one memory, one Area or one project with all its lines, or one person. Each is tried in the text's order and goes in when the text with it, its heading or label, and the full form's last line is within the limit; otherwise it is in `left_out`, and the items after it are still tried. The pack is written with what fits.

#### 5.48.3 The destinations

| | `claude` | `chatgpt` |
|---|---|---|
| Full form | `packs/claude.md`, at most 40,000 tokens | `packs/chatgpt.md`, at most 12,000 tokens |
| Short form | none | `packs/chatgpt-short.md`, at most 1,500 characters |
| The user | adds the file to a claude.ai project's files | adds the file to a ChatGPT project, and pastes the short form into custom instructions |

Tokens are memory.md §5.2's estimate, over the whole file. Characters are UTF-16 code units, the larger of the usual counts, over the whole file, its last line feed included. The list is closed: another app comes with the release that brings it.

**Where the limits come from** (every page read 2026-12-10). The file limits of both apps are far above a lean key layer, so the full form's limit is set by what a chat can hold beside it.
- **claude.ai:** a project file is at most 30 MB, and the files' "total content must fit within Claude's context window" ([upload files](https://support.claude.com/en/articles/8241126-upload-files-to-claude)); on paid plans a project near that limit switches to retrieval ([projects](https://support.claude.com/en/articles/9517075-what-are-projects)). The smallest window listed for paid plans is 200K tokens ([context window](https://support.claude.com/en/articles/8606394-how-large-is-the-context-window-on-paid-claude-plans)); a pack takes at most a fifth of it. The upload page lists TXT and doesn't name Markdown: a pack is plain text, so if the app refuses `.md`, the user uploads a copy named `.txt`.
- **ChatGPT, the file:** Markdown is listed, and a text file is at most 2 million tokens ([uploading files](https://help.openai.com/en/articles/8555545-uploading-files-and-audio-to-chatgpt)); a project holds 5 files on Free, 25 on Go and Plus, 40 on the other plans ([projects](https://help.openai.com/en/articles/10169521-projects-in-chatgpt)), and a pack is one. The smallest window listed is 27K tokens, GPT Instant on Free ([pricing](https://chatgpt.com/pricing)); a pack takes less than half of it.
- **ChatGPT, the short form:** custom instructions hold 1,500 characters on Free and Go, and 5,000 on the other plans ([custom instructions](https://help.openai.com/en/articles/8096356-chatgpt-custom-instructions)). The short form fits every plan.
- **A newer pack doesn't replace the file in ChatGPT:** for a file of the same name the app offers "Upload anyway" or "Skip" (the projects page), so the user deletes the old one first.

#### 5.48.4 Replacing, saving and backing up a pack (0.21.0)

**The command owns the pack's commit.** A commit holds exactly the destination's files, with the text the scan of step 3 passed, whatever else is in `packs/` or staged. Until 0.21.0 the skill committed the whole folder. The footprint, the commit on named paths and the staging area put back are `upgrade`'s own (§5.15, "Uncommitted work", items 1 and 7 to 9).

**Before the first write,** in this order. Each refusal writes nothing:

| What | Answer |
|---|---|
| A file of the pack that is a symbolic link or a folder, or a `packs` that isn't a folder | `OUTSIDE_ROOT` |
| A file of the pack that is there and can't be read | `PATH_UNREADABLE`: never read as missing, nor as unedited |
| Git is there and can't be read | `GIT_UNREADABLE` |
| Git's index stays locked for 10 seconds | `BRAIN_BUSY` |
| A merge, rebase or other Git operation in progress, or unresolved conflicts | `GIT_OPERATION_IN_PROGRESS` |
| `.gitignore` ignores a file of the pack that Git doesn't track | `BRAIN_DIRTY`, with the conflict of `reason` `ignored` |
| No Git name or email, when there is something to write | `GIT_IDENTITY_MISSING` |
| A file that holds an edit (below), with no answer for it | `PACK_EDITED` |

A detached `HEAD` and a branch with no commit yet are not refused, as for `upgrade`: the commit goes on that `HEAD`. **A brain outside Git** gets its files and no commit.

**What counts as an edit.** The commit of a pack records what the command wrote, one line per file: `Pack-file: packs/claude.md sha256=<the hash of its text>`. Nothing else keeps a record of a pack: no file, and nothing in the text you upload. For each file, the command reads the version in the folder and, when something else is staged for it, the staged one. A version is the command's own when either holds, line endings aside:
- it is what the newest `Pack-file` line for that path in `HEAD`'s history records; or
- it is the text the command would write now in anything but the date, so replacing it loses nothing.

Any other version is an edit, committed or not: `edited` when a line for that path exists, `no-record` when none does and the command can't tell whose text it is. `no-record` is a pack made before 0.21.0 whose content has moved on since, a brain outside Git, or a file of yours under that name. An older pack set back by hand is `edited` too. A file that isn't there has nothing to lose.

**The answer.** `PACK_EDITED` (exit 5) has `details` `{ "replace": "<sha256>", "files": [ { "path": "packs/claude.md", "reason": "edited", "saved": false } ] }`, one entry per file with an edit. `saved` says whether the last commit holds that version, so that Git keeps it after a replacement. No text of the file is printed. The user's yes is `--replace <sha256>`, given that hash: it names exactly the versions the question was about. A file edited again since has another hash, so it is asked about again. With nothing edited the option changes nothing. A no needs no command: the pack stays as it is. What the user wants in every pack belongs in a note or in "My rules"; a copy under another name in `packs/` is never touched.

**Scanned, written and committed are one text.**
1. Each file is read again right before it is replaced: one that changed since the check is `WRITE_CONFLICT`, as one that appeared is, and stays as it is.
2. Right before the commit, each file must hold the scanned text, and `HEAD` must be the commit the command started from.
3. The commit is `pack: <destination>`, on the pack's paths alone. Git's hooks run on it, the secret scan (§5.45) included. The hook's second check (§5.52.2) sees the pack's files alone, so a skill you edited and staged doesn't stop a pack.
4. The commit is read back before anything is pushed. It must change no other path and hold the scanned text, and so must the folder. A hook that rewrote a file or added one is found here: the commit is undone, only if `HEAD` is still that commit, and never pushed.

A file that changed is never committed as it is. The command stops, and the next run builds and scans again. After a stop the staging area is put back by the rule of `upgrade`'s item 9: an entry is set back only when it is the one this command staged, then it is read again. §5.24.1 says what became of the files: all back, the error is the cause's own (`WRITE_CONFLICT`, `BRAIN_CHANGED`, or `PACK_NOT_COMMITTED` with Git's reason); a file that someone else changed stays as they left it, and the answer is `RECOVERY_NEEDED` with the journal.

`PACK_NOT_COMMITTED` (exit 5) has `details` `{ "reason", "undone", "staging_restored" }`. `undone` is `true` when a commit was made and taken back, `false` when one stands that couldn't be taken back (the message names it and says it wasn't pushed), `"unknown"` when Git's history can't be read after the attempt, so whether one was made isn't known and the message says so, and `null` when none was made. `staging_restored` is `false` when an entry isn't as it was, or the staging area can't be read. The message names each path, as `still-staged` (the pack's version, with the command that takes it out) or `staged` (someone else's, which is left).

**A commit that was made stands,** also when Git reported a failure: `HEAD` is this command's commit on the `HEAD` it started from. It is read back as any other (step 4), and the pack is made.

A command killed between the write and the commit leaves the new files uncommitted. The next run takes them for its own while the brain holds the same, and otherwise asks.

**When nothing changed:** files that already hold the text, with nothing of them left to commit, are neither written nor committed again (`commit` is `null`).

**The backup is a second fact.** `commit` is the short hash of the commit, `null` outside Git or when there was nothing new to commit. `backup` is `{ "state", "reason" }`, or `null` outside Git and with no pack:

| `state` | When |
|---|---|
| `done` | `settings.push` is `auto` and the push worked |
| `remind` | `settings.push` is `remind`: the command never pushes |
| `failed` | not backed up. `reason` is setup.md §15.1's words: the push failed, the brain is off its working branch (no push is tried), or there is no backup to push to |

A failed backup leaves the pack made and committed, with exit code 0. A push that failed is recorded for `brain status`, and one that works ends that record, as for `upgrade` (§5.15 step 8). With `auto` the push is made even when nothing changed, so that making the pack again also tries its backup again.

**Other readers.** The local server (§5.54) makes, reads and serves no pack: `packs/` holds no note, so no tool of it returns one, and it starts no Git. `brain status` compares the files as before (§5.2).
