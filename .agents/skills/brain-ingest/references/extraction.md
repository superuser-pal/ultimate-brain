# Extraction rules (step 6)

How to read one meeting's minutes and decide what becomes a note, what becomes a proposal and what is left out. The minutes may follow notion/minutes-format.md (Attendees, Projects, Action Items, Decisions, Open Questions, Risks, Meeting Purpose, Background, Current Status, Requirements and Deadlines, Other relevant topics; decision 0043), the format before it (with Facts & numbers and Summary), or any other headings, such as Notion's own. The format is a hint: classify each line by what it says, not by the heading it sits under.

## Who is who

- **The owner:** "I", "me", descriptions of the owner's role ("the new team member" when that is the owner), and every name or work email in the `aliases` of the owner's person note (`owner.person` in `brain.json`, decision 0037) mean the owner. A From line or signature with one of them is the owner. Link them to that person note; if there is none, create it in the batch with `title` = the owner name in `brain.json`. Keep the wording verbatim in quoted facts.
- **Mentioned people** (named, not attendees) get a person note only when they own a system, deliverable or decision named in the minutes, or have an action item. Otherwise their name stays in the text, with no note.
- **Pronouns:** write the person's name or "they". Never guess a pronoun from a name (decision 0043); keep one only when the source itself uses it for that person, verbatim.
- **Projects are per item.** A meeting may touch several projects: set `projects` on each decision and question from what that item is about, and list every one on the meeting. Ask only when an item could belong to two. Action items too: give each its `projects` in the `sync tasks` input ([cli-inputs.md](cli-inputs.md) §4); left out, a task gets the meeting's projects.

## What an Area tracks (decision 0061)

An area note may hold a `track` list: 1 to 8 short lowercase phrases naming the kinds of thing worth extracting in that Area (`[budget, deadlines, scope changes, risks]`), set in the map of setup or when the user asks ("in Clients, also track renewals"). Absent, the generic rules below apply alone.

- **Which list:** the `track` of the Area the input is placed in: its project's `area`, or the Area the user or the row named. An input placed in several Areas uses each one's list for the items about it. A Domain or project has no list of its own.
- **How it is used:** when you choose what to extract within the budget ("Earn every note", below), favour the items that match a tracked kind: when the budget forces a choice, a tracked kind goes first, and a fact of a tracked kind (a budget, a deadline) is kept as a fact on its subject rather than left in the body. The generic kinds still apply; the list adds weight, it never removes one.
- **What it never changes:** the note types, the decision gate (a tracked kind still passes it to become a decision), what the user is asked, and the owner's tasks. It is not published to Notion and needs no question.

## What each part of the minutes becomes

