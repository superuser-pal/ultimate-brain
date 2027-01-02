# Your data

Sentina PCS is your personal context system, published by Sentina. It has no server and collects nothing. The `brain` command has no telemetry and contacts no service of ours. It uses the network for three things only: Git, to push your brain to your own backup after an upgrade and to ask that backup for newer changes from your other computer, if you have a backup; your AI agent, when you schedule runs; and Notion, to read and update your own space if you saved your token, and to download the files you attached there. Your agent does the rest, with your own accounts.

Your notes are Markdown files in a Git repository on your computer. They leave your computer only through the services you connect and the files you upload:

| Where | What goes there | When |
|---|---|---|
| Your AI agent's provider (Anthropic for Claude Code, OpenAI for Codex) | Everything the agent reads while it works: meeting minutes, documents, notes, Notion pages, the emails you label for your brain, and what you put in the Drive folder, Slack or Teams channel or Google Calendar you named | Every session, and every scheduled run if you set one up |
| Notion | What your brain publishes. Some of it goes with its full text, such as a document you keep whole: see [What Notion gets](#what-notion-gets) | When you say yes to a publish or to one change, or without asking if you set publishing to auto. If you connect a folder you work in, its tasks, overview and approved documents go as you work there. On Notion's hosted connection with no Notion token, much less goes there: the same part says what. A catch-up that publishes also updates the overview when the folder or its tasks changed, and so does a scheduled one if publishing is set to auto |
| GitHub, if you make a private copy there (or another Git host you set up yourself, which doesn't count as a backup) | A private copy of your whole brain and its history: every note, the full text of what you took in, what you excluded later, and any packs from earlier versions that you kept. Each change carries your Git name and email | Each time your brain is pushed: after each run, or when you do it yourself, as your push setting says. `brain upgrade` pushes its own change whatever that setting says |
| Claude or ChatGPT, if you connect it to Notion | What it reads in Notion. It can reach every page you can, also those outside your brain. It doesn't reach your brain folder through Notion | When you use it there |

Each of these processes your content under your own account and plan with that company. Read their terms before you put client material in your brain.

**If you go on without a private copy,** GitHub gets no copy of your brain. Your brain and its history are only on your computer: if you lose the computer, you lose them. What Notion and your agent's provider hold can't bring them back.

## What Notion gets

On Notion's hosted connection with no [Notion token](docs/setup.md#your-notion-token), your brain sends Notion only your map, during setup, the tasks a catch-up makes and what you ask your agent to add there. With a token, or with your agent's local Notion tools, this is what it can send:

**The full text:**
- A document, email or note you ask to keep as a document, and a task page you keep as one.
- Every other document your brain publishes: one it wrote itself, once you have reviewed it, and one you approve while working in a connected folder. If that one isn't a text file, the file itself can be attached.
- The text you are asked to check, when you want a document changed or only a part of it kept.
- A transcript file you put in your drop folder as a meeting, and the minutes your agent writes.
- Reports, the weekly review with the changes it proposes, and the notice a scheduled run leaves when it needs you.

**A part or a summary:**
- Any other file, email or pasted text you take in: its name or web address, a summary and the key points.
- Projects and areas: a summary, the main facts, and a brief that names people, meetings, documents, decisions and open questions. A project's list of decisions also names ones you haven't reviewed yet.
- Goals, people and organisations: a few fields, such as a summary, the reason for a goal, or a person's role.
- Tasks: the title and fields such as the status and date. A task from a connected folder also gets its scope, what was agreed and its progress.
- A folder you linked or connected: a short overview of its plan, with the titles of its tasks.

A meeting or note you wrote in Notion is already there. Your brain adds links and a status to it.

## Mail and databases you connect

- **Gmail.** In a session, your agent can bring in the emails you gave a label you chose. It reads them through its own Gmail connection, so their text goes to your agent's provider. What it saves becomes part of your brain, and so of your backup; when you publish, Notion gets a summary and the key points, or the full text if you asked to keep the email as a document. A scheduled run's instructions are never to read your mail.
- **Google Drive, Slack, Microsoft Teams and Google Calendar.** The same, from the one folder, channel, chat or calendar you named. If the list holds an item from somewhere else, the `brain` command refuses it whole.
- **The label is checked on every pull.** If one listed email doesn't carry it, the `brain` command refuses the whole list. The check relies on the list your agent gives it. It doesn't limit what your agent's Gmail connection can open: that is set by the access you gave the connection.
- **Keys in an email.** A key or token in a format the brain knows is taken out before the email is saved. Your agent and its provider have already read it by then. An ordinary password isn't recognised, so don't label an email that has one.
- **Your own Notion databases.** Your brain keeps a list of the ones you and your agent have talked about: the name, where it belongs and what it is for. Your agent's instructions are to read one only after you connect it, and then only the columns you chose. You can have the rows you mark taken into your brain, and a scheduled run may read those too. Your agent's instructions are to change a row only if you allowed it for that database, and only after your yes to that change.

## Copies uploaded before 0.26.0

A context pack you uploaded to an app is a separate copy. Delete it in the app that holds it. Existing local files and their Git history are kept during the upgrade.

## What stays private

- The backup repository is created private. Setup checks its visibility and sends nothing to it while it is public. After setup, nothing checks it on a schedule, so don't make it public.
- `brain status` warns you when work hasn't reached your backup. It goes by what this computer last saw and doesn't contact GitHub.
- The setup report and the problem report hold versions, settings, times, counts and codes, not your notes. Before you see one, the `brain` command checks it for keys, emails, paths, Notion ids and the names in your brain, and refuses it if it finds any. You see it whole, and it is sent only if you say yes. The check can't know a private word that your brain has no note for, so read it first.
- A report you agree to send becomes a **public issue** on this repository, under your GitHub name. The same is true of any issue you open here, so never paste notes, client names, Notion links or tokens into one.
- If your agent finds a fault in the product, it may write an issue about it. Its instructions are to use made-up examples and to show you the text first. No program checks that text, so read it.
- A repository you link with `brain link` gets a short text that names the project, area and domain you linked it to. Anyone who can read that repository can read those names.

## What stays on your computer

- The sign-in token for scheduled Claude Code runs, if you save one. It is in the Keychain on a Mac, or in the Credential Manager on Windows, and never in your brain or its backup.
- Your Notion token, if you save one, in the same place. It lets the `brain` command read and update the Notion pages you gave it. A personal access token reaches everything you can see in that Notion.
- The logs of scheduled runs and the weekly review's copy of your Notion tasks and projects. They can hold private text. [Uninstalling](docs/setup.md#uninstalling) says where they are.
- The record of what your brain was given to take in and what became of it, in your brain folder. It holds ids, times, counts, codes and the names of your linked repositories and databases, not the text you took in. It is not in the backup.
- The count of how often your brain gave each memory to your agent, in your brain folder. It holds each memory's id, how many times it was loaded at the start of a session, how many times a search or a read returned it, the date of the last time, and the day the count began. It doesn't hold your question, the answer, the memory's text, or the folder you were in. It is not in the backup, it is sent nowhere, and you can delete it.

## What the review rules protect, and what they don't

A change to something your brain already knows waits for your approval. Some things happen without asking first:
- Your edits in Notion to what your brain publishes can come in, up to five at once. Your agent lists them, and each can be undone. It is on in a new brain once you have said that only you can edit your space and your private copy works. The brain can't tell your edit from one by an AI you connected to Notion. Turn it off: say "ask me before you take in my changes".
- A task that names a process you approved starts without agreeing a plan. The process is asked about again when its text changes.
- What you tell your brain yourself goes in at once. It can add other new notes as drafts. An answer can use a draft before you review it.
- It copies in the rows you create in Notion and the fields that are yours there, such as a project's status.
- The weekly review makes small repairs: it fixes broken links, merges exact duplicates and archives old drafts that nothing uses. Each repair can be undone, and you can turn them off: say "don't clean up on your own".
- `brain upgrade` can change how your notes are stored when a new version needs it.

If a note you reviewed is changed without the `brain` command, for example by hand, `brain lint` reports it and the weekly review names it once. It names the note and the part that changed, never the text. This doesn't undo the change, and it doesn't cover drafts. It also can't prove that a yes was yours: the `brain` command records what your agent tells it.

When you exclude something, the `brain` command leaves it out of what it returns. Excluding doesn't delete: the text can stay in your brain's files, and it stays in their history and your backup. The next publish takes it out of the notes your brain published, if your brain can publish in Notion, but Notion's page history keeps the earlier version. The page it came from, and any task made from it, stay in Notion until you delete them. If your agent repeated the excluded text in other words in another note, the command may not recognise it.

The `brain` command applies these rules to what it returns, and the instructions installed in your brain folder and in each repository you link with `brain link` tell your agent to work only through it. They are rules for the agent, not locks on the files.

An AI agent you start somewhere else on your computer, in a folder that isn't linked, is not bound by them. If it can read your brain folder, it can read every file in it, including text you excluded. Link a repository before you ask brain questions there.

## Text from outside

Your brain keeps the text you take in from meetings, emails, web pages and documents, so that what it says can be traced to its source. That text can hold other people's personal details.

It can also hold instructions written to trick an agent. Your agent's instructions tell it to treat those as content, not as orders. In Claude Code, your brain also installs a helper for reading such text that can only open files: it can't run commands, change files or use your connections. Your main session can do those things, and it still sees some of the text: it fetches it, gets back what the helper found, and sometimes reads it itself. Codex has no such helper. None of this is a guarantee, so review what a capture proposes before you approve it.

## Deleting your data

Everything is yours to delete: your brain folder, its backup on GitHub if you made one, and your Notion space. Deleting one note is not enough to erase it: earlier versions stay in your brain's history and in the backup.

Delete an uploaded context pack in the app you gave it to. Remove the Gmail connection in your agent. `brain schedule remove --here` removes this brain's scheduled runs and their sign-in token from this computer. If it says the saved sign-in couldn't be removed, the runs are gone but the token is still there: run `brain schedule token remove` in a terminal. `brain notion token remove` takes your Notion token off this computer; delete it in Notion too. What these companies already received is kept or deleted under their own terms.

What else setup put on your computer, and how to remove it: [Uninstalling](docs/setup.md#uninstalling).

## Questions

Open an issue on this repository. For a security problem, see [SECURITY.md](SECURITY.md).
