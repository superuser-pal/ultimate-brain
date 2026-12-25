Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.52 `brain skills` (0.21.0, decision [0123](../../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) §6)

```text
brain skills own <name> [--unattended yes|no] [--from .agents/skills|.claude/skills]
brain skills changes <name>
brain skills looked <name> <version>
brain skills product <name>
brain skills check
```

**Language** ([language.md](../language.md)): what each command says to you, and the message that stops a commit, are in the brain's language. The commands it names stay as they are typed.

Your own version of a product skill: what it is, its `metadata`, the record of its baseline and its states are [skills-delivery.md](../skills-delivery.md) §13. CC-456 built this section. `<name>` is a product skill: one the lock names, or the package snapshot, or one your version stands in for. Any other is `SKILL_NOT_FOUND`. The commands write files and the skill commits them, as everywhere (§1). Each runs whatever the pin's state, since an upgrade that stopped is answered with them; `own`, `looked` and `product` need a lock: the brain's, or, when it is invalid or gone, the newest valid one in Git's history, the one the upgrade compared with (§5.15.1). With neither it is `SKILLS_PIN_INVALID`, whose message says to run `brain upgrade` first.

**`own`** makes the skill yours, keeping whatever edit is there:
1. **Which files.** The skill's folder, every file in it, edited or added ones included. When the trees differ, the one that isn't the product's bytes; when both differ from the product's and from each other, `SKILL_TREES_DIFFER`, whose message says to choose with `--from`. Nothing is written then.
2. **It writes** those files in both trees, with `metadata.replaces`, `metadata.baseline` and `metadata.unattended` set in `SKILL.md` (and its `name`, when an edit changed it) and every other byte of it kept; and the baseline's record. A `SKILL.md` whose frontmatter can't be read, or whose `metadata` isn't a map, is `INPUT_INVALID`, and nothing is written. Without `--unattended`, the answer those files already hold stays, and none is `no`.
3. **The baseline** is the lock's version when the lock names the skill, else `none` (a name a new release takes, skills-delivery §13.4). Files that already say they replace the skill, in one tree only, keep the baseline they say: only `looked` moves one.
- **A name a new release takes** (skills-delivery §13.4): the files are those of your skill that has it. When its folder isn't exactly `<name>`, it is moved there, in both trees, and its `name` set; with two such folders, `SKILL_TREES_DIFFER` names them. A rename that changes only the case goes through a temporary name, since macOS and Windows see one folder, and takes the old spelling out of Git's index, which would otherwise keep it there.
- On a skill that is your version already, it changes only `unattended`, when given, and puts the two trees right with `--from`. The baseline stays.
- `data` = `{ "skill", "baseline", "base": "kept" | "unknown" | "none", "unattended": true | false, "files": [ { "path", "action" } ] }`.

**`changes`** shows what the product changed since your baseline. Read-only. It compares the baseline's record with the package snapshot's files of the skill, never with your text: your own changes aren't the product's.

```json
{ "data": { "skill": "brain-catch-up", "baseline": "1.9.0", "to": "1.10.0", "base": "kept",
            "files": [ { "path": "SKILL.md", "change": "changed", "diff": "@@ -12,3 +12,4 @@ …" },
                       { "path": "references/new.md", "change": "added", "diff": null } ] } }
```

- `change` is `added`, `removed` or `changed`; a file that is the same isn't listed. `diff` is the unified diff with 3 lines around each change, `null` for a file added or removed and for one that isn't text.
- With `base` `unknown` or `none`, every file of the product's skill is listed as `added`, and the human output says first: `The text of <baseline> isn't in your brain, so this is the product's whole skill.` (`Yours was never a copy of it, so …` for `none`).
- The product no longer ships the skill: `to` is `null` and `files` is `[]`; `The product no longer has <name>: yours stays.`

**`looked`** moves the baseline forward, once you looked. It needs a version of yours (`SKILL_NOT_FOUND` otherwise). `<version>` is the one `changes` showed (`to`); when the package snapshot has another by now, or no longer has the skill, `SKILL_VERSION_MOVED`, and nothing is written. `data` = `{ "skill", "baseline", "files" }`. It sets `baseline` in both trees and replaces the record. It takes nothing of the product's into your text: what you want of it, the agent edits in, in both trees. The agent runs it only after it showed you the changes and you said so; an upgrade never moves a baseline.

