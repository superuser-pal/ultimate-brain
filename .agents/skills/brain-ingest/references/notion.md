# Notion steps (Notion mode only)

The CLI never calls Notion (spec/cli.md §1). You read and write Notion through the Notion MCP (decision 0015), and the CLI builds and records the payloads. Database ids are in `brain.json` under `notion.databases` (see `brain config get notion`).

## Fetch (SKILL.md step 2)

1. Query the `meetings` database for pages where **Brain Status = Ready**, sorted by Date ascending. In a space not yet migrated to 0.16.2 (migration 0029) the option is still named **Reviewed**: take those too (decision 0109). `brain.json` holds database ids; Notion queries take the **data source id**: retrieve the database first and query its `data_sources[0].id`.
2. For each page, read:
   - **page id:** becomes `notion:<id>` as the source key, and the meeting note's `notion`;
   - **`last_edited_time`:** becomes the source's `origin_edited`;
   - **Name and Date:** become the meeting's title and date;
   - **Attendees, Project, Area:** relations to Notion pages. Map each page id back to a brain note through the `notion` field in `brain index --json` (`notes[].notion`). In lean minutes the `Attendees:` and `Projects:` lines inside the For the brain toggle stand where a `## Projects` section would: they fill an empty property, as SKILL.md step 3 says;
   - **the minutes:** see "What counts as minutes" below;
   - **attachments:** file, PDF and image blocks in the body, and any Files property: [sources.md](sources.md), "Attachments". They are never part of the minutes text.
3. **Put the Notion page id on the meeting note:** add `"notion": "<meeting page id>"` to the meeting's `frontmatter` in the `note new` batch. Publishing (step 11) updates that existing page and never creates a meeting page, so without the id `sync render` reports `MEETING_NOT_PUBLISHED`.

### Which meetings (SKILL.md step 2)

