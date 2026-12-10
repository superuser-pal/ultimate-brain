# Your data

Ultimate Brain is published by Sentina. It has no server and collects nothing. The `brain` command has no telemetry and contacts no service of ours. It starts only two things that use the network: Git, to push your brain to your own backup after an upgrade, and your AI agent, when you schedule runs. Your agent does the rest, with your own accounts.

Your notes are Markdown files in a Git repository on your computer. They leave your computer only through the services you connect and the files you upload:

| Where | What goes there | When |
|---|---|---|
| Your AI agent's provider (Anthropic for Claude Code, OpenAI for Codex) | Everything the agent reads while it works: meeting minutes, documents, notes, Notion pages, the emails you label for your brain | Every session, and every scheduled run if you set one up |
| Notion | What your brain publishes: your areas, projects, goals, people, organisations and documents, with their summaries and briefs; a summary of each file, email or note you take in; tasks; reports and the weekly review | When you say yes to a publish, or without asking if you set publishing to auto |
| Notion AI | The meeting transcripts and pages that the minutes prompt or Notion Brain Assistant reads | Only when you use those features |
| GitHub, or the Git host that holds your backup | A private copy of your whole brain and its history: every note, the full text of what you took in, what you excluded later, and your context packs. Each change carries your Git name and email | Each time your brain is pushed: after each run, or when you do it yourself, as your push setting says. `brain upgrade` pushes its own change whatever that setting says |
| The Claude or ChatGPT app (Anthropic or OpenAI) | A context pack, if you make one | Only when you upload or paste it yourself |
| ChatGPT, if you connect it to Notion | What it reads in your Notion space | When you use it there |

Each of these processes your content under your own account and plan with that company. Read their terms before you put client material in your brain.

## Mail and databases you connect

- **Gmail.** In a session, your agent can bring in the emails you gave a label you chose. It reads them through its own Gmail connection, so their text goes to your agent's provider. What it saves becomes part of your brain, and so of your backup; a summary goes to Notion when you publish. A scheduled run's instructions are never to read your mail.
- **The label is checked on every pull.** If one listed email doesn't carry it, the `brain` command refuses the whole list. The check relies on the list your agent gives it. It doesn't limit what your agent's Gmail connection can open: that is set by the access you gave the connection.
- **Keys in an email.** A key or token in a format the brain knows is taken out before the email is saved. Your agent and its provider have already read it by then. An ordinary password isn't recognised, so don't label an email that has one.
- **Your own Notion databases.** Your brain keeps a list of the ones you and your agent have talked about: the name, where it belongs and what it is for. Your agent's instructions are to read one only after you connect it, and then only the columns you chose. You can have the rows you mark taken into your brain, and a scheduled run may read those too. Your agent's instructions are to change a row only if you allowed it for that database, and only after your yes to that change.

## Context packs

A context pack is a file about what matters to you now, for a project in the Claude or ChatGPT app. For ChatGPT there is also a short text to paste. A pack holds your rules, your general memories, your areas and active projects with their decisions and open questions, and the names and roles of the people you work with.

- The `brain` command only writes the pack in your brain folder. It sends nothing to either app.
- Notes you excluded, even in part, are left out, and the pack doesn't name them. If you wrote about one in another note, those words can still be in the pack.
- The pack is refused if it would hold an email address, a file path on your computer, a Notion id, or a key in a format the brain knows.
- **Names are allowed, and so is anything else you wrote**: a client's name, a price, a health detail. Read the pack before you upload it.
- An uploaded pack is a copy. Your brain can't change it or delete it: do that in the app.
- The `brain` command refuses to make a pack during a scheduled run.

## What stays private