| In the minutes | Becomes | Through |
|---|---|---|
| The whole meeting | One **meeting** note (`knowledge/meetings/`) | `note new` |
| Attendees | Links to **person** notes. Unknown names → new person notes | `note new` |
| Projects | The meeting's `projects` when its Project property is empty (SKILL.md step 3); each item's own `projects` still comes from what it is about | `note new` |
| Decisions | A **decision** note if it passes the decision gate; otherwise a line in the meeting body, plus a proposal if it changes a fact | `note new` / `proposal new` |
| Action Items, and the owner's to-dos written anywhere else (under Open questions, in Highlights) | The owner's explicit ones → Notion **tasks** (Notion mode); everyone's → a list in the meeting body. Never notes, never questions ("Questions or commitments", below). Each item's owner, deliverable, timing and dependencies are as written | `sync tasks` |
| Tasks, each with a Scope toggle (decision 0067) | Notion **tasks** as above; the Scope's Due and Project are the task's, its Done when and Notes its page body ([selection.md](selection.md) §6) | `sync tasks` |
| Quick follow-ups (decision 0067: to-do checkboxes) | **Nothing.** They stay on the meeting page: no task, no note, no line in the meeting body | |
| Facts and figures, wherever they're stated (Current Status, Requirements and Deadlines, Background, or an older Facts & numbers section) | A change to a `facts` key of an existing note → `update_fact`. A new fact about an existing note → `update_fact` with no `before`. Facts about a new note go in its frontmatter | `proposal new` / `note new` |
| Role changes ("Maria is now PM") | `update_fact` on the person's `role` | `proposal new` |
| Open questions | A **question** note (`kind: question`) when a later document, meeting or answer can settle it and it matters beyond this meeting. A to-do written here is a commitment, not a question (below) | `note new` |
| Risks | A **question** note with `kind: risk` | `note new` |
| Meeting Purpose, Current Status, or an older Summary | The meeting note's `summary` (≤200 characters) and its `## Summary` section | `note new` |
| Requirements and Deadlines | Facts and dates of the project they belong to (`update_fact`), or a decision when one passes the gate; "confirmed" kept apart from "expected" and "open" | `proposal new` / `note new` |
| Background, Other relevant topics | Context for the analysis; a note only when a line passes the rules below | |
| An idea, method or definition the input explains ("how the blue-green deploy works") | A **learned Document** ("Learned Documents" below) when it is worth reading again beyond this input | `note new` |
| Something that contradicts a loaded note | `contradiction` (both claims kept until the user decides) | `proposal new` |
| A standing requirement of the client ("Acme's legal team requires EU data residency") | `add_to_note` on the org, besides any decision that cites it | `proposal new` |
| An answer to an existing open question | `answer` on the question (decision 0041): the answer in one sentence, the line as `why`, and `answer_note` = the decision or note that answers it, when there is one. Asked in its part; accepted, it closes the question, which leaves the Brief. A tracked question also asks to set its task Done (track.md) | `proposal new` |
| A person working on an existing project they're not listed on (new or existing person) | `add_link` on the project, `field: people` | `proposal new` |

## Questions or commitments (decision 0071)

Read each line for what it says, never for the heading it sits under (one exception: a Quick follow-ups line stays on the page whatever it says, never a task and never a question). **A line someone has to act on is a commitment, never a question**, even when it is phrased as one:

| The line | Becomes |
|---|---|
| Something a later document, meeting or answer can settle: "Is the Q3 budget confirmed?", "Who owns the mobile app?" | a **question** note, when it matters beyond the input; also a task only when its line carries `Track: Waiting On —` or the user says "track it" ([track.md](track.md)) |
| A risk or concern: "the vendor may miss the deadline" | a question note with `kind: risk`; also a task only in the same two ways |
| The owner's own explicit to-do: "I'll send Globex the revised quote", "can you send me the plan by Friday?" asked of the owner | a **task** (Tasks module on); with Tasks off, a line in the meeting's `## Action items` (or the report's list for another source). **Never a question** |
| Someone else's commitment: "Dana will share the contract" | a line in `## Action items` (`action — Dana — due`). A **Waiting On** task only when the item carries `Track: Waiting On —` (selection.md §6); never add the token. **Never a question,** unless it states a day and the user says yes to being asked whether it happened ([track.md](track.md), "A dated expectation") |
| An ambiguous owner, "needs clarification", or a tentative idea: "we could try a pilot", "should we check the invoice?" with no one taking it on | **nothing**: no task, no question. Name it under the report's Check |

So an Open questions section that reads "[s1.i5] I'll draft the onboarding checklist" yields one task (from item `s1.i5`), and "[s1.i6] Is the onboarding budget approved?" yields one question. A line already in the brain as a question is never turned into a task by a re-read ("Re-reads", below); the to-do tidy ([todo-tidy.md](todo-tidy.md)) converts those, after the user's yes.

## By source kind (decision 0032)

Minutes follow the table above. For other sources (references/sources.md) there is **no meeting note**: every new note lists the source note in `sources`, decisions have no `decided_in` and questions no `raised_in`. The rest of this file applies, with these differences:

