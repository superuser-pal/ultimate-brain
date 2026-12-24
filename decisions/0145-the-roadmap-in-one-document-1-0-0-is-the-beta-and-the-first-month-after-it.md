# 0145 — The roadmap in one document, 1.0.0 is the beta, and the first month after it

**Status:** Accepted
**Date:** 2026-12-10
**Release:** 1.0.0 (§2); the first planned set after it (§3 to §5); the rest is direction and holds from this date
**Amends:** [0144](0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §6 and [0106](0106-beta-on-0-16-x-patches-0-17-0-and-0-18-0-before-1-0-and-the-launch-bar.md) §6 (1.0.0 no longer waits for testers: their bar moves to full production) and 0106 §7 (1.0.0 is the beta, not the launch); [0116](0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §9 (the order after 1.0.0, and what "other agent frameworks" leaves out); [0061](0061-roadmap-and-launch-boundary.md) (the launch comes after 1.0.0); [0138](0138-the-smallest-structure-first-and-a-quote-checked-against-its-passage.md) §3 (the pipeline starter is dropped)
**Keeps:** the releases to 1.0.0, their order and their checks (0142 §7, 0144 §1 to §5 and §7); [0125](0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md)'s answer that 0.21.0 shows the key context with no change in Notion, and its local server for Claude Desktop only; 0116 otherwise (one person's context system; no companies, teams, hosting or second interface before 2027-05-27; the key layer of §4; the business boundary of §10); [0101](0101-where-notion-ai-and-the-brain-each-write.md) §4 (an edit in Notion to a brain-owned value is asked in the session); [0096](0096-one-place-to-decide.md) (you decide in the session); [0123](0123-the-access-layer-and-connected-sources-join-0-20-0.md) §5 (no export in the Open Knowledge Format); [0104](0104-product-design-principles.md) (no new Notion database without its review)
**Amended by:** [0163](0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) (2026-12-16; 0.25.0): §2: the beta opens on 0.25.0 and 1.0.0 follows it; §4: the read-only page comes in 0.25.0
**Amended by:** [0167](0167-your-own-changes-to-your-notion-space-and-a-list-before-you-share.md) (2026-12-16; after 1.0.0): §6: Before you share and Shape my space join what is pulled after the first month

## Context

0142 and 0144 set the road to 1.0.0 and left open what comes after it. The roadmap had become a chain of amendments in `docs/vision.md`, and nothing showed what the product already does against what it aims at.

The author asked for one document with the vision, the pillars, the capabilities and the roadmap, then answered a grilling session on 2026-12-10. The answers that decide something (spelling corrected):

1. **The frame:** four groups to steer by, fifteen pillars to measure.
2. **The user:** "We are still targeting CEOs, project managers, knowledge workers." They use coding agents and apps, "some even plug in their own Hermes or other frameworks. Here it is context management, not where they use it, where the focus is."
3. **The focus:** "Upkeep and doing are key, reach nice to have. Privacy, more relevant when we have full release."
4. **1.0:** "1.0 is beta release. I will let you know when we go full prod."
5. **Upkeep:** current, lean and hands-off, "plus a way to have key context in Notion from the local brain", for the user "to review and confirm that what they find in Notion is the valuable context for them to be strategic around". First one way, then: "it should be able to flow back from Notion, but how, if we don't want to be checking all the time".
6. **The pace:** three months with both focuses, then: "perhaps we shorten to 1 month and then we will pull".

## Decision

### 1. One document
[docs/roadmap.md](../docs/roadmap.md) holds the pillars, the capability map, the road to 1.0.0 and what follows. It replaces the roadmap sections of `docs/vision.md`, which keeps the product's intent. Each release's planning task brings it up to date. The pillars are a way to measure and choose; they add no gate to a task or a PR.

### 2. 1.0.0 is the beta
- **1.0.0-rc.1** is cut as 0144 §6 says. U-31, U-32 and the complete native run (CC-186 with CC-206) are done on it.
- **1.0.0** is cut from a candidate that passed the complete native run in both agents, with no trust, data-loss or recovery issue open. It waits for no tester. The invitations (U-28) go out on 1.0.0, and the testers use it.
- **Full production** is a later release, on the author's call. The bar of at least 3 testers who completed setup with no developer help and used the brain for 2 weeks, with no such issue open, moves to it.

### 3. The first month after 1.0.0
Its focus is Upkeep and Doing together. It holds the key context in Notion (§4), work prepared in another tool (§5), and what the beta shows is needed for the context to stay current, lean and hands-off. Its scope is closed when it is planned. It is planned by its own scope review (0061), which makes its rows; this decision makes none.

### 4. The key context in Notion
You see in Notion what the brain treats as key (0116 §4's key layer), and confirm or correct it there.
1. The brain writes it, and its content stays canonical in Git.
2. **A mark** that an item is still key, or no longer is, applies at the next run with no question, as the weekly row's ticks do.
3. **Changed wording** is picked up by the next run and asked once in your next session, because the brain can't tell your edit from an AI's (0101 §4).
4. **You never have to check whether it arrived.** Each item shows its state: waiting for the brain, needs your yes, or in the brain with its date. What gets stuck is named in the weekly row.

How it is shown, the names of the states and which existing database or page carries it belong to its contract.

### 5. Doing: the agent prepares, you send
Doing means agents finish work you hand them, using your context. It does not mean that the brain plans or runs your week. In the first month an agent leaves its work in another tool as a draft. It sends nothing, with or without a yes.

### 6. After the first month, work is pulled
There is no fixed horizon. The next set is pulled from `docs/roadmap.md`'s ordered table and closed at its own scope review. Trust and privacy come first, to get ready for full production.

### 7. Agent frameworks
0116 §9 leaves out building for and supporting Hermes, OpenClaw and others. It does not mean that a user may not connect their own: the way in should be open to any agent, under the same rules (reads under the eligibility rule, writes only as captures). No release is set for it, and 0.21.0's server stays as planned. How fast those frameworks develop is watched first.

### 8. Dropped
The coordination profile for several agents, the pipeline starter and the Open Knowledge Format export leave the backlog. The first two come back only if the author asks; the export, if an app asks for the format (0123 §5).

### 9. Not decided here
When full production comes, its version number and what privacy it needs. Whether the announcement of 0106 §7 goes out with 1.0.0 or with full production. How we will know that the first month worked. Dates for any release.

## Consequences

- People outside use the product one step sooner: on 1.0.0, not before it.
- 1.0.0 will have been used by nobody but the author when it is released. The README must keep saying that it is a beta.
- Two focuses in one month is a lot. The closed scope is what protects it, and the month's scope review cuts what doesn't fit.
- Upkeep is a focus with few parked ideas behind it: most add or organise knowledge, and none retires it. Its scope review starts from the beta's evidence and from 0.23.0's learning loop.
- `docs/vision.md` loses its release history. It stays in the decisions, in `build/TASKS.md`'s log and in Git.

## Evidence

- The author's answers of 2026-12-10, quoted in Context.
- The capability map: `src/commands/` at `v0.19.0` and on `main`, the 15 skills of `brain-v1.14.5`, the specs, and the product reading of 2026-12-10 that 0142 rests on. That reading gives the scores.
- What exists for §4: an edit to a brain-owned property is found by the three-way comparison and asked in the session (0101 §4); the weekly row's ticks are applied by a catch-up (0110 §4). What doesn't: text edited inside a brief is not read back (`docs/notion-space-design.md` §2), and no item shows whether the brain has taken an edit.
- Not checked: the size of the first month.
