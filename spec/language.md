# The languages of the brain (contract, decision 0181)

**Release:** 0.24.0 (CC-688). **Decisions:** [0181](../decisions/0181-espanol-in-0-24-0-what-is-translated-and-what-waits.md) §6 to §8, over [0106](../decisions/0106-beta-on-0-16-x-patches-0-17-0-and-0-18-0-before-1-0-and-the-launch-bar.md) §5.
**Used by:** every task that gives the product a second language (CC-689 to CC-703). A command's own section still says what its text means and when it is shown; this file says how a text gets its language.

The product speaks English (`en`) and Spanish (`es`). English is the default, and an English brain has no trace of the other language: no key, no extra line, no changed byte.

## 1. The two settings

| | `settings.language` | `notion.language` |
|---|---|---|
| Means | the language you are spoken to in | the language the Notion space was made in |
| Values | `en`, `es` | `en`, `es` |
| Absent | English | English |
| Changed | any time | never while the space is connected |
| Written by | brain-setup, or a session, with `brain config set` | brain-connect-notion, before the database ids |
| Read by | every command, the local server and the line for the agent (§6) | what reads and writes the space's names (notion-manifest.md) |

- **The `Language:` line in the brain's `AGENTS.md` is a third thing:** the language your notes are written in, any language, in your own words. No program text depends on it.
- **`brain init` and `brain upgrade` write neither key.** Setup writes one only for Spanish: a new English brain or space gets neither.
- **`notion.language` is refused once `notion.databases` holds an id.** A `config set` or `unset` that would change the space's language then stops with `INPUT_INVALID` and writes nothing, whichever path it was given (`notion.language`, or `notion` whole). What is compared is the language, not the key: with no key the space is English, so adding or removing an explicit `en` is allowed. To connect another space, take the ids out first.
- **An unknown value** fails the schema. A command that reads an invalid `brain.json` speaks English.
- **After you change `settings.language`** the next command speaks the new language and the agent's line is already rewritten. Generated briefs change at their next rebuild; saved reports, decided rows and notes are not rewritten.
- **With an English space and Spanish replies,** what the brain writes to you is Spanish and the space's names and options stay English.

## 2. How a command finds its language

`src/text/language.ts`:

| Name | What it does |
|---|---|
| `languageOf(config)` | the language `settings.language` gives; English for anything that isn't `es` |
| `language()` | the language of the command that is running; English outside one |
| `inLanguage(chosen, run)` | runs `run`, async or not, with `language()` equal to `chosen` until it ends |
| `texts(en, es)` | makes a catalog (§3) |
| `staysEnglish(text)` | returns `text`: marks a text in a converted file that is English on purpose (§7) |

- `runCommand` reads the setting once, when the brain is open, and runs the rest of the command inside `inLanguage`. A command that opens its own brain (`status-line`, the local server, and `repo kit check` for its two guards) does the same as soon as it has it.
- **Nothing passes a language as a parameter.** A text is made where it was made before, and asks for its language there.
- **An error before the brain is open is English:** the setting can't be known yet.
- **A text that must be English whatever the setting** is made inside `inLanguage("en", …)`. The fingerprint of a warning (cli.md §5.41) is one: it is made from the English message, so a warning you silenced stays silent in the other language and today's fingerprints still match.

## 3. The catalogs

One file per area, `src/text/<area>.ts`, English first and Spanish beside it:

```ts
export const backupTexts = texts({
  ahead: (n: number) => `${n} change${n === 1 ? "" : "s"} not backed up`,
}, {
  ahead: (n) => (n === 1 ? "1 cambio sin copia de seguridad" : `${n} cambios sin copia de seguridad`),
});
```

Used as `backupTexts().ahead(3)`. `src/lib/setup.ts` with `src/text/setup.ts` is the worked example.