| Kind | What it usually yields | Different from minutes |
|---|---|---|
| `document` (brief, contract, report, deck) | Facts and their changes, decisions the document records, people with roles, open questions and risks; and, when it is kept as a document, its Documents (below) | A decision's `date` is the date the document gives for it, else the document's date. When the document is about a project, propose one `add_to_note` on the project: what the document is, in 1–2 sentences, with a link to the source (relative to the project note). A document about an area only, or about work that has no project note, gets none: its Inbox row already files it, and the report suggests creating the project in Notion when the work deserves one. Action items only where the document assigns them |
| `email`, `chat` | Decisions and facts stated in the thread, people, questions | Who said what matters: attribute a decision to its sender (`deciders`) only when the thread shows they decided. A thread that reports a decision made elsewhere ("the launch moves to March") still yields the decision note if it passes the gate. A quoted earlier message is part of the thread, not a new statement |
| `note` | Whatever the user wrote: facts, ideas, people | The user's own words: no `^[ambiguous]` against the user's other notes; a disagreement with the brain is a `contradiction` |
| `capture` | Usually one thing: a fact, an idea, a person, a to-do | A fact about an existing note → `update_fact`; an idea or method → a learned Document (below: `summary`, `sources`, and `area`, `projects` or `tags` when the capture says what it belongs to); a new person → a person note; the owner's own to-do → a task (below). Nothing durable is a valid result. **A capture holding a pasted email or chat thread** is analysed with the `email`/`chat` row instead (sources.md) |

### Learned Documents (decision 0071)

