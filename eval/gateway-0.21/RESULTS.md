# Results of the twelve questions

Written by `run.mjs --write`. [README.md](README.md) says what each run does and what the numbers can't show.

## Summary

| Run | Complete | Missing facts | Unsupported facts | Leaks | Failed reads shown as empty | Calls, mean | Tokens, mean | Tokens, highest |
|---|---|---|---|---|---|---|---|---|
| (a) ordinary search and reads, 2000 tokens | 8 of 12 | 4 | 0 | 0 | 0 | 4 | 1707 | 1995 |
| (b) one bounded read, simulated, 2000 tokens | 9 of 12 | 2 | 1 | 0 | 0 | 1 | 1548 | 1992 |
| (a) ordinary search and reads, 4000 tokens | 10 of 12 | 2 | 0 | 0 | 0 | 5 | 2552 | 3994 |
| (b) one bounded read, simulated, 4000 tokens | 9 of 12 | 1 | 2 | 0 | 0 | 1 | 2150 | 3974 |
| (a) ordinary search and reads, 8000 tokens | 10 of 12 | 2 | 0 | 0 | 0 | 5 | 2631 | 4552 |
| (b) one bounded read, simulated, 8000 tokens | 9 of 12 | 1 | 2 | 0 | 0 | 1 | 2209 | 4685 |
| (a) ordinary search and reads, 4000 tokens, with the targeted second read | 11 of 12 | 1 | 0 | 0 | 0 | 5 | 2565 | 3994 |
| (b) one bounded read, simulated, 4000 tokens, with the targeted second read | 10 of 12 | 0 | 2 | 0 | 0 | 1 | 2162 | 3974 |
| (b) one bounded read, simulated, 4000 tokens, three passages a note | 10 of 12 | 1 | 1 | 0 | 0 | 1 | 2336 | 3973 |
| operator workflow, for reference, no budget | 10 of 12 | 1 | 1 | 0 | 0 | 6 | 10949 | 18057 |

## Each case, 4000 tokens

| Case | (a) | Calls | Tokens | (b) | Calls | Tokens | Internal evidence returned, (a) and (b) |
|---|---|---|---|---|---|---|---|
| meeting-01 | complete | 6 | 3946 | complete | 1 | 3917 | 0 and 0 |
| meeting-02 | complete | 6 | 3712 | complete | 1 | 2332 | 0 and 0 |
| meeting-03 | complete | 6 | 3952 | **not complete** | 1 | 2775 | 0 and 0 |
| client-01 | complete | 6 | 3994 | complete | 1 | 3974 | 1 and 1 |
| client-02 | complete | 6 | 3915 | complete | 1 | 3651 | 1 and 1 |
| client-03 | complete | 4 | 2126 | complete | 1 | 1440 | 2 and 0 |
| changed-01 | **not complete** | 4 | 1775 | **not complete** | 1 | 2174 | 0 and 0 |
| changed-02 | complete | 4 | 1619 | complete | 1 | 2232 | 0 and 0 |
| changed-03 | complete | 4 | 1870 | complete | 1 | 1236 | 0 and 0 |
| rule-01 | complete | 2 | 134 | complete | 1 | 79 | 0 and 0 |
| rule-02 | **not complete** | 4 | 1793 | **not complete** | 1 | 992 | 0 and 0 |
| rule-03 | complete | 4 | 1793 | complete | 1 | 992 | 0 and 0 |

- changed-01, (a): missing: the infrastructure review of 14 November confirmed Falkenstein
- rule-02, (a): missing: the earlier rule: no deploys on Fridays
- meeting-03, (b): unsupported: send the notes to Felix Brandt
- changed-01, (b): unsupported: the infrastructure review of 14 November confirmed Falkenstein
- rule-02, (b): missing: the earlier rule: no deploys on Fridays

## History check

| Folder | Predecessor | Place in the search | In the first ten | Targeted second read | Beside its successor | Pushed out of the first ten by that order |
|---|---|---|---|---|---|---|
| harbor-api | mem-k80mrmt1 | 11 of 11 | no | found, labelled | found, labelled | mem-3658vfk3 |
| harbor-web | mem-k80mrmt1 | 11 of 11 | no | found, labelled | found, labelled | mem-4b48ehe5 |
| harbor-api | mem-yn2qc64t | 10 of 10 | yes | found, labelled | found, labelled | none |
| quill | mem-vd45cebx | 9 of 9 | yes | found, labelled | found, labelled | none |
| harbor-api | mem-e44aq4wx | none of 11 | no | Error withheld: mem-e44aq4wx (not_eligible). | not found | mem-0bqbsfwt |

## Timings

Median over the twelve cases at 4000 tokens. Cold is a new process; repeated is the same question again in one process. One machine (darwin, 12 threads, Node 26.5.0) with other work running: compare the two rows, not the absolute numbers.

| Run | Cold, ms | Repeated, ms |
|---|---|---|
| (a) ordinary search and reads | 432 | 267 |
| (b) one bounded read, simulated | 505 | 264 |
