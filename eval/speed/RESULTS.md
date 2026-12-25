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

## CC-708: a search within 3 seconds (2026-12-24)

Apple M4 Pro, 12 cores, 24 GB, macOS 26.6.2, Node 26.5.0. A made-up brain of 10,000 notes, each run in a new process (`search.mjs`). English is "What is the budget for the website migration?", Spanish "¿Cuál es el presupuesto de la migración del sitio web?".

**The limit is met on this Mac** ([spec/retrieval.md](../../spec/retrieval.md) §7.1). Ten runs of each search, load 4.0 to 5.0:

| Search | Median ms | p95 ms |
|---|---|---|
| `query --candidates`, English | 1596 | 1775 |
| `query --candidates`, Spanish | 1657 | 1721 |
| `recall --search`, English | 703 | 721 |
| `recall --search`, Spanish | 697 | 722 |
| `recall --pack` | 695 | 703 |

**What CC-708 changes,** with CC-706 and CC-707 already in the build before. Ten pairs, load 2.8 to 3.3:

| Search | Before, median ms | Before, p95 ms | After, median ms | After, p95 ms |
|---|---|---|---|---|
| `query --candidates`, English | 2455 | 2491 | 1583 | 1603 |
| `query --candidates`, Spanish | 2489 | 2516 | 1642 | 1683 |

- **`recall`** doesn't change: medians of 694 to 698 ms on both sides.
- **Left out: skipping the folding of accents in plain ASCII text.** In 20 pairs (load 2.6 to 4.2) it took 9 ms off the English query's median and 15 ms off the Spanish one's, while `recall --pack`, which reads no question, moved 12 ms between the same two builds. That is no measurable gain.
- **Output:** `same-search.mjs` found the candidates, order, scores and snippets of 560 questions, English and Spanish, the same before and after at 1,000 and at 10,000 notes, and on the brains of `eval/retrieval-0.24-es` with the Spanish originals too. `compare.mjs` found the 19 commands' output the same at both sizes.
- **Not measured: Windows.** A runner's number needs `speed.yml` on `main`, and would be the runner's. A typical user's Windows computer stays unmeasured until someone runs `search.mjs` on one.
- **Not measured on this build:** the gateway in Claude Desktop, which is outside the limit (decision [0181](../../decisions/0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md) §11), and the first search after a restart, which is slower.

## CC-709: the status line reads your notes once (2026-12-24)

Apple M4 Pro, 12 cores, 24 GB, macOS, Node 26.5.0. A made-up brain of 10,000 notes with its status line on. Ten pairs of each command: the build without CC-709 (CC-707 and CC-708 included) and the build with it in turn, each run in a new process. Light tests ran beside it.

| Command | Before, median ms | After, median ms | After ÷ before, median of pairs | Lowest to highest | Load before and after |
|---|---|---|---|---|---|
| `status-line` | 1752 | 1388 | 0.79 | 0.77 to 0.93 | 5.3 · 4.9 |
| `status` | 6414 | 5082 | 0.79 | 0.78 to 0.81 | 4.9 · 5.8 |
| `lint` | 5031 | 3836 | 0.76 | 0.75 to 0.77 | 5.8 · 4.4 |

- **Output:** `compare.mjs` found the 20 commands' output the same before and after, at 1,000 and at 10,000 notes. `status-line`, `status` and `lint` also printed the same in English and Spanish, as text and as JSON, on the test fixture and on copies of both brains with stale reports, a broken note, a wrong branch, an interrupted write and unreadable exclusions.
- **Not measured:** Windows, and `lint` on reports that record what they rest on: the made-up brain's reports don't.