- **Keys** are names in an object, two levels at most. There is no list of all keys and no index file.
- **Placeholders** are typed function parameters. Plurals and gender are ordinary code in each language.
- **The type check is the parity test:** a missing key, an extra key and a placeholder of the wrong type each fail `npm run typecheck`.
- **English is moved, not rewritten:** the same text goes from its old place into the catalog (§8).
- **Call the catalog when the text is made,** never in a constant of the module: at import no command is running, so a constant would be English for ever.
- **Inside a catalog** another word is taken with its language written out, `PHRASES.fix_my_backup.es`, for the same reason.
- **Spanish** uses «tú», present or simple past, sentence case, «» as quotation marks, and no word that belongs to one country. The glossary is in `src/text/words.ts` (§4).
- **A Spanish word is written only in `src/text/`,** `notion/` and `brain/`. The words the search matches, which nobody is shown, are in `src/lib/spanish.ts` (cli/query.md).
- **A text with a length limit** (the status line's 60 characters, a weekly line's 200) is tested with its real Spanish.

## 4. The words that are read back

**The brain writes one language and reads both, always.** A reader never asks which language is set, so an old file and a row written before a change of setting keep working with no migration.

Every word that the program or a skill reads back is in `src/text/words.ts` and nowhere else. The writer and the reader both take it from there:

| Name | What it does |
|---|---|
| `Word` | `{ en, es, also? }`: how it is written in each language, and other spellings that are read and never written |
| `said(word)` | how to write it, in `language()` |
| `spellings(word)` | every spelling that is read, exact |
| `wordRead(group, text)` | the key of the word that `text` is, in either language, or `undefined`. Case, accents and repeated spaces don't matter |
| `readPattern(...words)` | the source of a regular expression that matches any spelling of the words, the longest first. Spanish matches with or without its accents, each written as one character or as a letter and a combining mark (NFC or NFD), so no caller has to normalise the text first; add the `i` flag for any case |

| Group | Holds |
|---|---|
| `SELECTION` | what keeps text out of the brain and what lets it in, with the other words of a selection line |
| `MINUTES`, `MINUTES_PREFIXES`, `SCOPE` | the minutes' headings, the prefixes of their lines, and the fields of a task's Scope |
| `WEEKLY`, `WEEKLY_LABELS` | the weekly row's headings with `Your note`, and the labels of its highlights |
| `REPORT`, `PERSON_REPORT`, `ORG_REPORT` | the headings of a report, in their order |
| `CLEANUP_VERBS`, `CLEANUP_VERBS_DONE` | the first word of a clean-up title, and what it becomes when the item is done |
| `NOTION_TEXT` | "Proposed revision", "Proposed refresh · based on Notion", "From the brain", the mark of an example row, "Done by the brain" before a comma and a date in a task's page, and "Repo tasks" before ` · ` and a repo's name |
| `RUN_FAILURES` | the two failures of a scheduled run's log line that decide its retry: "Notion login" and "Notion unreachable". The log is English, so the skills' word list leaves them out; the Spanish is read when an agent wrote it all the same |
| `WHAT_CHANGED` | the first word of each line of a checked row's What changed, before `: ` |
| `NOTE_HEADINGS` | the two `## ` headings the brain adds to a note: "Split into", the whole heading, and "Merged from", before the other note's title |
| `TEST_QUESTIONS` | the fixed parts of `test-questions.md`: its title, its line of what it is for and when it was written, and `Answer` and `Note` |
| `DEFAULT_TITLES` | the titles of a page nobody named |
| `MONTHS`, `WEEKDAYS` | the short names in a date |
| `PHRASES` | what a message tells you to say, one fixed form in each language. `also` holds other Spanish the agent understands and never tells you to say |
| `GLOSSARY` | the product's other words, for whoever writes Spanish. Done is «Completado», never «Hecho», with two exceptions the author chose: «Hecho por el cerebro» before a comma and a date, and «Hecho: fusionar …» in `CLEANUP_VERBS_DONE` |
| `ADDRESSES` | the lines that are the same in both languages (§7) |

