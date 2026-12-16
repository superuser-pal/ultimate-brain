# 0160 — The command that saves the scheduled sign-in checks it first

**Status:** Accepted
**Date:** 2026-12-16
**Release:** 0.21.0
**Amends:** [0137](0137-scheduled-runs-sign-in-from-the-secure-store-and-nothing-wakes-the-computer.md) §1 (`brain schedule token set` also reads the token, once, to check it before it is in use)
**Keeps:** 0137 §1's other rules (the secure store only, one item per brain on each computer, typed by the user in a terminal of their own, the agent sees a name and a state, no fallback); [0123](0123-the-access-layer-and-connected-sources-join-0-20-0.md) §3; [0015](0015-notion-access-via-mcp.md) (the brain's program calls no service); [0104](0104-product-design-principles.md) §7
**Amended by:** —

## Context

In #720 a user scheduling their brain never saw the word "token": macOS asks for a "password" twice, and any answer was followed by "Saved". The author agreed on 2026-12-16 that the command says what to paste and checks it before it says it is saved. 0137 §1 says that `brain run-due` alone reads the value, so no check was possible on macOS, where `security` both asks for the value and stores it.

## Decision

### 1. `brain schedule token set` checks the value before it is the one in use
- On macOS `security` still asks for the token and stores it, in a separate item that no run reads. The command reads that item once, checks it, and only then puts the value in the item `run-due` reads. On Windows the check is made in the PowerShell process that asks for it.
- A value that isn't a sign-in token never reaches the item in use, so an earlier sign-in stays as it was.
- "Saved" is said only after the item in use was read back and holds the new value (macOS), or the Credential Manager confirmed the write (Windows).

### 2. The check refuses what is clearly wrong, and nothing else
Claude Code's [authentication page](https://code.claude.com/docs/en/authentication), read 2026-12-16, states no prefix and no length for the token. So the check refuses an empty value, one with spaces or characters a bearer token can't have, an API key, and one too short to be a token. A new prefix passes. Whether Claude accepts the token is not checked: that takes a network call, and belongs to the guided set-up of 0.23.0 (CC-600).

### 3. Why this is no weaker
- The CLI still never holds the token while it is typed, and the agent session never holds it: the command refuses without a terminal.
- Between the paste and "Saved" the macOS CLI process holds the value in memory, as `run-due` does at each scheduled run. It is handed back to `security` on standard input, never as an argument, and it is never printed, logged or put in an error.
- The separate item lives in the same Keychain, under the same protection, and is deleted as the command ends. `token remove` and `schedule remove --here` delete one that a stopped command left.

## Consequences

- The contract is `spec/cli/schedule.md` §5.21.8, with the general rule in `spec/cli.md` §3.10.
- An "Amended by 0160" line in 0137.

## Evidence

- #720, points 1 and 2; the author's answer of 2026-12-16.
- security(1) on macOS: "Run security in interactive mode… commands on stdin". Tried on a throwaway keychain file with synthetic values: a value given in a command on standard input is stored and replaced whole, and one with characters outside ASCII is printed back as hexadecimal digits.
