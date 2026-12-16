# 0033 · 0.20.0: Sort, Home's names, the Spaces' tabs, the Areas buttons, the old gray line, and Home on the top page

**Design change:** decision [0136](../../decisions/0136-sort-home-on-the-top-page-the-areas-buttons-and-a-template-without-example-rows.md), CC-493 (release 0.20.0; docs/notion-space-design.md §1, §3.15, §4, §4.1, §5 and §10, [../views-guide.md](../views-guide.md) §1, §2, §3, §4, §7, §7a, §8, §9 and §10; the tabs' order in Projects, Meetings and Archive from CC-443). It is 0.20.0's one Notion migration. **Applies to:** every space built or migrated before 0.20.0. Needs migration 0032. A step already done changes nothing, so running this again is safe.

**What changes:**
- **Sort** (0136 §1): a new Space, right after Knowledge in the navigation, holding the open rows with no Area in one tabs block: Meetings, Inbox, Documents, Projects, Goals, Tasks. They are 0.19.0's **Needs a place** views, moved from Home, their filters unchanged.
- **Home's names** (0136 §2): Home loses **Needs you** and its view **To review** (the Meetings Space's "Which minutes need review?" lists the same meetings). Three names are questions again: **What's in my inbox?**, **What's active?** and **What did the brain take in?**. The buttons sit in five columns, with a divider above the Inbox view.
- **The Spaces' tabs** (0136 §5): Tasks loses Questions and Risks (those tasks stay, with their Kind), Projects loses Factories and gains **Done** (its view "What's finished?"), and Knowledge loses Inbox.
- **The tabs' order** (0136 §5, optional here): Projects, Meetings and Archive in the author's order, and Meetings' tab To review labelled Review.
- **The Areas page template's buttons** (0136 §3): New project, New task, New meeting, New goal and Quick capture, each making a row already in that area.
- **The Brain Data callout** about Example rows goes, once none is left (0136 §4).
- **A Home button on every Space and Archive** (0136 §5): above the navigation in the left column, opening the top page.
- **The old gray line on Project pages** (0136 §6): the line from migration 0003 or 0015, which names the "Brief" toggle, becomes the current one.
- **Home on the top page** (0136 §2, optional here): the template's layout, with no separate Home page.

| Part | For | Skip it when |
|---|---|---|
| A · Sort, Home's names, the Spaces' tabs, the Areas buttons, the Brain Data callout, the Home button, the tabs' order | every space (A8 optional) | a step's page, database or module is not in your space: that step alone (each step says); A8 when you like your tabs' order as it is |
| B · The old gray line on Project pages | every space with Project pages made before 0.19.0 | no Project page holds the old line (B1 finds none) |
| C · Home on the top page | a space that wants the template's layout | you keep Home as its own page: nothing depends on where it is |
| The last steps | every space with a Template version line | it has none |

Run it after `brain upgrade` has put 0.20.0 in place, in an attended session (never from a schedule), in this order: A1 to A8 (A8 if you want it), then B1, then C1 and C2 if you want them, then the last steps. **The test space** (decision 0118 §4) gets it from the releasing agent, through the guard, before the end-to-end run (docs/releasing.md): its agent steps and the last step; the by-hand steps are left, since no scenario reads them. **The template's copy** (CC-443) is made from the author's space, which has every part already: the agent checks it against this file.

Who does each step:
- **agent:** the `brain-notion-change` skill, through your Notion connection, with your yes. Notion's API can answer 200 and still ignore a write, so the agent reads every write back. Before it writes a block, it reads [the agent notes](README.md#notes-for-the-agent-every-migration) in the README: they say how to rename a block without the MCP tool that fails, how not to trash a block by mistake, and which database to pick when two share a name. The last note holds for [migration 0032](0032-alert-archive-cancelled-people-countdown-and-needs-a-place.md)'s A12 too: the Skills pages it edits are those of the Skills database under your top page.
- **by hand:** you, in Notion. Notion's API documents no way to make a button or its actions, edit a page template, put a view in a tab, change a view's filter or a page layout, or move a block to another page (API reference, read on 2026-11-30 for 0032; nothing in this migration needs more).

