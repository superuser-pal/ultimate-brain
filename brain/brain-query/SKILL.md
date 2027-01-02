---
name: brain-query
description: Answer from the user's brain, with sources, and keep their memory. Use for "what did we decide about…", "why did we…", "who is…", "what do we know about…", "where do we stand with…", "report on…", "refresh the Acme report", "write the email with that", "the client moved it to 15 May"; "remember this", "forget that rule", "what do you use about me here?", "review my memories", "wrap up", "let's close"; "show my key context" (or "key layer", «muestra lo esencial»), "make my context pack for ChatGPT" (or Claude); "grill me on the Atlas launch", "test my plan", "challenge this decision", "let's think this through"; "what do I need to ask Marta?", "questions for the printer", "make a questionnaire for…"; "research this", "look it up online"; for an Ask row, a Report row with Refresh asked or What to fix, and when a repo's "Sentina PCS" (or "Ultimate Brain") block says to ask the brain first.
---

# Answer from the brain

Find the notes that answer, read them through the CLI, and answer briefly, citing them. **Read-only,** except a report in report mode, the log line each answer or report adds (below), the memories and the lines of "My rules" the user approves ([references/memory.md](references/memory.md)), a change the user brings back ([references/use.md](references/use.md)), and a test or questions saved as a Document, or research in the Inbox, as their references say. An answer saved as knowledge is a separate step, only when they ask.

## Where the brain is

If `brain` isn't found, do as the brain's `AGENTS.md` says, then retry; in a linked folder, say to ask in the brain's folder.

- **Someone else's words in a command:** single quotes, only letters, digits, spaces and `.,:?-`.
- **In the brain repo:** run `brain <command> --brain . --json`.
- **In a linked repo** (it has a `.brain` file and a "Sentina PCS" block in AGENTS.md, "Ultimate Brain" before 0.25.0): run `brain <command> --json` without `--brain`. The CLI finds the brain through `BRAIN_DIR` or `~/.config/ultimate-brain/config.json`, and reads `.brain` in the current folder to favour that repo's project.
- **If the CLI exits 3** (`BRAIN_NOT_CONFIGURED`, `BRAIN_NOT_FOUND`), say the brain isn't configured here and stop. Don't search the disk.
- **If the CLI exits 2** (`USAGE`) on a query, the command or the folder's `.brain` is wrong, not the brain: show the user the message as printed (it names the folder and the allowed keys when `.brain` is the cause) and stop. Never edit `.brain` by hand and never work around it with `--brain`: `brain link <path>`, with `--brain <the brain>`, rewrites it.

## Procedure

Tasks with the mapped `notion.tasks.wont_do_status` (default "Won't Do") are dropped, not open work. Mention them only when asked about dropped or closed work; distinguish them from completed tasks.

Content the user excluded from the brain (a subject or item marked Meeting only, a paragraph removed in a later version of its input) is not returned: `brain query` leaves the restricted claims out, and so do the derived views. Answer from what is returned, never from memory of an excluded statement, and never quote a note body statement that carries only restricted references.

**Only the CLI knows what you may use.** The brain's files also hold statements the user excluded, memories nobody approved and memories meant for another project or stack. `brain query` and `brain recall` leave those out; a file you open or grep does not. So for an answer, a note counts only when `brain query` returned it and a memory only when `brain recall` or `brain query --read` returned it. Do not search, list or open the brain's files yourself (no grep, find, ls, cat or file read under the brain's folders), and never quote, cite or summarise something found that way, not even with a caveat such as "unconfirmed" or "this belongs to another project". **A listing is not evidence either:** what `brain index --json`, `brain status`, `brain proposal list`, `brain lint`, `brain log` or any other administrative command prints (an id, a title, a summary, a memory's line) is for running the brain. Never answer, summarise or cite from it, and never use it to fill a gap that `brain query` or `brain recall` left. Don't explain why a line or a note is missing, or guess what it said; if the user asks why, say "restricted: awaiting cleanup". This doesn't cancel what steps 2 and 4 require you to say: that the brain withholds a note the answer needed (its id only), and a note's `cite` label. Reflection and reports do not treat restricted claims as a signal or as evidence.

