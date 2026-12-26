# User guide

The product has two guides, each in English and in Spanish. All four are written in this repository, in the `brain-howto` skill, and every brain receives them with the skills at its next upgrade.

| Guide | English | Spanish | Its page in Notion |
|---|---|---|---|
| The daily routine, copyable requests, Notion buttons and all eleven Notion AI prompts | [Everyday Guide](../brain/brain-howto/references/everyday-guide.md) | [Guía diaria](../brain/brain-howto/references/es/everyday-guide.md) | **Everyday guide**, linked from Home and **How it works** |
| How the brain works, in full | [How your brain works](../brain/brain-howto/references/guide.md) | [Cómo funciona tu cerebro](../brain/brain-howto/references/es/guide.md) | **How it works**, under System, where Notion Brain Assistant reads it for how-to questions ([notion/brain-assistant.md](../notion/brain-assistant.md)) |

- **To change one,** edit it in `brain/brain-howto/references/`, change the other language in the same line, run `npm run skills` and commit both (decision 0168). `.agents/skills/` holds a generated copy: never edit it. `tests/guides-es.test.ts` compares the two languages line by line: headings, tables, figures, links, the names of Notion in bold, and the tabs and names in the table of the Spaces. A name of Notion in plain text anywhere else is yours to check. It also runs each `brain config` command of the guides.
- **Which one your agent reads** follows `settings.language` ([spec/language.md](../spec/language.md) §1).
- **After a release that changes one,** update its page in Notion from it: the English guide in an English space, the Spanish one in a Spanish space.

## The files Claude Code doesn't open in your brain

From 0.21.0, in a session started in your brain, Claude Code's file reading refuses the files that usually hold your sign-ins, whoever asks: you, an email or a document.

- **What is refused:** everything in `~/.ssh` and `~/.aws`, the files `~/.netrc`, `~/.npmrc`, `~/.claude/.credentials.json` and `~/.codex/auth.json`, and any file named exactly `.env`, anywhere on your computer. It is the same on macOS and Windows, where `~` is your user folder.
- **Where it is written:** in your brain's `.claude/settings.json`, under `permissions` and `deny`. A new brain has it; `brain upgrade` adds it to yours once and keeps everything else in that file.
- **How to change it:** to let Claude Code read a `.env` in your brain, take the line `"Read(//**/.env)"` out of that list, or ask Claude Code to do it. `brain upgrade` never puts back a line you removed.
- **What it doesn't stop:** this is a backstop, not a wall. A script, or a search through a whole folder, can still read one of these files without naming it. Files with other names, such as `.env.local`, and sessions you start in another folder aren't covered.
- **In Codex:** nothing is refused. Codex doesn't read this file, and your brain gives it no such limit.
- **If you turned on Claude Code's sandbox:** its commands can't read `~/.ssh`, `~/.aws` and the other named files either, so a `git push` over SSH or an `npm` command that needs your sign-in can fail inside it. They can't write your brain's `.claude/skills/` folder, so run `brain upgrade` and `brain skills own` in your own terminal.
