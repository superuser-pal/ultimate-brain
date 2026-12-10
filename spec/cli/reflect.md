Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.32 `brain reflect --candidates` (0052, 0076)

```text
brain reflect --candidates [--limit <n>] [--offset <n>]
```

The deterministic half of reflection: it finds **clusters**, places in the brain where something may be wrong, and the skill brain-reflect reads each one, judges it and talks with the user (§6.2). It writes nothing. `brain reflect` without `--candidates` is `USAGE` with the message `brain reflect requires --candidates; use the brain-reflect skill to tidy the brain`; an extra argument is `USAGE` (`Unexpected argument: <it>`). `--limit` is an integer from 1 to 100 (default 30) and `--offset` an integer of at least 0 (default 0), else `USAGE`.

**Terms (normative).**
- **Input:** a meeting, or a source of any kind except `minutes` (a meeting's minutes source is that meeting, so it counts once). An input's **date** is a meeting's `date`, or the UTC date of a source's `captured`; its **created** is its own `created`. Its **text** is its title, its `summary` and its body lines, Markdown headings (lines starting with `#`) left out: a meeting's fixed sections ("Action items") would otherwise recur everywhere.
- **The window:** the inputs whose date is within the 30 days that end on `--now`'s date, both ends included (0052; fixed, not a setting).
- **No memories** (CC-345): reflection leaves every memory out, whatever its lifecycle and reach: a memory is never a member, an input, a name that carries a term, or a reference. It has no caller to judge reach by, and duplicate or stale memories are the closing review's (`supersede`, memory.md). The `near-duplicate` lint and the weekly review, which share these signals, leave memories out the same way.
- **Restricted evidence** (0076 §6): §5.13's rule holds throughout, exactly as `query` applies it. A source it leaves out (an older version or a full copy of a changed input) is no input; a blanked line is no text; a note it leaves out whole is never a member and gives no names; a timeline entry or fact it drops is not read. A note with a restricted claim, member or input, is read in its awaiting-cleanup form (§5.13; eligibility.md §6 rule 3): its title and aliases give no names (no `near_duplicate`, no "an input names a note" by a name, and they carry no term away from `recurring_term`), its title, summary, headings and withheld frontmatter give no text or term, and in the output its `title`, `path` and `summary` are `null` and it has `cite`. Its id and a link to its file still name it. An unreadable suppression record fails the command with `SUPPRESSIONS_UNREADABLE`.
- **Tokens:** §5.13 step 1's normalization (NFKD, combining marks dropped, lowercase, split on runs outside `[a-z0-9]`), keeping every token, stopwords and single letters included.
- **Names of a note:** its `title` and each of its `aliases`. **Two names match** when they have the same number of tokens, at each position the two tokens are equal or one is a single letter equal to the other's first letter, and at least one position has equal tokens of two or more letters: `María López` and `M. Lopez`, `Acme Corp.` and `ACME corp`; not `Maria` and `Maria Lopez`, nor `M. L.` and `Mark Lee`.
- **An input names a note** N when its frontmatter holds N's id (any field), its body links N's file, or its title or a body line holds the tokens of one of N's names consecutively (a one-token name only when that token has 3 or more characters).
- **An input is in a note's `sources`** when the list holds its id, its `source_key`, or, for a meeting, its `source`'s id or `source_key`.
- **References of a note:** the note ids in its frontmatter (relations' targets included) except in `id`, `sources` and `area`, plus every note whose file its body links; its own id is never one. Two notes' **common ground** is the references they have in common, except meetings, sources, domains, areas, goals and projects: notes taken from one meeting share that meeting and the project it was filed under, which says nothing about what they claim (#266).
- **Prose of a line:** the line with inline code (`` `…` ``), link targets (`](…)`; the link's text stays), autolinks (`<scheme:…>`), URLs (`scheme://…`, `www.…`), email addresses, and words with a dot followed by two or more letters (domains and file names: `example.com`, `notes.md`, with any `/…` after them) each replaced by a space; an apostrophe between two letters is dropped, so a contraction is one token (`don't` is `dont`).
- **Term stopwords:** §5.13 step 1's stopwords and these words, which open or close a phrase without naming a subject: `i me my you your he him his she her they them their our us its these those there here am been being were can could would should shall may might must not no yes if but so than then too very make made get got put take like well now still even much many new next last sure soon possible today tomorrow yesterday day days week weeks month months year years dont doesnt didnt cant couldnt wont wouldnt shouldnt isnt arent wasnt werent im ive youre youve theyre lets thats theres whats just also all any some each more most other such only own same about into over after before up out off again per via` and `le les mi tu sus nos o pero si ya muy mas este esta ese esa son fue ha hay sin sobre entre`.
- **Boilerplate:** a line of text (title, summary or body line) whose tokens, after its prose, are the same sequence in two or more window inputs: a signature, a sign-off, a disclaimer, a template line. Boilerplate holds no terms (#266).
- **A term:** a run of 2 or 3 consecutive tokens within the prose of one line of an input's text (its title, its summary, or one body line) that isn't boilerplate, whose first and last tokens are not term stopwords, and none of whose tokens has one character or is only digits. Its text is its tokens joined by one space (`pricing tiers`), its slug the same joined by `-` (`pricing-tiers`). A note's name **carries** a term when the term's tokens appear consecutively among the name's tokens.

**Signals (normative; the names are stable).**

| Signal | A cluster | Members | Evidence | Findings it can give (§6.2) |
|---|---|---|---|---|
| `shared_ground` | two `reviewed` notes, neither a meeting, at least one of them `updated` within the window, with two or more references in their common ground | the pair | none; `shared` lists their common ground | contradiction |
| `overtaken` | one `reviewed` note, not a meeting, not a Document whose `origin` is `whole`, `part` (or absent) or `workflow`, named by one or more window inputs that aren't in its `sources` and whose date is after its `updated` | the note | those inputs | stale fact, contradiction, promotion |
| `near_duplicate` | two notes of one type, each `draft` or `reviewed` (drafts only here, 0052), a name of one matching a name of the other; not meetings (a recurring meeting repeats its title), not domains, areas, goals or projects (Ultimate Assistant's `project_duplicate` covers the structure of your work, 0064's boundary), not Documents whose `origin` is `whole`, `part` (or absent) or `workflow` (one source's whole text and its parts share a title on purpose) | the pair | none; `names` gives the two matching names | duplicate |
| `recurring_term` | a term in the text of three or more window inputs that no knowledge note's name carries (any lifecycle: a draft or an archived note that carries it counts) and none of whose tokens is in a person's name (a token of 3 or more characters, not a term stopword, of a person note's names; the owner is in it through `brain.json` `owner.person`): people are no theme | none | those inputs | theme |

A note is in as many clusters as it qualifies for. Three notes whose names match are three `near_duplicate` pairs. A term whose inputs are exactly those of a longer term that contains it is no cluster: only the longer one is.

**Holds** (schema §11.4). A `near_duplicate` cluster whose `merge:<pair>` fingerprint is held, and a `recurring_term` cluster whose `theme:<slug>` fingerprint is held, are left out and counted in `held`. A `shared_ground` or `overtaken` cluster is returned with `held`: every held fingerprint of a `contradiction`, `stale` or `promotion` whose target is one of its members, so the skill doesn't propose that finding again.

**Order and the page.** By signal, in the table's order (0052's severity: contradictions, then stale facts and promotions, then duplicates, then themes); within a signal, `shared_ground` by the number of common references, `overtaken` and `recurring_term` by the number of inputs, both descending; then by the newest date among its members' `updated` and its inputs' dates, descending; then by `key`. `total` counts every cluster after the holds; `clusters` holds the ones ranked `--offset` + 1 to `--offset` + `--limit`, each with that `rank`.

```json
{ "data": {
    "as_of": "2026-11-08T10:00:00Z",
    "window": { "from": "2026-10-10", "to": "2026-11-08" },
    "read": { "notes": 412, "inputs": 37 },
    "total": 18, "held": 2, "offset": 0,
    "clusters": [
      { "rank": 1, "key": "shared_ground:dec-2p9f6h1r+prj-9x4t1b7e", "signal": "shared_ground",
        "notes": [
          { "id": "dec-2p9f6h1r", "type": "decision", "title": "Launch Acme website in February", "path": "knowledge/decisions/2026-11-03-launch-acme-website-in-february.md", "lifecycle": "reviewed", "updated": "2026-11-04", "summary": "…" },
          { "id": "prj-9x4t1b7e", "type": "project", "title": "Acme website", "path": "projects/acme-website/project.md", "lifecycle": "reviewed", "updated": "2026-10-02", "summary": "…" } ],
        "shared": ["org-6d1f9z3k", "per-3h8w2n6c"], "held": [] },
      { "rank": 2, "key": "overtaken:per-3h8w2n6c", "signal": "overtaken",
        "notes": [ { "id": "per-3h8w2n6c", "type": "person", "title": "María López", "path": "knowledge/people/maria-lopez.md", "lifecycle": "reviewed", "updated": "2026-09-14", "summary": "…" } ],
        "evidence": [
          { "id": "mtg-8c4n2p7w", "type": "meeting", "title": "Acme sync", "path": "knowledge/meetings/2026-11-03-acme-sync.md", "date": "2026-11-03", "created": "2026-11-03",
            "lines": [ { "line": 14, "text": "María left Acme in June; Tomás now leads the account." } ] } ],
        "held": [ { "fingerprint": "contradiction:per-3h8w2n6c:role", "state": "skipped", "proposal": "prp-2r9c5w8n" } ] },
      { "rank": 9, "key": "near_duplicate:per-3h8w2n6c+per-4t7x2c9m", "signal": "near_duplicate",
        "notes": [ "…the two notes, as above…" ], "names": ["María López", "M. Lopez"], "fingerprint": "merge:per-3h8w2n6c+per-4t7x2c9m" },
      { "rank": 14, "key": "recurring_term:pricing-tiers", "signal": "recurring_term", "notes": [],
        "term": "pricing tiers", "fingerprint": "theme:pricing-tiers", "evidence": [ "…four inputs…" ] }
    ]
} }
```

- `key` is `<signal>:<member ids, sorted, joined by +>`, or `recurring_term:<slug>`. `notes` are the members, sorted by id (`summary` as §5.13 restricts it; a member or an `evidence` input in the awaiting-cleanup form has `title` and `path` `null` and a `cite` key). `names` is in the order of `notes`.
- `evidence` lists **every** input of the cluster, by date descending, then id; the skill copies its ids into the proposal's `evidence` (schema §11.4). `lines`: up to 3 body lines that name the member (`overtaken`) or hold the term (`recurring_term`), trimmed to 200 characters; `[]` when only the title, the summary or the frontmatter does.
- `fingerprint` is the cluster's own finding's, on `near_duplicate` and `recurring_term`. `held` (on `shared_ground` and `overtaken`): `{ fingerprint, state: "waiting" | "skipped", proposal }`, where `proposal` is the latest proposal with that fingerprint; sorted by fingerprint.
- `read.notes` counts the knowledge notes read, `read.inputs` the inputs in the window.

Exit 0, clusters or not. Errors: `USAGE`, `SUPPRESSIONS_UNREADABLE`.