- **A set is in one language.** Where a file must hold a whole set of headings (a report), either language's full set is accepted and a mix is refused.
- **A mistake in `SELECTION` shares private text.** Its reader stops on a line that is near one of the words in either language, as it does for English.
- **Within a group, no spelling belongs to two words.**
- **A short word is read only in its place.** `File`, `Dropped`, `Altered`, `For`, `Answer`, `Note` and their Spanish are ordinary words. The reader takes one only at the start of its line (after `- ` in `test-questions.md`), with the mark that follows it (`: `), in the field or file that the brain writes. `Done by the brain` needs its comma, `Repo tasks` its ` · `, and `Split into` is the whole heading.
- **A phrase that is near another thing you could ask** is named in the skill that owns it, in Spanish: «aplica las actualizaciones de Notion» is the space's migrations (brain-notion-change), not `brain upgrade` nor a sync; «deja que mi brain-catch-up se ejecute solo» allows your version of a skill and sets no time (brain-setup); «muestra lo esencial» is the key layer only on its own, and with a subject it is a question (brain-query).
- **A migration of the Notion space is an «actualización de Notion» where you read it,** and an «actualización» alone is the product's. «migración» stays in file names, commands and developer docs.
- **`Listo` is a status only in the row's own property.** The minutes' notice says it in a sentence («Para confirmar, cambia su estado a Listo»), so no word here is `Listo` alone, and no reader takes a status from a page's text.

## 5. Dates

