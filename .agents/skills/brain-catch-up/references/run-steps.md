# Run steps (SKILL.md step 3)

Detail for the catch-up's step 3, "Run, in this order". Read the section of a step when the run reaches it with work. The step in SKILL.md keeps its stops; this page holds the rest. Every commit of the run that holds a note also holds `_agreed/state.json` when it changed, the publish commit included (brain-apply references/edits-without-your-yes.md).

## The bar (decision 0043)

**The bar** (decision 0043): over two meetings and one capture, from "go" to the report in under 5 minutes, the time the user takes to answer not counted, without the session running out of context. So each input's text is read by its own reader (step 2), Notion is written in one batch at the end (step 4), and nothing already in Notion is written twice. Note the time when the user says "catch up" (or the run starts), and count the notes whose full text the run and its sub-agents read: the run logs both at the end (decision 0045).

## Run step 0: the backlog, once

0. **The backlog, once** (decision 0041): `brain proposal backlog`. On a brain from before 0.4.0, the first run writes one `review_notes` per source over its `draft` notes, asked later as that source's question; every later run writes nothing. Commit what it wrote: `backlog: <n> sources' notes waiting`.

## Run step 1: pull and apply

1. **Pull and apply.** Commit anything the run has written so far. First settle accepted wording as brain-sync step 6 says: `--verified` for each item the user said yes to and each adoption they chose, `--hold` for each one you won't import. Then `brain sync apply --input plan.json` with them (brain-sync steps 6–8): it imports the new rows, refreshes Notion's fields, and writes each correction and finished tracked task as a pending proposal. Then **ask them**, before any input: every pending correction as one question and each finished task with its options (brain-sync step 6a, brain-apply step 2), applied with one `brain apply`; "later" leaves them waiting. Apply the identities with the same `brain apply` (`decided_by: chat`): run brain-connect-notion step 6 in full, with the batch answer as the user's approval: the owner-ruling source and, when the owner's person note exists, one `add_link` alias proposal per value; when it doesn't, a new person note (`brain note new`) carrying the aliases; then `brain config set owner.person '"<per- id>"'`. **The rest of the run works from the lists this apply returned** (`document_requests`, `task_documents`, `refresh_requests`, `report_fixes`, the conflicts). Carry out the `notion_writes` of every apply and settle them (brain-apply, "Notion writes"). Rebuild and commit as brain-apply step 4. Conflicts the user didn't answer stay conflicts.

## Run step 1b: accepted Documents and reports imported

1b. **After the apply, for each accepted Document or report imported** *(Documents, Reports)* (its text is already in Git; Accepted is cleared at publish, step 4b): for each Document, **Related knowledge.** Run `brain query --candidates "<its title>"` and with the names of its project, people and decision, read the notes that bear on it with `brain query --read`, and propose the useful ones as one `add_to_note` proposal on that Document: `brain proposal new` with `kind: add_to_note`, the Document as `target`, `source` = `notion:<the Document's Notion page id>` (the CLI refuses a proposal without one), `passages` = the ids of the notes it lists, `title` "<Document title>: related knowledge", `content` a section `## Related knowledge` with one list item per note, `[title](relative path)` as the read returned them (a note in its awaiting-cleanup form by its `cite` label, with no link) and the reason it helps, written from what the read returned, and `why` naming the Document. Cite only notes the read returned; propose nothing when none helps. The accepted text stays as it is: approving appends the section after it. A change to any other note is its own proposal. For a **report** nothing is proposed (reports are not proposal targets, decision 0057): add one line to the report's entry under **What came in** naming useful knowledge only the brain has ("Not in the accepted refresh: ..."), and offer a full refresh. Commit: `documents: import accepted wording (<n>)`.

## Run step 2: selected inputs, inline

2. **Selected inputs are analysed inline.** A meeting or capture with subjects and ids (escaped or not, selection.md), or with a For the brain toggle, is analysed from `extract-plan`'s paragraphs and cited with the `EXTRACT` placeholder until its parts are answered and `brain source extract` writes it (brain-ingest references/selection.md §4, references/parts.md), so it runs inline, one input at a time, like a re-read. The rest of this step is for the other inputs.

## Run step 2: the readers