2. **Fetch** *(Notion)*. Query the Meetings database for pages with Brain Status = **Ready** (or **Reviewed**, its name before 0.16.2, decision 0109), oldest Date first, through its data source ([references/notion.md](references/notion.md)). Process them one at a time. Never take New or Skipped meetings (decision 0012; New was Not Reviewed before 0.16.2), nor a meeting whose Name starts with `Example · ` (the Notion template's invented rows, decision 0084: nothing in the brain is made from one; name how many you skipped once in the report, "1 example meeting skipped: delete it in Notion"). For each page, read its properties (Name, Date, Attendees, Project, Area) and the minutes: which parts of the page count as minutes is in references/notion.md. A New meeting is never ingested, but one with a transcript and no minutes may get its minutes written for the user's review ([minutes.md](minutes.md)): that write sets no property and takes nothing in.

### What counts as minutes

The minutes are the page body **without the template parts**. Leave out:
- the "Minutes format" callout (it holds the prompt, not minutes);
- the "Before setting Ready" checklist ("Before marking Reviewed" in a space made before 0.16.2);
- the linked or inline Tasks views, and, in a space made before 0.16.0, the Decisions and Questions views.

**The For the brain toggle** (lean minutes, decision 0079) is not minutes text to store: it holds the selection and the quotes, for the ingest. A summary that holds one is in the lean shape and is read by [selection.md](selection.md) (§2 step 1), which gives `extract-plan` the summary with the toggle kept whole: its `<details>` and `<summary>For the brain</summary>` tags, its lines and their indentation. The CLI finds the toggle by those tags; without them its Selection lines and quotes are controls in the wrong place (`SELECTION_UNREADABLE`). Such a summary is never a legacy summary, so the source body below never holds it, and its rule 3 never applies to it. If you find one while building a source body, stop and follow selection.md instead.

What remains has two parts:
- **Minutes:** the AI-written minutes in the body. **When the page body, outside the meeting-notes block, holds minutes in the format** (an id tag such as `[s1.i1]` or `[q1]`, escaped or not, or a For the brain toggle), those are the minutes, even when a meeting-notes block with its own summary is on the page: the user ran the minutes prompt in the page's Notion AI chat (spec/capture-and-review.md §3.4). Their transcript is the block's Transcript, or else the body text above them ([selection.md](selection.md) §2 step 1). Otherwise, as before: when the page holds a Notion AI meeting-notes block (`<meeting-notes>`), take only its `<summary>` (the block's own one, which ends at its matching `</summary>`, after any toggle inside it); the transcript and the empty `<notes>` stay out.
- **The user's notes:** the "My notes" toggle, or any other text the user wrote on the page.

**Source body, built the same way every time,** so the duplicate check (`content_hash`) recognises a re-run. It is for minutes stored whole (a legacy summary, with no ids, escaped or not, and no For the brain toggle: [selection.md](selection.md), "Which flow?"); a summary with ids or a For the brain toggle goes to `extract-plan` as selection.md §2 says, never through these rules:
1. `## Minutes`, a blank line, then the minutes;
2. if the user's notes are not empty: a blank line, `## My notes`, a blank line, then the notes;
3. drop wrapper tags (`<meeting-notes>`, `<summary>`, `<details>`) and the indentation they add;
4. remove Notion AI footnote links (` [^/p/…]`, with the space before them); they cite the transcript and can be half the text;
5. trim trailing spaces on every line; LF line endings;
6. write each date mention as the brain-sync skill's references/accepted-wording.md, "Dates in a page's text", says, also for a page read before.

**Thin summary:** if the AI summary is very short for the meeting (a few lines for a long meeting, or no decisions and no action items although the meeting clearly had some), offer to include the transcript, in the pre-check question. If the user agrees and your Notion tool can read it (the page markdown says how), add a third part after the user's notes: a blank line, `## Transcript`, a blank line, then the transcript, built the same way (rules 3–6). If the tool can't read it, say so and ingest the summary.

When the user's notes and the minutes disagree on a fact, ask in the pre-check (SKILL.md step 3). The answer is an owner ruling ([extraction.md](extraction.md), decision 0031). Without an answer, mark the claim `^[ambiguous]`.

**Read-only rule:** never change the meeting page's title, date or body (decision 0007). The ingest only sets relations and Brain Status / Ingested At, through `sync render`. The one exception, from 0.17.0, is minutes the brain writes on a New page with a transcript and no minutes, appended below the transcript and nothing else ([minutes.md](minutes.md) §3).

## Publish (SKILL.md step 11)

Do these in order, after the ingest commit: pages first, so every task's project, meeting or Inbox row exists when the task is created.

**One write, final content** (U-18). Every write carries the page's real content: never create a page with a placeholder ("…", "TBD", "content to follow") to fill it in later, and never write a body in pieces that leave the page half-written between turns. A body goes in the create call, or in one append right after it; a body longer than one append allows (100 blocks, 2000 characters a block) goes in consecutive appends of real content, in order, in the same turn. If a write fails partway, report it: the next render produces the page again.

**Write in parallel** (decision 0037). Within each step, send the writes that don't depend on each other as parallel tool calls in one turn, up to 10 at a time (Notion limits the request rate). Don't read a page back after writing it: the write's response holds its id. The one exception is a body whose item's `published` has `@git_body` ("Report bodies" below). Read a page only when the write needs its current content, such as a project's blocks before a section is replaced.

1. **Pages: notes, meeting and sources** (no proposal is ever published: decisions are made in the session):
   1. **Publish** behind a current pull (brain-sync references/publishing.md): run `brain sync render --changed --plan <plan.json>`.
   2. For each item:
      - **`action: create`:** create a page in `database_id` with `properties`.
      - **An Inbox `create` (a source's row):** first query the Inbox data source for a page whose **Brain ID** equals the item's `id` (one filtered query). If one exists, a previous run wrote it and stopped before recording it: write nothing, and record that page in step 4 with the item's `published`, so the source gets its `notion`. Only when none exists, create the page.
      - **`template` on a project `create`** (decision 0068): the page comes from the space's default Projects template: its tabs, then its Project brief and Decision log toggles, and no My notes (a template from before 0.19.0 has views, a Brief toggle and My notes). List the Projects data source's templates once (`GET /v1/data_sources/{id}/templates`). With a default template, create the page with `"template": { "type": "default" }` and `properties`, and no children. The template lands after the create returns: re-read the page's blocks a few times, over about 30 seconds, until the "Project brief" (or "Brief") and "Decision log" toggle headings are there, then write `sections` as below. Never append toggles to a page you just created from the template; if they don't appear, or a section write fails, record the page with `"@content": null` in its `published`, so the next render sends the sections. With **no default template**, create nothing for that project and record nothing for it: ask the user to create it with **New project** in Notion and put the note's id in its **Brain ID**, so the next sync links the two. Notes that relate to it stay in `pending_relations` and are written without that relation this run. The report names each new project: its Status is the user's to set.
      - **`action: update`:** update `page_id` with `properties`.
      - **Meeting and Inbox relations with `"mode": "add"`:** add the listed pages and keep the existing ones.
      - **`"mode": "if_empty"`:** write only if the property is empty in Notion.
      - **`body` (Documents):** replace the page body with it. Decisions and questions have no page since 0.16.0: they show in their project's or Area's Brief and Decision log (decision 0099). A `promoted` Document has a `body` only on `create`; on `update` it is `null`, and its page body is the user's (decision 0049).
      - **`body` and `sections` on an Inbox item** (a source): see "Inbox bodies" below; a report's `body`, on its Documents row: "Report bodies" below. A capture's or an Ask row's page body is the user's: render never gives one a body. Neither is a checked row's (decision 0098 §4): its Name, body, Kind, Changed from and What changed were written when `brain source check` made it ([checked.md](checked.md)), and render sends only its Brain ID, Brain Status and Summary.
      - **`sections` (projects):** replace only the children of the toggle heading with that exact name ("Project brief", "Decision log"). A page without a "Project brief" toggle but with a "Brief" one (its name before 0.19.0, which migration 0032 renames) takes the Project brief there; never rename a toggle yourself. Read the page's blocks first (decision 0033):
        - **the page has no toggle headings at all** (created without the template): append a "Project brief" and a "Decision log" toggle heading, in that order, at the end of the page, then fill them;
        - **the page has other toggle headings but not this one** (nor, for the Project brief, "Brief"): report `SECTION_NOT_FOUND` for that page and change nothing on it (a rename is likely, 0026).
      - **`sections` (areas, decisions 0041, 0121):** the "Area brain brief" toggle, else a "Brief" toggle (its name before 0.19.0), the same way, except that a page with neither gets an "Area brain brief" toggle heading appended at the **end** of the page, then filled, whatever other toggles it has. The page is the user's, so never insert above their content; they can drag it up once. The section holds the brain's read of the area, when it has one, then the facts: write it as render gives it.

      **Writing a section through the MCP: the block API only** (decision 0043). List the toggle's children, delete them, and append the new ones as blocks. Never write a section through the Markdown page update, even on a page that holds nothing else: it flattens the toggles and can delete the user's content.

      **`properties` with `"Refresh asked": { "type": "checkbox", "value": false }`** on a Report row (a Documents page) clears its box: send it as any other property. Document asked is never in `properties`: the skill unticks it through the MCP once it has acted (brain-catch-up, step 5), on an Inbox row and on a task kept as a document ([task-document.md](task-document.md)) alike. On a task nothing else is written.
   3. **Pending relations:** items that list `pending_relations` reference notes not yet published. Publish and record those first, then run `sync render --changed --plan <plan.json>` again, with the same plan. An item with empty `properties` is only waiting for them: write nothing for it and leave it out of the record; the next render sends the relation. A draft Document is never pending: it gets its page once the user accepts it in the session (decision 0071), and its relations fill in then.
   4. Run `brain sync record` with one record per page written: `{ "id", "notion": <page id>, "synced_at": <now>, "published": <the item's published> }`, plus `@notion_body` for a body read back ("Report bodies" below).
2. **Tasks,** now that the pages they link to exist (decision 0037). If `brain status` shows `tasks_database: true`:
   1. Run `brain sync tasks --meeting <mtg-id> --input <items.json>`, or `--source <src-id>` for the owner's tasks from any other source and from a selected input (its extract). The quick follow-ups of lean minutes that become Tasks go in the same `--source` call, each with its `follow_up` id ([selection.md](selection.md) §6, "Follow-ups"). A question or risk line carrying `Track: Waiting On —` gets its own `brain sync tasks --question <que-id>` call, recorded with `{ "id": "<que-id>", "task": "<page id>" }` ([track.md](track.md)). These are the meeting's only Tasks: never link or reuse a task already in Notion for the same thing (SKILL.md, "Only the ingest creates a meeting's Tasks").
   2. Create one Notion page per returned item **without** `pending_relations`, in its `database_id` with its `properties`. An item with `pending_relations` names a page not yet in Notion (a project, or the source's own Inbox row): **don't create it**: after step 1 that page is a project not in Notion yet, so leave the item out and list it in the report. An `owner` of type `person_name` is written as text, or resolved to a Notion user if the mapped property is a people property; one of type `relation` is the person's page in People. A `TASK_OWNER_NOT_SET` warning stops nothing: the task is created with People empty, and the report's Check names it as [cli-inputs.md](cli-inputs.md) §4 says. A `TASK_AREA_NOT_SET` warning (its projects are in different Areas) stops nothing: the task is created with no Area, and the report's Check names it by title.
   3. Run `brain sync record` with `{ "records": [ { "id": "<mtg-id or src-id>", "synced_at": "<now, ISO 8601 UTC>", "tasks": ["<new task page id>", …] } ] }`. `synced_at` is required on every record (spec/cli.md §5.14.6). For an extract, the record also carries `task_items`: each Task's item id, or a follow-up's `q` id, mapped to its page id; a follow-up's Task is recorded on the meeting too (selection.md §6).
3. **Commit:** `publish: <meeting title> <date>`. Then run `brain log publish <mtg-id> pages=<n>`, and commit it with the publish.

### What step 12 publishes (SKILL.md step 12)

- publish the new and changed notes (`brain sync render --changed --plan <plan.json>` → MCP → `brain sync record`): a concept or reference (a Document) gets its page once it is `reviewed` (accepted in its part), and no proposal is ever published;
- then *(Tasks)* the meeting's own action items as tasks (`brain sync tasks` → MCP → `brain sync record`), and each question its minutes track with `Track: Waiting On —` ([references/track.md](references/track.md));
- this sets the meeting's relations, Brain Status = Done and Ingested At, and never touches its title or body (decision 0007);
- **after a re-read**, or when an earlier publish already sent them, render has no Brain Status left to send (it goes out once): set the meeting's Brain Status back to **Done** through the MCP yourself (never Ingested, its name before 0.16.2), and nothing else on the page. Otherwise it stays Ready and the next run reads it again.

### Inbox bodies (decision 0043)

The brain writes the body of the Inbox rows it creates, once:
- **`body`** on a `create`: the row's page content, written as blocks after the row is created: the digest, a line saying what the input is, the summary and the key points.
- **No Full text** (decision 0049): render sends no `sections` on a source. A row that already shows a "Full text" toggle keeps it; leave it alone. The whole text of an input now lives in a Document ([extraction.md](extraction.md), "Documents").
- The body is never rebuilt or read back: an edit you make there stays in Notion.

### Report bodies (decisions 0043, 0045, 0071)

A report is a **Documents** page with Origin Report (its Report row; on the Inbox before 0.9.1). Its render item has `database: "documents"`.
- **`body`** on a `create`: the report's six sections, written as blocks after the page is created. A refreshed report comes back as an `update` with a `body`: replace the page content with it, then send its properties (Refresh asked cleared). Otherwise an `update` has no body.
- **Read the body back** after writing it (a create or a refresh), once, and record its hash as `@notion_body` in the report's record, as the brain-sync skill's "Accepted wording" step 6 says (`null` if the read-back failed). Without it, the next catch-up holds the report and asks for an Accept nobody needs (`sync record` warns `NOTION_BODY_MISSING`). The same applies to any item whose `published` has `@git_body`: a promoted Document's create, a workflow Document.
- A report published before 0.9.1 and moved to Documents by migration 0019 keeps its page id: its first `update` sends every property once (Notion drops some in a move), with no body unless a refresh is due.
- Its **Asked in** relation links the Ask rows it answers on the Inbox; Notion fills their Report relation. After writing the Report row, set each new Ask row's **Brain Status** to Done through the MCP; change nothing else on it.

## If Notion fails partway

`sync record` stores only what you actually wrote. Running `sync render --changed --plan <plan.json>` later, behind a current pull, produces what's still missing, plus any page that was written but never recorded; the next pull links those by Brain ID (brain-sync, Pull step 2), and the Inbox lookup above catches the rest before a second row is created. Report the failure and stop; don't retry in a loop. The brain-side ingest is already committed and stays valid.
