# 0032 · 0.19.0: the Alert line, Archive asks first, Cancelled projects, People on Tasks, Countdown in time bands, Needs a place, the brief toggles and your views and layouts

**Design change:** decision [0119](../../decisions/0119-notion-changes-and-the-test-setup-in-0-19-0-the-planned-features-one-version-up.md) §1 to §5, CC-430 (release 0.19.0; docs/notion-space-design.md §3.1 to §3.7, §3.11, §3.12, §3.14, §3.15, [../views-guide.md](../views-guide.md) §2, §4, §5, §8 and §9). Decision [0120](../../decisions/0120-every-open-row-has-an-area-and-domain-homes-in-the-author-s-layout.md) §2, §3 and §7, CC-436 (docs/notion-space-design.md §3 and §5 Home, views-guide §1 views 8a to 8f). Decision [0121](../../decisions/0121-the-area-brief-gets-the-brain-s-read-weekly-in-0-19-0.md) §5 and §7, CC-439 (the toggles' names; docs/notion-space-design.md §2 and §4, spec/cli.md §5.14.4, [../brain-assistant.md](../brain-assistant.md)). Part A is CC-432's; Part B, the author's views and layouts (0119 §6, 0120 §5, 0121 §7, [0122](../../decisions/0122-the-0-19-0-template-is-made-from-the-author-s-space.md); docs/notion-space-design.md §3.14, §3.15, §4, §4.1, §5, views-guide §1, §5, §9, §9a), is CC-433's. It is 0.19.0's one Notion migration. **Applies to:** every space built or migrated before 0.19.0, the template's copy included. Needs migration 0031. A step already done changes nothing, so running this again is safe.

**What changes:**
- **An Alert line** (0119 §1, 0120 §3): a formula on Projects, Tasks, Documents, People, Meetings, Inbox and Goals that says in one line what a row still needs, `⚠️ Missing: Priority, Area`, and is empty once nothing is missing and on a closed row (a project Done or Cancelled, a task Done or Won't Do, a goal Achieved or Dropped, an archived document; the author's answer of 2026-11-30). It is first in each row's heading. It is yours and Notion's: the brain never reads or writes it.
- **Archive asks first** (0119 §2): Domains, Areas, Goals, Projects and Orgs get a button **Archive this** that asks for a confirmation, then ticks Archived. Archived stays a checkbox: untick it to bring a row back.
- **Projects can be Cancelled** (0119 §3): Status gains **Cancelled**, closed without finishing, beside Done. The views that leave Done out leave it out too. The brain never sets it.
- **People on Tasks** (0119 §4): the default Tasks database gains **People**, a relation to People (People · Tasks on the other side): who you wait on. The brain sets it only on a Waiting On task it creates, from the one person it matched, and never changes it.
- **Countdown in time bands** (0119 §5): Projects' Countdown and a new Countdown on Tasks show `🔴 Overdue`, `🟠 Due today`, `🟡 3 days left`, `🟢 6 days left`, then `12 days left`.
- **Needs a place on Home** (0120 §2): a tabs block in Home's left column listing the open rows with no Area, one tab per database.
- **Your views and layouts** (0119 §6, 0120 §5, 0122; CC-433): Home in one layout for Domains on and off, labelled in one or two words; the Domain home in the author's layout; the Areas and Projects page templates as one tabs block with the brain's toggles outside it; Documents gains **Favorite**, a checkbox that is yours.
- **The brief toggles' names** (0121 §7, CC-439): on every Area page "Brief" becomes **Area brain brief**, on every Project page **Project brief**, their contents kept; the Areas and Projects page templates, the Projects template's gray line, and Notion Brain Assistant's texts that named "Brief" follow.

| Part | For | Skip it when |
|---|---|---|
| A · The Notion changes of 0119 and 0120, and the brief toggles | every space | a step's database is not in your space: that step alone (each step says) |
| B · Your views and layouts (CC-433) | every space | a step's database or module is not in your space: that step alone (each step says); B7 is optional |
| The last steps | every space with a Template version line | it has none |

Run it after `brain upgrade` has put 0.19.0 in place, in an attended session (never from a schedule), in this order: A1 to A12, then B1 to B8, then the last steps. **The template's copy** (no brain) does every step, and A13 for its Example rows. **The test space** (decision 0118 §4) gets it from the releasing agent, through the guard, before the end-to-end run (docs/releasing.md).

Who does each step:
- **agent:** the `brain-notion-change` skill, through your Notion connection, with your yes. Notion's API can answer 200 and still ignore a write, so the agent reads every write back.
- **by hand:** you, in Notion. Notion's API documents no way to make a button or its actions, edit a page template, put a view in a tab, or change a view's filter or a page layout (API reference, version 2026-03-11, read on 2026-11-30; CC-430's checks).

**Nothing is deleted** by Part A. No row, property, option, view, page or block of yours goes, and no value you set changes. Part B moves and renames your views by hand; the few views and empty headings it replaces, which each step names, you delete yourself, and never a row, property, page or text of yours. A step that finds something it would have to delete or replace (a second "Brief" toggle on a page, a property of yours already named People, Alert or Archive with another type) stops, says which, and asks you. Formulas compute new values (Countdown, Alert): that is Notion deriving them, not a change to your rows.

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

Views that list only Active or Planned projects (Home's "What's active?", Active from Part B; "What's due soon?"; the area home's "What's active here?", the Projects tab from Part B) leave Cancelled out already. The Domain home's Archive tab, which lists Cancelled projects, is Part B's.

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
3. **No "Brief" toggle** (a page made before the brain published to it, or one whose toggle you removed): nothing to rename. The next publish appends the new toggle at the end of the page. On an Area page that is where it belongs: the **Area brain brief** stays last, as B6 and the Areas template have it, so leave it there. On a Project page the **Project brief** belongs below the tabs block, outside it, followed by the **Decision log** (docs/notion-space-design.md §4; first on a page with no tabs block): if the publish appended them below text of yours, drag them there once. A space with no brain has no publish, so such a page keeps no toggle (Verify says so).
4. **Anything else** (two "Brief" toggles, a "Brief" that is not a toggle heading, or a page holding both "Brief" and the new name): change nothing on that page, name it, and ask. Never delete one.
5. **By hand,** without the agent: click into the toggle heading's text and type the new name.

**Read back** each renamed page: the block with the same id now reads the new name, is still a toggleable heading of the same level, and has the same number of children as before, with the same first child's id. Then count again: no Area or Project page holds a toggle heading named "Brief".

### A10 · The Areas and Projects page templates (by hand)

The API can't edit a page template. Open each database → the arrow next to **New** → its default template → **Edit**:
1. **Already done?** The Areas template's first toggle heading reads **Area brain brief**, and the Projects template's first reads **Project brief**, and its gray line is the one below (above the toggles, or below them once B6 has moved it). Then change nothing.
2. **Areas:** rename the toggle heading "Brief" to `Area brain brief`, and keep its one empty paragraph. A template with no such toggle gets one: a toggle heading 2 `Area brain brief` holding one empty paragraph (B6 puts it last, below the tabs, as docs/notion-space-design.md §4 has it).
3. **Projects:** rename the toggle heading "Brief" to `Project brief`. "Decision log" keeps its name. Replace the gray line above them, "The brain writes only inside its toggles: Brief and Decision log, and Workflow or Repo tasks when you connect work or link a repo. Add your own notes in My notes.", with `The brain writes only inside its toggles: Project brief and Decision log, and Workflow or Repo tasks when you connect work or link a repo.` (docs/notion-space-design.md §4; B6 moves it below the toggles). Nothing else in the template changes here.
4. **What you should see:** create a project `Template check: delete me` from the template: it shows the new gray line and **Project brief** and **Decision log** as toggle headings. Move it to the trash before any catch-up. The brain creates a project's page from this template and waits for these two toggles (spec/cli.md §5.14.4), so the template stays the Projects default.

### A11 · Notion Brain Assistant's Instructions (by hand)

The API can't read or change a Custom Agent's Instructions. Open **Agents → Notion Brain Assistant → Instructions**; [../brain-assistant.md](../brain-assistant.md) has the new text, under "Instructions". **Without a Custom Agent:** make the same replacements in your personal Instructions.
1. **Already done?** The Rules hold a line starting `- Never touch a project's "Project brief"`. Then change nothing.
2. **Otherwise,** replace two passages, and nothing else:
   - In the line that starts `- Asked to change anything else`, `or a page's Brief or Decision log` becomes `or a project's Project brief or Decision log, or an area's Area brain brief`.
   - The line that starts `- Never touch a project's or area's "Brief"` becomes the line of brain-assistant.md that starts `- Never touch a project's "Project brief"`, copied as it is.
3. The mentions of Brain Data and How it works don't change.

### A12 · The Prep, Write Up and Refresh Report skills (by hand, or the agent)

Open **Skills** (on System; "Brain Assistant Skills" in a space built before 0.14.0) and the pages **Prep**, **Write Up** and **Refresh Report**, as the template names them. A space whose Skills pages you made yourself may name them "Write up" and "Refresh report", as [../brain-assistant.md](../brain-assistant.md)'s headings do: find each page by its name ignoring case, and rename none. brain-assistant.md has each skill's new text block (the code block under its heading). For each page, replace the text where the page keeps it, word for word, and nothing else on the page:
- **The text is in the Description property and the page body is empty** (the template's layout, and every space duplicated from it): replace **Description's whole text**, and leave the body empty. The agent may do this through the API with your yes, then reads Description back: it equals the text block.
- **The text is in the page body** (a Skills database built from Prompt 9 before 0.18.0): replace the whole **body**, and leave Description as it is (its short line didn't change). By hand.

Re-link *[@Brain Data]* with a real @mention of Brain Data under your top page wherever you paste a text block. Keep **Use automatically** on. Only the names of the toggles change: Prep reads the project's "Project brief" and "Decision log" toggles; Write Up and Refresh Report read a Project's "Project brief" and "Decision log" and an Area's "Area brain brief". No Notion Brain Assistant: skip this step; Claude Code and Codex read the new text from the installed copy.
1. **Already done?** Each page's text (in Description, or in the body) holds `"Project brief"`, and none holds `its "Brief" and "Decision log" toggles` or `their "Brief" and "Decision log" toggles`. Then change nothing.
2. **Check it took:** open Description and the body again. Neither holds the old phrase; if Description still does, the agent still runs the old skill.

### A13 · The template's copy: its Example rows (agent, with your yes; or by hand)

Only on the template's copy (no brain): [../template-examples.md](../template-examples.md), "Updating a copy to 0.19.0". The two Example tasks that wait on Sam get **People** `Example · Sam Rivera`, and the Example Inbox row gets **Area** `Example · Clients`, so no Example row shows in Needs a place (0120); nothing else on any Example row changes. A space with a brain has no Example rows and skips this step.

## Part B · Your views and layouts (CC-433)

The author's layout of 2026-11-30 (decision 0119 §6, U-52), recorded in docs/notion-space-design.md §3.14, §3.15, §4, §4.1 and §5 and [../views-guide.md](../views-guide.md) §1, §5, §9 and §9a (decisions 0120 §5, 0121 §7, [0122](../../decisions/0122-the-0-19-0-template-is-made-from-the-author-s-space.md)). Every heading, tab and view on Home, the Domain home and the Area and Project pages is one or two words, never a question; the Spaces keep their view names. Only B1 adds a property; the rest is views, layouts, labels and their order, so it is by hand, but for applying a template to a page you already have (B5, B7): Notion's API can't put a view in a tab, change a view's filter, edit a page template or a page layout. **Read back** on a by-hand step is a list you read to the agent, or tick yourself: the agent can't see it.

A by-hand step **moves and renames** your views where it can, so their filters stay. The few views it replaces (each step names them) you delete yourself, once the new one shows the same rows; no row, property, page or text of yours goes.

### B1 · Documents · Favorite (agent; Documents module)

A checkbox you tick on a Document you want at hand; Home's Documents tab lists them (B3). It is yours and Notion-only: the brain never reads or writes it (docs/notion-space-design.md §3.14, decision 0122).

Read the Documents data source first.
1. **Already done?** Documents has **Favorite**, a checkbox, described `Owner: you.` Then change nothing.
2. **Missing:** add it with a data source update: `{ "Favorite": { "checkbox": {}, "description": "Owner: you." } }`.
3. **A property of yours already named Favorite, of another kind:** change nothing, report it and ask. Never rename or replace a property of yours.

**Read back** the data source: Favorite is a `checkbox` with its description, and no Document has it ticked (a query on Documents filtered on Favorite is checked returns no row). The brain's snapshot never maps it (spec/cli.md §5.14.2, "Not read").

### B2 · "Which areas have no domain?" in Plan (by hand; Domains and Planning)

Before 0.19.0 this list sat under Home's Domains tab. From 0.19.0 it is in the Plan Space's Areas tab ([../views-guide.md](../views-guide.md) §5, view 3b); with Planning off, every Area is in Home's Areas tab, and an Area's Domain is on its page.
1. **Already done?** Plan's Areas tab holds "Which areas have no domain?" below the gallery. Then change nothing.
2. **Otherwise,** drag the view from Home's Domains tab into Plan's Areas tab, below "Which areas do I own?", before B3 deletes that tab; or make it there as view 3b says.

**Read back** (you): Plan's Areas tab shows the gallery, then "Which areas have no domain?" with the Areas that have none, or nothing.

### B3 · Home (by hand)

[../views-guide.md](../views-guide.md) §1 holds every view; docs/notion-space-design.md §5 the layout. One layout, with the Domains module on or off.
1. **Already done?** Home has no heading "What's on today?", the buttons sit in a callout that also holds the view **Inbox**, and below the two columns a tabs block reads **Areas, Projects, Tasks, Documents, Calendar**. Then go to the read-back.
2. **Left column,** top to bottom:
   - *(Domains)* a callout **Domains** above the navigation, holding a link to each Domain's page (type `@` and pick it). A Domain you make later gets its link by hand: the brain never writes Home.
   - the navigation, as it is;
   - under **Needs you**, rename the view "Which minutes need review?" to `To review`; its filter stays;
   - **Needs a place** (A7), as it is.
3. **Right column:** put the buttons in a callout (`/callout`, then drag them in). Drag the Inbox tab's view, "What's in my inbox?", into the callout below the buttons and rename it `Inbox`; its filter stays.
4. **Below the two columns, one tabs block** (the old "What's on today?" block, moved there), its tabs in this order:
   - **Areas:** "How are my areas?" renamed `Areas`, with Domains on too; below it, *(Tasks)* "What's due across areas?" renamed `Due`. With Domains on and no Areas tab, make them as views 0 and 0b say.
   - **Projects:** "What's active?" renamed `Active`; with Domains on and no Projects tab, make it as view 5 says.
   - *(Tasks)* **Tasks:** "What's due today?" renamed `Due today`.
   - *(Documents)* **Documents,** new: one linked view of Documents, List, with the views `Recents` (view 5c) and `Favorites` (view 5d).
   - **Calendar,** new: a linked view of Meetings, Calendar by Date, named `Calendar` (view 5e).
   - Then delete the heading "What's on today?", and the views this layout replaces: the Domains tab's gallery "Which domain?" (the Domains callout replaces it), and the Meetings tab's "Which meetings are today?" (the Calendar shows today). "Which areas have no domain?" is in Plan already (B2).
5. **Taken in:** turn the heading 3 "What did the brain take in?" into a toggle heading 3 (`⋮⋮` → **Turn into** → **Toggle heading 3**), rename it `Taken in`, and drag its tabs block inside it; rename the views "What came in lately?" to `Came in` and "Which meetings did it take in?" to `Meetings`. Close the toggle.
6. **Your own tasks database** (0018): the Due and Due today views filter on your Status, Done and Won't Do names, as before.

**Read back** (you; the template's copy: every module): the Domains callout (Domains on), the navigation, Needs you with To review, Needs a place; the buttons' callout with Quick capture, Ask the brain, New meeting, New project, New task and the view Inbox; the tabs Areas (Areas, Due), Projects (Active), Tasks (Due today), Documents (Recents, Favorites), Calendar; the collapsed toggle heading Taken in with Came in and Meetings. No heading, tab or view on Home is a question, and none of "What's on today?", "Which domain?" and "Which meetings are today?" is left. Tick a Document's Favorite: it shows in Favorites; untick it.

### B4 · The Domains page template (by hand; Domains module)

[../views-guide.md](../views-guide.md) §9a holds the views, in order (decision 0120 §5, §7). Its labels are already one or two words. Open **Domains** → the **New** arrow (▾) → the default template → **Edit**.
1. **Already done?** Under the page's properties the template holds the **Areas** gallery, then one tabs block whose tabs read Projects, Goals, Tasks, Meetings, Factories, Documents, Archive. Then change nothing.
2. **Otherwise,** build §9a's gallery and tabs there, each view filtered by **Domain** contains **This page** (*This page* is offered only while you edit the template). Then delete 0.18.0's stacked sections in the template (What needs me here?, How are my areas?, What's on my plate here?, What's active here?, What am I working toward here?, Where is work being built?, Which meetings?, What do we know?). A tab of a module you left off is left out.
3. **What you should see:** create a Domain named `Home check: delete me` from the template: it shows the gallery and the seven tabs (those of your modules), each empty and without a warning. Move it to the trash before any catch-up: B5 shows them with your own rows.

**Read back** (you): the gallery Areas; the tabs in order; each tab's view name as §9a, Archive with its three views Closed projects, Closed goals, Archived factories, each with its database title shown; each filter holds *Domain contains This page*.

### B5 · Domain pages you already have (agent, with your yes for each page; or by hand; Domains module)

A Domain page made before B4 keeps its 0.18.0 sections (docs/notion-space-design.md §4.1). For each Domain:
1. **Already done?** Its page holds the Areas gallery and the tabs block, once. Then change nothing.
2. **Otherwise,** the agent shows what it will do, and on your yes applies the default template to the page (a page update with `template` of type `default` and nothing else: never the API's option that erases the page's content, which would delete your notes for good). Notion adds the template's blocks below what the page holds; your text stays.
3. **Read back, before anything is removed:** the page holds the gallery and the tabs block once, and each new view's filter names **this Domain's page** (the agent reads each view). If one names another page, has no filter, or the read fails, the agent says which and stops: set that view's filter to this Domain by hand.
4. **By hand, after the read back:** delete 0.18.0's sections above (the ones B4 names) and, if the page has two, the empty **My notes** toggle. Move your own text where you want it.
5. **Without the API call,** by hand on the page: copy the gallery and the tabs block from a Domain made from the template, and set each filter to **Domain contains** this Domain.

**Read back** (you): the page opens with its properties, the Areas gallery and the tabs, shows only this Domain's rows, and your own text is still there.

### B6 · The Areas and Projects page templates (by hand)

[../views-guide.md](../views-guide.md) §9, "The Areas page template" and "The Projects page template", hold the tabs and views; docs/notion-space-design.md §4 the layout. Open each database → the arrow next to **New** → its default template → **Edit**. A template change reaches **new pages only**: no existing page changes here (B7).
1. **Already done?** The Areas template starts with a tabs block whose tabs read Projects, Goals, Tasks, Meetings, Documents, Factories and ends with the toggle heading **Area brain brief**; the Projects template starts with a tabs block whose tabs read Inbox, Tasks, Meetings, People, Documents, then **Project brief**, **Decision log** and the gray line. Then change nothing.
2. **Areas:** add a tabs block at the top and move each stacked section's view into its tab, keeping its filter and its views: "What's active here?" → **Projects**, "What am I working toward here?" → **Goals**, "What's on my plate here?" → **Tasks**, "Which meetings?" → **Meetings**, "What do we know?" → **Documents**; add **Factories** (Factories where Area contains This page, Archived is unchecked). Drag the **Area brain brief** toggle heading below the tabs block, outside it, last. Then delete the template's empty headings, "What needs me here?" with its three tabs, "What came in?", "Reports" and "My notes": this is the template, so no page of yours loses anything.
3. **Projects:** add a tabs block at the top and move each section's view into its tab: "What came in?" → **Inbox**, "What's on my plate here?" → **Tasks**, "Which meetings?" → **Meetings**, "Who's involved?" → **People**, "What do we know?" → **Documents**. Below the tabs block, outside it, the toggle headings **Project brief** and **Decision log** (A10's names), then the gray line A10 wrote, moved below them. Then delete the template's empty headings, "Reports" and "My notes".
4. **The labels:** each tab is named as above, and each view keeps the name of its views (Active, Planned, Done; Open, Waiting On, Done; Upcoming, Past) or takes its tab's name: no question.
5. **What you should see:** create an area `Template check: delete me` and a project `Template check: delete me` from the templates: each shows its tabs, empty and without a warning, and its brain toggles outside them (the project's then the gray line). Move both to the trash before any catch-up. The brain creates a project's page from this template and waits for its two toggles (spec/cli.md §5.14.4), so it stays the Projects default.

**Read back** (you): the Areas template's tabs and their views, then Area brain brief, last; the Projects template's tabs and their views, then Project brief, Decision log and the gray line; no Reports, no My notes, and no heading, tab or view that is a question, in either.

### B7 · Area and Project pages you already have (optional: by hand, or the agent with your yes)

**Nothing changes on your pages here,** and nothing deletes your My notes or any text you wrote: B6 changed the templates, which shape new pages only. You may give an existing page the new layout (docs/notion-space-design.md §4.1):
1. **By hand:** on the page, build the tabs block as B6 did in the template, each filter set to **Area** (or **Project**) is this page, and move the brain's toggles below it. Delete the old sections when you like.
2. **The agent, with your yes for each page:** it applies the default template to the page as B5 does, never erasing its content, and reads each new view's filter back, as B5 does. The template adds its own empty brain toggles below the page's own, so the page holds each twice: **the agent stops** and names them, and you delete the new, empty **Area brain brief** (or **Project brief** and **Decision log**) by hand, keeping the ones with the brain's text, before any publish. Then the agent counts again: one of each. Then the old sections, and My notes, are yours to keep or delete.

**Read back** (agent): on each page it changed, one toggle heading of each brain name, with the same block id and the same number of children as before; each new view's filter names this page.

### B8 · The Areas page layout (by hand)

Open any Area → **Customize layout** ([../views-guide.md](../views-guide.md) §9; docs/notion-space-design.md §3.15).
1. **Already done?** The heading shows At a glance, *(Domains)* Domain, then Archive this, and every other property sits in a collapsed property group. Then change nothing.
2. **Otherwise,** pin **Domain** after At a glance (with Domains on), keep **Archive this** after them (A8), and put the other properties in property groups, collapsed.

**Read back** (you): the heading's order, and the groups closed when an Area opens.

## The last steps

### L1 · Template version (by hand, or the agent)

**Already done?** The System callout on your top page reads `Template version: 0032`, or your space has no such line. Otherwise, after Part B, if it reads a lower number, change it to `Template version: 0032`. With a brain, the connect step records it (`notion.template_version`, spec/setup.md §9).

## What this migration doesn't do

- **It deletes nothing of yours**: no row, property, option, page or text. A toggle is renamed in place, with its contents. Anything that would need a delete stops the step and is asked. Part B's by-hand steps name the views and empty headings they replace, and you delete those yourself; on an existing Area or Project page, nothing (B7).
- **It changes no value you set,** but on the template copy's Example rows: People on two Example tasks and the Example Inbox row's Area (A13). Alert and Countdown are formulas: Notion computes them.
- **The brain never writes** Alert, Countdown, Archived or Cancelled, and never changes People on a task after creating it (0119 §4). It never reads Alert or Countdown.
- **It adds no database, automation or paid-plan feature** (0119 §7, 0120 §6, 0121 §6), and no relation to Domains. Its one new property is Favorite on Documents (B1), which the brain never reads or writes.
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
- [ ] *(you)* A new project from the template shows **Project brief** and **Decision log** and the new gray line (below its tabs once B6 is done); a new area shows **Area brain brief** (last, once B6 is done).
- [ ] *(API)* Where Skills is shared with the integration, Prep's, Write Up's and Refresh Report's (each found by its name ignoring case, A12) Description and body, read together, hold `"Project brief"`, and none holds `"Brief" and "Decision log" toggles`.
- [ ] *(you)* In the agent's chat, ask "change the Project brief of a project": it refuses in one line and says to tell Claude Code or Codex.
- [ ] *(with a brain)* `brain config get notion.tasks` shows `owner` People and `owner_type` relation (default database); `brain sync render --changed --plan plan.json`, after a pull, then writes an area's brief into its **Area brain brief** toggle and a project's into **Project brief**, and adds no second toggle.

Part B:
- [ ] *(API)* (Documents) Documents · Favorite is a checkbox described `Owner: you.`, and no Document has it ticked.
- [ ] *(you)* (Domains) (Planning) Plan's Areas tab holds "Which areas have no domain?" below the gallery.
- [ ] *(you)* Home: (Domains) the Domains callout links each Domain; Needs you holds To review; the buttons' callout holds the view Inbox; below the columns the tabs read Areas, Projects, Tasks, Documents, Calendar, with Domains on or off; Taken in is a collapsed toggle heading with Came in and Meetings; no heading, tab or view on Home is a question.
- [ ] *(you)* (Documents) A Document you tick Favorite shows in Home's Favorites.
- [ ] *(you)* (Domains) A Domain made from the template, and each Domain page you had, shows the Areas gallery and the tabs Projects, Goals, Tasks, Meetings, Factories, Documents, Archive, with only its own rows.
- [ ] *(you)* A new area shows the tabs Projects, Goals, Tasks, Meetings, Documents, Factories, then Area brain brief; a new project the tabs Inbox, Tasks, Meetings, People, Documents, then Project brief, Decision log and the gray line; neither has Reports or My notes.
- [ ] *(API)* No Area or Project page holds two toggle headings of one brain name (after B7, on a page the agent changed too), and every Project page holds its **Project brief**, except one with no toggle heading at all (A9's step 3), which gets it at the next publish. An Area page with no **Area brain brief** is expected right after the migration: A9 renames only a "Brief" the page had, and A10 gives the template one for new areas only. The brain adds it once, at the next publish (spec/cli.md §5.14.4): the first publish on 0.19.0 sends every published area once, since its section's new name is new content to the brain, and a weekly review sends each area whose read it wrote (spec/weekly-review.md §16.2). On a page with neither "Area brain brief" nor "Brief", that publish appends one **Area brain brief** toggle heading at the end of the page and fills it, and every later publish finds it there. A space with no brain (the template's copy, the test space) has no publish, so its Area pages keep none.
- [ ] *(you)* An Area's heading shows At a glance, (Domains) Domain and Archive this; its other properties sit in collapsed groups.

The last steps:
- [ ] *(API)* The System callout reads `Template version: 0032`.
