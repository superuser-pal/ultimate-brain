# 0181 — Español in 0.24.0: what is translated, what waits, and ticks in a shared space

**Status:** Accepted (by the author merging CC-354's PR; §1 to §6 are the author's answers, §7 to §11 what the merge settles, except §11's limit, which is the author's answer too)
**Date:** 2026-12-24
**Release:** 0.24.0 (CC-354)
**Amends:** [0106](0106-beta-on-0-16-x-patches-0-17-0-and-0-18-0-before-1-0-and-the-launch-bar.md) §5.1 (the README and `docs/setup.md` wait for 0.25.0), §5.3 (no conversion of a space; two settings, not one) and §5.4 (the skills' texts have no Spanish copy, setup's screens aside); [0116](0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §8 (0106 §5 is no longer followed word for word); [0118](0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §7 (one more copy, for the Spanish template); [0110](0110-the-weekly-row-scheduling-on-mac-and-windows-and-0-16-x-folded-into-0-17-0.md) §4 (a tick on a fact, in a space others can edit); [0163](0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) §2 (the Spanish of `docs/setup.md` joins the README's); [0170](0170-narrow-0-23-0-and-move-four-features-to-1-next.md) (1.next holds two more candidates)
**Keeps:** 0106 §5.2 (names are translated), §5.5 (English users see nothing change; CC-695's privacy fixes, in the consequences below, are the one exception) and §5.6 (contract first, then the author's template), and the rest of §5.1, §5.3 and §5.4; [0084](0084-the-notion-template-is-the-authors-emptied-space-with-example-rows.md)'s scrub and scan; [0144](0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §7 (Spanish search and a time limit for 10,000 notes are in 0.24.0); [0051](0051-unattended-catch-up-and-schedules.md) (a scheduled run interprets nothing you wrote); one place to decide, the session or a tick (0096, 0110)

## Context
0106 §5 set Español's rules on 2026-11-18 and left its breakdown to an opening scope review. The author answered it on 2026-12-24, after three studies of that day: how a second language fits the program, what each Notion name is in Spanish, and whether an approval given in Notion can be proven.

The program holds about 1,420 texts that reach a person (10,600 words) in some 70 files. The skills hold 512 fixed texts (8,665 words).

## Decision

### 1. The README and the setup page wait for 0.25.0
0.24.0 translates How it works and the Everyday Guide. 0.25.0 rewrites the README and `docs/setup.md`, so CC-615 writes both in the two languages, once. In 0.24.0 a Spanish-speaking user still reads those two in English. The author: "yes, i agree".

### 2. A space keeps its language, and converting one is out
A new Notion space is made in English or in Spanish and stays so. Converting an existing one goes to `1.next`; the brain doesn't offer it. An English space can still have an agent that answers in Spanish. The author: "conversion is out, i agree".

### 3. The Spanish template, in four steps
1. The author duplicates the English template, once.
2. The agent renames and translates everything Notion's API allows, views and tabs included.
3. The author does the rest from a list that holds the Spanish text: the names of the options in use, which the API can't rename, the buttons, the titles of the meeting-notes blocks and the section names of the layouts.
4. After a clean scan, the author publishes it.

This is one more copy than 0118 §7 allows, as 0122 §5 allowed one, for 0.24.0's Spanish template only. The author: "i agree".

### 4. Approving a prepared change with one click is out
It can't be proven that a click in Notion was the author's, not even in a space with one member:
- **Notion names an account, not a person.** A personal access token "acts as the user who created it" ([Notion](https://developers.notion.com/guides/connections-and-tokens/personal-access-tokens)), and Notion's own AI and its MCP tools act with your permissions ([agents](https://www.notion.com/help/custom-agents-sharing-and-permissions), [MCP](https://www.notion.com/help/notion-mcp)).
- **Nothing found records which values were on screen** at the click.
- **The receipt is a page id in a text field,** which anyone who can add an Inbox row can type.

CC-565 goes to `1.next` and its branch is kept. CC-598 records the reason, removes the leftover instructions and adds one test. You approve in the session. The author: "OK".

**What would reopen it,** either one: Notion gives a record the program can read that names the person, says that the action was theirs and not a tool's, and identifies the version of the page they saw; or the product gets a confirmation of its own, outside Notion, that an agent can't answer for you. A one-member space or a matching "created by" does not reopen it.

### 5. In a space others can edit, a ticked change to a fact waits for you
A tick has the same gap: it is trusted, not proven. So when other people can edit your Notion space, a ticked change to a fact (an `update_fact`) is not applied by a scheduled run. The agent asks you in your next session. Example: someone ticks "Atlas budget: 80,000 → 95,000" and sets the row Ready. Monday's run leaves the fact as it is, and your next session asks: "C3 was ticked: change Atlas's budget from 80,000 to 95,000?" In a space only you edit, a tick works as today. The author: "ok". CC-704 builds it, by §9.

### 6. The agent says the skills' sentences in Spanish itself
The skills keep one text, in English. A Spanish brain's `AGENTS.md` tells the agent to say a skill's sentences in Spanish, with the same content, order, numbers and names. Fixed, reviewed Spanish exists for three things only: setup's screens, the program's messages, and the words the brain matches exactly.

The author chose it knowing its cost: "B. say them in Spanish itself, where the wording may vary a little from day to day? this". It is untested. **It is checked on the release candidate (CC-702), and a skill whose wording varies too much gets a fixed Spanish copy of its own.**

### 7. Defaults, settled by the merge
From the language study's list. The author has not answered these one by one, the Spanish names aside, so change any of them here before merging.

| Question | Default |
|---|---|
| How does the product speak Spanish? | With "tú" and words that belong to no one country |
| A brain whose notes are already in Spanish | Offered Spanish replies once after the upgrade, never switched on alone |
| An English space with Spanish replies | What the brain writes to you is in Spanish; the space's names and options stay English |
| Notion Brain Assistant's prompts in that mix | The space's language, with one line to answer in the language you write in. An English space that exists gets no migration for that line in 0.24.0: the guide gives it to paste (CC-700), and 0.25.0's migration carries it (CC-622) |
| After you change the setting | Generated briefs change at their next rebuild. Saved reports, decided rows and notes are not rewritten |
| What stays English | `--help`, errors meant for the agent, the problem report, commit messages, the log, a factory's own files |
| `brain lint`'s findings, and a reason that comes with a code (why minutes can't be read, why a decision was closed) | English: the agent says them in Spanish itself, under §6. A phrase to say inside a finding («that change is mine») works in both languages |
| Marks and files the program or the agent reads | English: `Source:`, which is an address as in §8; `[key removed: …]`; `index.md`; the blocks the brain writes into `AGENTS.md` |
| A `USAGE` error | English, also the one a skill shows as printed |
| Marks the brain writes in your Notion pages: «File:», «Dropped:», «Altered:», «Done by the brain, 3 Dec», «Repo tasks» | The space's language; read in both |
| The headings «Split into» and «Merged from», which the brain adds to a note | Your language, and read in both. A note's other headings stay English (§8) |
| What you write to keep something out of the brain | «Solo la reunión», and «Usar en el cerebro» to put it in; the English words always work too. **A mistake here shares private text, so read this row yourself** |
| The Spanish names | [docs/names-es.md](https://github.com/superuser-pal/ultimate-brain/blob/51c46dba315c43cd137d5068ac6a9ffa934f707e/docs/names-es.md), with Ready as «Listo». **Approved by the author on 2026-12-24**, choice by choice in its part 1 |

### 8. How it is built
- **Two settings in `brain.json`.** `settings.language` (`en` or `es`) is what you are spoken to in, and you can change it any time. `notion.language` is what the space was made in, and is never changed while the space is connected. Absent means English, and an English brain gets neither key. The `Language:` line stays what it is: the language of your notes.
- **The brain writes one language and reads both.** Every text the program reads back is recognised in English and in Spanish, whatever the setting, so old rows keep working with no migration.
- **Texts live in typed files,** `src/text/<area>.ts`, English and Spanish side by side. The type check fails when one is missing. No dependency is added.
- **Notion's names are translated at the edge.** Inside the brain, `Status: Active` stays English.
- **Lines that are addresses stay English:** `Language:`, `Drop folder:`, `## My rules`, `Template version:`, and the headings of a note.

### 9. How the brain knows a space is shared
You say so. `notion.shared` in `brain.json` is `true` or `false`, from one question: "Can anyone else edit your Notion space?" Setup asks it when it connects the space, and you can change the answer in a session. The program doesn't guess from Notion: a member list wouldn't show who can edit these pages.

**Default for a brain that exists today:** no answer counts as shared. A ticked fact change waits, the run names it once, and the next session asks the question before the change. After "no", ticks work as today. The other default, "not shared until you say so", would leave open the gap this rule closes for whoever never sees the question.

### 10. Spanish search
- **The question decides the language,** not the notes or a setting. An English question gives exactly today's results.
- **What 90% counts (0144 §7):** the Spanish cases mirrored from the English ones, the same gate English has. A set written blind is reported beside it and gates nothing. The prototype reached 58 of 60 on the first and 34 of 40 on the second, where today's code also finds 34. CC-706 works on distant synonyms first, and nothing claims 90% for questions in general.
- **An English question doesn't look for Spanish words in 0.24.0** (the author, 2026-12-24: "leave english search out"). Example: "What discount did Harlow get?" misses a note that says "descuento".

### 11. Search on a large brain
- **The limit:** 3 seconds for one cold search on 10,000 notes, as the p95 on a quiet computer. The author accepted it on 2026-12-24, on Claude Code's recommendation: "if you say so, yes". On an M4 Pro a query took 7.9 seconds before and 1.7 in the trial. Windows isn't measured: CC-708 measures it, and a miss there goes back to the author; the limit is never changed quietly.
- **Defaults, settled by the merge:**
  - A small frontmatter reader of our own, about 90 lines. It hands anything unusual to `yaml` and is compared with it on every fixture. Without it the query takes 4 seconds.
  - `status` is made faster, with no limit promised.
  - Claude Desktop's server is outside the limit in 0.24.0.
- **No cache.** A change to what may be read applies on the very next call, as today.
- **CI counts the work, not the time** (0143 §4). A person reads the clock once per release.

## Where each rule of 0106 §5 went

| Rule | Where |
|---|---|
| §5.1 the Everyday Guide and How it works | CC-700 |
| §5.1 the README and `docs/setup.md` | CC-615, in 0.25.0 (§1) |
| §5.1 a Spanish template | U-40, from CC-703's list |
| §5.1 the skills' fixed texts | CC-688 (the line the agent follows), as §6 changes it |
| §5.1 the program's messages, all of them | CC-702, which proves the whole; CC-689 to CC-693, CC-696, CC-697, CC-701, CC-711 and CC-712 write them |
| §5.2 names, through a map | CC-694, and CC-710 for the rows the agent hands to a command |
| §5.3 the setting switches replies and messages at once; the space's language is recorded | CC-688 |
| §5.3 the setting chooses the template link | CC-698 |
| §5.3 the setting chooses the guide | CC-700 |
| §5.3 converting a space | `1.next` (§2) |
| §5.4 every message in both languages | CC-688 |
| §5.4 the guides have the same sections | CC-700 |
| §5.4 the author reads the Spanish; from then on a PR changes both languages | CC-702 for the list and the rule; CC-714 for the read, quoted in 0.24.0's section of `build/TASKS.md` |
| §5.5 English users see nothing change | CC-688, whose check every later PR runs; CC-695 makes the one exception |
| §5.6 the contract first, then the author's template | CC-688, then U-40 |

## Consequences
- **CC-695 changes what an English brain does with a line that may be meant to keep text out.** Three cases that pass today stop the input and ask: "Meeting only" in quotation marks, an excluded line whose quote mark can't be read, and a title that ends in those words. The author, 2026-12-24: "it will be fixed in 0.24.0". Every other result that changes is listed in its PR with its test, and either stops such a line, or reads a mark or a Spanish word that wasn't read before.
- `build/TASKS.md` holds CC-688 to CC-712 and CC-714; CC-598 and U-40 are rewritten; CC-565 is in `1.next`; CC-615 gains the setup page's Spanish.
- A Spanish space can't go back to a version before 0.24.0, which looks for English names. A brain with Spanish replies or an answer about sharing goes back by removing the key first. The guide says so.
- A sentence of a skill may be worded a little differently from one day to the next.
- **The live test** is [0180](0180-a-release-s-live-test-takes-at-most-two-hours.md)'s list, `core`, in Claude Code, in at most two hours. This scope review read the list again, as 0180 §4 asks: its 14 sessions stay (98 minutes), and three join for Spanish (16, an estimate; CC-702). Its scheduled catch-up runs on a Spanish brain and ends with a schedule test (3, an estimate), and the Spanish retrieval test takes 2: 119 of 120. A later scenario says its minutes or what it replaces.
- **Going back:** the three new keys of `brain.json` join the one table of skills-delivery §8.1 and the two guides that repeat it.
- CC-411 stays open.
- **CC-680 stays in 0.24.0,** which answers what 0180 left to this scope review: its scenario is run by hand, outside `core`. Claude Code recommended that it wait until Codex is in use again; the author answered "include it in the scope" (2026-12-24). Its rule doesn't change: no text leaves the block until `r-write-path` has passed in Claude Code and in Codex and the author has said yes after that. Claude Code's run comes first. The one Codex run is made only when the author allows it, since they have paused Codex; without it the block stays whole.

## Not taken
- **A Spanish copy of every skill sentence:** about 8,700 words more, loaded by English users too, and two texts to keep equal for ever.
- **Translating the README and the setup page now:** 0.25.0 rewrites both.
- **The approval shortcut at the weekly tick's level of trust:** 0.24.0's condition was proof, and the session already does the job.

## Evidence
- The author's answers of 2026-12-24 in the scope review (CC-354), quoted above.
- The language study, read at `main` 441437ab: the setting, one catalog and the `AGENTS.md` line were tried in a clone, where 55 of 55 setup, style, status-line, attention and CLI tests passed unchanged. The names in Notion, and whether an agent follows the line well, were not tried.
- The approval study of the same day, on #687's code at c7173b86: a receipt made by another user was planned and applied on synthetic data. On `main` a receipt applies nothing. Notion's pages were read that day; nothing was called or written in Notion.
