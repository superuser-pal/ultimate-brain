# Your own version of a skill

The skills Ultimate Brain ships are read-only: an edit to one is refused at the commit, and an upgrade asks about it. To change how one works, the user makes it **their own version**, which no upgrade overwrites. The commands are `brain skills` (spec/cli/skills.md §5.52). Each writes files and commits nothing: you commit.

**A rule first.** When one line of "My rules" gives the user what they want ("keep minutes under one page"), offer that instead (brain-query references/memory.md §6): it needs no upkeep. A fault of the product is a report ("report this problem"), not a version of one's own.

| The user says | Do |
|---|---|
| "change how catch-up works", "make brain-catch-up my own" | Make it theirs, below |
| "show what changed in brain-catch-up" | Compare, below |
| "go back to the product's" | `brain skills product <name>`, then commit (`skills: <name> back to the product's`). Give the `back` command of its reply: it brings their version back. `SKILL_NOT_COMMITTED`: their version isn't all in Git, and its message gives both ways on: ask which |
| "let my brain-catch-up run on schedule", «deja que mi brain-catch-up se ejecute solo» | `brain skills own <name> --unattended yes`, then commit. "Not on schedule any more": `--unattended no`. It allows their version and sets no time: with no version of their own, or for «deja que mi cerebro se ejecute solo», they want a schedule (brain-catch-up references/schedule.md) |
| "check my skills" | `brain lint`: its findings `skill-duplicate`, `own-skill` and `product-file`, each with its fix. Two skills with one name: show both folders and ask which to rename or remove. Never pick one |

## Make it theirs

1. Say it in one message and ask once: `I'll make brain-catch-up your own version. No upgrade will change it, and when the product's changes I'll show you what's new. Use your version in scheduled runs too?` The second question only for a skill a scheduled job uses: brain-catch-up, brain-weekly-review, brain-ingest, brain-sync, brain-apply, brain-query, brain-reflect and ultimate-assistant.
2. On a yes, `brain skills own <name> --unattended <yes|no>`. It keeps an edit that is already there. `SKILL_TREES_DIFFER`: the two copies differ: show how, ask which, and run it again with `--from <tree>`.
3. Make the change in **both** `.agents/skills/<name>/` and `.claude/skills/<name>/`, the same bytes. Show the change before you write it. Leave the `metadata` lines as they are.
4. `brain lint`, then commit both folders and `_skills/<name>.json`: `skills: your version of <name>`.

A linked folder always gets the product's version; theirs stays in the brain.

## Compare

1. `brain skills changes <name>`: what the product changed since the version theirs started from, or the last one they looked at. Say it in plain words, one line per change and what it would do for them, not as a diff. With `base` `unknown` or `none`, say first that the old text isn't in the brain, so this is the product's whole skill. `to` `null`: the product no longer has it, and theirs stays.
2. Ask which changes to take. Edit those into their version, in both trees. "None" is an answer.
3. **Only once they have looked and answered:** `brain skills looked <name> <to>`, `brain lint`, commit: `skills: <name>, looked at <to>`. `SKILL_VERSION_MOVED`: the product changed again: compare again.

## A commit that is refused (`SKILL_EDITED`)

Say which skill: `That changes brain-catch-up, a skill Ultimate Brain ships. Keep it as your own version, or drop the change?`
- **Keep:** "Make it theirs", step 2 on.
- **Drop:** the `git restore` line the message prints, after the yes: the edit is lost.
- **`ultimate-assistant.md` or `brain-reader.md`** in `.claude/agents/`: to keep it, save it there under another file name and another `name:`, then drop the edit.
- **`.agents/write-path.md`:** the rules for writing in the brain. To keep the change, offer it as a line of "My rules", then drop the edit.

Never skip the check (`--no-verify`).

## An upgrade that stops (`UPGRADE_NEEDS_YOU`)

Nothing was written. Show every item at once, in plain words, and ask for **one yes per skill**: one message, one answer for each.

| `kind` | Say, and the ways out |
|---|---|
| `edited`, `added_file` | "You changed <skill>." Keep it as your version: `brain skills own <skill>`. Take the product's: `brain skills product <skill>`. An added file can also move out of the folder |
| `retired_edited` | "The product no longer has <skill>, and you changed it." `own`: it stays, yours alone. `product`: it goes |
| `name_taken` | "This release has a skill named <skill>, and so do you." Three ways: yours stands in for the product's (`own`); both, with yours renamed (its folder in both trees, and its `name`); the product's (`product`, with yours kept in Git) |
| `sub_agent_edited` | Keep it under another file name and `name:`, then delete this one; or delete it, and the upgrade writes the new one |
| `rules_file_edited` | "You changed the brain's writing rules." Offer the change as a line of "My rules", then delete `.agents/write-path.md`; or only delete it. The upgrade writes the new one |
| `surface` | "Your <skill or Factory> uses a name this version changed", with the line and the new name. Change it, or go on as it is with `brain upgrade --anyway`, which passes only these |

Before `own` or `product` for an edit that isn't committed, say which files it touches. Then carry out the answers, commit them, and run `brain upgrade` again. For each skill of theirs the upgrade's report names as changed, offer "show what changed in <skill>" once.

## The versions don't match (`version_check` in `brain status`)

Its `state` names one thing to fix, and its message says it. `brain_older`: `brain upgrade`, after a yes. `cli_older`, and `space_newer` when its fix is an install: give the user the `npm install` line. `space_older`, `migration_open`, and `space_newer` when its fix is an undo: the brain-notion-change skill.