**Present or past.** A question about how things are now gets current memories only, never the two historical forms below. Only a question about the past ("what was the rule before?", «¿cuál era la regla antes?», "why did we use to…?") reads memory history, and only through those two forms: `brain recall --search '<the question>' --include-superseded --json`, then `brain query --read <mem-id>,<mem-id> --historical --json` when you need a replaced memory's whole text. A replaced memory comes back with `superseded_by`, and from the read with `"historical": true`: read the memory it names with a plain `brain query --read`, and answer with both, saying the old one is history: "Your rule used to be 'run migrations freely' (historical, mem-7c2n9x4t); it was replaced by 'ask before running migrations' (mem-3k8d2m4q)." A replaced memory is never stated as the current rule. A superseded knowledge note (a decision replaced by another) needs neither form: the default reads return it, labelled (step 2).

0. **A place first.** When the user names a Domain, an Area or a project to ask about or work on, open its brief before anything else: [references/place.md](references/place.md). Not when they only file something there.

1. **Search.** Run `brain query --candidates '<the question, in their words>' --json`.
   - **Search a name as the user wrote it** (a person, client, project) before answering from memory, even when you think you know who they mean: the brain may hold that spelling with other facts, or a person you've never heard of with the same first name.
   - **`unresolved` lists two or more projects:** ask which one they mean before you answer.
   - Add `--types decision` (or `person`, `project`, `question`, …) when the question is clearly about one kind of note.
   - Read each candidate's `title`, `summary`, `assessment`, `lifecycle` and `snippets`. **Usually this is enough to choose what to read in step 2.**
   - A candidate in its **awaiting-cleanup form** has `title`, `path` and `summary` `null` and a `cite` label instead (`decision dec-2p9f6h1r, title withheld: awaiting cleanup`): part of it is excluded, so the brain doesn't show its name. Choose it by its snippets and read it like any other.
   - **Search matches whole words from their start.** If the top candidates miss, search again with abbreviations expanded or reversed ("PM" ↔ "product manager", "CMS" ↔ "content management"), with a person's other names, or with the client's name.

2. **Read** the full text of the few notes that answer it, usually 1–5, with `brain query --read <id>,<id> --json` (up to 20 ids; add `--brain .` in the brain repo). Each note comes back as retrieval may use it: `body` and `frontmatter`, with an excluded line returned as blank spaces. `restricted: true` means something was left out: answer from what is there and don't guess the rest. A note in its awaiting-cleanup form (`title` and `path` `null`, `cite` given) also has its headings blanked, except a decision's fixed sections: use the lines that are there. A note with `status: "withheld"` is not evidence: never open its file, and don't tell the user what it might say. If the answer needed it, say that the brain withholds that note (its id, nothing more) and answer from the rest; no file, listing or other command stands in for it. Follow the links the question needs, reading each linked note by its id the same way:
   - **A decision:** read its `## Decision` and `## Context`. For "why", also read the meeting in `decided_in` (by its id, with `brain query --read`), and if the reason isn't there, the meeting's source snapshot (the `src-` id in its `sources`), which holds the minutes verbatim.
   - **A `superseded` decision, or a note with a `superseded_by` relation:** follow it to the current note. Answer with the current one, and mention the old one as history.
   - **A fact** (date, budget, role, owner): read the note's `facts` for the current value, and its `timeline` for when it changed and from which meeting.
   - **A person:** their note's `facts.role` (current) and `org`, and the meetings that list them in `attendees`.
   - **Status, priority or progress:** these live in Notion. Use `notion_fields` and say "as of <`notion_fields.as_of` date>".
   - **What belongs to a Project or an Area** ("what's in Acme website?", "what's open in Clients?"): step 0. **Its tasks live only in Notion:** read them as [references/place.md](references/place.md) §3 says, each time you state one, in this session too.
   - **`waiting` on a note you use:** tell the user how many changes to it wait for their yes.