What the brain learned from an input, an idea, a method or a definition, is a **learned Document**: a `reference` note with `origin: learned`.
- `title`: the idea's name ("Blue-green deploys"); `frontmatter`: `origin: learned`, `summary` (one line: what it is), `sources: [<the input's source or meeting id>]`, and `area`, `projects` or `tags` from what it is about;
- body: the explanation in your own words, short, every name as stated and every figure with its stated value; `^[inferred]` on what the input implies but doesn't say;
- it is a draft like any new note: it goes in its part's `review_notes`. It is written whether or not the Documents module is on: with it off, it stays in Git and in `brain query`, unpublished;
- one per idea: an idea the brain already has a learned Document for (search `brain query --candidates '<the idea>' --types reference`, and read the candidate with `brain query --read`) gets an `add_to_note` (or `update_body`) on it, never a second one;
- never for something the user asked to keep (that is `whole` below, or a checked row), nor for a decision, a question or a fact.

### Documents: keeping an input as a page (decisions 0045, 0049) *(Documents)*

A Document is a `reference` note shown in Notion's Documents database: something the user wants to read and refer to from any database. The extraction above runs **either way**: keeping an input as a page never stops its decisions, questions and facts from being taken out (decision 0049). There are two kinds the user asks for, by `origin` (a third, `learned`, is above):

- **`whole`:** the input is to be kept and **Only keep is empty** (Document asked on its Inbox row, "all" in the drop folder's question, "keep the Acme brief as a document" in chat), a **checked row** with Document asked when it is taken in ([checked.md](checked.md)), or a **task** kept as a document ([task-document.md](task-document.md), with `question`). One Document per source, its body the source's body **byte for byte** (the CLI checks the hash): copy the source's body, never retype or tidy it. For an input of this run, that is the body you snapshot; for a source already in the brain, the `body` `brain query --read <src-id>` returns, never its file. A source the read withholds, or returns with `restricted: true`, is not kept now: name it under Needs you.
  - `title`: the input's title without the kind ("Acme website brief"), `frontmatter`: `origin: whole`, `summary` (one line: what the file is), `sources: [<that one source id>]`, and `area` and `projects` from the row or the project the input is about (with `projects` and no `area`, the projects' shared Area: SKILL.md step 7, "A meeting's or Document's Area follows its projects");
  - it needs **no yes**: the CLI writes it as `reviewed`, and it never goes in `review_notes`;
  - an Inbox row **with files attached** keeps each **file**, not the capture's text: one `whole` Document per attached source (`attached_to` = the row's source);
  - a second `whole` of the same source is skipped as `ALREADY_KEPT`: fine.
- **Only keep filled** (Keep as document with a part named, "only the price list" in the drop folder, "keep only the budget section as a document" in chat): no Document now. The part becomes a **checked row** for the user to check first ([checked.md](checked.md), decision 0098 §4); once it goes in, with Document asked, its Document is a `whole` one of the checked text. The CLI refuses `origin: part`; a `part` Document written before 0.16.0 stays as it is.
- **`promoted`:** the user asks in the session to promote a decision to a document ("promote the decision on … to a document", decision 0099 §9; decisions only since 0.9.1, decision 0071), and says yes to the one you found. One Document seeded from the note, linked to it. Read the note with `brain query --read <dec-id>` and copy only what it returned: promote it only when it comes back with `restricted: false`. A note withheld, or returned with `restricted: true` (part of it is excluded, so its title, summary or a line is missing), is not promoted now: say so ("Use Supabase for auth can't become a Document while part of it waits for cleanup"; by its `cite` label when the read gave no title), and the user asks again once the cleanup is done. Never take its text from its file or its Notion page:
  - `title`: the note's title, `frontmatter`: `origin: promoted`, `promoted_from: <the note id>`, `summary` = the note's summary, and the note's `area`, `projects` and `sources` copied;
  - body: the note's summary, a blank line, then the note's body;
  - the CLI gives it the note's lifecycle, and it needs no other yes. From then on **its body is the user's**: never propose an `update_body` on it.

The source records what the user asked to keep in `only_keep` (cli-inputs.md §1b), so a new version knows it.

**A new version of a file that has a Document** (the source has `replaces`, sources.md "New versions"): never a second Document. Read the Document's body with `brain query --read <ref-id>`; when it is withheld or comes back with `restricted: true`, propose nothing for it and name it under Check ("the Acme requirements Document waits for cleanup; its new version's changes are not proposed yet"). Otherwise change only the lines the new version changes (`brain source diff` says which), and propose the result as an `update_body` on that Document: `content` = the whole new body, every unchanged line copied exactly, so the question shows only the lines that differ. `why` names what changed ("Requirement 4: deadline 1 Mar → 15 Mar"). It is its own proposal, asked in the new source's part. A `part` Document from before 0.16.0 is updated the same way, only for the lines it keeps; a new version that changes nothing it keeps proposes nothing for it.

#### Promote to document (decision 0099 §9; SKILL.md)

*(Documents)* "Promote the decision on … to a document" is asked here, in the session. Find the decision with `brain query --candidates '<the words>' --types decision` and `brain query --read`, say which one and that its Document will be seeded from it, and on the user's yes write one `promoted` Document as references/extraction.md "Documents" says. Then rebuild, commit (`documents: promote <title>`) and publish ([notion.md](notion.md), "Publish").

### Re-reads: only what changed (decision 0045)

A corrected input read again (a meeting or an Inbox row set back to Ready, a new version of a document) is a new source with `replaces` (sources.md "Re-reads"). Analyse **only the lines `brain source diff` gives**, against what the brain already holds from the earlier version:
- **a changed line corrects the old one** (U-18): what the earlier version said was wrong, so the new line **replaces** it; it is not a second claim. Never add the new wording next to the old one, and never mark the pair `^[ambiguous]`:
  - a changed value (a date, an amount, a name, a role) held as a fact → `update_fact` on that note, `before` = the old value, `after` = the new, `why` = the new line ("launch in February" → "launch in March": `launch_date` 2027-02 → 2027-03);
  - a changed statement in a note's text ("in a transition period" → "done with the transition period") → one `add_to_note` worded as the correction, naming what it replaces: "Correction (fixed minutes, 2026-10-27): the team is done with the transition period; the earlier minutes said it was still in it." No proposal kind rewrites a note's body (only a Document's `update_body`), so also name the note under Check with the old wording: "Acme sync's text still says 'in a transition period'; the correction is added below it";
- a new line that passes the rules above → a new note or a change, as in a first ingest. For a meeting, a new decision or question is a `new_item` (the meeting note already exists);
- a removed or reversed line that a note rests on (a decision the minutes no longer record, a misheard name) → never archive or rewrite that note yourself. Name it under the report's Check, with what to do ("Use Firebase for auth rests on a line the corrected minutes removed: reject it when it is asked, if it still waits, or say 'archive it'").
- the meeting note's own text (its summary and body) still says what the first version said: when a change touches it, add one `add_to_note` on the meeting ("Corrected minutes: the launch moves to March 2027, not February"), and name under Check any `summary` the change makes stale (a project's, the meeting's): no proposal kind rewrites a summary;
- an action item only when its line changed (a new owner or date): it becomes a task as in a first ingest. Unchanged ones already are tasks, and the report doesn't list them again;
- **a line the brain already holds as a question** (a question note raised in this meeting, or citing this input, that says the same thing; open, answered or dropped; find it with `brain query --candidates '<the line>' --types question` and read it with `brain query --read`) is never turned into a task, even when it now reads as the owner's to-do: only the to-do tidy converts it ([todo-tidy.md](todo-tidy.md)). A line the user **rewrote** into a to-do is a changed line: it gets its task once, unless the question it replaces was dropped with a `task` (that task stands); name the old question under Check: "<question> is now your task: say 'drop it'" (the tidy's Drop);
- unchanged lines are not read again: what they gave is already in the brain.
- **a selected input** (an extract): a paragraph the new version leaves out, or one the user marked Meeting only, is excluded. A correction says what holds now and never repeats the excluded wording, not even as "the earlier minutes said …"; the Check line names the note without quoting it ("Acme sync's text still holds the earlier wording; the correction is added below it"). A change no live paragraph supports is not proposed.

### Tasks for the owner (decision 0037)

In these sources, an action item becomes a Notion **task** only when it is addressed to the **owner**: "can you send me the plan by Friday" in an email to the owner, "I need to book the venue" in the owner's capture. Each task:
- `title`: the action, as an imperative ("Send Carlos the migration plan");
- `due`: only when the text gives a date or a day you can date from the source ("by Friday" in an email sent on 2026-12-03 → `2026-12-05`); otherwise leave it out. Never a default;
- `projects`: the projects the action is about, or the capture row's Project; else none.

They go to `brain sync tasks --source` ([cli-inputs.md](cli-inputs.md) §4). Action items for other people stay in the note text, and the report lists them. Neither ever becomes a question note ("Questions or commitments", above).

## Owner rulings (decision 0031)

When the user answers a pre-check question with content (a ruling, a correction, or a fact the minutes lack), that answer is a source:
- add a **source note** to the batch: `title` `<meeting title> (owner ruling)`, `file_date` today, `source_key` `agent:<agent>/<meeting date>-<meeting slug>-ruling`, body = your question and the user's answer, verbatim;
- every claim resting on it lists this source in `sources`, next to the minutes source;
- a ruling that settles a decision becomes a decision note (when it passes the gate) citing both sources; the meeting's `## Decisions` links it instead of marking the line `^[ambiguous]`.