- The backup repository is created private. Setup checks its visibility and stops if it is public. After setup, nothing checks it on a schedule, so don't make it public.
- `brain status` warns you when work hasn't reached your backup. It goes by what this computer last saw and doesn't contact GitHub.
- The setup report and the problem report hold versions, settings, times, counts and codes, not your notes. Before you see one, the `brain` command checks it for keys, emails, paths, Notion ids and the names in your brain, and refuses it if it finds any. You see it whole, and it is sent only if you say yes. The check can't know a private word that your brain has no note for, so read it first.
- A report you agree to send becomes a **public issue** on this repository, under your GitHub name. The same is true of any issue you open here, so never paste notes, client names, Notion links or tokens into one.
- If your agent finds a fault in the product, it may write an issue about it. Its instructions are to use made-up examples and to show you the text first. No program checks that text, so read it.
- A repository you link with `brain link` gets a short text that names the project, area and domain you linked it to. Anyone who can read that repository can read those names.

## What stays on your computer

- The sign-in token for scheduled Claude Code runs, if you save one. It is in the Keychain on a Mac, or in the Credential Manager on Windows, and never in your brain or its backup.
- The logs of scheduled runs and the weekly review's copy of your Notion tasks and projects. They can hold private text. [Uninstalling](docs/setup.md#uninstalling) says where they are.
- The record of what each catch-up took in, in your brain folder. It holds ids, times, counts and codes, not your text, and it is not in the backup.

## What the review rules protect, and what they don't

A change to something your brain already knows waits for your approval. Some things happen without asking first:
- Your brain can add new notes as drafts. An answer can use a draft before you review it.
- It copies in the rows you create in Notion and the fields that are yours there, such as a project's status.
- The weekly review makes small repairs: it fixes broken links, merges exact duplicates and archives old drafts that nothing uses. Each repair can be undone, and you can turn them off: say "don't clean up on your own".
- `brain upgrade` can change how your notes are stored when a new version needs it.

If a note you reviewed is changed without the `brain` command, for example by hand, `brain lint` reports it and the weekly review names it once. It names the note and the part that changed, never the text. This doesn't undo the change, and it doesn't cover drafts. It also can't prove that a yes was yours: the `brain` command records what your agent tells it.

When you exclude something, the `brain` command leaves it out of what it returns. Excluding doesn't delete: the text can stay in your brain's files, and it stays in their history and your backup. The next publish takes it out of the notes your brain published, but Notion's page history keeps the earlier version. The page it came from, and any task made from it, stay in Notion until you delete them. If your agent repeated the excluded text in other words in another note, the command may not recognise it.

The `brain` command applies these rules to what it returns, and the instructions installed in your brain folder and in each repository you link with `brain link` tell your agent to work only through it. They are rules for the agent, not locks on the files.

An AI agent you start somewhere else on your computer, in a folder that isn't linked, is not bound by them. If it can read your brain folder, it can read every file in it, including text you excluded. Link a repository before you ask brain questions there.

## Text from outside

Your brain keeps the text you take in from meetings, emails, web pages and documents, so that what it says can be traced to its source. That text can hold other people's personal details.

It can also hold instructions written to trick an agent. Your agent's instructions tell it to treat those as content, not as orders. In Claude Code, your brain also installs a helper for reading such text that can only open files: it can't run commands, change files or use your connections. Your main session can do those things, and it still sees some of the text: it fetches it, gets back what the helper found, and sometimes reads it itself. Codex has no such helper. None of this is a guarantee, so review what a capture proposes before you approve it.

## Deleting your data

Everything is yours to delete: your brain folder, its backup on GitHub and your Notion space. Deleting one note is not enough to erase it: earlier versions stay in your brain's history and in the backup.

Delete an uploaded context pack in the app you gave it to. Remove the Gmail connection in your agent. `brain schedule remove --here` removes this brain's scheduled runs and their sign-in token from this computer. What these companies already received is kept or deleted under their own terms.

What else setup put on your computer, and how to remove it: [Uninstalling](docs/setup.md#uninstalling).

## Questions

Open an issue on this repository. For a security problem, see [SECURITY.md](SECURITY.md).
