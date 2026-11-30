# Database templates: live snapshot and improvements

The default page templates as they exist in the live Notion space, plus the improvements we are working through one by one. Read this instead of pulling the templates from Notion each time. After you change a template in Notion, update its snapshot here in the same change.

- **Intent:** [docs/notion-space-design.md](../docs/notion-space-design.md) §4.
- **Build prompt:** [prompts/06-templates.md](prompts/06-templates.md).
- **Ids:** template, page and view ids are left out (`<id>`): the product repo holds no Notion ids from a real workspace (AGENTS.md, decision 0038). Look them up live.
- **Since 0.16.0** ([migration 0027](migrations/0027-one-place-to-decide.md), decision 0099): the Decisions and Questions views and toggles are gone from the Areas, Projects and Meetings templates, and the area home has no "Review waiting" tab (0096). The snapshot below shows them removed; the rest is as last pulled.
- **Since 0.18.0** ([migration 0031](migrations/0031-domain-homes-factories-and-home-cards.md), decision 0113): the Domains template is the Domain's home ([views-guide.md](views-guide.md) §9a), and Factories has one (§9b). The snapshot below has neither yet: the rest is as last pulled.
- **Since 0.19.0** ([migration 0032](migrations/0032-alert-archive-cancelled-people-countdown-and-needs-a-place.md), A10; decision 0121 §7, CC-439): the brain's toggle is **Area brain brief** in the Areas template and **Project brief** in the Projects template ("Brief" in both before), under the Projects template's new gray line; the snapshot below shows them renamed. The Domains, Areas and Projects templates' layouts from 0.19.0 are the author's (decision 0120 §5, 0121 §7; recorded by CC-433, [views-guide.md](views-guide.md) §9 and §9a): one tabs block labelled in one or two words, the brain's toggles outside it, no Reports and no My notes on Areas and Projects. The snapshots of those three below are as designed, not yet pulled. The rows' Alert line and the Archive this button are properties, in the page layouts ([views-guide.md](views-guide.md) §9), not in a template.
- **Last pulled:** 2026-10-21, through the Notion API, read-only, after migration 0005 (U-13). Only Areas and Inbox changed since the 2026-10-14 pull. The API shows headings and linked views, not view tabs or filters; those are as built by hand from Prompt 6.

The API returns each linked view's title and URL, but not its filters, sorts or visible properties. The filters listed below are the ones Prompt 6 asked for; they have not been checked live.

Legend: `▦` linked view · `▸` toggle · `## ▸` toggle heading.

---

## Snapshot

### Areas · "Default Area" (default; 0.19.0 as designed, not yet pulled)
Template id `<id>`. Heading: At a glance and, with Domains, Domain; the other properties in collapsed groups, the "People via projects" and "Clients via projects" rollups among them (page layout).

```text
tabs: Projects ▦ Projects (Active · Planned · Done) · Goals ▦ Goals · Tasks ▦ Tasks (Open · Waiting On · Done)
      · Meetings ▦ Meetings (Upcoming · Past) · Documents ▦ Documents · Factories ▦ Factories      Area is this page
## ▸ Area brain brief                brain-written (0041, 0121; "Brief" before 0.19.0)
```

Before 0.19.0 (last pulled 2026-10-21): the Brief toggle, then "What am I working toward here?", "What's active here?", "What's on my plate here?", "Which meetings?" and "My notes".

### Goals · "Default Goal" (default)
Template id `<id>`

```text
### How are the key results moving? ▦ Key Results Open · Done
### Which projects serve it?         ▦ Projects
▸ My notes
```

### Projects · "Default Project" (default; 0.19.0 as designed, not yet pulled)
Template id `<id>`

```text
tabs: Inbox ▦ Inbox · Tasks ▦ Tasks (Open · Waiting On · Done) · Meetings ▦ Meetings (Upcoming · Past)
      · People ▦ People · Documents ▦ Documents                                            Project is this page
## ▸ Project brief   brain-written (0026; "Brief" before 0.19.0)
## ▸ Decision log    brain-written (0026)
gray italic: "The brain writes only inside its toggles: Project brief and Decision log, and Workflow or Repo tasks when you connect work or link a repo."
```

Before 0.19.0 (last pulled 2026-10-21): the gray line first, then the two toggles, "What's on my plate here?", "Which meetings?", "Who's involved?" and "My notes".

