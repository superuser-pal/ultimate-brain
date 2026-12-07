# 0122 — The 0.19.0 template is made again from the author's space, emptied

**Status:** Accepted
**Date:** 2026-11-30
**Release:** 0.19.0
**Amends:** [0084](0084-the-notion-template-is-the-authors-emptied-space-with-example-rows.md) §2 last bullet and [0118](0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §6 step 6 (for 0.19.0, the published template is made again from a copy of the author's space, by 0084 §1 and §2, not by applying the release's migration to it); 0118 §7 (one more copy, once); [0119](0119-notion-changes-and-the-test-setup-in-0-19-0-the-planned-features-one-version-up.md) §6 (the author's views reach the template this way)
**Keeps:** 0084 §1 to §4 (the copy, the scrub list, the coordinator's read-only scan, the Example rows and their guard); [0022](0022-architecture-changes-repo-first.md) (the repository is the record: the copy is made only after the layout is recorded, and is checked against it); [0038](0038-delivery-lanes-and-release-gates.md) (nothing personal is published); 0118 §2 to §5 (migration 0032 is written whole and tested on the test space by the end-to-end run); [0104](0104-product-design-principles.md)
**Amended by:** [0136](0136-sort-home-on-the-top-page-the-areas-buttons-and-a-template-without-example-rows.md) (2026-12-07; 0.20.0): §1's copy is emptied and not seeded with Example rows, and its Template version line reads 0033

## Context

The author rebuilt the 0.19.0 views and page layouts by hand in their own space (U-52). That covers the Domain home, the Area and Project pages as one tabs block, Home's tabs, and Home's Documents views Recents and Favorites. Most of it can't be made through Notion's API: a view filtered by *This page* exists only while a database template is edited, and tabs are made by hand (docs/notion-space-design.md §4.1).

Since 0084 §2, a release's migration is applied to the published template as to any space, and 0118 §6 step 6 keeps that order. Applied that way, the work would be done a second time, by hand, on the template. On 2026-11-30 the author proposed making the template again by duplicating their own space and deleting its data, which is how 0084 made it the first time.

## Decision

### 1. 0.19.0's template is made by 0084 again
After 0.19.0 is released (0118 §6 step 6), the template is rebuilt as 0084 §1 and §2 built it: the author duplicates their space inside their one workspace, the copy is emptied and scrubbed by 0084 §2's list, and notion/TEMPLATE.md's "Building and updating the template" steps are followed. On top of that:
- **Part A of migration 0032:** whatever the copy lacks is applied by API, with read-backs, as the migration says.
- **The Example rows** of notion/template-examples.md are seeded, at their 0.19.0 count.
- **The template's own pages** are put back: the top page and its "Start here" callout, First things first, the System callout, and the Template version line at 0032 (docs/notion-space-design.md §5, §10).
- **What only the author's space has on its pages,** such as a Home callout that links the author's own Domains, becomes the template's version from the design.

With the author's yes, the agent empties the databases through the API (every row, then the copy's trash) and seeds the rows. The scrub items the API can't reach stay on 0084 §2's by-hand list.

### 2. Migration 0032 stays whole
Every other space reaches 0.19.0 through migration 0032: the beta testers' spaces, the test space, and the author's own space (U-53). The end-to-end run tests it on the test space (0118 §5). This decision changes only how the template is made, so CC-432 and CC-433 still write Part A and Part B in full.

### 3. The copy matches the repository
The copy is made only after CC-433 has recorded the author's layout in the design and the views guide. It is checked against them: properties and options by API, views and tabs by the author's read-back list, as migration 0032's Verify says. A difference is fixed in the copy, or recorded in the repository before the copy is published. Then 0084 §2's scan runs until it finds nothing. It also checks that no mention, link or synced block points outside the copy. The copy is published only after a clean scan and the author's yes.

### 4. The link
The published page and its link are kept where Notion allows it: the copy's pages are moved under the published page, and its old pages are trashed. If Notion doesn't allow it, the new link replaces the old one in README.md, spec/setup.md, notion/TEMPLATE.md, docs/vision.md, docs/notion-space-design.md, and the setup skill's reference (in 0.19.0's fork release, or the next one).

### 5. One copy, once
0118 §7 allows one kind of copy, for setup. This decision adds one more: a single copy of the author's space for 0.19.0's template. No connection or token is added. The existing connection is shared with the copy for the emptying, the seeding and the scan, and is removed once the template is published. From 0.20.0, 0118 §6 applies again (a release's migration is applied to the template), unless a release's scope review decides to copy again and records it.

## Consequences

- 0.19.0 gains two rows, both after the release:
  - **U-54:** the author makes the copy and does 0084 §2's by-hand scrub items, then says yes to emptying it and to publishing it.
  - **CC-443:** the agent empties, seeds and restores the copy, compares it with the repository and scans it, then updates notion/TEMPLATE.md (and the link, if it changes).
- 0118 §6 step 6's "one author's task per release" becomes U-54 for the template and U-53 for the author's own space.
- CC-433 records Home's Documents views Recents and Favorites, and the Favorite checkbox on Documents, from the author's answer of 2026-11-30 (0119 §6). Favorite is the user's and Notion-only: the brain never reads or writes it.

## Evidence

- The author's proposal and answer on 2026-11-30, in the coordinator's session. They proposed duplicating their space and deleting its data "to avoid overwork". They were shown the costs and the risks: the migration is still needed, the example rows, leftover personal content, links and synced blocks that point outside the copy, the template's own pages, and the link. They chose "Duplicate mine". Nothing from the author's space is written here.
- 0084 (the template was made this way the first time, with its scrub list and scan); docs/notion-space-design.md §4.1 (*This page* exists only in a template being edited; tabs are made by hand); 0118 §6 and §7; notion/TEMPLATE.md.
