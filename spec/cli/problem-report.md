Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.43 `brain problem-report` (0.20.0, decision 0112 §14; [0123](../../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) §4)

```text
brain problem-report --agent <claude|codex> [--failed "<command line>"] [--code <ERROR_CODE>]
brain problem-report --check <file|->
```

Builds the report the user sends on "report this problem", redacts it by code, and refuses it when anything private is still in it. It makes no network call and writes nothing; the skill shows the text whole and sends it only after a yes.

**Language** (0.24.0, [language.md](../language.md)): the report and its title are English in every brain, because the project reads them. `Nothing private found.` and the message of `REPORT_NOT_SAFE` are in the brain's language; its `details` are the same in both.

**The fields** (normative; every value is a count, a version, a code, a name from the product, or a timestamp):

```text
Ultimate Brain problem report
CLI 0.20.0 · skills ultimate-brain-skills 1.12.0 · agent Claude Code · platform darwin
Failed: brain sync plan --input <value> --json · INPUT_INVALID
Brain: notes 214 · proposals pending 3 · decisions waiting 2 · index stale no · views stale 1 · on its branch yes · unreadable records 0 · skills pinned
Settings: modules orgs, documents, reports, tasks · publish ask · push auto · status line off
Schedule: Claude Code · catch-up 07:30 · weekly-review Mon 08:00 · paused no
Runs: catch-up complete 6 Dec 07:30 · weekly-review failed 30 Nov 08:00 (timeout) · missed 0
Warnings: run-problem:weekly-review, schedule-old-entries
Log:
- 2026-12-06T06:31:12Z catch-up mode=unattended inputs=2 left=0 skipped=0 waiting=1 failed=0 report=no notes_read=14 seconds=210
```