### Meetings · "Default Meeting" (default)
Template id `<id>`. Reworked by hand on 2026-10-13.

```text
ℹ️ callout (gray)
   ### Before setting Ready
   ---
   ☐ Attendees linked
   ☐ Project linked
   ☐ Minutes follow the format
   ☐ Minutes checked and corrected
🎙 Notion AI meeting notes block, titled "Meeting @Today"
▸ My notes           (empty)
▸ Tasks
   ▦ Tasks           Meeting is this page
(empty paragraph with a nested empty block)
```

### People · "Default Person" (default)
Template id `<id>`

```text
### Which meetings were they in?     ▦ Meetings    Upcoming · Past
### What are they working on?        ▦ Projects
▸ My notes
```

### Orgs · "Default Org" (default)
Template id `<id>`. Header shows the "Meetings via projects" rollup (page layout).

```text
### Who works there?                 ▦ People
### Which projects?                  ▦ Projects
▸ My notes
```

### Inbox · "Capture" (default)
Template id `<id>`. Empty body; it only sets Kind = Capture on a new row (migration 0005), so a quick capture needs nothing set.

### Domains · the Domain's home (default; 0.19.0 as designed, not yet pulled)
Every view also: Domain contains This page.

```text
▦ Areas (gallery)
tabs: Projects ▦ Projects · Goals ▦ Goals · Tasks ▦ Tasks · Meetings ▦ Meetings · Factories ▦ Factories
      · Documents ▦ Documents · Archive ▦ Closed projects, ▦ Closed goals, ▦ Archived factories
```

### Factories · "Factory" (default, 0.18.0; as designed, not yet pulled)

```text
## ▸ Overview                        brain-written (0113 §6)
### What should happen next here?    ▦ Tasks       board by Status, Factory is this page
▸ My notes
```

### Key Results, Tasks
No template. This is intended: both databases are property-only. (Decisions, Questions and Review, retired in 0.16.0, had none either.) (Concepts, retired in 0.9.1, had none either: their pages are learned Documents now, 0071.)

---

## Improvements

Worked one at a time. Status: `open` · `agreed` · `done` (applied in Notion and the snapshot updated) · `dropped`. Decided in the CC-17 grill session on 2026-10-14; `agreed` items are applied by [migration 0003](migrations/0003-look-pass.md), after which the snapshot above is pulled again.

| # | Template | Problem | Proposal | Status |
|---|---|---|---|---|
| 1 | Meetings | The "Minutes format" callout (§9, Prompt 6b) isn't in the template. The checklist still says "Minutes follow the format", so the format has to live somewhere | Decide where the format lives now: in the AI meeting-notes block's instructions, or a callout again | dropped (template kept as is, 2026-10-14; the format stays in minutes-format.md) |
| 2 | Areas, People | Placeholder callouts print literal "[Summary]", "[Role]" and "[Org]". A callout can't show a property, and the page layouts already show these fields | Remove both callouts | done |
| 3 | Goals | The "Why" callout competes with the brain-owned Why property. Text typed in the callout never reaches the brain | Remove the callout, or replace it with a one-line hint pointing to the property | done: removed |
| 4 | Meetings | Tasks come last, but they're what you act on after a meeting | Order the toggles Tasks, Decisions, Questions | dropped (template kept as is) |
| 5 | Orgs | No Meetings view, although §4 lists "Meetings (through projects)". Notion can't filter through two relations | Add a direct Org relation on Meetings (a schema change, so a new decision), or drop it from §4 | done: Notion-only rollup "Meetings via projects" on Orgs, no schema change |
| 6 | Projects | Nothing on the page says the Brief and Decision log are written by the brain, so your edits there are overwritten on the next sync | Add one muted line under Brief: "Written by the brain. Add your own notes in My notes." | done: gray line after Decision log (the API can't insert above Brief) |
| 7 | All | Linked views named after the database ("Meetings", "Projects", "People") are hard to scan on a long page | Name them by the question they answer, as the Spaces do | done: question-named H3 headings |
| 8 | Meetings | A stray empty paragraph with a nested empty block at the end of the page | Delete it | dropped (template kept as is) |
| 9 | Meetings | The design (§4) and Prompt 6 don't describe the reworked template (checklist callout, AI meeting-notes block, views in toggles) | Update §4 and Prompt 6 to match, once 1, 4 and 8 are settled | done (§4 and Prompt 6 describe the reworked template) |