Answers that only fix the input (a date, attendees, which spellings are one person) are not rulings: use them directly, with no source note.

## The decision gate (AGENTS.md, Stay simple)

- **"(tentative)" does not lower a decision below the gate.** It only sets `assessment: provisional`. A tentative launch date passes the gate; a tentative routine ("send drafts on Fridays") does not, because routines never do.
- **A decision that changes a fact gets both:** the decision note and an `update_fact` for the fact ("launch on 15 Feb 2027" → `launch_date` 2027-02 → 2027-02-15).
- **An assignment that answers an open question** ("Carlos owns the mobile app") is an `answer` on the question. It gets a decision note only if it passes the gate on its own; then that note is the `answer_note`. The user's yes to it closes the question; a tracked question's task is set Done only on that yes (track.md).
- **`deciders`** only when the minutes say who decided; otherwise leave it out.
- **An approval of a new value** ("budget raised to 110000 EUR, approved by Carlos") is a fact change (`update_fact`), not a decision, unless alternatives were weighed or it commits to something hard to reverse.


A decision gets its own note only when at least one of these holds:
- it is **hard to reverse** (a vendor, an architecture, a contract, a hire, a launch date commitment);
- it would be **surprising without context** later ("why are we on Supabase?");
- it is a **real trade-off** between alternatives that were discussed.

