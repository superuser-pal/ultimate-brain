# Results on the speed brain

A person reads these numbers; no check does. How they are taken: [README.md](README.md).

## CC-707: notes are read faster (2026-12-24)

Apple M4 Pro, 12 cores, 24 GB, macOS, Node 26.5.0. A made-up brain of 10,000 notes. Seven pairs of each command: the build without CC-707 and the build with it in turn, each run in a new process.

| Command | Before, median ms | After, median ms | After ÷ before, median of pairs | Lowest to highest | Load before and after |
|---|---|---|---|---|---|
| `query --candidates` | 6276 | 2676 | 0.42 | 0.36 to 0.43 | 4.9 · 4.2 |
| `recall --search` | 2628 | 697 | 0.27 | 0.26 to 0.27 | 4.2 · 4.7 |
| `recall --pack` | 2724 | 733 | 0.27 | 0.26 to 0.28 | 4.7 · 4.5 |
| `status` | 17024 | 6387 | 0.38 | 0.36 to 0.39 | 4.5 · 4.0 |

- **Output:** `compare.mjs` found the 19 commands' output the same before and after, at 1,000 and at 10,000 notes.
- **Not measured:** Windows; the first search after a restart; the 95th percentile, which seven runs can't give; and `status-line`, which is off in the made-up brain and so ends before it reads a note.
