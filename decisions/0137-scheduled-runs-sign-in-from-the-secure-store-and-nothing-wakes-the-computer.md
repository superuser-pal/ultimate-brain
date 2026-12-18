# 0137 — Scheduled runs sign in with a token from the system's secure store, and no scheduled run wakes the computer

**Status:** Accepted
**Date:** 2026-12-07
**Release:** 0.20.0
**Amends:** [0125](0125-the-scope-review-of-0-20-0-pulls-in-a-session-microsoft-and-calendars-in-0-21-0.md) §4 (the secure-store rule is built, for the first secret the product holds) and Q3 (where the `claude setup-token` token is kept); [0123](0123-the-access-layer-and-connected-sources-join-0-20-0.md) §3 (its secure-store rule applies to this token); [0110](0110-the-weekly-row-scheduling-on-mac-and-windows-and-0-16-x-folded-into-0-17-0.md) §9 (the Windows task no longer wakes the computer)
**Keeps:** 0123 §3's other rules (the switches, the brain's secret scan, a refusal that names the switch); 0123 §7 and 0125 Q9 and Q10 (one entry running `brain run-due`, the run log, only the latest missed slot caught up); 0110 §9's other choices (runs only while the user is logged on, a missed start run as soon as possible, no stored password); [0015](0015-notion-access-via-mcp.md) (the brain's program calls no service); [0051](0051-unattended-catch-up-and-schedules.md) as amended; [0104](0104-product-design-principles.md) §7
**Amended by:** [0160](0160-the-command-that-saves-the-scheduled-sign-in-checks-it-first.md) (2026-12-16; 0.21.0): §1: `brain schedule token set` reads the pasted value once, to check it before it replaces the one in use
**Amended by:** [0169](0169-the-brain-s-program-reads-and-writes-notion-properties-with-your-own-token.md) (2026-12-17; 0.22.0): the secure store also holds your Notion token, and the program calls Notion with it (this decision's Keeps line held 0015's "the brain's program calls no service")

## Context

CC-376's scope review (0125 Q3) chose to offer `claude setup-token` for scheduled Claude Code jobs. A claude.ai sign-in has an end date that use doesn't extend, and a scheduled `claude -p` can't renew it. `claude setup-token` gives "a one-year OAuth token… It does not save the token anywhere"; a run uses it from `CLAUDE_CODE_OAUTH_TOKEN`, which ranks above the claude.ai sign-in ([authentication](https://code.claude.com/docs/en/authentication), read 2026-12-07). So the token has to be kept somewhere a scheduled run can read it. Check 12 of #550 had found that the product holds no secret, and 0125 §4 therefore recorded 0123 §3's secure-store rule without building it.

CC-377's contract (PR #582) also moved every job to one system scheduler entry that fires every 15 minutes (0123 §7, 0125 Q9). 0110 §9 had set the Windows task to wake the computer. A task that fires every 15 minutes and wakes the computer would wake it every 15 minutes.

The author answered both questions on 2026-12-07, in PR #582.

## Decision

### 1. The token lives in the system's secure store, and only `brain run-due` reads it
- **Where:** the macOS Keychain, through `/usr/bin/security`; on Windows, the Credential Manager, as a generic credential that stays on this computer. It is one item per brain on each computer. It is never kept in a file, in the brain, in `brain.json`, in a scheduler entry or in a log. The brain's settings hold only its name, `settings.schedule.token`, as 0123 §3 says.
- **How it gets there:** the user runs `claude setup-token` and then `brain schedule token set` in a terminal of their own, not in the agent session. `token set` refuses without a terminal. On macOS, `security` prompts for the token itself. On Windows, PowerShell's `Read-Host -AsSecureString` prompts for it. The agent never sees the token: it sees only the name and a state (saved or missing).
- **Who reads it:** `brain run-due` alone, just before it starts a scheduled Claude Code run. It passes the token only in that agent's environment, as `CLAUDE_CODE_OAUTH_TOKEN`. Nothing else in the product reads the value. `brain status` checks only that the item exists.
- **A locked or missing store never falls back** to a file or to the agent's own sign-in. The run fails with one keyed sign-in problem, which the next good run withdraws (0123 §3, §7).
- **Replaced** by running `brain schedule token set` again; a token ends after a year. **Removed** by `brain schedule token remove`, which also stops the brain using a token, and from one computer by `brain schedule remove --here`.
- **Only for Claude Code.** Codex keeps its own saved sign-in, and its fix is `codex login`. On a system with neither store, the token isn't offered, and runs use the agent's own sign-in.

### 2. No scheduled run wakes the computer, on either system
- The Windows task's `WakeToRun` is false, as launchd never woke a Mac. A slot missed while the computer slept runs within about 15 minutes after it wakes, through the latest-missed-slot catch-up of `brain run-due`.
- **What an existing Windows install loses at its first `brain schedule install` after the upgrade**, which rewrites its per-job tasks into the one entry: the computer is no longer woken at a slot. A laptop asleep at 07:30 now gets its catch-up after it wakes, not at 07:30. Until that install, the 0.17.0 tasks keep waking it, and they record no run.

## Consequences

- The contracts are in CC-377's PR (#582): `spec/cli.md` §5.21.8 (the token's commands and stores), §5.21.1 (the entry with no wake), §5.21.3 and §5.2 (the sign-in reason and its key); `spec/setup.md` §7 item 12; `spec/weekly-review.md` §11.2.
- CC-379 builds the store module, `brain schedule token`, and `run-due`'s read. It also checks on each system that a scheduled job reads the item, and whether Claude Code passes `CLAUDE_CODE_OAUTH_TOKEN` on to the commands it runs.
- CC-457 records 0123 §3's rule as built for this token, and its switches and scan are unchanged.
- "Amended by 0137" lines in 0110, 0123 and 0125; lines in the rows of CC-377, CC-379 and CC-457.

## Evidence

- The author's answers, 2026-12-07, in PR #582.
- Check 12 of #550; 0125 §4.
- [Claude Code authentication](https://code.claude.com/docs/en/authentication); [security(1)](https://keith.github.io/xcode-man-pages/security.1.html): "Put at end of command to be prompted (recommended)", "By default, the application which creates an item is trusted to access its data without warning"; [CREDENTIALW](https://learn.microsoft.com/en-us/windows/win32/api/wincred/ns-wincred-credentialw): `CRED_TYPE_GENERIC`, `CRED_PERSIST_LOCAL_MACHINE`; [Read-Host](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/read-host): `-AsSecureString`; [launchd.plist(5)](https://keith.github.io/xcode-man-pages/launchd.plist.5.html), `StartInterval`. All read 2026-12-07.
