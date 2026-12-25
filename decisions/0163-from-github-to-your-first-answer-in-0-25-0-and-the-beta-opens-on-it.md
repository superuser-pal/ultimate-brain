# 0163 — From GitHub to your first answer in 0.25.0, and the beta opens on it

**Status:** Accepted
**Date:** 2026-12-16
**Release:** 0.25.0 (§1 to §12); 1.0.0 (§13)
**Amends:** [0061](0061-roadmap-and-launch-boundary.md) (one more release before 1.0.0, by explicit roadmap change); [0078](0078-onboarding-and-early-access-in-0-14-0.md) §2, §3 and §5 (the order of setup, what seeding asks for, and what ends setup); [0086](0086-the-brain-works-on-main-and-early-access-requires-gh.md) §3 (the GitHub sign-in comes after the map, not first); [0097](0097-easy-setup-on-windows-and-mac-and-markitdown-required.md) (an install script of ours does the work behind the pasted prompt; MarkItDown is installed with the rest); [0101](0101-where-notion-ai-and-the-brain-each-write.md) §7 and spec/setup.md §13 (setup no longer opens with the two questions on credits and meetings); [0106](0106-beta-on-0-16-x-patches-0-17-0-and-0-18-0-before-1-0-and-the-launch-bar.md) §2 (who is invited), [0144](0144-build-first-one-functional-test-on-0-23-0-the-beta-with-1-0-0-s-candidate.md) §6 and [0145](0145-the-roadmap-in-one-document-1-0-0-is-the-beta-and-the-first-month-after-it.md) §2 (the beta opens on 0.25.0, and 1.0.0 follows it); 0145 §4 (the read-only half of the key context in Notion comes forward); [0118](0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §1 (during the beta, a fix for what blocks a tester ships as 0.25.x)
**Keeps:** the releases to 0.24.0, their order and their checks; Markdown and Git canonical, files and sources on the computer, and only curated knowledge published ([0101](0101-where-notion-ai-and-the-brain-each-write.md)); nothing written without your yes; the backup private and required before setup ends (0086 §2, §4); [0107](0107-the-landing-page-and-wishlist-are-built-outside-this-repo.md) (the landing page, its waitlist and the demo are the author's, outside this repo); the bar for full production (0145 §2); [0104](0104-product-design-principles.md) (no new Notion database without its review); [0134](0134-the-databases-you-keep-known-placed-under-an-area-and-read-when-the-brain-can-reach-them.md) and [0138](0138-the-smallest-structure-first-and-a-quote-checked-against-its-passage.md) (your databases stay yours, the smallest structure first)
**Amended by:** [0164](0164-the-product-is-called-sentina-from-0-25-0.md) (2026-12-16; 0.25.0): §2, §13 and §14: the README, the demo and the beta carry the product's new name, Sentina, and the rename is not among what can wait
**Amended by:** [0180](0180-a-release-s-live-test-takes-at-most-two-hours.md) (2026-12-24; 0.23.0): §13: 0.25.0's check is the live test, `core`, in at most two hours, in place of the short check
**Amended by:** [0181](0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md) (2026-12-24; 0.24.0): §2: `docs/setup.md` is written in Spanish here too, with the README

## Context

An onboarding review of 2026-12-16 made six proposals for what a new user does once the brain is connected. The author answered it with the part that comes before: finding the product on GitHub, installing it, the moment it is ready to use in the desktop app, the moment their knowledge shows in Notion, and the decision to pay for Notion AI or not. They asked for both parts in one version after 0.24.0, which leads to the beta.

What stands in the way today, read on `main` on 2026-12-16:
- The README and `docs/setup.md` send a new user to a terminal, and don't name the desktop apps as a place to use the brain.
- Node, Git, `gh`, Python and MarkItDown are required before anything of the user's is seen, and `gh` needs a GitHub account (spec/setup.md §6.1).
- Setup asks about Notion credits first (§13), asks for 5 to 10 people and 3 to 5 documents (§8.1), and ends on four checks (§10).

## Decision

### 1. The release and who it is for
0.25.0 is **From GitHub to your first answer**. It is for a professional who pays for Claude or ChatGPT and has never opened a terminal, on macOS and on Windows, in English and in Spanish. When that person and a technical one need different things, that person wins; the technical one gets a short block of commands. What doesn't serve §2 to §12 stays out.

### 2. The way in is the README
The README is enough to start with, and the landing page links to its "Start here". It opens with the result, a short demo, what you need, three steps and what happens to your data; how it is built comes after. Success is **a brain that reaches its first answer**, counted only from the setup reports people agree to send. Stars and the waitlist come second, and the complete edition is not mentioned.

### 3. Installing: one pasted prompt, our script
1. The user makes an empty folder, "Brain", opens it in the Claude or the ChatGPT desktop app, and pastes one prompt.
2. The agent runs an install script of ours, one for macOS and one for Windows, with the same result. It installs Node, Git, `gh`, Python, MarkItDown and the CLI together, in a folder of ours where it can, aiming for no administrator password. A piece that can't goes through Homebrew or Apple's tools on macOS and `winget` on Windows.
3. A trial on a clean Mac and a clean Windows PC comes first (CC-605). Until it has passed, no text promises "no password" or "no terminal".
4. A downloadable installer waits until the beta shows that people stop at the prompt.

### 4. "It's ready"
The script checks what it installed, and the agent says so in two lines: the brain is ready on this computer; open a new chat in this same folder and say hello. It names an app restart only when one is needed. In that chat **any first message** goes on with setup: no phrase to remember.

### 5. The first wow: the map, in Notion
The user brings what they have, in any mix: they tell it, they paste what their current AI knows about their work (we give them the prompt for it), or they show a document. The agent proposes their Areas and Projects, with Domains only for two or more contexts; they correct it and say yes, once.
- Text from another AI is cut down to the Areas and Projects the user wants, marked as coming from that AI, and reviewed before anything is saved.
- **"What your brain knows"** is a page in Notion, linked from Home: who you are, your Areas, Projects and people, your rules, where each thing came from, and which parts are filled and which are not started. The brain writes it from the key layer (0116 §4); no new database. The user corrects it by telling the agent. Marks and edits made in Notion stay in the first month after 1.0.0 (0145 §4).

### 6. Then the private copy
The GitHub sign-in comes right after the map: "let's keep a private copy so you never lose this". Until it works, setup says that the brain is on this computer only, and loads nothing more.

### 7. Then one project, chosen well
The user picks the project that matters this week. The agent helps them choose what goes in before anything is loaded, from names, dates and the first part of each file, in three piles with a short reason each: **bring**, **leave out**, **not sure**. The test is whether they will need it again to decide or do something. The user corrects the piles. A file is read in full only after that yes; nothing is deleted or moved. **Files stay on the computer**: Notion gets a page with the summary, what was approved, its Area and Project, and the name of the file.

### 8. The second wow ends setup
Setup ends when the user has a cited answer and uses it in a real task of that week. Today's other checks (tasks, the report, the organisation) run quietly and speak only when something is wrong. The other Areas and Projects wait as "not started", and setup is complete without them. When the outcome comes back, the brain shows the old and the new value and updates after a yes. That comes later and doesn't hold setup open.

### 9. Coming back, and what happened to each thing
During setup, the first message after a break says what was just checked, and offers one next step with its rough length. It claims nothing it couldn't check, and what the user came for goes first. Each thing brought in says where it is: "saved in your brain", "not in Notion yet". Both are for setup only in 0.25.0. Letting the user set that message is for a later version.

### 10. Notion AI, when the need shows
Setup says in one line that everything works without paying and that the user can decide later. The choice comes up at one of three needs: many online meetings, asking from the phone, or work in the cloud with the computer off. The agent gives one recommendation with its reason, the cost and the free way, says that in the cloud and on the phone Notion AI sees only what is published, and doesn't raise it again after a no. Every claim about a plan is checked on Notion's pages and on a real account before it is written.

### 11. The first week
The first weekly review, on request or scheduled, opens with one change the user knows and one action, and says how it is finished. A quiet week says so.

### 12. One routine from your own Notion
Offered after setup, or when the user names a table of their own. First a trial on a few pasted rows; if it helps, the agent asks to read the fields it needs, and nothing else. It reads only, one routine at a time, and the table stays where it is. Reading it live with no copy kept is proven before it is promised.

### 13. The check, the beta and 1.0.0
- **0.25.0's check** is the short check, the setup scenario on a fresh duplicate of the template (`--setup-copy`), and the whole journey run by agents on a clean Mac and a clean Windows PC, in both apps and both languages, with one stop and resume. No person has to finish the journey before the release.
- **The beta opens on 0.25.0.** The invitations (U-28) go out on it, and the testers start from scratch.
- **0.25.x** holds fixes for what blocks them, and no new feature but the one exception of §14.
- **1.0.0** follows, by 0145 §2's bar otherwise unchanged: the complete native run in both agents, with no trust, data-loss or recovery issue open. Full production keeps its own bar.

### 14. If it doesn't fit
§12 is the first to wait for a 0.25.x, then §11. §2 to §10 never do.

## Consequences

- Between the map and the private copy, a brain exists on one computer only. It holds the map and nothing else, and setup says so.
- The order of setup changes, so a brain set up before 0.25.0, or stopped halfway, must keep its finished steps.
- The product takes on an install script for each system, and what it pins has to be kept current.
- 1.0.0 will have been used by people other than the author.
- The release is large. §14 says what gives.

## Evidence

- The author's answers of 2026-12-16, in a grilling session (spelling corrected). Among them: the first wow is "looking at the information arranged in a way that is clear in notion, what the user has as context in their local brain but reflected in Notion"; "this process could be long and exhausting to the user so we must make it so that it can do it by parts"; "remember you have to help them sort what goes into the brain"; on people finishing the journey before the release, "no, they will kick off testing with 0.25.0 from scratch"; on §12, "let's be ambitious, let's put this already in".
- Put to the author in the closing summary and not commented on, so this PR's merge settles them: §14's order, 0.25.x as the beta's fixes, and that the demo is recorded by the author from a script an agent prepares.
- Vendor pages read on 2026-12-16: Claude's desktop app includes Claude Code and needs no Node ([quickstart](https://code.claude.com/docs/en/desktop-quickstart)); Notion's Business seats list monthly credits, and a Custom Agent you set up uses them ([pricing](https://www.notion.com/pricing), [credits](https://www.notion.com/help/buy-and-track-notion-credits-for-custom-agents)); Notion says to use desktop or web to interact with Custom Agents ([Custom Agents](https://www.notion.com/help/custom-agents)).
- Not confirmed: that every tool installs with no administrator password, Git on macOS above all; that asking Notion AI from a phone covers the published pages. CC-605 and CC-612 check them.
- The onboarding review is the author's, outside this repo. Its proposals UX-001 to UX-006 are §8, §8, §9, §9, §11 and §12.