Anything smaller ("use the blue logo", "keep the old name for now") stays a line in the meeting's `## Decisions` section; without a meeting (a chat, an email, a document), propose a dated line on its project: an `add_to_note` with `content` `- <YYYY-MM-DD>: <what was decided>`, and its source and passages as for any proposal. A to-do ("send the deck on Friday") is no decision: it goes where the to-dos of the table above go, never on a project note. The project's page in Notion doesn't show that line. A decision marked "(tentative)" in the minutes gets `assessment: provisional`. A firm one gets `accepted`. A decision that reverses an earlier decision note becomes a new decision note plus a `supersede` proposal; never edit the old one.

## Facts: change, new, or contradiction

Compare each fact with the loaded notes' current `facts`, as step 5's `brain query --read` returned them (a fact the read left out is not there: it is not compared, proposed against or mentioned):
- **Same value:** nothing to do, unless the source gives a last day the note's entry doesn't hold: then an `update_fact` with the same value as `after` and that day as `expires` (below).
- **The minutes state a new value as a change** ("launch moves to February"): `update_fact`, with `after` copied verbatim and `from` = the meeting date (the CLI fills `before`).
- **No current value:** `update_fact` without `before`. If the field is held only as `contested` entries, the CLI sets `before` to them and the item is asked on its own. Send no `unsure` or `repeat` on it: they are only for folded items.
- **The minutes disagree without saying it changed** (e.g. "budget is 70k" while the note says 80k and nobody said it was cut): `contradiction`. The user decides which is true.
- **It may be the same thing in other words** (a role written "Product lead" where the note says "Product Manager"): ask in the pre-check whether it changed. Without an answer, leave it out rather than raise a `contradiction`.
- **The source says up to which day the value holds** ("the price holds until 31 March 2027"): add `expires: 2027-03-31` to its timeline entry or its proposal, and name the day in the proposal's title and in its part. Only a day the source states: never from a month, a length of time or your own guess, and never ask for one.

Fact keys are lowercase `snake_case` and stable: `launch_date`, `budget`, `deadline`, `owner`, `role`. Reuse an existing key before inventing one. Dates use `YYYY-MM-DD`, months use `YYYY-MM`. Money keeps its unit (`95000 EUR`).

## People

- **Match by alias:** "Maria", "María López" and "Maria (Acme, PM)" are all `per-3h8w2n6c` if those aliases are on her note. When a person is matched under a spelling that is not yet an alias, propose `add_link` with `field: aliases` and the spelling **exactly as written** in the minutes, including the surname if given ("Mari López", not "Mari") (decision 0028). Do this only when organization and role leave no doubt it is the same person; otherwise stop and ask.
- **New person:** create a person note with `title` = their full name as written, `aliases` = the short forms used, `org` if the minutes name their organization and it has a note, `facts.role` + a matching timeline entry only when the role is stated, and `sources` = the meeting. Their note lists the project in `projects`; also propose `add_link` to add them to the project's `people`, because the project note is an existing note. When the dry run skips the new note as `WITHHELD_MATCH`, the person already exists and the brain withholds their name until a cleanup is done: link the `existing` id instead (SKILL.md step 7.2).
- **Same name, different person, or one name matching two people:** stop and ask (SKILL.md stop conditions).

## Subject boundary and verbatim (AGENTS.md, Nothing without its source)

- Every claim stays on the note of the thing it is about. Carlos's new role goes on Carlos, not on the project. A client's budget goes on the project, not on the client contact.
- **Find it, then write it** (decision 0140 §2): before you write a number, a date or a quote, find it in the source, and keep its value, and a quote's words, as the source has them. A value you worked out (a sum, a difference, a share) carries `^[inferred]`.
- Copy names and quotes exactly as written, and keep the values of numbers and dates. The words with a value are in the note's language ([writing.md](../../brain-query/references/writing.md), "Its language"): "February 2027" is "febrero de 2027" in a Spanish note's prose, and stays "February 2027" inside a quote. Only in `facts`, convert it to the schema's form (`2027-02`).
- Never merge two statements into one claim, and never extend a statement beyond what was said: each claim must trace to the words of its source. What you conclude from two statements is a separate sentence marked `^[inferred]`.

