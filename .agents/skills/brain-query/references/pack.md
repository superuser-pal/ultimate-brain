# A context pack for Claude or ChatGPT

"Make my context pack for ChatGPT", "for Claude", "update my pack". A pack is what matters to the user now (their rules, general memories, Areas, active projects and the people on them), as a Markdown file they upload by hand to a project in that app. The brain sends nothing. It is not the opening pack of `brain recall --pack` (memory.md §1).

It runs in a session only, in the brain or with `--brain <brain path>`. With no app named, ask which one: `claude` and `chatgpt` are the only two.

1. **Make it:** `brain pack <claude|chatgpt> --json`. The CLI chooses what goes in, leaves out what the user excluded, and checks the text for private content. Never write or edit a pack's file yourself. `files` `[]`: say `Nothing to put in a pack yet.` and stop.
2. **Commit `packs/` alone:** `git add packs`, then `git commit -m "pack: <destination>" -- packs`. Push per `settings.push`, with the backup line (brain-setup references/backup.md, "The report's last line").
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
