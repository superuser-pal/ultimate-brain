Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.33 `brain recall` (0074, [memory.md](../memory.md))

```text
brain recall --pack [--repo <path>] [--task "<text>"] [--budget <n>]
brain recall --search "<query>" [--repo <path>] [--limit <n>] [--include-superseded]
brain recall --list [--repo <path>]
brain recall --key-layer
```

**`--key-layer`** (0.21.0) is [key-layer.md](key-layer.md)'s (§5.55).

**`--list`** (0.20.0, decision [0112](../../decisions/0112-0-18-0-fourteen-features-and-espanol-in-0-19-0.md) §2; [memory.md](../memory.md) §3.5) answers "what do you use about me here?" for the caller, so the skill never rebuilds reach itself. `data` = `{ "caller", "style", "rules_block", "rules", "rules_apply_here", "memories", "track" }`:
- `caller`: as `--pack`'s, plus `brain`: `true` when the caller is the brain itself (`--repo` naming the brain, or the brain's own folder).
- `style`: the style lines in force (§5.3.1), `[]` for Standard.
- `rules_block`: the one line `The brain's own rules, in AGENTS.md between its rules markers; an upgrade changes them, you don't.` (#550 contract default 2: it exists and where, not its text).
- `rules`: the lines of the brain's "My rules" by memory.md §3.4's reader, in every folder, so the closing review can check a new rule for a contradiction from a linked folder or a Factory too (memory.md §3.4) without opening the brain's files; `rules_apply_here`: `true` when `caller.brain` is `true`, else `false`, since only sessions in the brain read its `AGENTS.md`. The answer to "what do you use about me here?" shows the lines only when `rules_apply_here` is `true` (memory.md §3.5).
- `memories`: **every** memory eligible for the caller (memory.md §2), with no budget and no limit, newest `updated` first, each as `--search` gives it, plus its reach: `scope` and the list that scope reads (`projects`, `areas` or `stacks`, absent for `general`).
- `track`: `[ { "area", "title", "track" } ]`, each Area's `track` list (setup.md §11): in the brain, every Area that isn't archived and has one; in a linked folder, the caller's Area's, when it has one. An Area whose title is withheld (eligibility.md §6 rule 3), or restricted whole, is `{ "area", "title": null, "cite": "area <id>, title withheld: awaiting cleanup", "track": [] }`, sorted as an empty title; it comes back whole once nothing in it is excluded. The normal output gives counts only and names no Area.


Read-only, apart from the count of memories delivered that `--pack` and `--search` keep on this computer (memory.md §9). `--pack` builds the opening context for the caller (memory.md §5): the active task rows of the caller's repo and the eligible memories (memory.md §2), within `--budget` estimated tokens (default 800, an integer from 200 to 4000). `--search` returns the eligible memories that match the query (memory.md §6.1); `--limit` is an integer from 1 to 50 (default 10). The caller is `--repo`, else the current directory, and its identity is the `.brain` in it (memory.md §2.1). The output, the selection order, the token estimate and the reach rules are memory.md's. The restricted-evidence rule applies as in `query` (§5.13); an unreadable suppression record fails with `SUPPRESSIONS_UNREADABLE`. A memory's `sources` entry is left out (memory.md §2 rule 4) when it names notes and the rule leaves out every one of them: a note id names that note, and a source key the source notes with that `source_key`. An entry that names no note in the brain, such as an agent session key, is not left out (an id that names none is lint's `missing-ref`).

The `.brain` is read by the one reader every command shares (§5.13 step 4, CC-152): one that is not valid JSON, or has a key §5.12 doesn't list, is `USAGE` naming the folder.

Errors: `USAGE` (not exactly one of `--pack`, `--search`, `--list` and, from 0.21.0, `--key-layer`, an extra argument, a value out of range, a flag the mode doesn't take, a `--repo` that isn't a folder, an invalid `.brain`), `SUPPRESSIONS_UNREADABLE`. No new error or warning code.
