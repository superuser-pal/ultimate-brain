Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.9 `brain views`

```text
brain views [--project <id> | --area <id>] [--check]
```

Regenerates `brief.md` and `decision-log.md` for every project (in `projects/` and `archive/projects/`), or one project, and `areas/briefs/<slug>.md` for every area, per schema §16 (CX-07, 0041). Reports are never touched. Creates missing view files (with a new `vw-` id). Replaces only the generated block; the `@user` block is preserved byte for byte. Idempotent per schema §16. An existing view file without exactly one well-formed `@generated` block is **not** rewritten (it may hold your text): it is listed in `errors` as `{path, reason: "MARKERS_INVALID"}` and the command exits 1.

A note with `reach: local` is in no view of a project or area that is published (0.21.0; schema §16, [eligibility.md](../eligibility.md) §18).

```json
{ "data": {
    "projects": 1,
    "areas": 1,
    "written": ["areas/briefs/clients.md", "projects/acme-website/brief.md"],
    "created": [],
    "unchanged": ["projects/acme-website/decision-log.md"],
    "errors": [],
    "check": false
} }
```

`--project` rebuilds only that project's two views, `--area` only that area's brief. `--check`: writes nothing, lists what would change in `written`/`created`, exit 1 if any. Errors: `UNKNOWN_ID` (`--project`, `--area`).

**Restricted evidence (0055, capture-and-review §5.1; eligibility.md §6 rule 5).** Views render only eligible evidence: with an active suppression in `_suppressions/`, a note that rests only on a suppressed passage, or on a changed input it cannot map (or of unknown lineage), is left out, and a restricted statement is removed from its note's text before rendering. A note with a restricted claim (the awaiting-cleanup form of §5.13) is shown by its type and id only: its item line has `<type> <id>, title withheld: awaiting cleanup` in place of the linked title (`- 2026-11-03 — decision dec-7k2m9q4x, title withheld: awaiting cleanup (accepted)`), no link, and nothing of its title, aliases, summary or tags; the line's other parts (a date, an assessment, a status, a role fact that is live) name no content. Such a line rests on no text of the note, so the note is not in `generated_from`. Its title comes back at the first `brain views` after the note's cleanup resolves it. A new view whose project or area has a restricted claim, or is restricted whole, is titled `<type> <id>, title withheld: awaiting cleanup — brief` (or `— decision log`). `brain lint` computes `view-stale` the same way, so a suppression or a cleanup makes the affected views stale until `brain views` or `brain source extract` regenerates them. Whether a view may be read at all is §5.13.1's rule ("Views").

**In Spanish (0.24.0, [language.md](../language.md)).** The generated block is written in `settings.language`: its headings, `- None`, the waiting line, whose a line is, and the words for a decision's assessment and a Document's `origin`. Titles, facts and dates are shown as the brain stores them. A Project's Status and Priority are said in the language of the **space** (`notion.language`): `Activo` and `Alta` in a Spanish space, `Active` and `High` in an English one, whatever the replies are in. A change of the setting rewrites no file by itself: until the next `brain views`, `--check` lists the views and `brain lint` calls them `view-stale`, as for any other change. The user block and the frontmatter don't change with the language: a new view file's `title` ends in `resumen` or `registro de decisiones`, and an existing one keeps the title it has.