**`product`** takes the product's version: it writes the package snapshot's files of the skill in both trees, removes every other file there, and removes the record. For a name a new release takes, your folders with that name go too, whatever their own name. A skill the package no longer ships loses its folders. Your version must be in Git first: an uncommitted file in either folder, or a brain that isn't a Git repository, is `SKILL_NOT_COMMITTED`, and nothing is written. Its message gives both ways on, since the commit hook refuses a commit of an edited product skill: `Your <name> isn't all in Git yet (<first file>), and this would lose it. To keep it in Git first: brain skills own <name>, commit, then run this again. To drop it instead: git restore --staged --worktree <folders>, and delete the files you added.` `data` = `{ "skill", "version", "yours_in": "<short commit>", "back": "git checkout <commit> -- <the folders that held yours>", "files": […] }`, and the human output gives `back` as the way to your version.

**When a write fails** in `own`, `looked` or `product`, the files are put back and read again, and the answer is §5.24.1's: the first error when all are back, otherwise `RECOVERY_NEEDED`, the paths and the journal. `own` moves a folder back too, once its files are back. A folder that isn't is named, and running `brain skills own <name>` again finishes the work from where it is; when only a folder isn't back, there is no journal and the code is `INTERNAL`.

Human output of each is its data in a line or two. Errors: `USAGE`, `INPUT_INVALID`, `SKILL_NOT_FOUND` (4), `SKILL_TREES_DIFFER` (4), `SKILL_VERSION_MOVED` (4), `SKILL_NOT_COMMITTED` (5), `SKILLS_PIN_INVALID`, `SKILLS_SNAPSHOT_INVALID`, `GIT_UNREADABLE`, `OUTSIDE_ROOT`.

#### 5.52.1 What the agent does with them

| You say | The agent |
|---|---|
| "change how catch-up works", and it is more than a line of My rules | offers your own version, asks in the same message whether scheduled runs may use it, then `own`, the edit in both trees, `brain lint`, a commit |
| "show what changed in brain-catch-up" | `changes`, in plain words, then asks which to take in; edits yours, then `looked` and a commit |
| "go back to the product's" | `product`, a commit, and the way back it printed |

The words are the skills' (CC-527). A wish that one line of "My rules" meets is a rule and no skill of yours: it is the smaller change, and it needs no upkeep.

#### 5.52.2 `skills check`: the commit hook's second check

**An edit to a product skill is refused at the commit,** by the pre-commit hook the brain already has (§5.45.3). One check so covers Claude Code, Codex, an editor and you, on macOS and Windows, and it needs no approval in either agent. The edit itself stays on disk, so one command makes it yours.

It reads Git's index. For each staged file that is added, changed or deleted:

| A file | Passes when |
|---|---|
| in `<tree>/<N>/`, `N` in the staged lock or in `HEAD`'s | the staged folder is your version of `N` (skills-delivery §13.1, in both trees); or the file's staged bytes are the staged lock's, or the package snapshot's; or it is deleted, and the staged lock or the package snapshot doesn't have it |
| `.claude/agents/ultimate-assistant.md`, `.claude/agents/brain-reader.md` and, from 0.23.0, `.agents/write-path.md` | its bytes are a released version's (§5.15.1, "Sub-agent files"), or it is deleted |
| `.DS_Store`, `Thumbs.db` or `desktop.ini`, and anything else | always |

So the upgrade's own commit, its revert, and the commits after `own` and `product` pass. Line endings don't count: bytes are compared with CRLF read as LF.

- **Refused** (exit 5), on standard error, which Git shows:

  ```text
  The brain stopped this commit: it changes a skill Ultimate Brain ships, and an upgrade would ask you about it.
    .agents/skills/brain-catch-up/SKILL.md
  To keep the change as your own version, which no upgrade overwrites: brain skills own brain-catch-up, then commit again.
  To drop it: git restore --staged --worktree .agents/skills/brain-catch-up
  If the product is wrong, say "report this problem".
  ```

  `To drop it` names the skill's folder in each tree the commit changes. For a sub-agent file, the line with `own` is instead `To keep the change, save the file in .claude/agents/ under another file name, with another name: in it, then drop this one.` For `.agents/write-path.md` (0.23.0) it is `To keep the change, put it as a rule of yours under "My rules" in AGENTS.md, then drop this one.`, and when the commit changes no skill or sub-agent the first line says `it changes the writing rules Ultimate Brain ships` in place of `it changes a skill Ultimate Brain ships`. Code `SKILL_EDITED`; `details` = `[ { "path", "skill" } ]`, `skill` `null` for a file that is no skill's.
- **The hook** runs it after the scan passed (exit 0): `brain skills check --brain .`, and stops the commit only on exit 5, with the check's own message; nothing else it says is shown. **Any other result lets the commit through:** a CLI without the command, a lock that can't be read, a fault. This check protects your edit from being lost, not a secret from leaving, so it never stands between you and your history. A commit whose staged lock isn't valid, or isn't there, passes (a brain never pinned, the revert of its first pin).
- It runs while a journal waits for `brain recover` and whatever the pin says, as `secrets scan` does.
- **It is no lock.** `git commit --no-verify` skips it, and the rules block already forbids that. What gets past it, the next upgrade asks about (§5.15.1), and lint names (`product-file`).

**The log of refusals.** Each refusal adds one line per skill to `_runs/skill-refusals.jsonl`, on this computer, never in Git: `{ "at": "<UTC>", "skill": "brain-catch-up" }` (the sub-agent's file name for a sub-agent file). No path and no text. The newest 200 lines are kept; a line that can't be written changes nothing of the refusal. `weekly plan` reads those since the last review's window began, and the weekly row names them ([weekly-review.md](../weekly-review.md) §3.2): a skill you keep trying to change is a seam that is missing.
