# 0032 · 0.19.0: the Alert line, Archive asks first, Cancelled projects, People on Tasks, Countdown in time bands, Needs a place and the brief toggles

**Design change:** decision [0119](../../decisions/0119-notion-changes-and-the-test-setup-in-0-19-0-the-planned-features-one-version-up.md) §1 to §5, CC-430 (release 0.19.0; docs/notion-space-design.md §3.1 to §3.7, §3.11, §3.12, §3.14, §3.15, [../views-guide.md](../views-guide.md) §2, §4, §5, §8 and §9). Decision [0120](../../decisions/0120-every-open-row-has-an-area-and-domain-homes-in-the-author-s-layout.md) §2, §3 and §7, CC-436 (docs/notion-space-design.md §3 and §5 Home, views-guide §1 views 8a to 8f). Decision [0121](../../decisions/0121-the-area-brief-gets-the-brain-s-read-weekly-in-0-19-0.md) §5 and §7, CC-439 (the toggles' names; docs/notion-space-design.md §2 and §4, spec/cli.md §5.14.4, [../brain-assistant.md](../brain-assistant.md)). Part A is CC-432's; Part B, the author's views and layouts (0119 §6, 0120 §5, [0122](../../decisions/0122-the-0-19-0-template-is-made-from-the-author-s-space.md)), is CC-433's. It is 0.19.0's one Notion migration. **Applies to:** every space built or migrated before 0.19.0, the template's copy included. Needs migration 0031. A step already done changes nothing, so running this again is safe.

**What changes:**
- **An Alert line** (0119 §1, 0120 §3): a formula on Projects, Tasks, Documents, People, Meetings, Inbox and Goals that says in one line what a row still needs, `⚠️ Missing: Priority, Area`, and is empty once nothing is missing and on a closed row (a project Done or Cancelled, a task Done or Won't Do, a goal Achieved or Dropped, an archived document; the author's answer of 2026-11-30). It is first in each row's heading. It is yours and Notion's: the brain never reads or writes it.
- **Archive asks first** (0119 §2): Domains, Areas, Goals, Projects and Orgs get a button **Archive this** that asks for a confirmation, then ticks Archived. Archived stays a checkbox: untick it to bring a row back.
- **Projects can be Cancelled** (0119 §3): Status gains **Cancelled**, closed without finishing, beside Done. The views that leave Done out leave it out too. The brain never sets it.
- **People on Tasks** (0119 §4): the default Tasks database gains **People**, a relation to People (People · Tasks on the other side): who you wait on. The brain sets it only on a Waiting On task it creates, from the one person it matched, and never changes it.
- **Countdown in time bands** (0119 §5): Projects' Countdown and a new Countdown on Tasks show `🔴 Overdue`, `🟠 Due today`, `🟡 3 days left`, `🟢 6 days left`, then `12 days left`.
- **Needs a place on Home** (0120 §2): a tabs block in Home's left column listing the open rows with no Area, one tab per database.
- **The brief toggles' names** (0121 §7, CC-439): on every Area page "Brief" becomes **Area brain brief**, on every Project page **Project brief**, their contents kept; the Areas and Projects page templates, the Projects template's gray line, and Notion Brain Assistant's texts that named "Brief" follow.

| Part | For | Skip it when |
|---|---|---|
| A · The Notion changes of 0119 and 0120, and the brief toggles | every space | a step's database is not in your space: that step alone (each step says) |
| B · Your views and layouts (CC-433) | every space | never; written before the release |
| The last steps | every space with a Template version line | it has none |

Run it after `brain upgrade` has put 0.19.0 in place, in an attended session (never from a schedule), in this order: A1 to A12, then Part B, then the last steps. **The template's copy** (no brain) does every step, and A13 for its Example rows. **The test space** (decision 0118 §4) gets it from the releasing agent, through the guard, before the end-to-end run (docs/releasing.md).

Who does each step:
- **agent:** the `brain-notion-change` skill, through your Notion connection, with your yes. Notion's API can answer 200 and still ignore a write, so the agent reads every write back.
- **by hand:** you, in Notion. Notion's API documents no way to make a button or its actions, edit a page template, put a view in a tab, or change a view's filter or a page layout (API reference, version 2026-03-11, read on 2026-11-30; CC-430's checks).

**Nothing is deleted.** No row, property, option, view, page or block of yours goes, and no value you set changes. A step that finds something it would have to delete or replace (a second "Brief" toggle on a page, a property of yours already named People, Alert or Archive with another type) stops, says which, and asks you. Formulas compute new values (Countdown, Alert): that is Notion deriving them, not a change to your rows.

## Part A · The Notion changes of 0119 and 0120, and the brief toggles (CC-432)

### A1 · Projects · Status gains Cancelled (agent)

Read the Projects data source first.
1. **Already done?** Status has an option **Cancelled**. Then add nothing.
2. **Missing:** update Status with every existing option, each with its id, name and colour, in its current order, and **Cancelled** (a name, no id) right after Done, or last when there is no Done (as [migration 0021](0021-orgs-relationship-employer.md) adds Employer). An update that leaves out an existing option deletes it and clears that value on every project that held it, so never send Cancelled alone.
3. **Status is missing, or isn't a select:** change nothing, report it, and ask.

**Read back:** Status holds Planned, Active, On Hold, Done and Cancelled, every option that was there before keeps its id, and the count of projects per option is what it was before this step. With a brain, `brain-connect-notion` reads the options again (the snapshot's `project_statuses`, spec/assistant.md §3.1): the assistant offers Cancelled for a stalled project only once the option is there.

### A2 · People on Tasks (agent; the default Tasks database)

**The default Tasks database**, when your space has it. **Your own tasks database** (0018) is not this step's: `brain-connect-notion` offers it a People relation once, with your yes (spec/setup.md §6.2.4); a no leaves it as it is.

Read the Tasks and People data sources.
1. **Already done?** Tasks has **People**, a relation to People, two-way, whose other side on People is **Tasks**, with the descriptions below. Then change nothing.
2. **Missing:** add it with a data source update on Tasks, then set the description on People's side:
   ```json
   { "People": { "relation": { "data_source_id": "<People's data source id>", "type": "dual_property", "dual_property": { "synced_property_name": "Tasks" } },
                 "description": "Owner: you. Who you wait on. The brain sets it only on a Waiting On task it creates, from the one person it matched, and never changes it." } }
   ```
   On People, send **Tasks** with its whole relation as you read it back (`data_source_id`, `type: "dual_property"` and `dual_property` with the synced name and id), so the pair is kept, and the description `"Owner: you. Filled from the Tasks side: the tasks where you wait on this person."` (a description alone is refused).
3. **A property already named People on Tasks, or Tasks on People, of another kind:** change nothing, report it and ask. Never rename or replace a property of yours.
4. **With a brain**, record it, when `notion.tasks.properties.owner` is empty: `brain config set notion.tasks.properties.owner '"People"'` and `brain config set notion.tasks.owner_type '"relation"'` (spec/schema.md §12). A brain whose `owner` is already set keeps it. Running `brain-connect-notion` does the same check (spec/setup.md §6.2.4).

**Read back** both data sources: Tasks · People is a `relation` to People's data source with `dual_property` and synced name **Tasks**; People · Tasks points back with synced name **People**; each has its description. No task's People is set by this step (a query on Tasks filtered on People is not empty returns no row).

### A3 · Countdown in time bands on Projects and Tasks (agent, or by hand)

[Prompt 4](../prompts/04-formula-rollup.md) holds both expressions, under "Projects Countdown" and "Tasks Countdown". The bands (docs/notion-space-design.md §3.4, §3.12): `🔴 Overdue`, `🟠 Due today`, `🟡 N days left` (1 to 3 days), `🟢 N days left` (4 to 7), `N days left` (8 or more), with `1 day left` for one.

**Projects · Countdown** (it exists; its expression changes):
```text
if(empty(prop("Dates")) or prop("Status") == "Done" or prop("Status") == "Cancelled", "",
  lets(d, dateBetween(dateEnd(prop("Dates")), today(), "days"),
    n, format(d) + if(d == 1, " day left", " days left"),
    ifs(d < 0, "🔴 Overdue", d == 0, "🟠 Due today", d <= 3, "🟡 " + n, d <= 7, "🟢 " + n, n)))
```

**Tasks · Countdown** (new, on the default Tasks database when your space has it):
```text
if(empty(prop("Due")) or prop("Status") == "Done" or prop("Status") == "Won't Do", "",
  lets(d, dateBetween(prop("Due"), today(), "days"),
    n, format(d) + if(d == 1, " day left", " days left"),
    ifs(d < 0, "🔴 Overdue", d == 0, "🟠 Due today", d <= 3, "🟡 " + n, d <= 7, "🟢 " + n, n)))
```

1. **Already done?** A project whose Dates end today shows `🟠 Due today` in Countdown, and (Tasks) Tasks has a Countdown that shows the same for a task due today. Then change nothing.
2. **Otherwise,** the agent sends each expression with a data source update, `{ "Countdown": { "formula": { "expression": "…" }, "description": "Owner: you." } }`. If the API refuses it, paste the expression by hand: click the **Countdown** header → **Edit property** → **Formula**. On Tasks, a property of yours already named Countdown of another kind: change nothing, report it and ask.
3. **Your own tasks database** (0018): the agent offers it, once: "Add a Countdown to your tasks database, with your Due and status names?" A no leaves it as it is.

**Read back by its values** (the API returns an expression with its own property references, so the text is not compared): query Projects and read Countdown on a project with no Dates (empty), a Done or Cancelled one (empty), one whose Dates end before today (`🔴 Overdue`), and one ending in 10 days or more (`N days left`, no dot). Then the same on Tasks with Due and Done or Won't Do. Notion's Today reads the word Overdue, which the new value still holds.

### A4 · The Alert line on seven databases (agent, or by hand)

One formula property named **Alert** on each database below that your space has, described `"Owner: you."`, with the expression of [Prompt 4](../prompts/04-formula-rollup.md) for it. Their fields are docs/notion-space-design.md §3's:

| Database | Shows | Expression |
|---|---|---|
| Projects | `⚠️ Missing: ` and Status, Priority, Area, Dates, the missing ones in this order; nothing when Status is Done or Cancelled | `if(prop("Status") == "Done" or prop("Status") == "Cancelled", "", lets(m, [if(empty(prop("Status")), "Status", ""), if(empty(prop("Priority")), "Priority", ""), if(empty(prop("Area")), "Area", ""), if(empty(prop("Dates")), "Dates", "")].filter(current != ""), if(m.length() == 0, "", "⚠️ Missing: " + m.join(", "))))` |
| Tasks (the default database) | `⚠️ Missing: ` and Area, Due, in this order; nothing when Status is Done or Won't Do | `if(prop("Status") == "Done" or prop("Status") == "Won't Do", "", lets(m, [if(empty(prop("Area")), "Area", ""), if(empty(prop("Due")), "Due", "")].filter(current != ""), if(m.length() == 0, "", "⚠️ Missing: " + m.join(", "))))` |
| Documents | `⚠️ Missing: Area` when Area is empty, Origin is not Report and Lifecycle is not Archived | `if(empty(prop("Area")) and prop("Origin") != "Report" and prop("Lifecycle") != "Archived", "⚠️ Missing: Area", "")` |
| People | `⚠️ Missing: Org or Email` when both are empty | `if(empty(prop("Org")) and empty(prop("Email")), "⚠️ Missing: Org or Email", "")` |
| Meetings | `⚠️ Missing: Area` when Area is empty and Brain Status is Done | `if(empty(prop("Area")) and prop("Brain Status") == "Done", "⚠️ Missing: Area", "")` |
| Inbox | `⚠️ Missing: Area` when Area is empty, Brain Status is Done, and Kind is not Ask, Catch-up, Weekly or Changed | `if(empty(prop("Area")) and prop("Brain Status") == "Done" and prop("Kind") != "Ask" and prop("Kind") != "Catch-up" and prop("Kind") != "Weekly" and prop("Kind") != "Changed", "⚠️ Missing: Area", "")` |
| Goals | `⚠️ Missing: Area` when Area is empty and Status is not Achieved or Dropped | `if(empty(prop("Area")) and prop("Status") != "Achieved" and prop("Status") != "Dropped", "⚠️ Missing: Area", "")` |

People without an Orgs database: `if(empty(prop("Email")), "⚠️ Missing: Email", "")`, since Org isn't there.

1. **Already done?** The database has **Alert**, a formula, and a row that misses a field shows the line the table says. Then change nothing.
2. **Otherwise,** the agent adds it with a data source update, `{ "Alert": { "formula": { "expression": "…" }, "description": "Owner: you." } }`. If the API refuses it, add it by hand: **+** in the database's header → **Formula**, named `Alert`, and paste the expression.
3. **A property of yours already named Alert, of another kind:** change nothing, report it and ask.
4. **Your own tasks database** (0018): the agent offers it, once: "Add an Alert to your tasks database, saying when a task has no Area or no Due?" with your own names, and empty on its done and dropped statuses (spec/assistant.md §3.4: Done, or the first status of the Complete group, and `notion.tasks.wont_do_status`). A no leaves it as it is (0120 §6).

**Read back by its values:** on each database, query one row that misses a field and one that misses none (where your space has one), and compare Alert with the table: the line, word for word, or empty. Then a closed row that misses a field, where your space has one: a project Done or Cancelled with no Priority, a task Done or Won't Do with no Due, an archived document with no Area, a goal Achieved or Dropped with no Area: its Alert is empty. The emoji is in the value, never in the property's name.

### A5 · Archive asks first: the Archive this button (by hand)

The API can't make a button. On **Domains, Areas, Goals, Projects and Orgs** (those your space has; not Factories, whose Archived is the brain's, nor People and Documents, which Lifecycle Archived closes), open the database as a full page → `•••` → **Properties** → **New property** → **Button**:
- **Name:** `Archive`. **Label:** `Archive this`.
- **First step:** **Show confirmation dialog**, with the text `Archive this? It leaves your views. Untick Archived to bring it back.` and the options **Archive** and **Cancel**.
- **Second step:** **Edit property** on **This page**: Archived → checked. Nothing else.

1. **Already done?** The database has a button named Archive, labelled Archive this, whose first step is the confirmation above. Then change nothing.
2. **A property of yours already named Archive:** keep it, name the button `Archive this` instead (the label is what you see), and tell the agent, so it reads back the right one.
3. **What you should see** (on a made-up row, `Archive check: delete me`, in Projects): **Archive this** asks first; **Cancel** leaves Archived unticked; **Archive** ticks it, and the row leaves "What's active?"; untick Archived and it is back. Move the test row to the trash before any catch-up.

The agent reads back, with your yes, that the test row's Archived was ticked and unticked as you did. It can't read a button.

### A6 · The views that leave Cancelled out (by hand)

The API can't change a view's filter. In each view below that your space has, the filter **Status is not Done** gains **Status is not Cancelled**, and a filter that lists Done for finished projects gains **or Status is Cancelled** ([../views-guide.md](../views-guide.md)):

| Where | View | The filter becomes |
|---|---|---|
| Projects Space, tab Active | What's active? | Archived is unchecked · Status is not Done · Status is not Cancelled |
| Projects Space, tab By area | What's in each area? | Archived is unchecked · Status is not Done · Status is not Cancelled |
| Plan, tab Projects by goal *(Planning)* | Which projects serve each goal? | Archived is unchecked · Status is not Done · Status is not Cancelled |
| Archive, tab Projects | What's finished? | Status is Done **or** Status is Cancelled **or** Archived is checked (one filter group joined with Or) |
| Tasks Space, tab Waiting On *(Tasks)* | What am I waiting on? | unchanged; it **shows** People after Name (Name, People, Project, Due) |

Views that list only Active or Planned projects (Home's "What's active?", "What's due soon?", the area home's "What's active here?") leave Cancelled out already. The Domain home's Archive tab, which lists Cancelled projects, is Part B's.

1. **Already done?** Each filter above already reads as the table says. Then change nothing.
2. **What you should see:** set a made-up project, `Cancel check: delete me`, to **Cancelled**: it leaves "What's active?", "What's in each area?" and "Which projects serve each goal?", shows in "What's finished?", and its Countdown is empty. Move it to the trash before any catch-up.

### A7 · Needs a place on Home (by hand)

Tabs are made by hand. [../views-guide.md](../views-guide.md) §1 holds the six views, 8a to 8f, with their filters; docs/notion-space-design.md §5 says where the block goes. In **both** Home variants (Domains on or off):
1. **Already done?** Home's left column, under "Needs you", holds a heading 3 **Needs a place** and a tabs block with the tabs Tasks, Meetings, Inbox, Documents, Projects and Goals. Then change nothing.
2. **Otherwise,** under the "Which minutes need review?" view, add a heading 3 `Needs a place`, then a tabs block (`/tabs`) with one tab per view of §1, in this order, each tab labelled with its database's name and holding its linked view, *Show database title* off: **Tasks** (8a, Tasks module), **Meetings** (8b), **Inbox** (8c), **Documents** (8d, Documents module), **Projects** (8e), **Goals** (8f, Planning module). A tab of a module you left off is left out. The Meetings and Inbox filters use Notion's relative date filter, *within the past 90 days*.
3. **Your own tasks database** (0018): the Tasks tab filters on your Area, Done and Won't Do names; with no Area relation, leave the tab out.
4. **What you should see:** each tab lists only open rows with no Area, or is empty. A capture you just made never shows; a meeting the brain took in that has no Area does. The template's copy shows every tab empty, since each Example row has an Area (A13 gives the Example Inbox row its Area).

### A8 · Page layouts (by hand)

The API can't edit a layout. Open a row → **Customize layout**, database by database ([../views-guide.md](../views-guide.md) §9, docs/notion-space-design.md §3.15):
- **Alert, first in the heading,** on Projects, Tasks, Documents, People, Meetings, Inbox and Goals: it shows nothing once the row is complete, or closed.
- **Archive (the Archive this button), last in the heading,** on Goals, Projects and Orgs; after At a glance on Areas; first, before Archived, on Domains.
- **Tasks:** People in the property group after Factory; Countdown in it after Document asked. **People:** Tasks in the property group after Sources.
1. **Already done?** A Project's heading starts with Alert and ends with Archive this. Then go through the others, and change only what differs.
2. **What you should see:** a project with no Priority shows `⚠️ Missing: Priority` first in its heading; a complete one shows no Alert at all.

### A9 · The brief toggles on your pages (agent, with your yes; or by hand)

The brain writes inside a toggle heading by its name (spec/cli.md §5.14.4). From 0.19.0 those names are **Area brain brief** on an Area page and **Project brief** on a Project page (0121 §7). Until a page is renamed, the publish still finds its "Brief", so the brain never stops working; it never renames one itself.

For each page of **Areas** and of **Projects** (archived ones too), the agent lists the page's top-level blocks and looks for a toggle heading (`heading_1`, `heading_2` or `heading_3` with `is_toggleable` true) whose text is exactly the old name:
1. **Already done?** The page has a toggle heading **Area brain brief** (an Area) or **Project brief** (a Project), and none named "Brief". Then change nothing.
2. **One toggle heading "Brief":** the agent shows the count of pages it will rename, and on your yes updates each block's text to the new name, keeping its id, its level, `is_toggleable` true and its colour (a block update of its `rich_text` only). The block's children, the brain's text, stay as they are: the block is renamed, never replaced or deleted.
3. **No "Brief" toggle** (a page made before the brain published to it, or one whose toggle you removed): nothing to rename. The next publish appends the new toggle at the end of the page; drag it to the top once.
4. **Anything else** (two "Brief" toggles, a "Brief" that is not a toggle heading, or a page holding both "Brief" and the new name): change nothing on that page, name it, and ask. Never delete one.
5. **By hand,** without the agent: click into the toggle heading's text and type the new name.

**Read back** each renamed page: the block with the same id now reads the new name, is still a toggleable heading of the same level, and has the same number of children as before, with the same first child's id. Then count again: no Area or Project page holds a toggle heading named "Brief".

### A10 · The Areas and Projects page templates (by hand)

The API can't edit a page template. Open each database → the arrow next to **New** → its default template → **Edit**:
1. **Already done?** The Areas template's first toggle heading reads **Area brain brief**, and the Projects template's first reads **Project brief**, under the gray line below. Then change nothing.
2. **Areas:** rename the toggle heading "Brief" to `Area brain brief`, and keep its one empty paragraph. A template with no such toggle gets one, first, as docs/notion-space-design.md §4 has it: a toggle heading 2 `Area brain brief` holding one empty paragraph.
3. **Projects:** rename the toggle heading "Brief" to `Project brief`. "Decision log" keeps its name. Replace the gray line above them, "The brain writes only inside its toggles: Brief and Decision log, and Workflow or Repo tasks when you connect work or link a repo. Add your own notes in My notes.", with `The brain writes only inside its toggles: Project brief and Decision log, and Workflow or Repo tasks when you connect work or link a repo.` (docs/notion-space-design.md §4). Nothing else in the template changes.
4. **What you should see:** create a project `Template check: delete me` from the template: it shows the new gray line, then **Project brief** and **Decision log** as toggle headings. Move it to the trash before any catch-up. The brain creates a project's page from this template and waits for these two toggles (spec/cli.md §5.14.4), so the template stays the Projects default.

### A11 · Notion Brain Assistant's Instructions (by hand)

The API can't read or change a Custom Agent's Instructions. Open **Agents → Notion Brain Assistant → Instructions**; [../brain-assistant.md](../brain-assistant.md) has the new text, under "Instructions". **Without a Custom Agent:** make the same replacements in your personal Instructions.
1. **Already done?** The Rules hold a line starting `- Never touch a project's "Project brief"`. Then change nothing.
2. **Otherwise,** replace two passages, and nothing else:
   - In the line that starts `- Asked to change anything else`, `or a page's Brief or Decision log` becomes `or a project's Project brief or Decision log, or an area's Area brain brief`.
   - The line that starts `- Never touch a project's or area's "Brief"` becomes the line of brain-assistant.md that starts `- Never touch a project's "Project brief"`, copied as it is.
3. The mentions of Brain Data and How it works don't change.

### A12 · The Prep, Write up and Refresh report skills (by hand, or the agent)

Open **Skills** (on System; "Brain Assistant Skills" in a space built before 0.14.0) and the pages **Prep**, **Write up** and **Refresh report**. [../brain-assistant.md](../brain-assistant.md) has each skill's new text block (the code block under its heading). For each page, replace the text where the page keeps it, word for word, and nothing else on the page:
- **The text is in the Description property and the page body is empty** (the template's layout, and every space duplicated from it): replace **Description's whole text**, and leave the body empty. The agent may do this through the API with your yes, then reads Description back: it equals the text block.
- **The text is in the page body** (a Skills database built from Prompt 9 before 0.18.0): replace the whole **body**, and leave Description as it is (its short line didn't change). By hand.

Re-link *[@Brain Data]* with a real @mention of Brain Data under your top page wherever you paste a text block. Keep **Use automatically** on. Only the names of the toggles change: Prep reads the project's "Project brief" and "Decision log" toggles; Write up and Refresh report read a Project's "Project brief" and "Decision log" and an Area's "Area brain brief". No Notion Brain Assistant: skip this step; Claude Code and Codex read the new text from the installed copy.
1. **Already done?** Each page's text (in Description, or in the body) holds `"Project brief"`, and none holds `its "Brief" and "Decision log" toggles` or `their "Brief" and "Decision log" toggles`. Then change nothing.
2. **Check it took:** open Description and the body again. Neither holds the old phrase; if Description still does, the agent still runs the old skill.

### A13 · The template's copy: its Example rows (agent, with your yes; or by hand)

Only on the template's copy (no brain): [../template-examples.md](../template-examples.md), "Updating a copy to 0.19.0". The two Example tasks that wait on Sam get **People** `Example · Sam Rivera`, and the Example Inbox row gets **Area** `Example · Clients`, so no Example row shows in Needs a place (0120); nothing else on any Example row changes. A space with a brain has no Example rows and skips this step.

## Part B · Your views and layouts (CC-433)

<!-- CC-433 writes this part from U-52 (decision 0119 §6): the author's views and page layouts, read back with the author's yes; the Domain home in the author's layout (0120 §5; docs/notion-space-design.md §4.1, views-guide §9a: the Domains page template, then each Domain page through the API's template apply, read back, then 0.18.0's sections deleted by hand); the Area page (0121 §7); Home's Documents views Recents and Favorites and the Documents Favorite checkbox (0122). Each step by API or by hand, with its "Already done?" and its read-back, as in Part A. -->

Not written yet: CC-433 adds it before 0.19.0 is released, once the author's views are recorded (decision 0119 §6, 0122 §3). It changes views, layouts, labels and their order, and the Domain home (0120 §5). Until it is here, stop after Part A and leave the last steps for later.

## The last steps

### L1 · Template version (by hand, or the agent)

**Already done?** The System callout on your top page reads `Template version: 0032`, or your space has no such line. Otherwise, after Part B, if it reads a lower number, change it to `Template version: 0032`. With a brain, the connect step records it (`notion.template_version`, spec/setup.md §9).

## What this migration doesn't do

- **It deletes nothing**: no row, property, option, view, page or block. A toggle is renamed in place, with its contents. Anything that would need a delete stops the step and is asked.
- **It changes no value you set,** but on the template copy's Example rows: People on two Example tasks and the Example Inbox row's Area (A13). Alert and Countdown are formulas: Notion computes them.
- **The brain never writes** Alert, Countdown, Archived or Cancelled, and never changes People on a task after creating it (0119 §4). It never reads Alert or Countdown.
- **It adds no database, automation or paid-plan feature** (0119 §7, 0120 §6, 0121 §6), and no relation to Domains.
- **It fills in no Area.** A row with no Area shows in Needs a place and its Alert asks for one; the review proposes one and asks (spec/assistant.md §3.3), and a catch-up fills a task's only when it is certain (spec/capture-and-review.md §6.5).
- **It changes no mapped tasks database without asking** (0018): People, Countdown and Alert are offered, once each.
- **It doesn't write the area's read.** The weekly review run writes it into the Area brain brief (spec/schema.md §16.3.1); this migration only renames the toggle.

## Verify

Three kinds: *(API)* the agent reads it back; *(you)* only you can see it, and the agent never ticks it from what it read; *(with a brain)* it needs a connected brain.

Part A:
- [ ] *(API)* Projects · Status holds Planned, Active, On Hold, Done and Cancelled; every option that was there before keeps its id, and no project's Status changed.
- [ ] *(API)* (Tasks) Tasks · People is a two-way relation to People, whose side is People · Tasks, each with its description; no task's People is set (template's copy: only the two Example tasks of A13, and the Example Inbox row has its Area).
- [ ] *(API)* Countdown on Projects and (Tasks) Tasks reads `🔴 Overdue`, `🟠 Due today` and `N days left` on rows whose end or Due is past, today and 8 or more days ahead, and is empty with no date or on a closed row (Done or Cancelled; Done or Won't Do).
- [ ] *(API)* Alert exists on Projects, People, Meetings, Inbox and, of your modules, Tasks, Documents and Goals; a row that misses a field shows the line of A4 word for word, and a complete row and a closed row (Done or Cancelled; Done or Won't Do; Achieved or Dropped; an archived document) show none.
- [ ] *(you)* **Archive this** on Domains, Areas, Goals, Projects and Orgs asks first; Cancel changes nothing; Archive ticks Archived.
- [ ] *(you)* A Cancelled project is in "What's finished?" and in no "Status is not Done" view of A6; the Waiting On view shows People.
- [ ] *(you)* Home's left column shows **Needs a place** with the tabs Tasks, Meetings, Inbox, Documents, Projects, Goals (those of your modules), in both Home variants.
- [ ] *(you)* Alert is first in the heading of Projects, Tasks, Documents, People, Meetings, Inbox and Goals; Archive this shows as A8 says.
- [ ] *(API)* No Area or Project page holds a toggle heading named "Brief"; each renamed toggle kept its id and its children.
- [ ] *(you)* A new project from the template shows the new gray line, then **Project brief** and **Decision log**; a new area shows **Area brain brief** first.
- [ ] *(API)* Where Skills is shared with the integration, Prep's, Write up's and Refresh report's Description and body, read together, hold `"Project brief"`, and none holds `"Brief" and "Decision log" toggles`.
- [ ] *(you)* In the agent's chat, ask "change the Project brief of a project": it refuses in one line and says to tell Claude Code or Codex.
- [ ] *(with a brain)* `brain config get notion.tasks` shows `owner` People and `owner_type` relation (default database); `brain sync render --changed` then writes an area's brief into its **Area brain brief** toggle and a project's into **Project brief**, and adds no second toggle.

Part B: CC-433's list.

The last steps:
- [ ] *(API)* The System callout reads `Template version: 0032`.
