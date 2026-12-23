# Checked drafts: one question

The weekly review checks each changed draft against the passages it cites, claim by claim, and marks the ones where every claim holds (spec/knowledge-upkeep.md §2). A mark says the draft matches its sources. It never accepts the draft: the user does, here.

1. **Which:** `brain weekly checked`. Its `checked` are the drafts whose mark still holds; its `lost` are not shown as checked. Keep those that sit in a waiting `review_notes` proposal (its `notes`). With none, there is no such question.
2. **Ask** where the first of their sources would be asked, and leave these drafts out of their sources' questions:
   ```
   4 drafts were checked against their sources, and every claim holds:
     a) Lena Fischer   b) Harbour pilot   c) Move billing to March   d) Quarry website
   Accept all, all except …, or later?
   ```
   Show a draft's text when the user asks for one (`brain query --read`).
3. **Check again** right before applying: `brain weekly checked`. A draft now in `lost` isn't applied: say so with its reason in words (`CHANGED` it was edited since, `EVIDENCE_CHANGED` its source has a newer version, `RESTRICTED` it rests on something you left out, `CITATION_FINDING` a quote doesn't match, `NOT_A_DRAFT` or `GONE` it is no longer a draft). It goes back to its source's question.
4. **Apply** one decision per `review_notes` that holds accepted drafts: `approve`, with **every other item** it lists in `exclude`, so its changes, links and other notes stay undecided in the new pending proposal `apply` makes. When the user accepted all it holds, no `exclude`. "Except b" leaves b in its source's question; only "reject b" turns it down.
