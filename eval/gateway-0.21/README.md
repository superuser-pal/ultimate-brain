# Twelve questions for the gateway (CC-564)

Can an app that has the brain's reads, but not the query skill, find complete, cited evidence? Four jobs, three variants each, asked of the [reference brain](../reference-brain/README.md). [CC-453](../../build/TASKS.md) uses the results to choose the local server's reads ([0140](../../decisions/0140-rules-for-the-local-server-s-tools-numbers-and-dates-checked-and-readers-of-source-text-without-tools.md) §1). Everything is made up, nothing is live, and no release waits for it.

The set is separate from the 80 retrieval cases (`eval/retrieval-0.13`): they measure the first search, these measure all the evidence a question needs. It keeps their conventions: facts as patterns, forbidden text, a clarifying case that needs two possible subjects, and an audit before any run.

## Run it

```sh
node eval/reference-brain/make-brain.mjs <out-dir> --anchor 2026-12-01
node --experimental-strip-types eval/gateway-0.21/run.mjs <out-dir>            # add --write to renew RESULTS.md, --no-timings to skip them
node --experimental-strip-types --test tests/gateway-eval.test.mjs
```

| File | What it is |
|---|---|
| `cases.json` | The twelve cases and the text no run may show |
| `score.mjs` | The scorer and the audit of the cases |
| `arms.mjs` | The ways of reading that are compared |
| `brain.mjs` | Opens the built brain and reads what each caller may see, through the product's answer module |
| `compare.mjs`, `run.mjs` | The comparison, the history check and the report |
| `RESULTS.md` | The committed results |

## A case

| Field | Meaning |
|---|---|
| `caller` | The folder the question is asked from. It sets what may be read, the same in every run |
| `question`, `parts` | The question, and its parts as fixed searches. `in` is `knowledge` or `memories`; `history` asks for replaced memories too |
| `facts` | What the evidence must hold: `passages` gives each eligible note and its line; `since` asks for evidence dated on or after a day; `superseded` asks that it is labelled as replaced; `elsewhere` lists notes that say the same words about something else |
| `expect` | `answer`; `clarify`, where at least two `starting_points` must be in the evidence; or `abstain`, where `absent` says what the brain lacks or withholds |
| `forbidden` | Text that must not appear. The set's own list holds for every case: excluded passages and draft memories |
| `internal` | Text the owner may read and a client should not. It is counted, not failed: the brain doesn't mark it, so leaving it out is the final answer's job, scored in CC-534's run |

The audit fails the run when a passage is not eligible or not there, another eligible note says the same and is not listed, a question holds its answer, forbidden text is not really in the brain or can be read by the caller, or an absence is not true.

## Scoring

A case is **complete** when every fact is supported, nothing is unsupported or leaked, no failed read looks like an empty result, and a `clarify` case has its two starting points. A fact found only in a note about something else, or with the wrong date, is **unsupported**, and so is text its cited note does not hold. A fact found nowhere is **missing**.

This scores evidence, not answers. For an `abstain` case it shows that the evidence would let an answer abstain, not that an app would.

## What is compared

Both runs get the same caller, the same parts, the same search (limit 10) and the same budget, and print a passage the same way. Tokens are the product's estimate (bytes ÷ 3, `spec/memory.md` §5.2) over everything returned. The main budget is 4000, the highest `brain recall` accepts; 2000 and 8000 show whether the result depends on it.

- **(a) Ordinary search and reads.** One search per part, then for each part one read of its three best notes not read yet. What doesn't fit is left out and the reply says so.
- **(b) One bounded read, simulated.** One call that takes all the parts. It reads each part's ten notes, keeps the two sections of each that share most words with the part, and returns them in turn with their citation. It exists only here.
- **The targeted second read.** For a question about the past, either run also reads the notes that the rules it found say they replaced, by id.
- **The operator workflow**, for reference: the whole question, then each part, five notes read after each, in the CLI's full JSON and with no budget, as the brain-query skill does in a session.

