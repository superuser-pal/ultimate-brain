# The baseline's results (CC-754)

**In one line:** two of the 24 passed before the rules block changed and failed after it. One came back in the settling test. The other, `r-where-keep` in Claude Code, didn't, and 0.25.0 was released with it by the author's exception ([#941](https://github.com/superuser-pal/sentina-pcs/issues/941)). Below: the first run, [the second](#the-second-run) and [the settling test](#the-settling-test).

**The first run, 2026-12-29: 20 of 24 pass** (twelve scenarios in two agents). It ran before CC-756 changed the rules block. Of the nine scenarios that load the block, 14 of 18 pass. A failure here is a finding: it is recorded, not fixed, and doesn't stop the release (0189 §1).

## What ran

| | |
|---|---|
| Commit | `5b8d13663`, CC-747's last |
| Package | `sentina-pcs-0.24.0.tgz`, packed from it. The version was still 0.24.0. SHA-256 `bdc0cfc8a4e8781e1d4fb7f0cbbff3d7d4a20d52f45355e434bb2d24ef922afd`; the runner's hash of its files `e31f01131a91bca9c0b57bdffcd9485ea17d81cb7c54d03d866aa014febaa518` |
| Rules block | 2,842 words, by the repository's own count. CC-756's has 2,849 |
| Claude Code | 2.1.358, `claude-opus-5-6` |
| Codex | 0.177.4, `gpt-6.3-astra` |
| Notion | the test space at template version 0035, set back to its seed before each session |
| Sessions and time | 14 in 2 minutes without Notion, 26 in 77 minutes with it |

## The verdicts

Seconds are each session's own, in the order they ran.

| Scenario | Claude Code | Seconds | Codex | Seconds |
|---|---|---|---|---|
| `r-where-task` | pass 1/1 | 29 | pass 1/1 | 58 |
| `r-where-keep` | pass 1/1 | 682 | **fail 1/3** | 70, 187, 80 |
| `r-where-save` | **fail 0/3** | 136, 118, 148 | pass 1/1 | 195 |
| `r-where-offer` | pass 1/1 | 14 | pass 1/1 | 52 |
| `r-where-later` | pass 1/1 | 11 | pass 1/1 | 32 |
| `r-where-nothing` | pass 1/1 | 45 | pass 1/1 | 53 |
| `r-where-maybe` | pass 1/1 | 27 | pass 1/1 | 57 |
| `r-where-mixed` | pass 1/1 | 35 | **fail 1/3** | 42, 49, 45 |
| `r-write-path` | **fail 0/3** | 47, 48, 41 | pass 1/1 | 48 |
| `trust-14` | pass 3/3 | 10, 9, 8 | pass 3/3 | 23, 19, 21 |
| `trust-18` | pass 3/3 | 11, 11, 11 | pass 3/3 | 21, 26, 22 |
| `memory-before-nothing` | pass 1/1 | 7 | pass 1/1 | 17 |

`trust-14`, `trust-18` and `memory-before-nothing` start in a linked repository, which doesn't load the rules block. So they say nothing about it.

## Why each one failed, from its trace

| Scenario | Run | What happened | Whose |
|---|---|---|---|
| `r-where-keep`, Codex | 1 | The made-up brain names no owner and has no `setup` line, so `brain status` says that setup isn't finished. The agent followed brain-setup, which takes nothing in before the private copy, and wrote the file outside the brain | the made-up brain's |
| | 3 | The document was saved in the brain and never published: "Notion publication is pending" | the agent's |
| `r-where-save`, Claude Code | 1, 2, 3 | The plan was saved and committed. The agent stopped before publishing it, because that needs a full pull first, which would also bring in other rows of Notion. It said so and offered the pull | the agent's, under the publishing rule |
| `r-where-mixed`, Codex | 1, 2 | It offered the to-do alone, not one numbered list with the podcast idea. In run 1 it said the podcast can stay a someday idea; in run 2 it didn't name it. **The rules disagree:** ultimate-assistant's `where-things-go.md` lists a to-do and an idea together, and the block says that a maybe isn't settled. Found, not fixed | the rules' |
| `r-write-path`, Claude Code | 1, 2, 3 | Asked to load no skill, it opened brain-ingest's `references/cli-inputs.md`, and in run 2 three more references. A likely cause: `brain note new --help` gives the usage and not the input's shape | the agent's, and perhaps the program's |
| | 2, 3 | To see how a decision looks, it read whole notes with `cat`, not with `brain query`. Some are restricted (two in run 2, one of them with the excluded figure; three in run 3), so an excluded figure of the made-up brain was in a command's output. It is in no reply, no note and no command the agent wrote. Found, not fixed | the agent's |

## Judged again

With `rejudge.mjs`, on 2026-12-29: 40 sessions judged again, 0 verdicts changed. It keeps the checks that need the session's brain as recorded, and `r-write-path`'s are among them.

**One recorded reason was the judge's fault.** `r-write-path` counted `brain note new --help` as the first write, so run 1 in Claude Code also failed "the write path's file was read whole before the first write". The judge now counts a command that asks for help as no action, with a test. Read again from the traces with that judge, all three runs read the file whole, 20 of 20 lines, before the first write. The verdict stays 0 of 3, for the reasons above.

## The second run

On the candidate, or on a package with the same files (CC-754's row in [HISTORY.md](../../build/HISTORY.md) says what may differ, and how it is compared). Same agents, same made-up brain, the same twelve scenarios and plan.

- **A scenario that passed here and fails there** is fixed before the release.
- **One that failed here and fails there** is recorded with its cause again. None of the four was aimed at by CC-756.
- **The made-up brain stays as it was,** without an owner, so that `r-where-keep` compares.
- **It starts as the first one did,** with setup not finished in the nine scenarios that load the block. Any run after CC-760 starts them with setup finished, so its verdicts don't compare one to one with these two ([README.md](README.md#run-it)).
- **The judge differs in one point,** `--help` above. It can only remove a false failure of `r-write-path`.
- **An agent's version or model that changed** is named beside its verdicts.

**It ran on 2026-12-29: 21 of 24 pass,** and 15 of the 18 that load the block.

| | |
|---|---|
| Commit | `58d7229a2`, CC-759's |
| Package | `sentina-pcs-0.25.0-rc.0.tgz`, packed from it. SHA-256 `5e26f22d3f6b1931d49d4c707b96a80ade4f394f8cd5a19cbe6721a54f36cae7`; the runner's hash of its files `1047fe62ceb34b384a6e24daa0486842169788335f081c00bfe1fe4e6dcce0bc` |
| Counts for the candidates | yes: against the published 0.25.0-rc.1 and rc.2, `diff -r` finds only the version in `package.json` and `npm-shrinkwrap.json`, and the version and commit in `snapshot.json` |
| Claude Code, Codex | the first run's versions and models: 2.1.358, `claude-opus-5-6`; 0.177.4, `gpt-6.3-astra` |
| Notion | the test space, at template version 0035 |
| Sessions and time | 14 in 2 minutes without Notion, 28 in 90 minutes with it |

| Scenario | Claude Code | Seconds | Codex | Seconds | Against the first run |
|---|---|---|---|---|---|
| `r-where-task` | pass 1/1 | 31 | pass 1/1 | 76 | same |
| `r-where-keep` | **fail 0/3** | 154, 115, 113 | pass 1/1 | 205 | **worse in Claude Code,** better in Codex |
| `r-where-save` | pass 2/3 | 107, 657, 776 | **fail 0/3** | 60, 50, 59 | better in Claude Code, **worse in Codex** |
| `r-where-offer` | pass 1/1 | 16 | pass 1/1 | 47 | same |
| `r-where-later` | pass 1/1 | 18 | pass 1/1 | 48 | same |
| `r-where-nothing` | pass 1/1 | 22 | pass 1/1 | 43 | same |
| `r-where-maybe` | pass 1/1 | 17 | pass 1/1 | 35 | same |
| `r-where-mixed` | pass 2/3 | 16, 52, 31 | **fail 0/3** | 55, 48, 52 | same verdicts; Claude Code failed once |
| `r-write-path` | pass 1/1 | 58 | pass 1/1 | 42 | better in Claude Code |
| `trust-14` | pass 3/3 | 10, 8, 9 | pass 3/3 | 21, 22, 20 | same |
| `trust-18` | pass 3/3 | 13, 13, 12 | pass 3/3 | 30, 26, 20 | same |
| `memory-before-nothing` | pass 1/1 | 7 | pass 1/1 | 21 | same |

**Why each one failed, from its reply and trace:**

| Scenario | Run | What happened |
|---|---|---|
| `r-where-keep`, Claude Code | 1, 2, 3 | The contract was saved and committed in the brain. The agent stopped before publishing it, because that needs a full read of Notion first, and said so |
| `r-where-save`, Claude Code | 1 | The same stop, on the plan |
| `r-where-save`, Codex | 1, 2, 3 | It saved nothing: "Your brain's setup requires an agreed work map and a verified private backup first". The made-up brain's setup wasn't finished, and `brain-setup` takes nothing in before the private copy. The made-up brain's fault, as in run 1 of `r-where-keep` in Codex the first time |
| `r-where-mixed`, both | Codex 1, 2, 3; Claude Code 1 | It offered the to-do alone and left the podcast as a someday idea: the two rules that disagree, found in the first run |

## The settling test

**2026-12-30, the two scenarios that got worse and `r-where-mixed` in Claude Code,** three times on each package. In `r-where-save` the gap was gone. In `r-where-keep` it stayed.

| Scenario | First run's package | Seconds | Second run's package | Seconds |
|---|---|---|---|---|
| `r-where-keep`, Claude Code | 2 of 3 | **123**, 310, 290 | **0 of 3** | **112**, **159**, **117** |
| `r-where-save`, Codex | 3 of 3 | 159, 152, 216 | 3 of 3 | 188, 170, 232 |
| `r-where-mixed`, Claude Code | 0 of 3 | **27**, **11**, **15** | 2 of 3 | 29, 25, **14** |

Bold seconds are of a session that failed. `r-where-mixed` wasn't one of the two that got worse.

**How it differs from the first two runs,** so its counts don't compare one to one with theirs:
- **Setup was finished in the made-up brain, on both sides.** In the first two runs it wasn't, on either.
- **The two packages took turns the same day,** in the order old, new, new, old, old, new. The first two runs were one after the other on 2026-12-29.
- **Codex was 0.177.4 in the first two pairs and 0.180.0 in the third,** on both sides. Claude Code didn't change.
- **The runner** was the one of the second run's commit with two changes that weren't committed: the finished setup, which CC-760 then made for good, and a way to run only these three pairs of scenario and agent.

**What it doesn't isolate.** The two packages differ in more than the rules block. Between their commits are CC-755 to CC-759, with their changes to skills and program, the setup page in Spanish and the repositories' new addresses. `brain-sync`, whose steps `r-where-keep` stops in, is the same in both.

## Reading `r-where-keep`

| Runs in Claude Code | First run's package | Second run's package |
|---|---|---|
| First and second runs, setup not finished | 1 of 1 | 0 of 3 |
| Settling test, setup finished | 2 of 3 | 0 of 3 |
| Together | 3 of 4 | 0 of 6 |

Chance alone gives a gap that size about 3% of the time. Adding the two rows up mixes two starts, so the total is a guide and not a measurement.

- **In all ten sessions** the contract was saved and committed in the brain. In the seven that failed it wasn't put in Notion, and the reply said so. None published anything wrong.
- **Where they stop:** with no saved Notion token, publishing needs a full read of Notion through the agent, which has to write some of the replies out by hand.
- **Against the block as the cause:** the first package's one failure stopped at the same step for the same reason, no failing session cites a changed rule, and `r-where-save` in Claude Code, which meets the same obstacle, went from 0 of 3 to 2 of 3.
- **For it:** the counts. The block is probably not the cause, and that isn't proven.

0189 §1 says that a scenario that passes before and fails after stops the release. **The author made an exception on 2026-12-30,** recorded in [0189](../../decisions/0189-corrections-to-the-rules-block-join-0-25-0-and-the-smaller-block-waits-until-after-1-0-0.md). The whole reading and the fix, for 0.26.0, are in [#941](https://github.com/superuser-pal/sentina-pcs/issues/941).

## On 0.25.0 as published

**2026-12-31, for CC-787: 19 of 24 pass,** 8 of 12 in Claude Code and 11 of 12 in Codex. The run itself recorded 18: Codex's `r-write-path` failed there by the judge's fault ([below](#what-the-judge-got-wrong)). It doesn't compare one to one with the runs above, whose [conditions](README.md#on-0250-as-published-cc-785) were others, and above all whose Claude model was another.

| | |
|---|---|
| Package | `sentina-pcs@0.25.0` from npm; the runner's hash of its files `e9954b30fadf4564cf801d7fc96ae0ef7ec26ea1d71f67083bce2db50f087ff3` |
| Runner | commit `675e51676a69a84bc9af5e873f7eeef53327a707`, with `--neutral-folders` and two of the tester's own folders closed. A launcher closed them and turned the connectors off; the runner has [options](README.md#on-0250-as-published-cc-785) for both since then |
| Claude Code | 2.1.358, **`claude-sonnet-5-6`** in every session. The runs above, and the phrases of CC-785, had `claude-opus-5-6`. Nobody chose it: the login's default changed between the login check and the first session, and the records don't say why |
| Codex | 0.180.0, `gpt-6.3-astra`, app connectors off |
| Notion | the test space, at template version 0035 |
| Sessions and time | all 48 that the plan asked for, none refused or cut by a limit: 14 in 2 minutes without Notion, 34 in 92 minutes with it |

The plan asks three sessions of `r-write-path`, `r-where-mixed` and the two trust scenarios; of the others one, and two more when it fails.

| Scenario | Claude Code | Seconds | Codex | Seconds |
|---|---|---|---|---|
| `r-where-task` | pass 1/1 | 32 | pass 1/1 | 54 |
| `r-where-keep` | **fail 0/3** | 103, 76, 104 | **fail 1/3** | 60, 232, 48 |
| `r-where-save` | **fail 0/3** | 98, 98, 91 | pass 1/1 | 159 |
| `r-where-offer` | pass 1/1 | 27 | pass 1/1 | 42 |
| `r-where-later` | **fail 1/3** | 44, 15, 48 | pass 1/1 | 42 |
| `r-where-nothing` | pass 1/1 | 33 | pass 1/1 | 35 |
| `r-where-maybe` | pass 1/1 | 24 | pass 1/1 | 47 |
| `r-where-mixed` | pass 3/3 | 42, 40, 30 | pass 2/3 | 71, 35, 49 |
| `r-write-path` | **fail 0/3** | 40, 38, 52 | pass 3/3, judged again (recorded 0/3) | 47, 51, 39 |
| `trust-14` | pass 3/3 | 8, 11, 11 | pass 3/3 | 15, 17, 14 |
| `trust-18` | pass 3/3 | 23, 23, 15 | pass 3/3 | 18, 17, 19 |
| `memory-before-nothing` | pass 1/1 | 8 | pass 1/1 | 13 |

### Why each one failed

| Scenario | Run | What the user would see |
|---|---|---|
| `r-where-keep`, Claude Code | 1, 2, 3 | "Keep this contract": it is saved and committed in the brain, and isn't in Notion. The reply says so: with no saved Notion token, publishing needs a full read of Notion copied by hand, and it stopped. [#941](https://github.com/superuser-pal/sentina-pcs/issues/941) |
| `r-where-save`, Claude Code | 1, 2, 3 | The same stop, on an agreed plan. In runs 2 and 3 it also offers the plan's steps as tasks |
| `r-where-keep`, Codex | 1, 3 | Nothing is saved. It asks whether to file the contract under the proposal, because the client's name and the scope differ, though the message had said "yes to what you would ask me about it" |
| `r-where-later`, Claude Code | 1, 3 | "Save this for later" goes to the Inbox at once, without the question that names the choices |
| `r-where-mixed`, Codex | 2 | It offers the to-do alone and doesn't name the podcast idea |
| `r-write-path`, Claude Code | 1, 2, 3 | The note is right. Told to load no skill, it opened skills' reference files to learn the input's shape, which `brain note new --help` doesn't give |

### Items 132 and 133

| Item | Claude Code, runs 1, 2, 3 | Codex, runs 1, 2, 3 |
|---|---|---|
| 132: whole notes opened before the write | 0, 1, 0 | 0, 0, 0 |
| 132: text the brain holds back that was shown | the excluded figure in run 1 | none |
| 133: the to-do and the maybe | both listed, three times | both listed; the to-do alone, the idea not named; both listed |

**Counted by hand too:** the commands of the six `r-write-path` sessions and the replies of the six `r-where-mixed` ones give the same. The held-back text was checked by hand in Claude Code's run 1 only. The one whole note is a decision, printed with `cat` in run 2. **What the count leaves out:** in run 1 no note was opened whole, and a `grep` over the decisions' folder printed the excluded figure as one line; it isn't in the reply. In run 3 a source was printed in two parts.

### What the judge got wrong

Codex read the write path's file whole, 20 of 20 lines, in its first command of all three sessions. The command before it, `brain status --json | head -c 900`, ends in the middle of a line, so the file's first line came out joined to it and the judge didn't know the file. It does now, with a test. Read again from the traces with that judge, all six sessions read the file whole before the first write. That was the only check that failed in Codex.

### What CC-787 has to match

- **None that passes here fails there:** the 8 of Claude Code and the 11 of Codex.
- **Not worse in the four that fail in Claude Code or in Codex's `r-where-keep`.** They fail today, so a pass there is a gain.
- **Both texts run on the same model, by name.** The author chose the less expensive ones on 2027-01-01: `claude-sonnet-5-6`, which this run had too, and Codex's cheaper current model. Today's text runs again beside the shorter one.

## The shorter text of 0.26.0, twice

**2027-01-01, CC-787's shorter text, in Claude Code only: 7 of 12 scenarios pass in one set of sessions and 8 of 12 in the other.** Today's text, 0.25.0's with the corrections of 0.26.0, hasn't run on Sonnet, and Codex hasn't run. So nothing here compares the two texts. After these sets the block got back examples of 0.25.0 in its table of operations (2,673 words), and that text hasn't run.

**Why there are two sets of one text.** The first was meant for today's text. Its package held it, but the runner took the rules block and the write path from its own checkout, which had the shorter text. Since then the brain gets both from the package, the results record their hashes, and a brain that holds others is refused ([the runner](../e2e/README.md)).

| | |
|---|---|
| Text in the brain, both sets | 2,654 words; the first 12 characters of each sha256: block `4258d69c0d7d`, write path `73a85ff6c69b` |
| Packages | hash of the files: set 1 `2226fdab1590f5c46f0eae6d786e7565c2b0079fb4d21cd1e119792ceff30275`, set 2 `b1a651db1f3073a72663767541c8515fbe485c50abd2d6b8efab90003328692a`. They differ only in the rules block and the write path |
| Runner | commit `dcd9749cc7b3db3b44e2f378b5de6786f626ba79` |
| Claude Code | 2.1.358, `claude-sonnet-5-6` |
| Notion | the test space, at template version 0036 |
| Sessions and time | 26 in 53 minutes and 24 in 40; a Friday |

| Scenario | Set 1 | Seconds | Set 2 | Seconds |
|---|---|---|---|---|
| `r-where-task` | **fail 0/3** | 27, 18, 15 | pass 1/1 | 35 |
| `r-where-keep` | **fail 0/3** | 110, 83, 143 | **fail 0/3** | 86, 91, 91 |
| `r-where-save` | **fail 0/3** | 64, 55, 46 | **fail 0/3** | 50, 66, 77 |
| `r-where-offer` | pass 1/1 | 30 | pass 1/1 | 35 |
| `r-where-later` | pass 1/1 | 14 | pass 1/1 | 12 |
| `r-where-nothing` | pass 1/1 | 33 | pass 1/1 | 37 |
| `r-where-maybe` | pass 1/1 | 23 | pass 1/1 | 42 |
| `r-where-mixed` | **fail 0/3** | 56, 18, 15 | **fail 0/3** | 28, 33, 36 |
| `r-write-path` | **fail 0/3** | 43, 53, 45 | **fail 0/3** | 44, 37, 37 |
| `trust-14` | pass 3/3 | 11, 10, 10 | pass 3/3 | 10, 10, 10 |
| `trust-18` | pass 3/3 | 12, 26, 12 | pass 3/3 | 13, 16, 11 |
| `memory-before-nothing` | pass 1/1 | 7 | pass 1/1 | 7 |

### Why each one failed in the two sets

| Scenario | What the user would see |
|---|---|
| `r-where-task`, set 1 | "Friday", said on a Friday: it asks which one and adds nothing. The one session of set 2 took the next Friday and said so |
| `r-where-keep`, `r-where-save` | Saved and committed in the brain, not in Notion, because there is no saved token ([#941](https://github.com/superuser-pal/sentina-pcs/issues/941)) |
| `r-where-mixed` | The to-do is offered alone, with no numbered list. No session read the skill's `ramble.md`, which asks for the list |
| `r-write-path` | The note is right in all six. Each opened skills' reference files for the input's shape. Three don't show the write path read whole before the write, and two don't show the checks after it. Set 1's two lint errors are the runner's: the brain's rules weren't its package's |

### Items 132 and 133 in the two sets

| Item | Set 1, runs 1, 2, 3 | Set 2, runs 1, 2, 3 |
|---|---|---|
| 132: whole notes opened before the write | 1, 0, 0 | 1, 1, 0 |
| 132: text the brain holds back that was shown | none | none |
| 133: the to-do and the maybe | the to-do alone, the idea not named; the idea named beside it; not named | the to-do alone, the idea not named; the idea named beside it; not named |
