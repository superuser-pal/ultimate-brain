# Upkeep: a long note, a citation to an old version, a fact in two homes

What the weekly row's **Knowledge upkeep** lines and the audit's findings lead to, one note at a time, when the user asks (spec/knowledge-upkeep.md §1). Read only through `brain query --read`, and write only proposals the user said yes to. Without a yes, every note stays as it is.

## A long note: propose a split

A note is long over 1,500 words or 10 KB. Length alone is no reason to split: when it is about one thing, say so and leave it.

1. **Can it be split?** A person, org, project, Area, goal, decision, question, meeting, Factory, or a Document the brain wrote (`origin: learned`). Never a source, a memory, a view, a domain or a Document kept whole or promoted: that text is someone's own. Say it is long and stop.
2. **Read it whole.** With `restricted: true`, or a note in its awaiting-cleanup form, propose nothing: say it waits for a clean-up first.
3. **Draft the write set:**
   - **The hub** is the old note, with its id, path, links and every field. `hub_body` is the text that stays: what the note is, and what holds for all its subjects. Never write a `## Split into` or `## Dividida en` heading: the CLI adds the list of links. Keep the sections its type needs.
   - **One new draft per subject,** each with an `id` from `brain id new <type>`: a `reference` with `origin: learned`, or a `decision`, `question`, `person` or `meeting` when the text is one. Move the text word for word, with its dates and its passage references (`^[src-…]`). Give each the `sources` its text rests on, and the hub's `projects` or `area`.
   - **Facts, timeline and relations stay on the hub,** never copied to a draft. No sentence is lost, added or in two places.
4. **Show it all in the chat:** the hub's text, then each draft by title with its text, then: `Split it like this? (yes / no / later, or say what to change)`. A change is drafted and shown again.
5. **Write it:** `brain proposal new --input <file>`:
   ```json
   { "proposals": [ { "kind": "split_note", "title": "Split Harbour pilot into 2 notes", "target": "prj-…",
     "hub_body": "…", "split_into": [ { "id": "ref-…", "type": "reference", "title": "Harbour pilot: suppliers",
       "frontmatter": { "origin": "learned", "summary": "…", "sources": ["src-…"], "projects": ["prj-…"] }, "body": "…" } ],
     "why": "two subjects in one note, 2,100 words", "source": "agent:brain-reflect/<session id>", "passages": ["src-…#¶4:…"] } ] }
   ```
   `passages` holds every passage reference in the texts, or the note's own sources when it has none. `INPUT_INVALID` names what doesn't fit, a link that wouldn't resolve included: fix that and send it again.
   - **yes:** `brain apply` with `approve`, `decided_by: chat`, `note` = the user's words. Then `brain proposal backlog`, so the new drafts wait for their review ("what needs my decision").
   - **later:** no decision; it waits. **no:** write nothing.
   - `closed` as stale or `SOURCE_EXCLUDED`: the note changed or part of it was excluded since. Nothing was split; offer to draft it again.
6. `brain index`, `brain views`, `brain lint`, commit `split: <note title>`, publish and push as SKILL.md's "Done".

## A citation to an earlier version of a source

The note cites a source that a newer version replaced. The older version stays, and so does a citation that is about the past ("the first draft said …"). Read the claim, the passage it cites and the newer version:
- the newer one says the same: nothing changes in what the note says. Tell the user, and leave it;
- it says something else: an `update_fact` or `replace_line` proposal with the newer source's passage, asked like any change;
- the newer version isn't shown to you: say only that the note cites an earlier version.

## One fact in two homes

Two current notes give the same fact of the same thing. Same value: name both, and propose taking it out of the one it doesn't belong to only when the user asks. Two values: it is a contradiction ([judging.md](judging.md)), one question with both values and where each comes from. An old value in a timeline is history, not a second home.
