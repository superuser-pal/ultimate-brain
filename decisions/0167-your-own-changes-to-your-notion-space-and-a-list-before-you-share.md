# 0167 — Your own changes to your Notion space, and a list before you share

**Status:** Accepted
**Date:** 2026-12-16
**Release:** 0.22.0 (§1 to §4); after 1.0.0, each at its own scope review (§5, §6); no release (§7)
**Amends:** [0022](0022-architecture-changes-repo-first.md) (adds: what you add to your own space is yours and needs no change in the product's repo, §1); [0134](0134-the-databases-you-keep-known-placed-under-an-area-and-read-when-the-brain-can-reach-them.md) §7 (adds: a registered database can be corrected and removed, and one that couldn't be made leaves no entry, §2); [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) §9 (0.22.0 gains §2 and §4, and the manifest also holds views and page sections, §3); [0145](0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md) §6 (adds §5 and §6 to what is pulled after the first month)
**Keeps:** 0022 for the product's own databases, properties, views and templates; [0015](0015-notion-access-via-mcp.md) (the brain's program calls no Notion, until CC-529's decision says otherwise); [0104](0104-product-design-principles.md) §3 (no new database of the product's); [0118](0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) (one test space, no copy of the template); [0138](0138-the-smallest-structure-first-and-a-quote-checked-against-its-passage.md) §1 (the smallest structure first); 0145 §3 (the first month's scope); no new feature before 1.0.0 beyond the planned releases
**Amended by:** —

## Context

On 2026-12-01 the author raised the idea of an agent that shapes your Notion space, checks a page before you share it, and designs new databases. It was to be recorded after 0.19.0 and was not. On 2026-12-16 the author asked for an adversarial review of it, to get a good first version. Two independent reviews ran: one against this repo, one against Notion's current documents. They found:

- **Two faults in what 0.20.0 ships.** A registered database can't be edited or removed: `brain database` has no command for it and `brain config set` refuses the registry. And the skill says to make a database through the Notion connection, with no other way when that fails. This repo's own notes say the local connection has no tool for it, and the end-to-end scenario runs on a stand-in, so it has never been shown on Notion. A failed creation leaves an entry that can't be removed.
- **0022 leaves you no way to change your own space:** every structural change goes through this repo. Yet the check of a live space already calls a property of yours fine.
- **An agent can't see who has access to a page.** No documented tool gives a page's people or their rights.
- **Notion no longer maintains the local connection** and points to its hosted one, which can also make and edit views and change a page's layout.

## Decision

### 1. The product owns its design; you own what you add
- **The product's:** the databases, properties, options, views, templates and page sections it ships. They change as 0022 says.
- **Yours:** what you, or the agent at your request, add to your space: a database, a view, a property. It needs no change in this repo, it is not drift, and an upgrade leaves it in place or asks first.

### 2. A database you keep can be corrected (0.22.0)
- Its Area or Project, title, purpose and write setting can be changed, and its entry can be removed. Removing it touches nothing in Notion and nothing already taken in.
- *Example:* you move Clients from one Area to another. "Your structure" and the next pull both use the new one.
- A database that can't be made is said plainly, with the way to make it by hand, and leaves no half-done entry.

### 3. The description of the Notion space also holds views and page sections (0.22.0)
CC-530's manifest gives each view and page section of the product a fixed key and says it is the product's. What isn't in it is yours. No database of yours, and no id of a real space, enters the file.

### 4. A large Notion space is tested (0.22.0)
A test with thousands of rows shows that reading what changed stays small as the space grows. 0.24.0's limit is for search in a brain of 10,000 notes and doesn't cover this.

### 5. Shape my space (after 1.0.0)
You ask for one change to your space and the agent makes it.
- **What it may change:** a view, added or adjusted, or a property added to a database of yours. One at a time.
- **How:** it shows what the change affects, waits for your yes, writes, reads it back and keeps what undoes it. If you edited the same thing since, undo stops and asks.
- **Left out:** bulk redesigns, deletions, changes of type, moving pages, and any change to the product's databases.
- It needs Notion's hosted connection.
- **Its scope review asks first** whether beta users change their space. Notion's own connection already edits views on request, so this is worth building only for the impact shown, the undo and surviving an upgrade.

### 6. Before you share (after 1.0.0)
You name one page, and the agent lists three things: what is in it that could show something private (pages inside it, views and the databases behind them, relations, mentions, people, files), what it couldn't read, and what to check yourself in Notion's Share menu.
- **It never says that a page is safe,** and it never shares, publishes or changes access.
- *Example:* a page shows only one client's rows. If you share the database behind that view so that it works, the client can open every client's rows. The list names that database.
- For a client it suggests a separate page that holds only copied content.
- **First, a trial in the test space** with a second account as the guest: what a guest sees of a relation, a rollup and a mention that lead to a page they can't open. Notion's documents don't say.

### 7. Architect is left out for now
Architect designs databases **and spaces** for your needs, checked against the Notion architecture the product already has: what exists, where it would live, and which view or module already does the job. It has no release. Until then 0138 §1 and 0134 §7 serve a request for one database at a time. It comes back when the author asks or the beta shows the need.

## Consequences
- 0.22.0 gains CC-629, CC-630 and CC-631, and a paragraph in CC-529 and CC-530.
- `docs/roadmap.md` gains "Before you share" under Trust and privacy, and Shape my space after it. Neither has a row in `build/TASKS.md` until its scope review.
- `docs/v2-ideas.md` holds Architect.
- No new database, property or everyday tool (0104 §3, §5). macOS and Windows behave alike: the registry is the CLI's, and the rest goes through the Notion connection in Claude Code and in Codex.

## Evidence
- The author's answers of 2026-12-16: the repairs, the manifest, the trial and the large-space test in 0.22.0, Shape my space and Before you share after 1.0.0, Architect left out ("ok, i agree"); and that Architect covers spaces too, against the architecture in Notion.
- The registry: `spec/cli/database.md`, `src/commands/database.ts`, `src/commands/config.ts` (`refuseRegistryPath`). Creating one: the fork's brain-connect-notion, `references/databases.md`; `notion/migrations/README.md` ("By hand"); the stand-in, `eval/e2e/lib/connectors.mjs`.
- Notion's documents, read on 2026-12-16: the [local connection's README](https://github.com/makenotion/notion-mcp-server) ("no longer actively maintained or supported"), the [hosted connection's database tools](https://developers.notion.com/guides/mcp/tools-databases-reference), [views](https://developers.notion.com/guides/data-apis/working-with-views) ("Deleting a view cannot be undone through the API"), [sharing](https://www.notion.com/help/sharing-and-permissions) and [linked databases](https://www.notion.com/help/data-sources-and-linked-databases).