`src/text/dates.ts` writes every date a person reads, with the months of `words.ts` and never with `Intl`, whose output can change with Node. A date is a `YYYY-MM-DD` string, a `Date` (read in the computer's time zone) or `utc(date)`.

| Helper | English | Spanish |
|---|---|---|
| `dayMonth` | 3 Dec | 3 dic |
| `dayMonthYear` | 3 Dec 2026 | 3 dic 2026 |
| `dayRange` | 30 Nov–6 Dec 2026 | 30 nov–6 dic 2026 |
| `weekdayDay` | Thu 3 Dec | jue 3 dic |
| `clock` | 07:30 | 07:30 |
| `atClock` | at 07:30 | a las 07:30 |

`monthRead(name)` gives a month's number from either language, and `DAY_MONTH` is the source of a regular expression for a day with its month in either.

## 6. The line for the agent

The skills hold one text, in English (0181 §6). In a Spanish brain `styleLines()` puts this line first, so it reaches the agent wherever the style lines do (cli.md §5.3.1): the brain's `AGENTS.md`, the block of each linked repository, and the answers command.

> Answer in Spanish, with «tú». When a skill gives a sentence, a question or a screen in English for the user, say it in Spanish: same content, order, numbers, names, `code` and Markdown. Sentences you write for a person are in Spanish too, also inside a file for `brain`: a review, a report, a proposal's title and reason. A note is in the language of the brain's `Language:` line, and a quote in its own. The product's words are in `.agents/skills/brain-query/references/words-es.md`: use those, and never translate a command, a key, an option, a mark like `Source:`, a path or a file name.

- An English brain gets no line, so a brain at Standard has no style block, as before.
- The block and the paragraph that hold the line name `settings.language` beside `settings.style`.
- `brain config set` and `unset` rewrite the brain's block for `settings.language` as for `settings.style` (cli.md §5.3). A linked repository takes the change the next time its block is written.
- It is outside the rules block, which has no room.
- **The word list** `brain/brain-query/references/words-es.md` is generated from `words.ts` by `npm run words`, never edited. It is in brain-query because that skill is also installed in linked repositories. It holds every word that is read back, every phrase, and the glossary's words that an agent would not choose by itself; the rest of the glossary, and what each word is chosen over, stay in `words.ts` for whoever translates.

## 7. What stays English

| Stays English | Why |
|---|---|
| `--help`, `usage` and `summary` | read by the agent |
| Errors for the agent: every code that isn't in the list below, and every `{ pointer, message }` problem. One `INPUT_INVALID` is in your language: the one of `brain schedule token set` for a pasted value that is no token, which you read in your own terminal | the agent says what happened in its own words |
| A reason that comes with a code: why a decision was closed, why an item was skipped, the notes of an adoption's preview | the same |
| The status and the kind in each line of `brain proposal list`, and the kind in those of `brain inputs list` and `finish` | they name the item as `--json` and `--status` do. The words for what happened, in `apply`, `proposal settle` and `inputs close`, are in your language without `--json`, and codes with it |
| The findings of `brain lint`, whatever they are about | the same; the same trouble in `brain status` or in a refusal is in your language |
| `index.md`, the blocks of `AGENTS.md` other than the style line, `USAGE`, `Source:` in a note | read by the agent |
| The files that `scripts/language-english.json` names with `why` | each has its reason there (§8) |
| The problem report (its count of stale views is made in your language, or a Spanish brain's would all count), commit messages, the log, file names, a factory's own files | read by others, or by the program |
| `error:` and `warning:` before a line in the terminal | a mark, not a sentence |
| Lines that are addresses (`ADDRESSES`): `Language:`, `Drop folder:`, `## My rules`, `Template version:`, and the headings of a note (`## Decision`, `## Context` …), except the two of `NOTE_HEADINGS` | the program looks for them |
| `Status: Active` and every other name or value of Notion inside the brain | names are translated where the brain meets Notion |

**Who a text of the program follows.** What the program itself writes on a page of Notion is in the language of the space (`notion.language`), whatever language you are spoken to in: the toggle `Repo tasks · <name>`, a Document's lines about its PDF and its uncertain links, the notice in place of a withheld report or view and that report's title, the mark `(AI inference)`, and the line above an Inbox digest. The weekly row is the exception: it keeps the language its report was written in. What you are told, and what the program writes into a note or a proposal, is in yours (`settings.language`): the headings of `NOTE_HEADINGS`, a proposal's title and reason, `test-questions.md`.

**Who a text of the agent follows.** The sentences the agent composes, also when it hands them to `brain` in a file:

| What the agent writes | Its language |
|---|---|
| The weekly review: In short, the Highlights, Focus first; a next step's task title and reason | yours (`settings.language`) |
| A proposal's title and reason, a finding, a question | yours |
| A report's title and body, an Area's read, the Plan sentences of a Factory's overview | yours |
| Minutes, by the prompt of your language (`notion/es/minutes-format.md`) | yours; each quote in the transcript's |
| A task's title and Scope, a workflow item's scope, criteria and progress | yours; the Scope's marks and the names of properties and options are the space's |
| A note: its title, summary and body (a decision, a question, a meeting, a person, a memory), and the text a proposal puts into one | the `Language:` line of the brain's `AGENTS.md`; with no such line, yours |
| A quote, a source's text and title, and words you wrote or accepted | their own |
| Keys, kinds, ids, paths, options, `Source:`, log lines and commit messages | as they are, never translated |

With `Español` chosen at setup, the first six rows are all Spanish. The line of §6 says this to the agent in short, and brain-query's `references/writing.md` says it to every skill that writes for people.

**The errors a person meets,** so their text is in a catalog: `ALREADY_A_BRAIN`, `ALREADY_UNDONE`, `AGENT_NOT_FOUND`, `BRAIN_BUSY`, `BRAIN_CHANGED`, `BRAIN_CLI_NOT_FOUND`, `BRAIN_DIRTY`, `BRAIN_IS_PRODUCT_REPO`, `BRAIN_NOT_CONFIGURED`, `BRAIN_NOT_FOUND`, `BRAIN_NOT_GIT`, `CLEANUP_OFF`, `DIRTY_TREE`, `DROP_FOLDER_NOT_SET`, `FOLDER_NO_ANSWER`, `GIT_IDENTITY_MISSING`, `GIT_OPERATION_IN_PROGRESS`, `MEMORY_CHANGED`, `MIGRATION_0027_FIRST`, `MODULE_OFF`, `NOT_A_TERMINAL`, `NOT_ACKNOWLEDGEABLE`, `NOTION_READ_INCOMPLETE`, `NOTION_TOKEN_NOT_IN_USE`, `NOTION_TOKEN_REFUSED`, `NOTION_UNREACHABLE`, `PACK_EDITED`, `PACK_NOT_COMMITTED`, `PACK_NOT_SAFE`, `RECOVERY_NEEDED`, `REPORT_NOT_SAFE`, `SCHEDULE_NOT_INSTALLED`, `SCHEDULE_NOT_SET`, `SCHEMA_VERSION_UNSUPPORTED`, `SECRET_FOUND`, `SECRET_STORE_UNAVAILABLE`, `SIGN_IN_NOT_FINISHED`, `SKILL_EDITED`, `SKILL_NOT_COMMITTED`, `SKILL_NOT_FOUND`, `SKILL_TREES_DIFFER`, `SKILL_VERSION_MOVED`, `SKILLS_DOWNGRADE`, `SKILLS_INCOMPATIBLE`, `SKILLS_PIN_INVALID`, `SKILLS_SNAPSHOT_MISSING`, `SWITCH_OFF`, `TARGET_NOT_EMPTY`, `UNDO_STALE`, `UNRELEASED_BUILD`, `UPGRADE_NEEDS_YOU`, `UPGRADE_NOT_COMMITTED`, `WRITE_CONFLICT`, `WRONG_BRAIN`. `scripts/language-check.mjs` reads the list from this paragraph.

## 8. The checks

| Check | Command | What it proves |
|---|---|---|
| Parity | `npm run typecheck` | every text exists in both languages, with the same placeholders |
| English unchanged | `node scripts/language-check.mjs moved [<commit>]` | each English text that left a converted file since the commit (absent: where the branch left `main`) is in a catalog, in `words.ts` or elsewhere in `src/`, byte for byte |
| Nothing hardcoded | `node scripts/language-check.mjs hardcoded` | no file of `src/` outside `src/text` holds a text of two words or more, but for those `scripts/language-english.json` names |
| The word list | `node scripts/words-list.mjs check` | `words-es.md` is what `words.ts` gives |
| The made-up language | `tests/made-up-language.test.ts` | what the main commands print, and the brief and the weekly row they write, come from the catalogs |

`npm run language` runs `moved`, `hardcoded` and the word list. CI runs all five in the jobs that `merge-ready` reads (`test`, and `test-macos` when it runs), `moved` against the PR's base; on a push to `main` it has nothing to compare.

- **A converted file** is one in `src/` that imports a catalog. `language.ts`, `words.ts` and `dates.ts` are not catalogs, so importing them converts nothing.
- **`hardcoded` reads every file,** also one that imports no catalog, so a file nobody has converted can't pass unseen. `scripts/language-english.json` lists the files that still hold English, each with one reason: `why`, for English that stays, or `waits_for`, the task that will convert it. An entry with no reason, with both, with a file that is gone or named twice fails the check. A listed file that imports a catalog is read all the same, so its entry goes when its first text moves.
- **`hardcoded` lets through** what §7 keeps in English and can be told from the code: `usage` and `summary`, an error for the agent (any `new …("CODE", …)` whose code isn't in §7's list), a `{ pointer, message }` problem, also one made by a helper of the same file that takes the `message`, a plain `Error`, a command's name, a name of the Notion space from the manifest, and what `staysEnglish()` holds. Everything else moves to the catalog.
- **The made-up language** (0.24.0, CC-702) marks each Spanish text of every catalog with `⟦⟧`, runs the main commands on a made-up brain, and fails on any words outside the marks that aren't the brain's own content, a word of `words.ts` or what §7 keeps in English. It reads what is printed, not the code, so it finds a file that no area's test knows. Each command is run there or has its reason why not, so a new command can't pass unseen.
- **`moved` compares shapes:** the fixed parts of a text and the choices inside it, not the names of its variables. A text the PR removes for good, or has to cut differently, is listed in the area's test, `tests/text-<area>.test.ts`, as `const ENGLISH_GONE = ["…"]`, where the reviewer sees it.

## 9. Going back

[skills-delivery.md](skills-delivery.md) §8.3.
