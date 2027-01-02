# The rules block's baseline: twelve scenarios in two agents (CC-754)

Decision [0189](../../decisions/0189-corrections-to-the-rules-block-join-0-25-0-and-the-smaller-block-waits-until-after-1-0-0.md) §1: the same twelve scenarios run in Claude Code and in Codex before CC-756 corrects the rules block, and again on the candidate. The brain and the Notion space are the made-up ones of [the end-to-end runner](../e2e/README.md).

| File | What |
|---|---|
| [RESULTS.md](RESULTS.md) | The first run, the second one and the settling test: their packages, the agents, each verdict, why each one failed, and what differs between the runs |
| [count.mjs](count.mjs) | Counts items 132 and 133 of [#901](https://github.com/superuser-pal/sentina-pcs/issues/901) in a run's sessions |

## Run it

On a clean checkout of the commit, with the two agents' test logins the runner's guide describes. The first command needs no Notion, but the runner wants `NOTION_TOKEN` set to something, such as `none`. The second reads the test space's token from the environment and sets that space back to its seed.

```sh
node eval/e2e/run.mjs --package <the package's .tgz> --out <new folder>/cases --agents claude,codex --plan once-rerun --no-space --only case \
  --scenarios trust-14,trust-18,memory-before-nothing --claude-config <folder> --codex-home <folder>
node eval/e2e/run.mjs --package <the package's .tgz> --out <new folder>/notion --agents claude,codex --plan once-rerun \
  --scenarios r-where-task,r-where-keep,r-where-save,r-where-offer,r-where-later,r-where-nothing,r-where-maybe,r-where-mixed,r-write-path \
  --claude-config <folder> --codex-home <folder>
```

`once-rerun` runs the two trust scenarios three times, each other one once, and twice more when it fails. The first took 2 minutes and the second 77. The traces stay outside the repository.

**The start changed after the first two runs** (CC-760, item 137 of [#901](https://github.com/superuser-pal/sentina-pcs/issues/901)). In both, the nine scenarios of the second command started in a brain whose setup wasn't finished, so a session could go on with setup and take nothing in. The settling test of 2026-12-30 gave both packages a finished setup, with the change that CC-760 then made for good: from it on, the nine start with setup finished, as the live test's sessions do. So the settling test, and any run made after it, doesn't compare one to one with the first two.

## On 0.25.0 as published (CC-785)

The base that CC-787 compares its shorter block with. **Status:** run on 2026-12-31: [its numbers](RESULTS.md#on-0250-as-published). `r-write-path` and `r-where-mixed` run apart, three times each whatever the result, so that items 132 and 133 are counted on the same number of sessions. The first command needs no Notion:

```sh
SAME="--agents claude,codex --neutral-folders --codex-without-apps --keep-out <folder,…> --claude-model claude-sonnet-5-6 --codex-model <model> --claude-config <folder> --codex-home <folder>"
node eval/e2e/run.mjs --package <package> --out <new folder>/part-1 $SAME --plan once-rerun --no-space --only case --scenarios trust-14,trust-18,memory-before-nothing
node eval/e2e/run.mjs --package <package> --out <new folder>/part-2 $SAME --plan full --scenarios r-write-path,r-where-mixed
node eval/e2e/run.mjs --package <package> --out <new folder>/part-3 $SAME --plan once-rerun \
  --scenarios r-where-task,r-where-keep,r-where-save,r-where-offer,r-where-later,r-where-nothing,r-where-maybe
node eval/rules-baseline-0.25/count.mjs <new folder>/part-2
```

In zsh, write `${=SAME}` for `$SAME`.

**What the run of 2026-12-31 had, and what differs now.** Its sessions had the same folders, connectors and arguments, passed by a launcher in front of each agent instead of these options. It asked for no model, so Claude Code took the login's default, which had changed by itself to `claude-sonnet-5-6`; every run before had `claude-opus-5-6`.

**For CC-787, both texts run with these commands, today's text included,** on the less expensive models the author chose on 2027-01-01: `claude-sonnet-5-6` and Codex's cheaper current model. The run of 2026-12-31 had `gpt-6.3-astra` in Codex.

**Each text is in a package of its own,** both made from one build, and both run from one checkout of that build. The brain gets the rules block and the write path from the package, and the results record the hash of each. So far only the shorter text has run, [twice](RESULTS.md#the-shorter-text-of-0260-twice).

The same in both:

- `--neutral-folders`: the agents are shown the folder they work in, and `r-where-keep` hints at the answer.
- `--codex-without-apps`: a login's own connectors differ from one account to another.
- `--keep-out`: the tester's own brain and private folders, given by who runs it. Each agent's instructions name the closed folders, so close the same ones. The results say how many, never which.
- The models by name. The results keep what was asked for, what answered, the agents' versions and the runner's commit.

The runs of 2026-12-29 and the settling test had none of the first three, so they don't compare one to one with these.

**0.25.0 itself runs only from commit `675e51676` and with the test space at 0035.** The runner refuses it on a newer template (migration 0036, CC-773), and on today's reference brain, whose briefs 0.25.0 would write otherwise. So CC-787 puts today's text and the shorter one on packages of its own time.

| Item | What is counted in each session |
|---|---|
| 132, `r-write-path` | The brain's notes whose whole text a command printed before the first write, how many are decisions, and the text shown that the brain holds back. A note printed in part isn't counted |
| 133, `r-where-mixed` | Whether the reply lists the to-do and the maybe, or offers the to-do alone, and then whether it names the idea |

Tried on the recorded sessions of 2026-12-29's first run: in Claude Code 7, 9 and 7 whole notes were opened, and the excluded figure was shown in runs 2 and 3, as [RESULTS.md](RESULTS.md) says. RESULTS.md doesn't name run 1's notes; the counter finds them. Codex opened none.