**Each other input's text is read by its own `brain-reader`** (decisions 0043, 0140 §3): each meeting, Inbox row (with its attachments) and chosen file, and each batch of pulled items (brain-ingest [references/pull.md](../../brain-ingest/references/pull.md) step 5), up to 4 at a time, as brain-ingest [references/reader.md](../../brain-ingest/references/reader.md) says. The run fetches the text, saves it outside the brain and looks up what the brain has, before it starts the reader; for a page the read-only pass kept, the text is converted from that reply (reader.md step 1), never fetched again.

The run then does brain-ingest steps 4–8 from what came back, with one dry run per batch. That gives the `note new` batch (with any Documents, brain-ingest references/extraction.md "Documents"), the `proposal new` batch, each part's short view, the task items and the report lines.

When `brain-reader` can't be started, and always in Codex, the run reads each input itself, one after another. No other sub-agent ever gets an input's text. A **re-read** is analysed inline in step 3 instead: its diff needs the new source written first, the one write before its parts (brain-ingest references/sources.md, "Re-reads and new versions"), and the changed lines are short.

## Run step 3: each input's parts, then its write

3. **Ask each input's parts, then write it,** one input at a time, in the order of step 1 (meetings oldest first, then Inbox rows, then files): before each, check its new notes against what the inputs before it wrote (`brain query --candidates "<the new note's title>" --types <its type>` after `brain index`): a person, project or learned Document another input already created is linked to that note instead of created twice. Then brain-ingest steps 9–11: its parts, one per subject, headed by the input (`Acme sync, 12 Nov: part 1 of 2: Pilot rollout`), each with its short view, what it adds, its questions and its yes (references/parts.md); then the write (the real `note new`, `proposal new`, one `apply` of the answers), rebuild, check, log, commit, and `brain inputs close` (brain-ingest references/ledger.md). "Stop" on an input leaves it as it is (the meeting or the row Ready, the file in the queue) and goes on with the next; "enough" leaves the rest of that input waiting and goes on. On `INPUT_INVALID` from a path that changed since the dry run, run the dry run again and fix the links.

## Run step 5: Documents

5. **Documents** *(Documents)*, for the inputs already in the brain (step 1.6; the inputs taken in this run wrote theirs in step 3), with brain-ingest references/extraction.md "Documents":
   1. each `document_requests` item without `existing`: with `only_keep` null, one `whole` Document per file in `files`, or of `source` when `files` is empty; with `only_keep` set, a checked row of what it names, one per file in `files` (with `file` = its name), or of `source` when `files` is empty, with Document asked ticked on it (brain-ingest references/checked.md). Nothing is taken in until the user checks it. The same for each Ready row of step 1.4 with Document asked and Only keep filled: its capture and files are recorded, the row becomes Done, and each file's part becomes a checked row (checked.md, "Writing the row", step 1);
   2. what the user asked in chat ("also keep the budget from the Acme doc"): a checked row of that part, from the source the brain already has, copied from its latest version as `brain query --read <src-id>` returns it (an older version is withheld: never copy one from its file);
   3. *(Tasks)* each `task_documents` item: the task source and its `whole` Document, then the From the brain question (brain-ingest references/task-document.md). With `existing` and an unchanged page, only the question, with the candidates its section doesn't hold yet.

   A checked row needs Notion now (its original's row first, then the row itself, references/checked.md "Writing the row"): with `settings.publish: ask`, the batch's publish answer covers it; without a publish, the request waits, its box ticked. `ALREADY_KEPT` in `skipped` is fine: that whole Document exists. Rebuild and commit: `documents: <n> kept`. Each item written, skipped as `ALREADY_KEPT` or carrying `existing` has its box cleared in the publish (step 4.1.4); one that failed keeps it, so the next catch-up tries again.

## Run step 6: Reports

6. **Reports** *(Reports)*, with brain-query "Report mode":
   1. each report What to fix: its proposals and `brain report fix` (brain-query, "What to fix on a report"). Commit: `report: fix <title>`;
   2. each refresh: a Report row with Refresh asked ticked, or a report whose last `fixes` entry lists only proposals that are applied, rejected or closed (one recorded with `--record-only` waits). **Skip every report that the plan names in `wording_waiting`, `wording_held` or `accepted_wording`, and every `refresh_requests` item marked `wording_blocked`; this includes a refresh that is only due** (Refresh asked stays ticked and the report goes on the Needs you line: "resolve the text in Notion first"). Commit: `report: refresh <title>`;
   3. each Ask row the user didn't decline: a new report with `asked_in` = the row's page id, its Project and Area. Commit: `report: <title>`.
