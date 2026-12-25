Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.37 `brain minutes row` (0.17.0, decision 0101 §8.1; capture-and-review §3.4.3)

```text
brain minutes row --file <path> [--text <file>] [--json]
```

Renders the Meetings row of a **transcript file in the drop folder** (capture-and-review §3.4.3). Writes nothing; the skill creates the page through the MCP, as `source check` (§5.35) and `sync tasks` are the deterministic part of the Notion writes they serve.

**Input.** `--file`: the transcript file in the drop folder (its bytes give the hash, its name the title and date, its modified time the fallback date). `--text`: the file's text when the skill converted it (a `.docx` or `.pdf`, "Get the text"); without it the file itself is read as UTF-8 text, which is allowed only for `.txt`, `.md`, `.vtt` and `.srt` (`INPUT_INVALID` otherwise, and for a file that isn't valid UTF-8). `\r\n` is read as `\n`. An unreadable file, or text that is empty once read, is `INPUT_INVALID`.

**The text.** A `.vtt` or `.srt` file (by `--file`'s extension) is read as captions: the `WEBVTT` header and its metadata lines, `NOTE`, `STYLE` and `REGION` blocks, cue numbers and identifiers (a cue's lines before its timing line), timing lines (`00:01:02.000 --> 00:01:05.000`, with any cue settings) and inline tags are dropped, and the character references `&amp;`, `&lt;`, `&gt;` and `&nbsp;` are read as their characters; a WebVTT voice tag `<v Name>` or a leading `Name:` gives the cue's speaker. Consecutive cues of one speaker are joined, with single spaces, into one paragraph `Name: text`; a cue with no speaker continues the paragraph before it, or starts one with no name. Any other text is kept as it is, paragraphs as written, without its leading blank lines and trailing whitespace. The paragraphs are what capture-and-review §4.2 numbers at the ingest.

**Name and Date.** A file name (without its extension) that starts with a date `YYYY-MM-DD` that exists in the calendar gives the Date, and the rest of the name, with that date and the separators after it (space, `-`, `_`, `.`) removed and each `_` or `-` between words read as a space, gives the Name. Without a leading date, the Date is the file's modified time as a local date (`--now`'s clock does not apply: the file's own time), and the Name is the whole name read the same way. An empty Name is `Meeting <Date>`, or `Reunión <Date>` when `settings.language` is `es` (0.24.0). Name is cut to 120 characters.

**Once a file.** The file's hash is `sha256:<hex>` of its bytes. When the log holds a `meeting-file` line with `hash=<that hash>`, the command stops with `FILE_ALREADY_A_ROW` (exit 4), its `details` naming that line's `page`: the file was made a row before, and the skill moves it to `processed/` without a second row. The command never writes the line: the skill logs `brain log meeting-file - page=<page id> hash=<hash>` once the row exists.

**Output.** `{ "data": { "database": "meetings", "action": "create", "hash": "sha256:…", "properties": { "Name": "…", "Date": "YYYY-MM-DD", "Brain Status": "New" }, "body": "<details><summary>Transcript</summary>\n\n…\n\n</details>" } }`: properties in the normalized form of §5.14.1 (Brain Status by its mapped name, as `sync` writes it), no Attendees, Project, Area or Brain ID; `body` one toggle titled `Transcript`, or `Transcripción` in a Spanish space (0.24.0; both are read, capture-and-review §3.4.1), (the toggle form of §5.14.7) holding the paragraphs, separated by blank lines. Errors: `INPUT_INVALID`, `FILE_ALREADY_A_ROW`. Meetings is Core, so no module check applies.

**In a Spanish space** (0.24.0, `notion.language`, [notion-manifest.md](../notion-manifest.md) §7) `properties` has the space's names and option: `Nombre`, `Fecha` and `Estado del cerebro` = `Nuevo`. The names and the toggle's title follow the space, not `settings.language`, which decides only the Name given to a file that has none.