**Nothing of yours is deleted.** No row, property, option, page or text of yours goes, and no value you set changes. The by-hand steps move views, rename them, and name the few views, tabs and headings they replace, which you delete yourself: views of your rows, never the rows. The agent's steps rewrite one paragraph of product text on each Project page that has it (B1), and offer to delete one callout of product text (A6). A step that finds something it would have to delete or replace beyond what it names stops, says which, and asks you.

## Part A · Sort, Home's names, the Spaces' tabs and the Areas buttons

### A1 · Sort (by hand)

Tabs are made by hand, and a block is moved between pages by hand. [../views-guide.md](../views-guide.md) §7a holds the six views, 8a to 8f, with their filters; docs/notion-space-design.md §5 the layout.
1. **Already done?** Your top page has a page **Sort** whose right column holds one tabs block, with no heading above it, whose tabs read Meetings, Inbox, Documents, Projects, Goals, Tasks (those of your modules); and Home holds no "Needs a place". Then change nothing.
2. **The page:** on your top page, create a page `Sort` right after **Knowledge**. On it, make two columns: a narrow left one and a wide right one.
3. **Move the block:** on Home, open the `⋮⋮` menu of the tabs block under the heading **Needs a place** → **Move to** → **Sort**. Then drag it into Sort's right column. Its views keep their filters and names. Then delete Home's heading **Needs a place**, now with nothing under it.
4. **The order:** drag the tabs into this order: **Meetings**, **Inbox**, **Documents**, **Projects**, **Goals**, **Tasks**. A tab of a module you left off is left out. No heading goes above the tabs block.
5. **Your own tasks database** (0018): the Tasks tab keeps the filter you gave it on your Area, Done and Won't Do names.
6. **No Needs a place on Home yet** (a space that skipped 0032's A7): make the tabs block on Sort from §7a instead.

**Read back** (you): Sort's right column shows the tabs in that order, each an empty list or open rows with no Area only; a capture you just made is in none of them; Home has no "Needs a place".

### A2 · Sort in the navigation (by hand)

Edit the synced navigation once, where it lives ("Tier 1 nav" on System, [../views-guide.md](../views-guide.md) §10), and every page shows it.
1. **Already done?** The navigation reads Tasks, Meetings, Projects, Plan, Knowledge, Sort (those of your modules), Sort right after Knowledge. Then change nothing.
2. **Otherwise,** add a link to **Sort** right after **Knowledge**. If you use Tier 2 blocks, make one for Sort ("Tier 2 nav – Sort", a link to each of its tabs' views) and put Tier 1, a divider and it in Sort's left column; otherwise put the navigation there. A7 puts the Home button above it.
3. **A space without the synced navigation:** link Sort wherever you open your Spaces from.

**Read back** (you): on any Space, the navigation shows Sort after Knowledge, and it opens Sort.

### A3 · Home: Needs you goes, three names, the buttons' callout (by hand)

The API can't change a view's name or a page's layout. [../views-guide.md](../views-guide.md) §1 holds Home's views; docs/notion-space-design.md §5 its layout.
1. **Already done?** Home has no heading "Needs you" and no view "To review", and its views read **What's in my inbox?**, **What's active?** and the toggle heading **What did the brain take in?**. Then go to the read-back.
2. **Needs you:** delete the view **To review** and the heading **Needs you** above it. The Meetings Space's **"Which minutes need review?"** has the same filter (Brain Status is New, Date on or before today), so no meeting is lost: you check minutes there.
3. **The names:** rename the view **Inbox**, in the buttons' callout, to `What's in my inbox?`; the view **Active**, in the Projects tab, to `What's active?`; and the toggle heading **Taken in** to `What did the brain take in?`. Their filters stay.
4. **The buttons' callout:** put the buttons in five columns, one in each (drag each beside the one before it), then a divider (`/divider`) between them and the Inbox view. A module you left off has no button there.
5. **The Domains callout** (left column, top): with the Domains module on, keep your links. You may change its text to `Put shortcuts to your Domains or Areas here: type @ and pick the page.` and add shortcuts to Areas you open often. With Domains off, you may add the callout, with that text, for your Areas. The brain never writes Home.
6. **Where your tabs block and "What did the brain take in?" sit:** below the two columns, as 0.19.0 had them, or in the right column under the buttons' callout, as the template has them. Either works; move them if you like.

**Read back** (you): Home's left column has no Needs you and no Needs a place; the buttons' callout holds the buttons in a row of columns, a divider and "What's in my inbox?"; the Projects tab's view is "What's active?"; the toggle heading reads "What did the brain take in?", closed when the page opens, with Came in and Meetings. Every other heading, tab and view on Home is one or two words.

### A4 · The Spaces' tabs (by hand)

The API can't put a view in a tab or remove one. In each Space your space has ([../views-guide.md](../views-guide.md) §2, §4 and §7):
1. **Already done?** Tasks has no Questions or Risks tab, Projects has a **Done** tab and no Factories tab, and Knowledge has no Inbox tab. Then change nothing.
2. **Tasks** *(Tasks module)*: delete the tabs **Questions** and **Risks**, with their views. The tasks they listed stay, with their Kind, in Today, Upcoming, No date and Waiting On (a tracked question mostly waits on someone).
3. **Projects:** delete the tab **Factories** *(Factories module)*, with its view "Where is work being built?". Your Factories stay in Brain Data, and each Area page's and Domain home's Factories tab lists them. Then add a tab `Done`, last, with a linked view of Projects, List, named `What's finished?`: filter **Status is Done**; sort Last edited time, descending; show Name, Area, Dates. Archive's Projects view has the same name and a wider filter (Done, Cancelled or Archived): the one in Projects lists your Done projects only.
4. **Knowledge:** delete the tab **Inbox**, with its view "What came in?". Home's **Came in** lists what the brain took in, and each project's Inbox tab what came in for it.
5. **Keep a tab if you use it:** these are views of your rows, and nothing reads them. The design no longer has them; a tab you keep is yours.

**Read back** (you): Tasks shows Today, Upcoming, No date, Waiting On, Someday, Done; Projects shows Active, By area, Deadlines and Gone quiet (in A8's order if you did it), then Done, whose "What's finished?" lists your Done projects; Knowledge shows Documents, People, Orgs (those of your modules).

### A5 · The Areas page template's buttons (by hand)

The API can't make a button or edit a page template. Open **Areas** → the arrow next to **New** → its default template → **Edit** ([../views-guide.md](../views-guide.md) §9, "The Areas page template"; docs/notion-space-design.md §3.15).
1. **Already done?** The template starts with a callout holding the buttons New project, New task, New meeting, New goal and Quick capture (those of your modules), each in its own column. Then change nothing.
2. **The callout:** above the tabs block, add a callout (`/callout`), and in it five columns of equal width (`/5 columns`, or drag each button beside the one before it). In each column a button (`/button`), in this order, each with **Open page after creation** on and its first action **Add page to** its database, setting **Area** to **This page** (offered while you edit the template):

   | Button | Add page to | Also set | Module |
   |---|---|---|---|
   | New project | Projects | Status: Planned | core |
   | New task | Tasks | Kind: Task. Leave Status: the database's default (To Do) | Tasks |
   | New meeting | Meetings | Date: Today. Leave Brain Status: New | core |
   | New goal | Goals | Status: Active | Planning |
   | Quick capture | Inbox | Kind: Capture, Brain Status: Ready | core |

   A module you left off has no button and no column. **Your own tasks database** (0018): New task adds the page there, with your Kind set to Task if you mapped one, and your Area relation set to This page.
3. **What you should see:** create an area `Template check: delete me` from the template and click each button: each opens a new row whose **Area** is that test area, with the values above. Then move the test area and every row the buttons made to the trash **before any catch-up**: the capture is Ready, and a catch-up would take it in.
4. **Existing Area pages** keep their body: a template change reaches new pages only. Give one the buttons by hand (the same callout, each button's Area set to that page by name), or have the agent apply the template to it as [migration 0032](0032-alert-archive-cancelled-people-countdown-and-needs-a-place.md)'s B7 says, with its stop for the brain's toggles.

**Read back** (you): the template's callout and its buttons in order; on the test area, every new row had that Area.

### A6 · The Brain Data callout (agent, with your yes; or by hand)

Only when your Brain Data page starts with the callout of the template's Example rows: "These are examples. Every row titled "Example · " is a sample. …" (decision 0087 §2). From 0.20.0 the template has no Example rows and no such callout (0136 §4).
1. **Already done?** Brain Data's blocks hold no callout whose text starts with `These are examples.` Then change nothing.
2. **Rows still there:** the agent queries each database on Brain Data for rows titled `Example · `. If any is left, keep the callout and stop here: setup removes them at its step 4 (spec/setup.md §6.5), after your yes, and this step can be run after it.
3. **None left:** the agent shows the callout's text and asks once: "Delete this callout from Brain Data? Its Example rows are gone, and the template no longer has one." On your yes it deletes that one block (`DELETE /v1/blocks/{id}`), nothing else. A no keeps it: nothing reads it.
4. **By hand:** on Brain Data, select the callout → `⋮⋮` → **Delete**.

**Read back** (agent): Brain Data's blocks hold no such callout, and every database block it held before is still there, with the same ids.

### A7 · The Home button on each Space and Archive (by hand)

Notion's API can't make a button. Do it on Tasks, Meetings, Projects, Plan, Knowledge, Sort (those of your modules) and Archive.
1. **Already done?** The page's left column starts with a button that opens your top page (Home), above the navigation, whatever its label or icon. Then change nothing on that page.
2. **Otherwise,** at the top of the page's left column, above the navigation: `/button` → name it `Home` and pick Notion's **home** icon → **Add action** → **Open page** → your top page → **Done**. A page with no left column: put it above the navigation, wherever that sits.
3. **A space that kept Home as its own page** (Part C not done): the button opens that Home page, and once you do C1, edit each button to open the top page.

**Read back** (you): on each of those pages, the left column starts with the Home button, and clicking it opens Home.

### A8 · The tabs' order in Projects, Meetings and Archive (by hand; optional)

The template has the author's order (0136 §5); nothing reads it, so an existing space keeps its own if you like it. The API can't move a tab. [../views-guide.md](../views-guide.md) §3, §4 and §8 hold the views; their names and filters don't change.
1. **Already done?** Projects' tabs read Active, Deadlines, By area, Gone quiet, Done; Meetings' read Calendar, Review, Upcoming, Ready, Ingested; Archive's read Projects, Documents, Goals, Areas, People, Orgs (those of your modules). Then change nothing.
2. **Projects:** drag the tab **Deadlines** before **By area**.
3. **Meetings:** drag the tabs into the order **Calendar**, **To review**, **Upcoming**, **Ready**, **Ingested**, then rename the tab **To review** to `Review` (double-click its label). Its view stays "Which minutes need review?", with its filter.
4. **Archive:** drag the tab **Documents** *(Documents module)* right after **Projects**.

**Read back** (you): the three pages' tabs read in step 1's order, and each tab opens the view it opened before.

## Part B · The old gray line on Project pages

### B1 · The old gray line (agent, with your yes; or by hand)

Project pages made before 0.19.0 hold a gray paragraph, at the top level of the page, that names the "Brief" toggle, which 0032's A9 renamed **Project brief**. The line came from migration 0003 or 0015, in one of these three texts:
- (a) `Brief and Decision log above are written by the brain. Add your own notes in My notes.` (0003, inserted by the API)
- (b) `Brief and Decision log are written by the brain. Add your own notes in My notes.` (0003, by hand)
- (c) `The brain writes only inside its toggles: Brief and Decision log, and Workflow or Repo tasks when you connect work or link a repo. Add your own notes in My notes.` (0015)

The current line is docs/notion-space-design.md §4's: `The brain writes only inside its toggles: Project brief and Decision log, and Workflow or Repo tasks when you connect work or link a repo.`

For each page of **Projects** (archived ones too), the agent lists the page's top-level blocks (never inside a toggle or a tabs block) and looks for a `paragraph` whose text, its `rich_text` items joined, starts with `Brief and Decision log` or with `The brain writes only inside its toggles: Brief and Decision log`:
1. **Already done?** No Project page holds such a paragraph. Then change nothing.
2. **One match whose text is exactly (a), (b) or (c)** (the whitespace around it trimmed): the agent shows the count of pages it will change, with a few titles, and asks once. On your yes it rewrites **only that paragraph's text** to the current line, with `PATCH /v1/blocks/{id}` and `{ "paragraph": { "rich_text": [ { "type": "text", "text": { "content": "<the current line>" }, "annotations": <the annotations it read> } ], "color": "<the colour it read>" } }`: the same block, its id, its colour and its text's style kept. The gray can be the block's `color` or sit in the text's `annotations`, with the italic (`"italic": true, "color": "gray"`), and a new `rich_text` replaces the old one whole, its annotations included: so the agent reads both first and sends both back. Never through the MCP's update-a-block tool ([agent notes](README.md#notes-for-the-agent-every-migration)).
3. **Anything else is named and skipped:** a page with two such paragraphs; a paragraph that starts with those first words but goes on in words of yours (an edited line); a paragraph whose `rich_text` items don't all have the same annotations; a match inside a toggle or a tabs block. The agent lists each such page, changes nothing on it, and you retype the line there if you want.
4. **No text of yours changes:** no other block is read for writing, and none is added, moved or deleted.
5. **By hand,** without the agent: click into the gray line and retype it as the current line. If it comes out plain, select it and make it gray and italic again, as it was.
6. **Your space ran B1 before this correction (0.20.0)?** The first text of step 2 sent no annotations, so a line whose gray and italic sat in its text is now plain. Its words are right, nothing else changed, and the brain never reads the line: leaving it is fine. To get the look back, select the line on each page and set italic and gray. Or ask the agent: it looks for top-level paragraphs whose text is the current line, word for word, whose block colour is `default` and whose annotations are all off, shows the count with a few titles, asks once, and on your yes sends step 2's `PATCH` with `"annotations": { "italic": true, "color": "gray" }`. It can't tell a line B1 made plain from one you made plain: say which pages to leave.

**Read back** each changed page: the block with the same id is still a `paragraph`, its `color` is the one it had, its text is the current line, word for word, and the text's `annotations` (italic, bold, colour and the rest) are the ones read before the change. Then count again: no Project page holds a top-level paragraph starting with those first words, but the pages step 3 named.

## Part C · Home on the top page (optional)

The template's Home is its top page (0136 §2). **Nothing depends on it:** the brain never reads or writes Home, and a separate Home page works the same. Do it only if you want the template's layout: it is a few moves, all by hand. A space built from the prompts has a System page, not a callout: C2 makes the callout and keeps the page.

### C1 · Move Home onto the top page (by hand; optional)

The API can't move a block to another page.
1. **Already done?** Your top page holds Home's two columns, and there is no separate Home page. Then change nothing.
2. **Move:** on Home, select every block (the two columns and whatever sits below them) → `⋮⋮` → **Move to** → your top page. Linked views keep their filters and names when moved. On the top page, put the blocks in the two columns below; move the **Start here** callout to the top of the right column.
3. **The left column, top to bottom:** the Domains callout, the navigation, then the **System** callout (C2). **The right column, top to bottom:** the **Start here** callout, the buttons' callout, the tabs block, then the toggle heading "What did the brain take in?".
4. **The navigation's Home link:** edit "Tier 1 nav" on System once so **Home** opens your top page, and edit each Space's and Archive's Home button (A7) to open it too.
5. **The old Home page,** now empty: move it to the trash. Only once it is empty: anything you wrote there, move it first.

**Read back** (you): the top page opens with the layout of [../views-guide.md](../views-guide.md) §1, every view lists what it did on Home, and the navigation's Home link opens the top page.

### C2 · The System callout (by hand; optional)

1. **Already done?** The System callout, in Home's left column below the navigation, lists First things first, How it works, Skills, Brain Data, Archive, then the Everyday guide line (where you have that page), then the Template version line. Then change nothing.
2. **In a space duplicated from the template,** drag the System callout into Home's left column, below the navigation, and order its links: **First things first**, **How it works**, **Skills**, **Brain Data**, **Archive**. If your space has an **Everyday guide** page (docs/guide.md), add after them the line `Everyday guide · Daily actions, buttons and Notion AI prompts.`, "Everyday guide" in bold and linked to that page. Leave the `Template version` line last, as it is.
3. **In a space built from the prompts,** make a callout `System` there with a link to each of those pages (they sit under your System page, which stays). Such a space has no Template version line; don't add one (spec/setup.md §9).

**Read back** (you): the callout's lines in that order. *(API, with a brain)* below.

## The last steps

### L1 · Template version (by hand, or the agent)

**Already done?** The System callout on your top page reads `Template version: 0033`, or your space has no such line. Otherwise, after Parts A and B (and C, if you did it), if it reads a lower number, change it to `Template version: 0033`, as inline code or plain text. The agent may write it with your yes: it rewrites only that line's text, keeping its block. With a brain, the connect step records it (`notion.template_version`, spec/setup.md §9): it reads the top page's text with the blocks inside its callouts and its columns, so the line is found in Home's left column too.

**Read back** (agent): the top page's text, read as spec/setup.md §9 reads it, holds the line `Template version: 0033` once.

## What this migration doesn't do

- **It deletes nothing of yours**: no row, property, option, page or text. The views, tabs and headings it replaces you delete yourself, by hand, as each step names them. B1 rewrites one line of product text, in place; A6 offers to delete one callout of product text.
- **It adds no database, property, option, relation, formula, automation or paid-plan feature.** The Areas buttons are blocks of a page template, not properties.
- **The brain and the CLI change in nothing** (0136 §8). The brain never reads or writes Home, Sort, a Space's tabs, a template's buttons or the Brain Data callout. A task of Kind Question or Risk is made, read and kept as before (decision 0099); only its tabs are gone. The weekly row's "Needs a place" line and the review's `no_area` signal are unchanged.
- **It fills in no Area.** A row with no Area shows in Sort and its Alert asks for one; the review proposes one and asks (spec/assistant.md §3.3).
- **It removes no Example row.** Setup's step 4 removes them in a duplicate of an older template (spec/setup.md §6.5), and the skills never take one in.
- **It changes no mapped tasks database without asking** (0018).
- **It moves no Home without you:** Part C is optional.

## Verify

Three kinds: *(API)* the agent reads it back; *(you)* only you can see it, and the agent never ticks it from what it read; *(with a brain)* it needs a connected brain.

Part A:
- [ ] *(you)* Sort, right after Knowledge in the navigation, holds one tabs block with no heading above it: Meetings, Inbox, Documents, Projects, Goals, Tasks (those of your modules), each listing only open rows with no Area.
- [ ] *(you)* Home has no Needs you, no To review and no Needs a place; its views read "What's in my inbox?" and "What's active?", and its toggle heading "What did the brain take in?"; the buttons sit in columns above a divider.
- [ ] *(you)* The Meetings Space's "Which minutes need review?" still lists the meetings Brain Status New, held today or earlier.
- [ ] *(you)* Tasks has no Questions or Risks tab; Projects has Done, its view "What's finished?" listing the Done projects, and no Factories tab; Knowledge has no Inbox tab.
- [ ] *(you)* A new Area from the template shows the five buttons (those of your modules), and each makes a row in that Area, with the values of A5.
- [ ] *(you)* Tasks, Meetings, Projects, Plan, Knowledge, Sort (those of your modules) and Archive each start their left column with the Home button, above the navigation; clicking it opens Home.
- [ ] *(you)* (A8, if you did it) Projects' tabs read Active, Deadlines, By area, Gone quiet, Done; Meetings' Calendar, Review, Upcoming, Ready, Ingested; Archive's Projects, Documents, Goals, Areas, People, Orgs (those of your modules).
- [ ] *(API)* Brain Data holds no callout starting `These are examples.` once no `Example · ` row is left, and every database block it held.

Part B:
- [ ] *(API)* No Project page holds a top-level paragraph starting `Brief and Decision log` or `The brain writes only inside its toggles: Brief and Decision log`, but the pages B1 named; each changed paragraph kept its id, its colour and its text's annotations (italic, gray), and reads the current line.

Part C (if you did it):
- [ ] *(you)* The top page holds Home's layout, the navigation's Home link and every Space's Home button open it, and no separate Home page is left.
- [ ] *(you)* The System callout lists First things first, How it works, Skills, Brain Data, Archive, (the Everyday guide line), then the Template version line.

The last steps:
- [ ] *(API)* The top page's text holds `Template version: 0033`, read through its callouts and columns.
- [ ] *(with a brain)* `brain config get notion.template_version` reads `"0033"`, and `brain upgrade` names no Notion migration.
