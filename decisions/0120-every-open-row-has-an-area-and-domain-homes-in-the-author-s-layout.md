# 0120 — Every open row has an Area, and Domain homes in the author's layout

**Status:** Accepted
**Date:** 2026-11-30
**Release:** 0.19.0
**Amends:** [0119](0119-notion-changes-and-the-test-setup-in-0-19-0-the-planned-features-one-version-up.md) §1 (the Alert line asks for an Area on Tasks and Documents, and is added to Meetings, Inbox and Goals) and §6 (the author's Domain home is recorded as the template's); [0113](0113-factories-and-domain-homes-in-0-18-0-the-fourteen-features-in-0-19-0-espanol-in-0-20-0.md) §8 (the Domain home's layout); [0061](0061-roadmap-and-launch-boundary.md) (release scope: an explicit roadmap change after the cutoff, as 0119 was)
**Keeps:** [0105](0105-domains-on-projects-meetings-and-documents-and-domains-without-type.md) (a Domain holds Areas; every other database reaches its Domain through the Area, as a rollup); [0018](0018-notion-tasks-mapping.md) (a mapped tasks database is never required to change); [0022](0022-architecture-changes-repo-first.md); [0104](0104-product-design-principles.md); [0110](0110-the-weekly-row-scheduling-on-mac-and-windows-and-0-16-x-folded-into-0-17-0.md) (the weekly clean-up does safe changes by itself and asks for the rest)
**Amended by:** [0136](0136-sort-home-on-the-top-page-the-areas-buttons-and-a-template-without-example-rows.md) (2026-12-07; 0.20.0): §2's Needs a place leaves Home for the Sort Space, with its views and filters unchanged and its tabs in the order Meetings, Inbox, Documents, Projects, Goals, Tasks

## Context

On 2026-11-30, while rearranging their views (U-52), the author found that the Domains database relates only to Areas and asked whether every item should be forced to carry its Area and Domain, whether a forced relation makes people lose things, and whether the Domain rollup is needed.

The design already has the structure the author wants: a Domain holds Areas only (Areas · Domain, limit 1), and Projects, Tasks, Meetings, Documents, Inbox and Goals each have an Area relation and a Domain rollup through it (0105, 0113 §8). A Domain page is that Domain's home, its views filtered by *Domain contains This page*, which Notion offers only while a database template is edited. Notion can't make a property required.

What was missing: a row with no Area appears on no Domain home and no Area home, so it is lost from the place you look; only Projects, Tasks and Documents had an Alert, and Tasks' and Documents' was satisfied by a Project alone; and the assistant had no signal for a row with no Area. The brain already fills an Area when it is certain: a task's from its projects or Factory (spec/capture-and-review.md §6.5), a meeting's and an ingest's Document's from their projects (0105 §2).

## Decision

### 1. The Area is the one placement every open row should have
A row's place is its Area. Its Domain follows through the rollup and is never set by itself; its Project is not a place. Nothing else (Due, Org, Priority) is part of this rule. A row with no Area is allowed and shown, never refused: Notion can't refuse it, and a guessed Area hides a row better than an empty one.

### 2. "Needs a place" on Home
One view block on Home, one tab per database: Projects, Goals, Tasks, Meetings, Documents and Inbox, each filtered by **Area is empty** and open. **Open** by default: a project not Done or Cancelled and not archived; a goal not archived; a task not Done or Won't Do; a meeting or Inbox row with Brain Status New or Ready, leaving out the Inbox kinds that never have an Area (Catch-up, Weekly); a Document not archived. The contract settles the exact filters. A tab of a module that is off is left out. It sits in both Home variants (Domains on and off).

### 3. The Alert asks for an Area on six databases
The Alert line of 0119 §1 asks for **an Area** on Tasks and Documents (no longer "a Project or an Area"), and is added to Meetings, Inbox (not on Catch-up or Weekly rows) and Goals, asking for an Area. Projects and People keep 0119's fields. It stays yours, derived in Notion; the brain never reads or writes it.

### 4. A "no Area" signal
The assistant's review and the weekly clean-up report an open row with no Area. **When the Area is certain** (the rules above: one Area from its projects or Factory) the brain fills it without asking, as today, and nothing is reported. **Otherwise** the review proposes an Area from the row's projects, people and the notes that mention it, or says it has none to propose, and applies it only with your yes. It is never a recommendation to make up a new Area. Which rows it reads, the signal's name and its recommendations are settled in the contract (spec/assistant.md §3); a write to a Notion-owned Area is a `notion_change`, and a brain-owned one a `set_field`.

### 5. The Domain home in the author's layout
The Domains page template becomes the author's layout of 2026-11-30: the page properties (Areas, Org, Summary), then an Areas gallery (cards with At a glance, not archived), then one tab block: Projects, Goals, Tasks, Meetings, Factories, Documents and Archive. Every view is filtered by *Domain contains This page* (Areas · Domain on Areas, the Domain rollup elsewhere), and built in the template, since *This page* exists only there. Archive lists this Domain's archived Areas, Goals and Projects, and its Done or Cancelled projects. It replaces 0113 §8's stacked sections. The rollup stays: it is what lets a Domain's home list everything without a second Domain relation to keep in sync (0119 §7).

### 6. What it may not do
Add a database, a relation to Domains other than Areas · Domain, an automation or a paid-plan feature; let the brain write Alert or a Domain; refuse or hide a row for having no Area; change a mapped tasks database without asking (0018: it is offered the Alert, as any new property).

### 7. Settled in the contract (CC-436, the author's answers of 2026-11-30)
§2 and §3 left the exact filters to the contract. The author answered, in one round with options and a recommendation:
- **Meetings and Inbox rows count after take-in**, not before: "open" for them is Brain Status **Done** with the Area still empty (the brain took the row in and found no Area), so a fresh capture or a meeting not taken in yet never shows in Needs a place and has no Alert. This replaces §2's default "Brain Status New or Ready".
- **Meetings and Inbox rows are read for the last 90 days only** (Notion's relative date filter in Needs a place; `NO_AREA_RECENT_DAYS` in the signal), so a first review of an older brain doesn't list its whole history. Projects, goals, tasks and Documents have no window.
- **The Inbox kinds left out** are those that never carry a place: Catch-up and Weekly (§2), and Ask (a question; its answer is a report) and Changed (a changed version of a row that already has one).
- **A report has no Area to miss:** the Documents Alert and Needs a place leave out Origin Report. Goals that are Achieved or Dropped count as closed, as Done or Cancelled projects do.
- **The weekly row:** one suggested Area is a tickable item; none or two are one counted line, placed in a session ("place them").
- **How sure a suggestion must be:** one clear lead, else two tied Areas offered together, else none (spec/assistant.md §3.3).
- Needs a place's tabs come in the order of what you most often place: Tasks, Meetings, Inbox, Documents, Projects, Goals.
- **The Domain home's Archive tab** holds the author's three views: closed Projects, closed Goals and archived Factories, in that order, in place of §5's archived Areas (an archived Area is in the Archive Space). Home's block is labelled **Needs a place**, a short label, not a question.

## Consequences

- 0.19.0 gains CC-436 (the contract for §2 to §5), CC-437 (the CLI for §4). CC-432 adds §2 and §3 to migration 0032 and the template; CC-433 records §5 with the author's other views (after U-52); CC-434 adds §4's skill text to its fork release. Each of those rows gets an "Added by 0120" line.
- The Tasks and Documents Alert that CC-430's contract wrote ("a Project or an Area") changes in CC-436.
- The design's §4.1 and views-guide §9a change in CC-436 (the rule) and CC-433 (the views as built).

## Evidence

- The author's question and answers on 2026-11-30: add "Needs a place" on Home; extend the Alert to Meetings, Inbox and Goals; a "no Area" signal that proposes and asks, and fills by itself when certain; 0.19.0; "enforce just the area" (only the Area counts, a task with a Project but no Area has no place); the author's Domain home layout (an Areas gallery and tabs) becomes the template's.
- A screenshot of the author's Domain page, read for its layout only (no names copied).
- Read on 2026-11-30: docs/notion-space-design.md §3, §3.15, §4.1 and §5; spec/assistant.md §3; decisions 0105, 0113 §8, 0119.