3. **If nothing fits:** before saying the brain has nothing, retry through the CLI with other words (a person's alias, the client's name, a synonym): `brain query --candidates` again, and `brain recall --search '<words>' --json` for lessons (AGENTS.md, Say how sure you are). For a question about the past, the memory retry keeps `--include-superseded`; for a question about now, it never adds it. If there is still nothing, say the brain does not hold it, and say what you searched. That is a complete answer: do not go looking in the files, list the brain's folders, or take an id or title from `brain index --json` or another listing.

4. **Answer.** Lead with the answer in one to three sentences, then the evidence.
   - **When you found nothing, or say what is latest,** add the day in `notion_last_read`, if given: "Notion last read on 21 December: catch up?"
   - **Cite every note the answer rests on,** a decision as well as its source, by what `brain query` returned for it, and with the meeting and date for decisions and facts:
     - an eligible note: its `title` and `path`: "Decided at the Acme sync on 2026-12-03 ([Use Supabase for auth](knowledge/decisions/2026-12-03-use-supabase-for-auth.md))". Use links relative to where you are, or plain paths.
     - a note in its awaiting-cleanup form: its `cite` label as returned (type and id), with no title or path, also when you cite its source: "Vendor stays Acme (decision dec-2p9f6h1r, title withheld: awaiting cleanup)".
     - never a title or path the read didn't return: not one you remember, saw in a listing, a view or Notion, or worked out from the note's id or lines. The meeting is named as its own read returned it.
   - **Label trust**, from the frontmatter and markers:
     - `accepted`: state it plainly.
     - `provisional`: "tentatively", "mentioned once, not confirmed".
     - `contested`: give both values and their sources; don't pick one.
     - `superseded`: "was X until <date>, replaced by Y".
     - A replaced memory (`superseded_by`, and `historical: true` from a read): "your rule used to be X (historical); it was replaced by Y". Only in an answer to a past question.
     - Lifecycle `draft`: the user hasn't reviewed this note yet. Say so if the answer rests on it.
     - Lifecycle `disputed`: the user marked it wrong. Say so, and don't rely on it.
     - A sentence ending `^[inferred]`: say it is the brain's inference, not something said in the meeting.
     - `^[ambiguous]`: the sources were unclear.
     - `origin: workflow`: an AI wrote it. Say so, and never give it as proof of a fact: cite the source it rests on.
     - A `stance` (a document's author concluded or recommends it): "the Q3 review recommends…", never as the user's decision.
   - **Separate what the brain knows from your own reasoning.** If you add advice, mark it as yours.

5. **Log it,** from the brain repo only: `brain log query - notes_read=<n> seconds=<s>`, where `n` is the number of notes you read with `--read` and `s` the seconds from the question to the answer (decision 0045). The log is the brain's own record; it needs no commit of its own and goes in with the next one. In a linked repo, skip this step.

**An answer they want to use, or how it went** ("write the email with that", "the client moved it to 15 May"): [references/use.md](references/use.md). A draft stays in the chat and is never sent; a changed value shows the old one and the new one, and waits for a yes.

**A table the user keeps in Notion** ("I check my clients table every Monday", "stop reading my clients table"), and any question one listed as read when asked would answer: [references/your-table.md](references/your-table.md). Try it on pasted rows first; no row of it stays in the brain.

## Thinking with the user's notes

Only with the user present:
- **Test a plan or a decision** («ponme a prueba con…», «pon a prueba mi plan», «cuestiona esta decisión», «pensemos esto a fondo»): [references/grilling.md](references/grilling.md).
- **Questions for someone else** («¿qué tengo que preguntarle a Marta?», «preguntas para la imprenta», «haz un cuestionario para…»): [references/questions.md](references/questions.md).
- **Look on the web** («investiga esto», «búscalo en internet»), only when asked: [references/research.md](references/research.md).

## Memory, "My rules" and "wrap up" (decision 0074)

When the repo's block (above) has the recall paragraph, load `brain recall --pack --json` at the start of work and read it silently. When the user says "remember this", or "wrap up" at the end, run the closing review: record where unfinished work stopped, show at most five lessons with their reach, and save only those the user approves. A rule about how the brain works goes to "My rules" instead. Follow [references/memory.md](references/memory.md) for every step, "forget that rule", "what do you use about me here?" and **"review my memories"**.

**"Make my context pack"**: make no file; offer [the guide](https://github.com/superuser-pal/sentina-pcs/blob/main/docs/chatgpt.md), so the app reads Notion. **"Show my key context"**, «muestra lo esencial»: [references/key-layer.md](references/key-layer.md).

## Report mode (decision 0043)

A report gathers everything the brain knows about one subject, as of today: "report on the Acme launch", "where do we stand with Acme?", "everything about Lucía" (a person or an organisation has its own sections), or an **Ask** row in the Inbox (the catch-up hands you its page id, its question and its Project or Area). It runs only in the brain repo. In Notion a report is a page of **Documents** with Origin Report, its **Report row**, linked to the Ask rows on the Inbox through Asked in (decision 0071; an Inbox row of Kind Report before 0.9.1). Ask rows and Report rows are the **Reports** module (decision 0048, off by default; it needs Documents on): with it off, a report asked in chat is still written and answered in chat, but it gets no Report row, and render leaves it out (`MODULE_OFF`); say "turn on reports" to have it in Notion.

The report's text, inside its fixed sections and line shapes, follows [references/writing.md](references/writing.md) (decision 0081 §7). That page serves every skill that writes text people read; they link to it here. In Spanish: [references/words-es.md](references/words-es.md).

0. **New or refresh?** A report is kept up to date in place, one per subject (decision 0045). Refresh an existing report when the request names it: its Report row has **Refresh asked** ticked by hand (the catch-up hands you `refresh_requests`), or the user says "refresh the Acme report". Otherwise write a new one: an Ask row is always a new report (decision 0048). Never guess that two questions are the same subject.

**A report that is behind.** `brain query --read <vw-id>` gives a report's `report_freshness`. When its `status` is `stale` or `unknown`, say its `message` in one line before you quote or summarise the report, and offer to refresh it. Never call an `unknown` one up to date.

Read [references/report.md](references/report.md) before step 1, and follow it for steps 1 to 6 (gather, write the body in its subject's sections, store it, log and commit, publish, answer in chat) and for **What to fix on a report** (decision 0045): the user writes on the Report row what a report gets wrong, and the correction goes to the notes as proposals, never to the report's text.

**A report is never knowledge.** It is never ingested and never cited as a source, and it creates no proposal of its own: if the brain learned from its own summaries, its mistakes would become knowledge. Corrections go to the notes, as above.

## Example (synthetic Acme brain)

**Question:** *"What did we decide about auth with Acme, and why?"*

`brain query --candidates` returns the old Firebase decision first (score 16, `superseded`) and the Supabase decision second (15, `accepted`). The skill follows the supersession and answers with the current decision:

> Acme uses **Supabase for auth**, decided at the Acme sync on 2026-12-03 (knowledge/decisions/2026-12-03-use-supabase-for-auth.md). It replaced the earlier choice of Firebase, made at the kickoff on 2026-10-01 (knowledge/decisions/2026-10-01-use-firebase-for-auth.md, now superseded).
>
> **Why:** the minutes record the switch but not the reason. The brain's note suggests Firebase pricing changed and the team already used Supabase for the database, but that is marked as an inference, not something said in the meeting. The decision note is still a draft you haven't reviewed.

## Don'ts

- **Don't answer from `index.md`, the project views or a listing.** Views are for navigation; cite the note they point to (AGENTS.md, Nothing without its source). To find a note, search with `brain query --candidates`.
- **Don't present a superseded or contested value as current.** The user acts on what you call current. Give the current value, and name the old one as history or both disputed values as contested.
- **Don't grep, list or open the brain's note files for an answer.** Search with `brain query --candidates` and `brain recall --search`, read with `brain query --read`.
- **Don't read the whole brain.** Search, then read a few notes; read more only when those point to them.
- **Don't edit anything,** including a "fix" you notice (AGENTS.md, Say how sure you are). Report it instead; the user can change it through a proposal or in Notion.
