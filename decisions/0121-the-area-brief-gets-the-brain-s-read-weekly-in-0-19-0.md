# 0121 — The area brief gets the brain's read, weekly, in 0.19.0

**Status:** Accepted
**Date:** 2026-11-30
**Release:** 0.19.0
**Amends:** [0041](0041-review-makes-notes-reviewed.md) (the area Brief gains a part the brain writes once a week, beside the lists rebuilt on every change); [0061](0061-roadmap-and-launch-boundary.md) (release scope: an explicit roadmap change after the cutoff, as 0119 and 0120 were); [0119](0119-notion-changes-and-the-test-setup-in-0-19-0-the-planned-features-one-version-up.md) (0.19.0 holds one more change)
**Keeps:** [0003](0003-proposal-review-flow.md) and [0096](0096-one-place-to-decide.md) (a change to your knowledge is applied only with your yes, in the session); [0077](0077-trust-repair-in-0-13-0.md) (the one eligibility rule decides what a view may show); [0110](0110-the-weekly-row-scheduling-on-mac-and-windows-and-0-16-x-folded-into-0-17-0.md) (the weekly review run and its clean-up); [0113](0113-factories-and-domain-homes-in-0-18-0-the-fourteen-features-in-0-19-0-espanol-in-0-20-0.md) §6 (a brain-owned text on a page, replaced and never read back, as a Factory's Overview); [0120](0120-every-open-row-has-an-area-and-domain-homes-in-the-author-s-layout.md); [0104](0104-product-design-principles.md)

## Context

On 2026-11-30, while making their Area page as minimal as they could (U-52: the Domain and At a glance in the heading, the rest of the properties in collapsed groups, one tab block for the Area's work, a brief toggle at the end), the author asked to bring back an area brief with the most important highlights of the area, a recommendation for how it is organised, the state of its clean-up and other things worth knowing from the brain, and asked when it would be updated.

The area Brief exists (0041, schema §16.3): a view `brain views` rebuilds whenever knowledge in the area changes, published into the "Brief" toggle heading of the area page. It holds only lists the CLI can compute: projects, recent decisions, open questions and risks, documents. Highlights, a recommendation and a clean-up state are judgements, written by a model, and they mean something over a week, not after each catch-up. The weekly review run already reads the whole brain once a week and its clean-up already knows what it did and what waits (0110).

## Decision

### 1. Two parts in one Brief
The area page's Brief holds two parts. **The facts**, as today: the lists of schema §16.3, rebuilt on every change and published with the next publish. **The brain's read**, new, first in the Brief: a dated part the brain writes.

### 2. What the brain's read holds
For each Area, as of its date: the area's **highlights** (what moved, what matters now; a few lines at most); **one recommendation** for how the area is organised (for example two projects that are one, a project that belongs to another Area, an Area that could be archived), or none; the **clean-up state** of this Area from the week's clean-up (what was cleaned, what waits for you). The contract settles the exact sections, their caps, and which other lines earn a place (for example open rows waiting on you), with the author's answers, asked in one round with options and a recommendation.

### 3. When it is written
**Once a week, by the weekly review run**, scheduled or attended, for every Area that is not archived; an Area with nothing new keeps last week's read with its date. **On request**, in a session ("refresh this area's brief"). Never by a catch-up: the facts change on every publish, the read doesn't. The date it shows is the run's.

### 4. Who owns it
The brain. Like a Factory's Overview (0113 §6), it is replaced whole and **never read back**: an edit in Notion is lost at the next write. A recommendation is only words: nothing it suggests is applied without your yes in a session (0003, 0096), through the actions that already exist (a proposal, a `set_field`, a merge). It uses only what the eligibility rule lets a view show (0077); it is navigation, never evidence.

### 5. Where it lives
In Git beside the facts, so the brain and the end-to-end run can read it, and in the area page's Brief toggle heading, which the publish already fills (cli.md §5.14.4). Whether the toggle keeps its name "Brief" (recommended: nothing changes for existing pages) or is renamed is a line the contract settles with the author. No new property, database or view.

### 6. What it may not do
Add a database, a property, an automation or a paid-plan feature; write on a catch-up; read back what is on the page; apply a recommendation without a yes; show what the eligibility rule withholds; write into any page but the Area's own Brief.

### 7. Settled in the contract (CC-439, the author's answers of 2026-11-30)
§2 and §5 left these to the contract. The author answered in one round, with options and a recommendation:
- **Highlights:** up to three lines.
- **The other lines:** Waiting on you, Gone quiet, Next deadline and Goals, each computed by the CLI. Gone quiet uses the assistant's `project_stalled` rule (21 days), so there is one rule for it. Waiting on you counts meetings to review, tasks overdue and proposals waiting. A row that needs a place has no Area, so it stays in Home's Needs a place (0120 §2).
- **The clean-up state:** counts only (cleaned, and waiting for you in this week's review). The details stay in the Weekly row.
- **The toggle's name:** the author's, **Area brain brief**. The project page's toggle is the author's **Project brief**, the same rule for the same publish. A page not yet through migration 0032 keeps its "Brief" toggle, and the publish finds it.
- **Where the read is kept in Git:** a file of its own beside the facts, `areas/briefs/<slug>.read.md` (spec/schema.md §16.3.1). `brain views` leaves it as it is.

## Consequences

- 0.19.0 gains CC-439 (the contract for §1 to §5) and CC-440 (the CLI). CC-432 adds the Brief toggle to the Areas page template and the Example Area in migration 0032 if the contract says so; CC-433 records the author's Area page with U-52's views; CC-434 carries the skill text (the weekly review run writes the read; the session refreshes it on request). Each of those rows gets an "Added by 0121" line.
- The weekly review run does a little more work per Area; the contract names its cost and its cap.
- The end-to-end run (CC-426) gains a scenario: a weekly run writes each Area's read, a catch-up leaves it as it is.

## Evidence

- The author's request and answer on 2026-11-30, in the coordinator's session: the area brief with highlights, an organisation recommendation, the clean-up state and other important things from the brain; asked when it updates; given the two parts and the weekly answer with a recommendation of 0.20.0, the author chose 0.19.0 ("0.19.0 add it to the plan"). The author's Area page was shown as a screenshot; nothing from it is written here.
- schema.md §16.3 and cli.md §5.14.4 (the area Brief and its toggle), connected-workflows.md §9.1 (the Factory Overview's pattern), 0110 (the weekly review run and its clean-up).
