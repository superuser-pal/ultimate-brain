# Spanish questions for 0.24.0 (CC-706)

The cases of [spec/retrieval.md](../../spec/retrieval.md) §5.6 and their gate (§6.3): whether the first `brain query --candidates` of a question in Spanish finds the note that answers it, and whether an English question still gives the same bytes. Every name, company and figure is made up.

| File | What it is |
|---|---|
| `world.mjs` | The Spanish texts of `eval/retrieval-0.13/world.mjs`, by the same keys: ids, dates, amounts and relations come from there |
| `translations.mjs` | The Spanish of the texts inside the two English generators |
| `make-brain.mjs` | Applies both to the English generators and builds `es`, `mixed` and `en`; it stops when an English text it translates is no longer there; `--gate` builds `es` alone, which is all the test of the gate needs |
| `cases.mjs` | The 60 mirrored cases, with the split of the English ones |
| `families.mjs` | Nine questions on kinds of work, and the memories with their eight questions |
| `synonyms.mjs` | 30 questions with distant synonyms, 20 `dev` and 10 `held`, each with a second wording (`again`) |
| `blind-study.mjs` | The 40 blind questions of the study before this task: reported, never tuned on |
| `blind-new.mjs` | 40 blind questions written after the search was final, by an agent that read only the two worlds; scored once, and nothing changed on the result |
| `score.mjs`, `lib.mjs` | The scorer; `--checkout <folder>` scores another version of the code, `--dev` hides what is held, `--fails` names the development misses |
| `identity.mjs`, `short-english.mjs` | English questions, before against after, byte for byte |
| `results-before.txt`, `results.txt` | The code before Spanish search, and with it |
| `costs.mjs`, `results-costs.txt` | Time and output tokens, before against after in pairs (§7.1); `--try` runs one question of each set and prints no time |

```sh
S=$(mktemp -d)
node eval/retrieval-0.24-es/make-brain.mjs $S
node eval/retrieval-0.24-es/score.mjs $S --strict
node eval/retrieval-0.24-es/identity.mjs $S --before <checkout of the commit before>
```

**Who wrote what.** The mirrored cases and the first word groups had one author, so the gate they pass says less than its number. The distant synonyms were written on 2026-12-24 by an agent that saw the world and neither the code nor the groups; the second wordings by another that saw the questions alone and was told that the first search had not answered. The scorer ranks in process over notes with nothing withheld.

## Results (2026-12-24)

| Set | Before | After |
|---|---|---|
| Facts, Spanish brain (gate: 18) | 20 of 20 | 20 of 20 |
| Paraphrases, Spanish brain (gate: 18) | 15 of 20 | 20 of 20 |
| Clarify, Spanish brain | 12 of 20 | 19 of 20 |
| The same 60 in the mixed brain | 45 | 59 |
| The same 60 over English notes | 24 | 49 |
| Kinds of work | 8 of 9 | 9 of 9 |
| The 50 originals in Spanish | 34 | 49 |
| Distant synonyms, 20 `dev` / 10 `held` | 7 / 3 | 17 / 6 |
| The second try alone, 20 `dev` / 10 `held` | 20 / 9 | 19 / 10 |
| The study's blind set, 40 | 34, 26 first | 34, 30 first |
| of which distant synonyms, 8 | 4 | 3 |
| **The new blind set, 40** | 35, 26 first | **37, 28 first** |
| of which word forms / dates / distant synonyms, 8 each | 7 / 7 / 5 | 8 / 8 / 5 |
| of which accents / short, 8 each | 8 / 8 | 8 / 8 |

**The gate is not "90% of questions".** On the two blind sets together the search finds 71 of 80 questions, against 69 before, with the right note first 58 times against 52. What it gains there is word forms and dates; distant synonyms gain nothing (8 of 16, against 9), so the 17 of 20 of the `dev` questions doesn't carry over. A distant synonym that no short list should hold stays a miss, and there the agent's second try is what answers: it found 29 of 30 here.

**Cost (§7.1, limit 1.25).** After over before, one pass on a quiet machine (load 1.9 to 3.0): the command takes 1.001 times as long for a Spanish question and for an English one, no interval of the times passes 1.03, and their 95th percentiles stay under 1.03. A Spanish answer has 1.009 times the tokens, 1.048 at the 95th percentile; an English one has the same.

## What was tried for distant synonyms

Chosen on the 20 `dev` questions, with the mirrored `dev` cases, the kinds of work and the originals watched for losses:

| Try | `dev` found | Kept |
|---|---|---|
| The code before | 7 of 20 | |
| The study's groups | 5 of 20 | the start |
| and more words for money | 7 | yes |
| and words for the product: page, site, app, shop | 13 | yes |
| and words for people | 9 | the developer's only |
| and words for work: server, register, urgent | 8 | yes, but fault and remaining, which gained nothing |
| All of them, cut to 40 groups | 17 | **yes** |
| A subject named by a word of its group | no change | no |
| A project's own note first, by 1, 3 or 6 | no change; the originals' first places fall from 45 to 33 | no |
| Longer notes of the subject first | no change | no |
| A short stem that also matches longer words | 4 of 20 from the study's groups | no |
| The `we` form of a verb cut to its root | no change; two originals lost | no |

When only the client's name matches, all its notes score almost the same and the answer is anywhere among them. Only a word in common changes that.

## Which Spanish words English also has (2026-12-26)

A question with no function word is Spanish when one of its words is. The first list of exceptions was written by eye, and the review of #874 found `client opinions` and `domain registrar` read as Spanish. So every form the rule accepts (433: the words of the groups and the months with the plurals it made then, and every dictionary word in `-cion` or `-miento`) was compared once with English: Hunspell's US and UK dictionaries with their inflections, macOS's `words` with generated plurals and verb forms, and a list of 370,000 words. The lists are not in this repository.

- **The cause was the plural:** the rule added both `-s` and `-es` to any word, and accepted `-cions`. No Spanish word that ends in a consonant takes a bare `-s`. With the right plural, `opinions`, `registrars` and `suspicions` are never accepted, while `opiniones` still is.
- **The words themselves** are listed in `spec/cli/query.md` §5.13 step 1b. Left as Spanish: what only the old or very large lists have (`aviso`, `copia`, `correo`, `dinero`, `pagina`, `servidor`, `sitio`, `tienda`).
- **A lone Spanish function word:** when none of them could decide alone, one more blind question was read as English and no result changed. `de`, `con`, `en` and the articles kept their weight, since these sets hold few of the short phrases that need them; 12 others lost it, at no cost here.
- **Before and after:** of the 98 short English questions, 24 were read as Spanish and now none. Every Spanish set gives the same results.
