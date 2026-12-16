# 0128 — Upgrade and journal recovery

**Status:** Accepted
**Date:** 2026-12-02
**Release:** 0.20.0
**Keeps:** [0126](0126-code-carries-no-comments.md); every spec section and decision these rules sit beside
**Amended by:** [0158](0158-recovery-undoes-only-what-it-can-prove.md) (2026-12-16; 0.21.0): Journal recovery's third rule: the monthly log is listed with the hash of what the write leaves, and recovery undoes only what it can prove

## Context

How `brain upgrade` and the operation journal protect the user's own files. These 7 rules lived only in comments in src/. Decision 0126 removes the comments (CC-465), and no spec section or decision held these reasons, so they are recorded here. Each is a reason the code alone does not show: a change that drops one should read it first.

## Decision

### Journal recovery
- recoverAll in journal.ts restores a listed path only when it still holds the operation's own write or the last commit, because any other content was changed by the user since and must never be overwritten by recovery. (`src/lib/journal.ts`)
- recoverAll in journal.ts restores a path to HEAD in both the index and the worktree, where capture-and-review §7.11 names a plain `git checkout -- <path>`, because after a failed `git commit` the path may be staged and checkout would restore the staged version. §7.11's wording is to follow. (`src/lib/journal.ts`)
- commitJournaled in journal.ts lists the monthly log with a null hash, because the log is appended and its final content is unknown beforehand, so recovery must treat whatever the log holds as the operation's own write. (`src/lib/journal.ts`)

### Upgrade with a broken `brain.json`
- The upgrade command leaves the AGENTS.md style block untouched when brain.json is not valid JSON, because brain.config then falls back to {}, which planAgents would read as the Standard style and so overwrite the user's chosen style lines. (`src/commands/upgrade.ts`)

### Uncommitted work before an upgrade
- The upgrade's uncommitted-work check gives skills.lock.json no input check of its own when a skill is retired, because the lock is then rewritten and so is in the footprint, where an uncommitted lock already conflicts as changed. (`src/commands/upgrade.ts`)

### The upgrade's commit
- The upgrade commits only footprint paths Git tracks or that still exist, because a removed file Git never tracked (an ignored file in a skill folder) is deleted on disk but has nothing to stage. (`src/commands/upgrade.ts`)

### Linked projects in an upgrade
- planProjects in upgrade-projects.ts passes a project's stored repo name back as --repo-name because brain link with no options would reset the name to the folder's name. (`src/lib/upgrade-projects.ts`)

## Consequences

- A change to one of these functions keeps its rule, or changes it through a new decision that amends this one.
- When a rule becomes part of a contract, it moves into the spec section and this decision points there.
- The code no longer points here. Search this file for the function name.

## Evidence

- CC-465's PR: the classification of every comment in src/; these are the ones marked as a decision recorded nowhere else.
- The comments' own text is in Git history, at the commit before CC-465's `strip` commit.