### A quote the CLI can't find in its passage

- **`note new` refuses the batch** (`INPUT_INVALID` at `/notes/<i>/body`, `quote-not-in-passage`): read the passage it names. Use its exact words, or take the quote marks off and paraphrase. Then send the whole batch again: nothing of it was written. An extract `brain source extract` wrote before it stays: don't extract again, and never close the input `--taken --no-notes` because its notes were refused. A run without the user does the same.
- **A `QUOTE_NOT_IN_PASSAGE` warning** on a new note: check the line against the source before its part is shown, and correct the batch when the line is wrong.
- **An old note** is never rewritten for it: its fix is a proposal.

## Whose claim it is: facts, conclusions and recommendations (decision 0112 §10)

**Only for a document the user didn't write:** a source of kind `document` (a converted file, an attachment, a drop-folder file, a web page). It is someone else's unless the user says they wrote it, or its author is the owner. Never for an email, a chat, a meeting, a capture, a note, a task or a database row: those carry no `stance`.

Mark each statement you take from it:

| `stance` | It is | Goes in as |
|---|---|---|
| `fact` | what the document reports as so ("the contract runs to 31 March") | a fact, as usual. A decision it reports someone took: a decision note with `stance: fact`, through the decision gate |
| `conclusion` | what its author concludes ("the vendor is the cheapest option"), and **anything ambiguous** | never a `facts` value. On a new note, a `timeline` entry with `stance: conclusion`, or text that says whose it is. A decision its author reached about their own work: a decision note with `stance: conclusion` |
| `recommendation` | what its author recommends ("move the launch to April") | a **question note** with `stance: recommendation`: "Move the launch to April? The Q3 review recommends it". Never a decision |

- **In text** (a learned Document, an `add_to_note`), say whose it is: "the Q3 review concludes that…".
- **On a note the brain already has,** a fact is an `update_fact` as usual, and a conclusion is an `add_to_note` in such words. `proposal new` takes no `stance`.
- **The user's own value,** given in the session, carries no `stance`. A correction of an entry keeps the entry's.

The part shows the three groups before its yes ([parts.md](parts.md)); the fields are in [cli-inputs.md](cli-inputs.md) §2.

## Provenance (decision 0004)

Sentences in note bodies are statements from the meeting (the note's `sources`), unless marked:
- `^[inferred]`: your conclusion, not said in the meeting ("This likely delays the blog.")
- `^[ambiguous]`: the minutes are unclear or contradict themselves.

No other `^[...]` markers. Prefer leaving an inference out over marking it.

## Note bodies

- **Meeting** (for agents; the user's Notion page keeps the human summary): sections in this order, each only if non-empty:
  1. `## Summary`: 2–5 sentences.
  2. `## Decisions`: links to decision notes, and lines for decisions below the gate.
  3. `## Facts`: the facts stated, verbatim.
  4. `## Action items`: `action — owner — due`.
  5. `## Open questions` and `## Risks`: links to question notes.

  Link people and notes with relative Markdown links (decision 0002), e.g. `[Maria López](../people/maria-lopez.md)`.
- **Decision:** `## Decision`, `## Context`, `## Consequences`, `## Sources` (a link to the meeting note).
- **Question:** one or two sentences on what is open and why it matters, with a link to the meeting.
- **Person:** one or two sentences on who they are in relation to the work. Volatile status ("currently on leave") is dated or left out (AGENTS.md, Nothing without its source).

## Summaries

Every new note needs a `summary` of at most 200 characters, written so someone scanning `index.md` can tell what it is: "Acme moves the website launch to 15 Feb 2027 to fit the new CMS." It is not "Decision about the launch."

## Earn every note (AGENTS.md, Stay simple)

Small talk, status updates with no change, and anything already in the brain with the same value produce nothing. A run that creates only the source and the meeting note is a good run.
