# 0164 — The product is called Sentina, from 0.25.0

**Status:** Accepted
**Date:** 2026-12-16
**Release:** 0.25.0
**Amends:** [0163](0163-from-github-to-your-first-answer-in-0-25-0-and-the-beta-opens-on-it.md) §2, §13 and §14 (the README, the demo and the beta carry the new name, and the rename is not among what can wait); [0095](0095-the-skills-repo-has-its-own-readme.md) §1 and §3 (the skills repository's README names Sentina; the repository's own name is settled in U-59); [0116](0116-a-personal-context-system-the-key-layer-and-the-access-layer-in-0-20-0.md) §10.1 (Sentina is the product's name, no longer only its publisher's)
**Keeps:** every release, its order and its check; 0116's direction, open core and business boundary (§10.2 to §10.5); [0107](0107-the-landing-page-and-wishlist-are-built-outside-this-repo.md) (the landing page and commercial pages are the author's, outside this repo); the MIT licence and the credits of others' work
**Amended by:** —

## Context

The product is Ultimate Brain, and Sentina is the author's agency, which publishes it. The author wants one name at the launch. The beta opens on 0.25.0 with people who start from scratch (0163 §13), so a name changed there is the only one they meet. Changed later, they would have to learn two.

## Decision

### 1. The name
The product is **Sentina**, the personal context system. The first line people read: "Sentina is your personal context system. It keeps what you know in your brain." Its web address is sentina.net. The agency becomes a service within Sentina; that service's name and offer stay outside this repo.

### 2. What changes: what people see
The README, guides and privacy text; the messages of the program and of the local server; the package people install; the Notion template and the text in its pages; the files a new brain starts with; the skills' text where it names the product; the names and pages of the two repositories.

### 3. What stays
- **The words people use:** the `brain` command, "my brain", "set up my brain", and the names of the skills.
- **What an installed brain depends on:** the `ultimate-brain:` markers in a brain's files, the settings and log folders, the scheduled jobs' identifiers, the label of a token already saved, the names in recorded skill snapshots, and the retired plugin's ids. Changing one would break or lose something for no gain to the reader.
- **The past:** decisions, `build/HISTORY.md`, published changelog sections, migrations already released and research keep the old name. No file is renamed for it.

### 4. A brain that is already installed keeps working
The old and the new package both provide the `brain` command, so the move from one to the other is tried on both systems before it is built (CC-619). After it, the same brain folder, settings, schedule and saved token work with nothing set up again. The old package stays on npm with a notice that says where to go, and is never removed. An existing Notion space gets the new name through a migration, with the user's yes, and only in text the product wrote.

### 5. When
Inside 0.25.0, before the README (CC-615), the demo (U-57) and GitHub's page (U-58), so each is made once. It is not among what can wait for a 0.25.x (0163 §14).

### 6. Before anything is published under the name
The lawyer's answer is had in writing, with the countries and the kinds of product it covers (U-59). Planning and building don't wait for it. Everything that goes out under the name does: the package, the guides, the files of a new brain, the skills, the Notion template and the renamed repositories. `main` is always releasable, so CC-616 and CC-620 to CC-622 merge only after it; CC-615, U-57 and U-58 follow them.

## Consequences

- The old name stays visible in a few technical places, such as a settings folder. CC-619 lists each with its reason, and a check stops the old name from coming back anywhere else.
- Two package names exist on npm for good.
- Releases to 0.24.0 ship as Ultimate Brain.
- The author's material outside this repo has its own change, which the author does.

## Evidence

- The author's answers of 2026-12-16: Sentina is the product and the agency a service within it; only what people see changes, inside 0.25.0, before the README and the demo; "the webadress is sentina.net".
- The author's lawyer, the same day, as the author reported it: "Sentina.net is available". The answer doesn't say which countries or kinds of product it covers, which is why §6 asks.
- Put to the author before they chose, from a web search of the same day: sentina.ai is live under this name, in security for AI agents; in Spanish, "sentina" is a ship's bilge and, figuratively, a filthy place. The trademark registers were not read by the agent.
- On the same day npm had no package called `sentina`, and the GitHub account `sentina` belonged to someone else.
- §6 and the sentence in §5 on what can wait were proposed in this PR, so its merge settles them.
