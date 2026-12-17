# User guide

Start with the [Everyday Guide](../.agents/skills/brain-howto/references/everyday-guide.md) for the daily routine, copyable requests, Notion buttons and all eleven Notion AI prompts. Its editable source lives beside the full guide in the skills fork, at `brain/brain-howto/references/everyday-guide.md`; this repo receives it through the same released snapshot. Publish that copy as **Everyday guide** in Notion, linked from Home and **How it works**. Private brains receive the file through the normal skills upgrade.

The user guide ("How your brain works") ships with the `brain-howto` skill to every brain. It is written in the ultimate-brain-skills fork, at `brain/brain-howto/references/guide.md`, through a fork PR (spec/skills-delivery.md §9.5), and read here in the vendored copy, [.agents/skills/brain-howto/references/guide.md](../.agents/skills/brain-howto/references/guide.md). It is also published as the "How it works" page under System in Notion, where Notion Brain Assistant reads it for how-to questions ([notion/brain-assistant.md](../notion/brain-assistant.md)). After vendoring a release that changes it, update the Notion page from the vendored copy.

## The files Claude Code doesn't open in your brain

From 0.21.0, in a session started in your brain, Claude Code's file reading refuses the files that usually hold your sign-ins, whoever asks: you, an email or a document.

- **What is refused:** everything in `~/.ssh` and `~/.aws`, the files `~/.netrc`, `~/.npmrc`, `~/.claude/.credentials.json` and `~/.codex/auth.json`, and any file named exactly `.env`, anywhere on your computer. It is the same on macOS and Windows, where `~` is your user folder.
- **Where it is written:** in your brain's `.claude/settings.json`, under `permissions` and `deny`. A new brain has it; `brain upgrade` adds it to yours once and keeps everything else in that file.
- **How to change it:** to let Claude Code read a `.env` in your brain, take the line `"Read(//**/.env)"` out of that list, or ask Claude Code to do it. `brain upgrade` never puts back a line you removed.
- **What it doesn't stop:** this is a backstop, not a wall. A script, or a search through a whole folder, can still read one of these files without naming it. Files with other names, such as `.env.local`, and sessions you start in another folder aren't covered.
- **In Codex:** nothing is refused. Codex doesn't read this file, and your brain gives it no such limit.
- **If you turned on Claude Code's sandbox:** its commands can't read `~/.ssh`, `~/.aws` and the other named files either, so a `git push` over SSH or an `npm` command that needs your sign-in can fail inside it. They can't write your brain's `.claude/skills/` folder, so run `brain upgrade` and `brain skills own` in your own terminal.
