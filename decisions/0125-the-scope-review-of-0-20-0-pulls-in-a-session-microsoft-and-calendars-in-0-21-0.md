# 0125 — 0.20.0's scope review: connected sources are pulled in a session, Microsoft and calendars wait for 0.21.0, and three features are narrowed

**Status:** Accepted
**Date:** 2026-12-02
**Release:** 0.20.0 (§1, §2, §4, §5); 0.21.0 (§3); 0.22.0 (Español, §6)
**Amends:** [0123](0123-the-access-layer-and-connected-sources-join-0-20-0.md) §2 (pulled in a session only in 0.20.0; the first apps), §3 (the secure store recorded, not built), §8 (what is reused), §10 (the cut line applied) and §11 (Español in 0.22.0, 1.0.0 after it); [0112](0112-0-18-0-fourteen-features-and-espanol-in-0-19-0.md) §1 (nothing to build for loading "My rules") and §11 (Loose ends narrowed); [0118](0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §1 (the planned sets are 0.20.0, 0.21.0, 0.22.0 and 1.0.0)
**Keeps:** every other rule of 0112 and 0123, including 0123 §1's waves (the author kept the upgrade guard of §6 in wave 2); [0015](0015-notion-access-via-mcp.md) (the brain's program calls no app); [0051](0051-unattended-catch-up-and-schedules.md) as amended; [0077](0077-trust-repair-in-0-13-0.md); [0104](0104-product-design-principles.md); 0106 §5 and §6 (Español's rules and the release-candidate bar)
**Amended by:** [0134](0134-the-databases-you-keep-known-placed-under-an-area-and-read-when-the-brain-can-reach-them.md) (2026-12-06; 0.20.0): the scheduled catch-up also reads the marked rows of your connected Notion databases and queues them; Gmail, Drive, Sheets and Slack stay session-only (§1)
**Amended by:** [0137](0137-scheduled-runs-sign-in-from-the-secure-store-and-nothing-wakes-the-computer.md) (2026-12-07; 0.20.0): §4's secure-store rule is built for the first secret, the `claude setup-token` token of Q3, kept in the Keychain or the Credential Manager and read only by `brain run-due`
**Amended by:** [0141](0141-the-tag-is-checked-on-every-pull.md) (2026-12-07; 0.20.0): the tag check runs on every pull, not only the first one under a source rule (§2)
**Amended by:** [0142](0142-0-20-0-re-cut-as-trusted-runs-with-an-access-slice-and-the-releases-to-1-0.md) (2026-12-10; 0.20.0 to 0.24.0): §2: of the first apps, 0.20.0 tests Gmail, and Drive, Sheets and Slack wait for 0.21.0; §6: Español ships in 0.24.0 and 1.0.0 follows it; Q5's upgrade guard ships in 0.21.0 with your own skills
**Amended by:** [0150](0150-a-pulled-message-is-known-by-its-key-and-the-scheduled-pull-waits.md) (2026-12-15; 0.21.0): §1 and §3: the scheduled pull from an app moves from 0.21.0 to 0.23.0
**Amended by:** [0151](0151-teams-and-google-calendar-are-pulled-from-a-place-you-name.md) (2026-12-15; 0.21.0): §2 and §3: Teams (a channel or chat you name) and Google Calendar (a calendar you name) come in 0.21.0; Outlook mail, Excel with OneDrive and Outlook calendar move again, with no release
**Amended by:** [0152](0152-the-local-server-s-contract-three-marks-names-pass-captures-wait-and-the-version-range.md) (2026-12-15; 0.21.0): §7: the desktop extension refuses only a version outside the range the brain's skills accept
**Amended by:** [0155](0155-slack-is-pulled-from-a-channel-you-name.md) (2026-12-15; 0.21.0): §2: Slack's tag is a channel you name, in place of your saved items

## Context

0112 §15 and 0123 §10 open 0.20.0 with fourteen checks, then one scope review on every To settle line of 0112 and 0123 and on 0116 §7's questions (CC-376). Agents ran the checks on 2026-12-02, from the code at CC-450's head, two model runs in synthetic brains, and the vendors' current pages read that day, with no new connection or token (0118). Their answers and evidence are in CC-376's PR (#550).

Four answers bear on 0123's rules:
- **Unattended connectors (check 8).** In Claude Code, the claude.ai connectors (Google Workspace, Microsoft 365, Slack) load in `claude -p` only under a claude.ai subscription sign-in. They don't load with `claude setup-token`, an API key, or `--bare`, which Anthropic says will become `-p`'s default. That sign-in ends on a date that use doesn't move. Whether Codex's apps and plugins work in `codex exec` is unconfirmed, and OpenAI recommends API keys for automation, under which some plugins aren't available. So the unattended pull can't be shown to work the same in both agents: 0123 §10's cut line applies.
- **Tags and Microsoft (checks 8, 9).** Only Gmail labels are confirmed as a tag a connector filters on. Calendar colour is not a filter even in Google's own API. Teams has no tag the API filters on. Outlook, Teams and Excel have no confirmed Codex path, and Teams needs a work account with tenant consent. Codex lists no calendar plugin.
- **Covered already (checks 1, 3, 12, 14).** Both agents' unattended runs apply "My rules" (a marker rule was applied by `codex exec` and by `claude -p`). The product holds no secret. Meetings not marked Ready are already counted for each Area in its weekly read. Missing linked-repo paths and parts of 0123 §8's other checks are already made.
- **The upgrade (check 13).** `brain upgrade` overwrites a committed edit to a product skill without saying so.

The author answered the review's eighteen questions on 2026-12-02 and accepted the defaults of the lines left to their contracts.

## Decision

### 1. Connected sources are pulled in a session in 0.20.0
- The agent pulls what you tag at a session's catch-up or when you ask ("pull my tagged mail"), in Claude Code and in Codex, through each app's connector, as 0123 §2 says.
- No scheduled run pulls from an app in 0.20.0. The catch-up job's write list holds no pull, so a scheduled run needs no claude.ai connector and can use `claude setup-token`.
- This settles 0123 §2's "how often each kind is pulled": in a session, at catch-up and on request.
- **The unattended pull moves to 0.21.0** by 0123 §10's cut line, with check 8's evidence. It ships there only if its checks show it works the same in both agents, unattended, on macOS and on Windows. Otherwise it moves again, the same way.

### 2. The first apps, and a tag a connector must honour
- **0.20.0 pulls:**
  - Gmail, by a label you name;
  - Google Drive and Sheets, by a folder you name;
  - Slack, by your saved items.
- **A database of yours** may be a Notion database or a Google Sheet. Mapping an Excel workbook waits with Microsoft.
- **The first-pull tag check.** The first pull under a source rule checks that every item the connector returned carries the tag. If one doesn't, the rule is refused with "this connector can't filter by your tag", and nothing untagged is read further or kept. This keeps 0123 §2's "Nothing untagged is read" while filtering through Drive's and Slack's connectors is unconfirmed.
- **Outlook, Teams, Excel and both calendars move to 0.21.0** by the cut line, with checks 8 and 9's evidence. Each ships there only once a check shows a path in both agents and a tag its connector filters on. Teams may need a signal other than a tag (a chat or channel you name), and a calendar may need a word in the title or a calendar you name. Those rows settle it.

### 3. 0.21.0 holds what moved
- 0.21.0 holds the unattended pull (§1) and the Microsoft and calendar kinds (§2), each opened by its own checks, from the vendors' pages of the day, with no new connection or token (0118).
- Each check that fails moves its part again by an amendment.

### 4. Three features are narrowed (the checks show them covered)
- **0112 §1:** nothing is built so that a scheduled run or the Claude sub-agent loads "My rules"; check 3 shows both agents apply it. The contract names Codex's `project_doc_max_bytes`, and `brain lint` warns as `AGENTS.md` nears it.
- **0123 §3:** the product holds no secret in 0.20.0 (check 12), so the secure-store rule is recorded for the first secret and not built. The switches and the brain's secret scan are built as planned.
- **0123 §8:** missing linked-repo paths come from `brain repo`'s health check as it is. A fact in two homes, a gap and a long note extend weekly corrections, reflection's `shared_ground` and `recurring_term`, and lint's `note-size`, and are not built a second time. Only three checks are built new: a note citing a replaced source version, repos on disk not in the map, and project notes that disagree with the repo's docs.

### 5. Loose ends are narrowed (0112 §11)
- Your week's Loose ends counts **Inbox rows left New**, which nothing counts today (check 1), and **meetings with no Area** not marked Ready.
- A meeting with an Area stays in its Area's weekly read only, so nothing is said twice, as §11 asks.

### 6. Español in 0.22.0, then 1.0.0
- The cut line moves Español one version up behind what moved (0123 §10). **0.22.0 is Español**, 0106 §5 word for word, translating the texts of 0.18.0 to 0.21.0.
- **1.0.0 is cut after 0.22.0**, its bar (0106 §6) and soft launch unchanged.
- 0118 §1's planned sets are 0.20.0, 0.21.0, 0.22.0 and 1.0.0.

### 7. The other answers
Every other answer took the review's recommendation and changes no rule. Each is written into the row it binds (CC-377 to CC-382, CC-451 to CC-457):
- scheduled jobs offered `claude setup-token`, with a sign-in failure as a keyed run problem;
- the desktop extension bundles the server with the CLI's modules and refuses a version mismatch;
- the upgrade guard stays in wave 2, as 0123 §6 planned;
- a context pack is a file per destination plus a short form of at most 1,500 characters, uploaded by hand;
- the MCP server is for Claude Desktop only;
- the key layer is shown in `brain status`, in the session and in one weekly header line;
- one system scheduler entry, with a local run log per computer;
- the three marks apply to documents you didn't write, pulled files included, not email or chat;
- an expectation is an Action in the week of its date, through the tracked-question answer path;
- a report is stale by a note-level hash;
- your own forecasts are not offered for tracking;
- a kept "Think it through" result is a report;
- Factories add no report subject or weekly line.

The author accepted the defaults of the 37 lines left to their contracts. They are listed in CC-376's PR.

## Consequences

- `build/TASKS.md`:
  - the 0.20.0 section gains the scope review's paragraph, and CC-377 to CC-382 and CC-451 to CC-457 grow by the answers that bind them;
  - a 0.21.0 section holds CC-461 (the unattended pull) and CC-462 (Microsoft and calendars);
  - Español becomes 0.22.0, with CC-354 and CC-411 (Release 0.22.0, a Moved line) and U-40;
  - the release sequence and the cutoff paragraph name 0.22.0, and 1.0.0 follows it;
  - a status line.
- `docs/vision.md`, `docs/v2-ideas.md` and `AGENTS.md` name the new order.
- "Amended by 0125" lines in 0112, 0118 and 0123.
- No spec, CLI, skill, template, Notion or CHANGELOG change in this decision's own PR.

## Evidence

- The checks of 2026-12-02, in CC-376's PR (#550):
  - check 3's two runs (`codex exec` and `claude -p`, each printing the marker rule's word);
  - check 8's and 9's vendor pages: [Claude Code MCP](https://code.claude.com/docs/en/mcp), [authentication](https://code.claude.com/docs/en/authentication), [headless](https://code.claude.com/docs/en/headless), [Codex non-interactive](https://learn.chatgpt.com/docs/non-interactive-mode), [Codex plugins](https://learn.chatgpt.com/docs/plugins.md), [Codex auth](https://learn.chatgpt.com/docs/auth), [Microsoft 365 connector](https://claude.com/docs/connectors/microsoft/365), [Gmail `search_threads`](https://developers.google.com/workspace/gmail/api/reference/mcp/tools_list/search_threads) and [Calendar events.list](https://developers.google.com/workspace/calendar/api/v3/reference/events/list), all read 2026-12-02;
  - checks 1, 12, 13 and 14's files and lines.
- The author's answers of 2026-12-02 to the eighteen questions, in rounds of three or four, each with options and a recommendation. Seventeen took the recommendation. On the upgrade guard, the author chose to keep it in wave 2, so it moves with wave 2 if wave 2 is cut. The author accepted the 37 contract defaults, to be read again in the PR before it merges.
- One `dogfood` issue since 2026-11-21 (#502, already planned by 0117) and no `beta-setup` issue.
