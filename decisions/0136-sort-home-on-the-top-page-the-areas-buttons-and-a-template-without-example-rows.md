# 0136 — Sort, Home on the top page, the Areas buttons and a template without Example rows

**Status:** Accepted
**Date:** 2026-12-07
**Release:** 0.20.0
**Amends:** [0120](0120-every-open-row-has-an-area-and-domain-homes-in-the-author-s-layout.md) §2 (Needs a place leaves Home for a Space of its own, Sort); [0119](0119-notion-changes-and-the-test-setup-in-0-19-0-the-planned-features-one-version-up.md) §6 and CC-433's label rule (three names on Home are questions); [0084](0084-the-notion-template-is-the-authors-emptied-space-with-example-rows.md) §3 and [0087](0087-the-template-shows-an-example-in-every-database.md) §1 and §2 (the published template carries no Example rows and no Brain Data callout; the example Factory added in 0.18.0 goes with them); [0099](0099-notion-without-decisions-and-questions.md) §4 (the Tasks Space has no Questions or Risks tabs); [0122](0122-the-0-19-0-template-is-made-from-the-author-s-space.md) §1 (the copy is not seeded with Example rows, and its version line reads 0033)
**Amended by:** CC-443 (2026-12-07, before 0.20.0's release): §5 records the tabs' order of Projects, Meetings and Archive as the author's copy has them, Meetings' tab Review, and the name of Projects' Done view, "What's finished?" (it read "Which projects are done?"); §9 makes the order an optional step of 0033.
**Keeps:** 0084 §1, §2 and §4 (the template is the author's space, copied, emptied and scrubbed, then scanned; nothing in the brain is ever made from an Example row); 0087 §3 and §4 (setup's search at step 4 and the guard, for duplicates of older templates); 0099's Kind on Tasks; 0120 §1 and §3 to §7 (only the Area places a row, the Alert, the `no_area` signal, the views 8a to 8f and their filters); [0085](0085-the-template-keeps-a-system-callout-and-a-skills-database.md) (System is a callout on the top page); [0078](0078-onboarding-and-early-access-in-0-14-0.md) §1 (the Template version line and `notion.template_version`); [0048](0048-modules-and-simpler-rows.md) (a module that is off loses its part); [0018](0018-notion-tasks-mapping.md); [0022](0022-architecture-changes-repo-first.md); [0104](0104-product-design-principles.md)

## Context

The author ran migration 0032 (0.19.0, released) on their own space and then shaped it further by hand. On 2026-12-07 they decided that their space is now the canon for the published template, and the template is being made from a copy of it (CC-443, 0122). Architecture changes are recorded in this repository first (0022). 0032 shipped in 0.19.0's package and a migration runs once per space, so the changes go in a new migration, 0033, released with 0.20.0.

What the author changed, and the problems it answers:
- **Putting rows in place had no place of its own.** 0120 §2 put "Needs a place" in Home's left column, under "Needs you". The author wants one place to go and fill in the Area, or whatever a row lacks, and not a block on the start page.
- **Home was a page under the top page,** one click from where the space opens.
- **A new row made on an Area page had no Area,** so it showed in Needs a place at once.
- **The template's Example rows** are being removed from the copy the template is made from.
- **Three Spaces carried tabs the author doesn't use:** Tasks' Questions and Risks, Projects' Factories, and Knowledge's Inbox, which Home's "Came in" covers.
- **Old Project pages still name a toggle that is gone.** Project pages made before 0.19.0 carry a gray paragraph from migration 0003 or 0015 that names "Brief". 0032 A9 renamed the toggle to Project brief and left these lines as they were.
- **Three faults of the Notion MCP server's block tools** were met while migrating, and no migration says how to avoid them.

## Decision

### 1. Sort, a new Space
- **Where:** a page named **Sort**, listed in the synced Spaces navigation right after Knowledge: Tasks, Meetings, Projects, Plan, Knowledge, Sort.
- **Layout:** the Space pattern. The narrow left column holds the Home button, then the synced navigation (§5). The right column holds one tabs block, with no heading above it.
- **Tabs, in this order:** Meetings, Inbox, Documents, Projects, Goals, Tasks. They hold the views 8b, 8c, 8d, 8e, 8f and 8a of notion/views-guide.md, unchanged: each is named "… with no place", Meetings and Inbox keep "within the past 90 days", the layout is List and the database title is off. The views keep their numbers.
- **Home no longer holds Needs a place.**
- **Reason:** the author wants one place to go and put things in place, not a block on the start page.

This amends 0120 §2's place only. Its filters, its order of what you most often place (0120 §7) and every other rule of 0120 hold; the tabs' order is the author's.

### 2. Home is the top page
The top page holds Home's layout, and there is no separate Home page.

- **Left column, top to bottom:**
  - a **Domains** callout holding the text "Put shortcuts to your Domains or Areas here: type @ and pick the page." The user adds the links; the brain never writes Home;
  - the synced Spaces navigation callout;
  - the **System** callout: First things first, How it works, Skills, Brain Data, Archive, then a line "**Everyday guide** · Daily actions, buttons and Notion AI prompts." (a link to the Everyday guide page, which docs/guide.md says to publish, linked from Home and How it works), then `Template version: NNNN` as inline code.
- **Right column, top to bottom:**
  - a callout holding the five Home buttons, Quick capture, Ask the brain, New meeting, New project and New task, in five columns, then a divider, then the Inbox view, named **"What's in my inbox?"**;
  - a tabs block: Areas, Projects (its view named **"What's active?"**), Tasks, Documents, Calendar;
  - a toggle heading 3 **"What did the brain take in?"**, holding a tabs block with Came in and Meetings.
- **Home has no "Needs you" heading and no "To review" view.** The Meetings Space keeps "Which minutes need review?", with the same filter.
- **Names:** the author keeps those three question names. This amends CC-433's and 0119 §6's rule that every label on Home is one or two words, never a question, for these three only. The Domain home and the Area and Project pages keep the rule.
- **Start here:** the callout sits at the top of the top page's **right column**, above the buttons' callout, with Notion's info icon. Its text is docs/notion-space-design.md §10's, unchanged but for its colour: "**Start here:**" in bold, then the four sentences of its first line in gray ("This is the Notion half of Ultimate Brain." to "Then open First things first: create your own Notion Brain Assistant and select it in its buttons.", a 👉 before "Get started"); then a paragraph of its own, "Notion Brain Assistant and its buttons need Notion's Business or Enterprise plan with Notion credits." The links stay: "Get started" to the README's Get started section, "First things first" to the copy's First things first page, "Notion credits" to Notion's help page on them. Before 0.20.0 it was the top page's first block.
- **The Template version line** is still found on the top page: spec/setup.md §9 reads the top page's text with the blocks inside its callouts and its columns, and the end-to-end run's reader already does (eval/e2e/lib/space.mjs).

### 3. The Areas page template: five buttons at the top
- **Layout:** a callout above the tabs block, holding five columns of equal width, one button in each. Then the tabs block (Projects, Goals, Tasks, Meetings, Documents, Factories), then the Area brain brief toggle heading, last.
- **Each button** creates a row with **Area = This page** and has *Open page after creation* on. The author tested on 2026-12-07 that every row created from an area made from the template got that Area.

  | Button | Database | Also sets |
  |---|---|---|
  | New project | Projects | Status Planned |
  | New task | Tasks | Kind Task; Status keeps the database's default (To Do) |
  | New meeting | Meetings | Date today; Brain Status stays New |
  | New goal | Goals | Status Active |
  | Quick capture | Inbox | Kind Capture, Brain Status Ready (decision 0048) |

- **The defaults, so the brain handles each row as it does any other:**
  - a task's Status is the default the brain also uses for the tasks it creates (`notion.tasks.new_task_status`);
  - a meeting starts at New, so nothing is read before you set it Ready;
  - a capture is Ready, as Home's Quick capture makes it, so the next catch-up takes it in;
  - a project gets a Status, so its Alert line can clear once the rest is filled in.
- **A module that is off loses its button:** New task with Tasks, New goal with Planning.
- **Existing Area pages** get the buttons only by hand, or when 0032's B7 applies the template to that page. 0033 says so.

### 4. The published template has no Example rows
- This reverses 0084 §3 and 0087 §1, and the example Factory added in 0.18.0. The copy that CC-443 makes is emptied and not seeded.
- The Brain Data callout "These are examples…" (0087 §2) goes. notion/template-examples.md is retired: it is marked historical and kept, not deleted, for a copy of an older template.
- spec/setup.md §6.5 keeps its step: at step 4 it searches a duplicate's Brain Data for `Example · ` rows, finds none in a duplicate of this template, and goes on. A duplicate of an older template still holds them, and the step still removes them.
- The guard against `Example · ` rows stays, in the skills and in the CLI's snapshot.
- **Reason:** a user would have to delete them. The author would rather show an example another way than make each user delete rows.

### 5. The Spaces, as in the author's space
- **Tasks** has no Questions or Risks tabs. This amends 0099 §4's tabs. A task of Kind Question or Risk stays, with its Kind, and shows in the other views (Today, Upcoming, No date, Waiting On).
- **Projects** has a **Done** tab and no Factories tab. The Factories are on each Area page's and each Domain home's Factories tab, and in Brain Data. The Done tab's view, "What's finished?", lists the projects whose Status is Done, as the author's does. Archive's Projects view keeps the same name and its wider filter (Done, Cancelled or Archived), so the two are told apart by their page.
- **The tabs' order, as in the author's copy** (CC-443, the author's choice of 2026-12-07 to keep it): **Projects** Active, Deadlines, By area, Gone quiet, Done; **Meetings** Calendar, Review, Upcoming, Ready, Ingested, where Review is the tab labelled To review before, its view still "Which minutes need review?"; **Archive** Projects, Documents, Goals, Areas, People, Orgs. Every view keeps its name and filter but Projects' Done view, above. These tabs keep the author's order, not the lifecycle order of notion/views-guide.md.
- **Knowledge** has no Inbox tab. Home's "Came in" covers it, and each project's Inbox tab lists what came in for it.
- **A Home button on every Space** (the author's answer of 2026-12-07; the scan of the author's copy found it on each of these pages): every Space page (Tasks, Meetings, Projects, Plan, Knowledge, Sort) and Archive starts its narrow left column with a button **Home**, with Notion's home icon, whose one action is *Open page* → the top page (Home), above the synced Spaces navigation callout. Notion's API can't make a button: it is made by hand, or by Notion AI with Prompt 8.

### 6. The old gray line on existing Project pages
- **The problem:** Project pages made before 0.19.0 carry a gray paragraph at the top level of the page, from migration 0003 ("Brief and Decision log [above] are written by the brain. Add your own notes in My notes.") or from 0015 ("The brain writes only inside its toggles: Brief and Decision log, and Workflow or Repo tasks when you connect work or link a repo. Add your own notes in My notes."). 0032 A9 renamed the toggle and left these lines naming one that no longer exists.
- **The step,** in 0033, by the agent with the user's yes: it finds such a paragraph by its first words and shows the count. On the yes, it rewrites only that paragraph's text to the current line (docs/notion-space-design.md §4), keeping the block's id and colour, then reads each one back.
- **It never touches other text.** A page with two such paragraphs, or a line edited beyond its first words, is named and skipped. By hand: retype the line.

### 7. Notes for the agent, for every migration
notion/migrations/README.md gains a short section that 0033 links to:
- With the Notion MCP server (@notionhq/notion-mcp-server), API-update-a-block can't rename a heading. It nests the body under a "type" field, and Notion answers 400 ("body.heading_2 should be defined"). Rename a block with a direct `PATCH /v1/blocks/{id}`.
- The same tool's "archived" defaults to true, so a call that leaves out `archived: false` moves the block to the trash.
- When several databases share a name (a test space, a template copy), pick the one under the top page that holds Brain Data, as notion/brain-assistant.md's Setup step 2 does for Tools and access. This holds for 0032 A12's Skills pages too; 0033 says so, and 0032 is not edited.

A `dogfood` issue asks that the skills that update blocks carry these warnings, in their fork.

### 8. What doesn't change
- **The CLI and the brain change in nothing.** No database, property, select option, relation or formula is added or changed. The brain never reads or writes Home, Sort, a Space's tabs, a template's buttons or the Brain Data callout. The checks are in CC-493's PR: `src/`, `spec/` and `.agents/skills/` were searched for each name this decision changes.
- The `no_area` signal, the weekly row's "Needs a place" line and the Alert are unchanged: the weekly row's line is its own, and names no page.
- The skills' text that describes the old layout (brain-howto's guides, the line setup says for Home's Domains callout, a report's "Tasks → Questions") is the fork's, changed in its next release by a row of 0.20.0, never here.

### 9. Existing spaces
Migration 0033 brings an existing space to this design:
- **Required, by hand:** Sort, with the Needs a place tabs moved from Home; Home's names, without Needs you; the Spaces' tabs; the Areas template's buttons; the Home button on each Space and Archive.
- **Optional, by hand:** the tabs' order of Projects, Meetings and Archive, and Meetings' Review label (§5). Nothing reads them.
- **The agent, with the user's yes:** the old gray line on Project pages, and the Brain Data callout once no Example row is left.
- **Optional:** moving Home onto the top page. Nothing depends on it: the brain never reads Home, and a separate Home page works the same. The template has it, so a new user starts with it. Asking every user to move a whole page by hand for no gain in what the brain does is effort that principle 4 (0104) says to avoid.

## Consequences

- 0.20.0 gains CC-493: this decision, migration 0033, the design, the views guide, the build prompts, notion/TEMPLATE.md at version 0033, template-examples.md marked historical, spec/setup.md §6.5, §8.2 and §9, and the doc-shape tests.
- CC-443's Output and Acceptance change: the copy is emptied and scrubbed by the author with the agent's help, not seeded with Example rows; the coordinator scans it; it is published after the author's yes, with `Template version: 0033`.
- A row in 0.20.0 changes the fork's text that describes the old layout, in CC-381's one fork release.
- One `dogfood` issue: the skills that update blocks carry §7's warnings.

## Evidence

- The author's decisions of 2026-12-07, relayed by the coordinator with their reasons: Sort as one place to go and put things in place; Home on the top page; the Areas buttons, tested that day on an area made from the template (every row they created got that Area); no Example rows; the Spaces' tabs as the author uses them; the gray line; the MCP faults met while migrating. Nothing from the author's space is written here: no name, page, row or id.
- **§4's reason, the author's answer of 2026-12-07:** each user would have to delete the Example rows; the author would rather show an example another way than make each user delete rows.
- **Start here's place and text, and the Done tab's filter,** the author's answers of 2026-12-07, relayed by the coordinator: the callout at the top of the right column, above the buttons' callout, Notion's info icon, its first line gray after the bold "Start here:" (§2); the Done tab's filter Status is Done (§5).
- **The tabs' order and the Done view's name** (the amendment of §5), the author's choice of 2026-12-07, relayed by the coordinator: the template copy, made from the author's space, keeps the author's tabs in Projects, Meetings and Archive, and its Done view is named "What's finished?".
- Read on 2026-12-07: docs/notion-space-design.md §3.15, §4, §4.1, §5, §10; notion/views-guide.md; notion/prompts/; notion/migrations/0003, 0015 and 0032; spec/setup.md §6.5, §8.2, §9; spec/assistant.md §3.3; spec/weekly-review.md §3.3; eval/e2e/lib/space.mjs; src/lib/sync-snapshot.ts and src/lib/weekly-record.ts.
