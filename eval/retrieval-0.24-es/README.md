# Spanish questions for 0.24.0 (CC-706)

The cases of [spec/retrieval.md](../../spec/retrieval.md) §5.6 and their gate (§6.3): whether the first `brain query --candidates` of a question in Spanish finds the note that answers it, and whether an English question still gives the same bytes. Every name, company and figure is made up.

| File | What it is |
|---|---|
| `world.mjs` | The Spanish texts of `eval/retrieval-0.13/world.mjs`, by the same keys: ids, dates, amounts and relations come from there |
| `translations.mjs` | The Spanish of the texts inside the two English generators |
| `make-brain.mjs` | Applies both to the English generators and builds `es`, `mixed` and `en`; it stops when an English text it translates is no longer there |
| `cases.mjs` | The 60 mirrored cases, with the split of the English ones |
| `families.mjs` | Nine questions on kinds of work, and the memories with their eight questions |
| `synonyms.mjs` | 30 questions with distant synonyms, 20 `dev` and 10 `held`, each with a second wording (`again`) |
| `blind-study.mjs` | The 40 blind questions of the study before this task: reported, never tuned on |
| `score.mjs`, `lib.mjs` | The scorer; `--checkout <folder>` scores another version of the code, `--dev` hides what is held, `--fails` names the development misses |
| `identity.mjs`, `short-english.mjs` | English questions, before against after, byte for byte |
| `results-before.txt` | The code before Spanish search |

```sh
S=$(mktemp -d)
node eval/retrieval-0.24-es/make-brain.mjs $S
node eval/retrieval-0.24-es/score.mjs $S --strict
node eval/retrieval-0.24-es/identity.mjs $S --before <checkout of the commit before>
```

**Who wrote what.** The mirrored cases and the first word groups had one author, so the gate they pass says less than its number. The distant synonyms were written on 2026-12-24 by an agent that saw the world and neither the code nor the groups; the second wordings by another that saw the questions alone and was told that the first search had not answered. The scorer ranks in process over notes with nothing withheld.