- Line 2: the CLI's version, the skills' name and version from the pin (§5.28), the agent (`--agent`: the skill names the agent it runs in), and `process.platform`.
- `Failed:`, only with `--failed` or `--code`: the command reduced to its command words and option names, each option's value and every other argument written `<value>`, then the error code. A word that isn't one of the CLI's command words or that command's options becomes `<value>`; `--code` must be a code of §3.5 (`USAGE` otherwise).
- `Brain:`, `Settings:`, `Schedule:`, `Runs:` and `Warnings:`: from `status` (§5.2): counts, the states' names, each job's slot and last run's `outcome`, `reason` and slot, and from 0.22.0 its `check` when that isn't `passed` (as `check outside` or `check unknown`, never the paths), the missed count, and the keys of `attention.warnings` with the part after `:` kept only when it is a job (`repo-not-found:<name>` becomes `repo-not-found`). No `says`, message or path.
- A part with nothing to report says so (CC-379): `Schedule: none` with no `settings.schedule` object, `<job> none` in `Runs:` for a job with no run, `Warnings: none`, `skills <state>` on line 2 when no skills are pinned (`skills unpinned`), and `Failed: <code>` with `--code` alone.
- `Log:`: the last 20 log lines (§3.9), newest last, **only fixed-grammar lines, safe by construction** (#550 default 18): each written as `- <timestamp> <op>` and then only the pairs whose key is one of `inputs`, `left`, `skipped`, `waiting`, `failed`, `notes_read`, `seconds`, `created`, `proposals`, `tasks`, `actions`, `doubtful`, `cleaned`, `targets`, `queued`, `changes`, `applied`, `declined`, `open`, `stale`, `undone`, `restored`, `notes`, `documents`, `examples` with a value of digits only, or one of `mode`, `complete`, `coverage`, `report`, `published`, `result`, `step`, `by`, `tidy`, `credits` with a value from that key's closed list in this document, or `reason` with a code of §3.5 or setup.md §12.2. The closed list of `report` is `yes` and `no` (the catch-up line) and, from 0.23.0, `sent` and `declined` (setup's `finished` line, setup.md §4.1). A line whose op isn't one §3.9 names is left out. The id, the title and every other pair (`failures`, `slot`, `week` among them) are dropped.

**Redaction by code** (0112 §14), over the whole text except its **fixed text** (§5.43.1: the template's labels and words, the CLI's command and option names, its codes and state names, which come from the product and are never replaced, so a note titled `Schedule` leaves the `Schedule:` label as it is; CC-379 tests that case; a match that reaches outside the fixed text is replaced whole, as §5.43.1 counts it), in this order, as whole words, case and accents folded (NFKD, combining marks dropped, lowercase): the home folder (as given, and as `~`) → `<home>`; any other absolute path, and every path in `brain.json` → `<path>`; an email address → `<email>`; a Notion link (`notion.so`, `notion.site`) → `<notion-link>`; a Notion id (32 hex digits, with or without its dashes) → `<notion-id>`; the owner's name and their person note's title and aliases → `<owner>`; each name in `brain.json` `repos` and `factories`, and the owner and name of the backup's `origin` → `<repo>`; every note's title and alias → `<title>`.

**Then the refusing pass:** the private-content scan (§5.43.1) on the redacted text. A hit fails the command with `REPORT_NOT_SAFE` (exit 5), whose `details` are `[ { "line": <n>, "kind": "<kind>" } ]` and never the matched text: **nothing is offered for sending**, and the skill says which lines and kinds blocked it.

**Output.** `data` = `{ "text", "title", "label": "problem-report", "repository", "issue_url", "url_fits" }`: `title` is `Problem report: <CLI version>, <agent>` (`, <code>` added with one); `repository` is `owner/name` from the `repository` field of the package's `package.json`, as setup's report reads it (setup.md §12); `issue_url` is `https://github.com/<repository>/issues/new?title=<title>&body=<text>`, both URL-encoded, with **no `labels` parameter**, since GitHub answers 404 when the user may not add the label ([creating an issue from a URL query](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/creating-an-issue#creating-an-issue-from-a-url-query), read 2026-12-07); `url_fits` is `true` when `issue_url` is at most 8,000 characters, under the length at which GitHub answers "414 URI Too Long" (same page).

**Sending** (the skill, after the user's yes; no telemetry, nothing sent any other way):
- with `settings.gh` `on` and `gh` signed in: `gh issue create --repo <repository> --title <title> --label problem-report --body-file -`, the text on standard input ([gh issue create](https://cli.github.com/manual/gh_issue_create)). GitHub drops a label silently for a user without push access ("Labels are silently dropped otherwise", [create an issue](https://docs.github.com/en/rest/issues/issues#create-an-issue), read 2026-12-07); should `gh` refuse instead, the skill sends again without `--label`. The label is `problem-report` (#550 default 17).
- with `gh` off or missing: the link, when `url_fits`; otherwise the link with the title only, and the text to paste into it.

**`--check <file|->`** runs only the refusing pass on a text the caller built, with the setup report's fixed text allowed (§5.43.1): `data` = `{ "safe": true }`, or `REPORT_NOT_SAFE`. The setup report uses it before it is shown (setup.md §12).

Errors: `USAGE`, `REPORT_NOT_SAFE`, `INPUT_UNREADABLE` (`--check`).

#### 5.43.1 The private-content scan (0123 §4)

**One scan for everything that leaves the computer:** the problem report and the setup report here, the context packs of §5.48, and the local server's answers (§5.54.5), which reference this section. **The two reports check every kind below; a context pack and the local server's answers check every kind except `name`** (the author's answers of 2026-12-10, 0142 §5.1 and 0152 §2): both are about the user's own people and projects, so names pass. One module runs it; a caller passes the text and its own **fixed text**: the words of its template, the CLI's command and option names and its codes, which come from the product, never from the brain. **A name match is ignored only when it lies wholly inside one word or phrase of the fixed text**, so a project named like a word of the template can't block every report; a match that reaches outside it is a hit, so `May Archer` is one although `May` is a word of the template (CC-379). The kinds:

| Kind | A hit is |
|---|---|
| `key` | a key or token, by the brain's secret-scan rules (§5.45.1, the same module): any match of a rule is a hit, and the brain's allowed fingerprints don't apply here |
| `email` | an email address |
| `home-path` | the user's home folder, as given or as `~` |
| `path` | an absolute path (`/` followed by two or more segments, a drive letter `C:\`, a `\\server` path), or any path `brain.json` holds |
| `id` | a Notion id (32 hex digits, with or without dashes), also after the title in a Notion link (`…/Acme-website-<id>`), or any id `brain.json` holds under `notion` |
| `name` | the owner's name, and the title and every alias of each person, organisation, project, Area, Domain and goal note; each repo and Factory name; the brain folder's name; the backup's owner and name |

A `name` matches as whole words after NFKD folding (combining marks dropped, lowercase), and also as its slug (§3.8), so `María López`, `maria lopez` and `maria-lopez` are each a hit. A name or title shorter than 3 characters after folding is neither matched nor redacted, since it would match common words of any text (CC-379). The result lists `{ line, kind }` and never the value: a refusal must not print what it found (a pack's refusal names the note in place of the line, §5.48). Any hit refuses (exit 5); there is no allow list.
