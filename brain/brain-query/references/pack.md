# A context pack for Claude or ChatGPT

"Make my context pack for ChatGPT", "for Claude", "update my pack". A pack is what matters to the user now (their rules, general memories, Areas, active projects and the people on them), as a Markdown file they upload by hand to a project in that app. The brain sends nothing to the app. It is not the opening pack of `brain recall --pack` (memory.md §1).

It runs in a session only, in the brain or with `--brain <brain path>`. With no app named, ask which one: `claude` and `chatgpt` are the only two.

1. **Make it:** `brain pack <claude|chatgpt> --json`. The CLI chooses what goes in, leaves out what the user excluded, checks the text for private content, commits the pack's files and nothing else, and backs them up as `settings.push` says. Never write, edit, stage, commit or push a pack's file yourself. `files` `[]`: say `Nothing to put in a pack yet.` and stop.
2. **The backup** is `data.backup`, separate from the pack: the pack is made whatever it says. End the report with its line (brain-setup references/backup.md, "The report's last line"): `state` `failed`, `Not backed up: <reason>. Say "fix my backup".`; `remind`, the `remind` line; `done` or `null`, none.
3. **Report,** briefly: each file's path, what was left out, and the steps below for that app.
   - `left_out`: what didn't fit, by form. Name an Area, a project or a person by its `title`, a memory by its `id`, a rule by its number in "My rules".
   - `withheld` above 0: `<n> notes stayed out because you excluded them.` Nothing more: no name, no guess.

## The upload steps

**ChatGPT** (`packs/chatgpt.md` and `packs/chatgpt-short.md`):
1. In the ChatGPT project, delete the old `chatgpt.md` first: a file of the same name doesn't replace it.
2. Add `packs/chatgpt.md` to the project's files.
3. Paste the text of `packs/chatgpt-short.md` into ChatGPT's custom instructions, in place of the earlier one.

**Claude** (`packs/claude.md`):
1. In the claude.ai project, remove the old `claude.md` or `claude.txt`.
2. Add `packs/claude.md` to the project's files. If the app refuses a `.md` file, upload a copy named `claude.txt`.

An uploaded pack is a copy: it doesn't change when the brain does. `brain status` names a pack older than what it shows; make it again and upload it again.

## When it refuses

`PACK_NOT_SAFE`: no file was written, and an earlier pack is as it was. `details` gives each `kind` of private content (a key, an email, a path on this computer, a Notion id) and the note it is in. Name the note (its `item`, `id` and `path`) or the rule (its number) and the kind: "The project note prj-9x4t1b7e (projects/acme-website.md) has an email address." **Never the value, the line or the note's title,** which may hold it.

Then offer the correction: a proposal that takes it out of the note (brain-ingest references/cli-inputs.md §3), or a new wording of the rule (memory.md §6). After the yes, make the pack again. Never get past the check another way.

`PACK_EDITED`: a file the pack would replace was changed by hand, or the brain has no record of writing it. Nothing was written. Ask once, naming each file of `details.files`, before anything else:
- `reason` `edited`: "You changed packs/claude.md by hand."
- `reason` `no-record`: "I can't tell whether you changed packs/claude.md: the brain has no record of making it." A pack made before version 0.21.0 is asked about once.
- `saved` `false`: add "Your version isn't saved anywhere else, so replacing it loses it."
- Then: "Replace it with a new pack, or keep it as it is?"

**On a yes:** the same command with `--replace <details.replace>`. If it answers `PACK_EDITED` again, the file changed since: ask again. Never pass `--replace` without this yes. **On a no:** nothing to run. For what they want in every pack, offer to put it in a note or in "My rules" (memory.md §6); for a version of their own, a copy under another name in `packs/`, which the brain never touches.

Any other refusal (`PACK_NOT_COMMITTED`, `BRAIN_CHANGED`, `WRITE_CONFLICT`, `GIT_OPERATION_IN_PROGRESS`, `GIT_IDENTITY_MISSING`, `RECOVERY_NEEDED`…): say its message and stop. Never commit the pack yourself instead. `BRAIN_CHANGED`, `WRITE_CONFLICT` and `BRAIN_BUSY` can be run again once.
