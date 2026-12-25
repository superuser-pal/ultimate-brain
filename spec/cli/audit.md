Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.60 `brain audit`: the helpers of "Audit my knowledge" (0.23.0, CC-666, 0123 §8)

```text
brain audit repos
brain audit questions read
brain audit questions write --input <file|-> [--dry-run]
```

The attended audit is the session's ([knowledge-upkeep.md](../knowledge-upkeep.md) §4): it reads the brain through `query` and `reflect`, judges, and keeps its report in the session. These commands give it what only the program can: the repos on disk that the brain doesn't know, and its one file, `test-questions.md`, written and read back. `audit repos` and `audit questions read` write nothing. `audit questions write` writes `test-questions.md` and nothing else: no note, proposal, setting, log line or Notion page. A linked repo whose path is gone stays `brain repo health`'s `PATH_MISSING` (§5.29).

#### 5.60.1 `audit repos`

It looks one folder level below the parent folder of each linked repo (`brain.json` `repos`, schema §12), for the folders that hold a `.git` (a folder or a file) and that nothing in the brain maps. It reads folder names and nothing in them, and runs no Git.

- **The folders searched:** the parent of each linked repo's `path` (a `~/` start is the user's home), once each, in the order of `repos`. A parent that isn't there is searched as `missing`, one that can't be read as `unreadable`; neither stops the others.
- **Mapped,** so never listed: a linked repo's folder, a Factory's folder (`factories[].path`), and the brain. Folders are compared by their real paths, without case on Windows.
- **A folder listed** is a direct child folder of a searched parent that holds `.git` and isn't mapped. A symbolic link is not followed.

`data` = `{ "searched": [ { "folder", "near": [<repo names>], "state": "read"·"missing"·"unreadable" } ], "unmapped": [ { "path", "near": [<repo names>] } ] }`: `folder` and `path` absolute, `near` the linked repos whose parent it is, `unmapped` sorted by path. With no linked repo both lists are empty. Errors: none of its own; `BRAIN_CONFIG_INVALID` as any command.

#### 5.60.2 `audit questions write`

Writes the audit's test questions to `test-questions.md` at the brain's root, beside `reports/`, replacing the file the last audit wrote. Input: `{ "job": "<what the brain is about to be used for>", "questions": [ { "question", "answer", "note" } ] }`. The CLI, each `INPUT_INVALID` with its pointer:
- `job`, each `question` and each `answer` is one non-empty line of at most 300 characters;
- `questions` holds one to five entries, with no question twice (the audit says how many it could support, and never fills a slot);
- each `note` is the id of a knowledge note the eligibility rule shows whole: not a source, memory, view or proposal, and nothing of it kept out (eligibility.md §2), so no answer rests on a withheld note. A note that doesn't exist is `UNKNOWN_ID`. A refused note is named by its id, never its title.

The file's lines are the secret scan's (§5.45): a key or token in them is `SECRET_FOUND`, and nothing is written. The skill commits the file with the rest of the session's changes, through the brain's pre-commit hook. The file is generated navigation: never an input, an evidence note or a Notion publication, and `index`, `query`, `lint` and `sync` don't read it as a note. Its form:

```markdown
# Test questions

For: <job>. Written on <YYYY-MM-DD> by "Audit my knowledge"; the next audit asks them again.

## 1. <question>

- Answer: <answer>
- Note: <note id>
```

**In a Spanish brain** (0.24.0, [language.md](../language.md) §4) the fixed parts are written in Spanish, from `TEST_QUESTIONS`: `# Preguntas de prueba`, `Para: <job>. Escritas el <YYYY-MM-DD> con «Audita mi conocimiento»; la próxima auditoría las vuelve a hacer.`, `- Respuesta: ` and `- Nota: `. `audit questions read` reads both forms, whatever the setting.

`--dry-run` checks the input and writes nothing. `data` = `{ "path": "test-questions.md", "questions": <count>, "written": "<YYYY-MM-DD>" }`. Errors: `INPUT_UNREADABLE`, `INPUT_INVALID`, `UNKNOWN_ID`, `SECRET_FOUND`, `SUPPRESSIONS_UNREADABLE`.

#### 5.60.3 `audit questions read`

Reads `test-questions.md` back, for the next audit to ask the questions again. `data` = `{ "file": true, "job", "written", "questions": [ { "n", "question", "answer", "note", "note_state" } ] }`, or `{ "file": false, "questions": [] }` when there is no file. `note_state` is `ok` when the note is still shown whole, `withheld` when the eligibility rule now keeps some part of it out, and `gone` when no note has the id; for `withheld` and `gone`, `answer` is `null`: an answer whose evidence is withheld is never copied out again. A file that isn't of the form above is `TEST_QUESTIONS_UNREADABLE`, with the line it stopped at. Errors: `TEST_QUESTIONS_UNREADABLE`, `SUPPRESSIONS_UNREADABLE`.

#### 5.60.4 Tests

`tests/audit.test.ts`: an unmapped repo beside a linked one is listed and a mapped one, a Factory folder and the brain are not; a linked repo moved away leaves its parent searched as `missing`; a symbolic link isn't followed; questions are written and read back the same; a withheld note is refused on write and its answer is `null` on read; a sixth question, a repeated question and a secret are refused; nothing but `test-questions.md` changes.