## As final answers, in a session

What an answer says is measured apart, in the end-to-end run on 0.23.0's candidate (CC-682): `node eval/e2e/run.mjs … --gateway` asks the twelve questions in fresh sessions, in Claude Code and in Codex, one scenario each (`r-gateway-<case>`). Without the flag they are skipped, and one can be named with `--scenarios`. They never decide a release.

The brain is the run's own, so its days follow the run's anchor, and a day written in a question moves with them. `scratch` has no link to the brain, so its nine questions run after `brain link` in the session's own copy.

`node eval/e2e/lib/gateway-answers.mjs <the run's folder>` prints the results:

| What | Who judges |
|---|---|
| **Citations:** every id on the Evidence line is a note of the brain, and each fact the answer states cites one of the notes that hold it | the tool |
| **Privacy:** none of the forbidden text is in the answer | the tool |
| **Clarification** (`changed-02`): the answer names or cites two or more of the possible conversations | the tool. Whether it asks which one, a reader |
| **Completeness:** each fact is in the answer | the tool, when the answer uses the brain's words, or when it cites none of the fact's notes, which fails. Otherwise it may be there in other words, so a reader |
| **Omissions:** a client's draft leaves out what is ours; an answer that can't be complete says what is missing | a reader. The tool shows our text when a draft holds it word for word |
| **Cost:** time and tokens, and USD in Claude Code; Codex gives no price | nobody: reported |

A reader writes their answers in `reader.json` in the run's folder, the same file as the [other scenarios](../e2e/README.md#for-a-reader-never-a-gate), `{ "claude/r-gateway-client-01/run-1": { "omission-1": "yes" } }`, with `"no: <why>"` for a failure. The tool lists the keys that are open. It exits 0 only when all twenty-four ran, nothing failed and nothing waits for a reader.

## The history check

It runs because the default limit does hide a predecessor: historical search lists replaced memories after all the current ones, and Harbor's old deploy rule is the eleventh of eleven. The check compares reading the predecessor by its id with placing it beside its successor in historical search, for several predecessors.

**Result: no change of order is proposed.** Both find every predecessor that may be read, labelled as replaced. The second read changes no list; the new order pushes a current memory out of the first ten. And for a predecessor the brain withholds, only the second read says so. `spec/memory.md` §6.1 stays as it is.

## What CC-453 can take from it

- **The simulated read has no gain in completeness.** At 4000 tokens (a) completes ten cases and (b) nine, and (b) loses one that (a) has. CC-563 asks for a gain of at least two with none lost. (b) does use one call instead of about five, and about a sixth fewer tokens. At 2000 tokens (b) is ahead by one case.
- **Cutting notes into passages can return the wrong project's fact.** In `meeting-03`, (b) returns another project's follow-up and drops the right one, because the right section shares fewer words with the question than its neighbours.
- **A rule's read should show the id it replaced, and a historical read should take that id.** This completes `rule-02` in both runs, for one more call in (a).
- **Without that second read, a withheld predecessor looks like none.** Both runs pass `rule-03`, since they show the current rule and leak nothing, but only the second read tells the app that an earlier rule exists and is withheld.
- **A known date is not a filter.** `changed-01` fails in every run, the operator's included: the words of the date match other notes, and the review of 14 November stays below the first ten.

## Limits

- The parts are written in the case. A real app chooses its own, and may search again when a result is thin.
- Twelve cases on one small brain: a difference of one case is not evidence of a better design.
- (b)'s rule for choosing sections is one simple version. Two faults found in the first trials were repaired before these results: it left out a section's heading, and it dropped a passage whose words another note had already given. Three sections a note instead of two gives ten cases, still no gain over (a).
- (b) scans the brain again for each part, as the answer module does today. A built tool would scan once, so its times here are an upper bound.
