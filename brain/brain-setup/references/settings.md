# Step 2: the settings screen

One screen, every item with its default filled in and a one-line explanation. The user answers once: "keep these", or changes ("drop folder ~/Inbox/brain", "back up: remind me", "identity: this repo only"). Show the screen again with the changes, and apply it only on a yes.

What the user reads calls the remote **the backup** and uses no Git word (decision 0086 §4, [backup.md](backup.md)): items 3 and 8 give the words. Git's own words (`origin`, push, branch) appear only when the user asks for the details.

## The defaults

| # | Item | Default filled in | Required |
|---|---|---|---|
| 1 | Brain folder | the folder of this brain (shown, not changed here) | shown |
| 2 | Git identity | the current `user.name` and `user.email` in the brain folder; else the owner name from `brain.json` and an empty email, which the user must fill. Scope: all your repositories (global), or this repository only | required |
| 3 | Backup | the current `origin` when there is one; else a new private GitHub repository named after the brain folder, created with `gh` (step 1 checked it is signed in) | required |
| 4 | Drop folder | the current `Drop folder:` line; else `brain status`'s `setup.drop_folder.proposed`, created: `~/brain-dropbox/`, or a folder named after this brain when another brain on the machine reads that one ("Item 4" below) | required |
| 5 | Language notes are written in | the current `Language:` line; else the language the user writes to you in ("Item 5" below) | required |
| 6 | Modules | the brain's current `modules` (a new brain: Orgs, Documents, Reports, Tasks on; Planning off); Domains is decided by seeding | shown |
| 7 | Publish | `settings.publish` (default `ask`) | shown |
| 8 | Back up after each run | `settings.push` (default `auto`, shown as `on`; `remind` is shown as `remind me`) | shown |
| 9 | Opening recall in linked repos | `settings.recall` (default `off`) | shown |
| 10 | MarkItDown | `on`: step 1 checked it is installed | required for early access: shown, not changed |
| 11 | GitHub CLI (`gh`) | `on`: step 1 checked it is signed in | required for early access: shown, not changed |
| 12 | The schedule: the weekly review and the daily catch-up | asked after the first-value check (step 8), on macOS and Windows: the weekly review Monday 08:00, the catch-up 07:30 | optional |
| 13 | How the brain talks to you | the current `settings.style` (below); absent: Standard | optional |
| 14 | The status line | the current `settings.status_line`; absent: `off` | optional |

## The screen

```text
Your brain's settings. Say "keep these", or change any line ("drop folder ~/Inbox/brain", "back up: remind me").

 1. Brain folder: ~/brain
    Your brain: Markdown notes in a Git repository. Everything the brain knows is here.
 2. Git identity: Sam Rivera <sam@studio.example>, for all your repositories
    Every change the brain makes is a commit with this name; without it nothing is saved.
 3. Backup: a private GitHub repository, created for you
    A private copy of your brain on GitHub, so nothing is lost and another machine can use it.
 4. Drop folder: ~/brain-dropbox/ (created)
    Files you drop here are read by the next catch-up: documents, exports, notes.
 5. Language of your notes: English
    The brain writes its notes in this language, whatever the language of the source.
 6. Modules: Orgs, Documents, Reports, Tasks on · Planning off · Domains: decided when we seed your work
    Which parts of your Notion space the brain uses; you can change this any time.
 7. Publish: ask
    Ask before the brain publishes to Notion, or publish after each run (auto).
 8. Back up after each run: on
    Back up your brain after each run, or remind you to.
 9. Opening recall in linked repos: off
    Agents in your linked repos load what the brain remembers about them when a session opens.
10. MarkItDown: on
    Turns PDFs, Word files and slides into exact text, so quotes are exact.
11. GitHub CLI (gh): on
    Creates your backup, checks it stays private, and files your setup report for you.
12. The schedule: asked after your first check
    The weekly review and a catch-up run on their own at these times, with your agent; a catch-up only takes in what you've marked ready.
13. How the brain talks to you: Standard
    Standard, Simple (plain words, short answers, the answer first) or Custom (you choose how much it explains, how long and how direct it is); change it any time by asking.
14. The status line: off
    A short line under the prompt naming what waits for you: a failed or missed run, decisions to make, the week's row to tick.

Still to do after this screen:
 - Duplicate the Notion template and connect your agent to Notion
 - Connect the brain to its Notion databases
 - Paste the minutes prompt, and check it
 - Create your own Notion Brain Assistant, and check it and its buttons
 - Say which names you appear under
 - Describe your work, so the brain starts with it
 - Check the first results
```

- Show where the brain lives: the folder, and the backup once there is one (`Backup: the private GitHub repository you already have`, when `origin` is set). Item 3 never offers another Git host in early access.
- Item 8 is changed with the words shown ("back up: remind me", "back up: on"); the setting keeps its values `auto` and `remind`.
- Item 11 is not a choice in early access: asked to turn it off, say "Early access needs the GitHub CLI: it keeps your backup working." and write nothing.
- Item 10 is not a choice in early access either: asked to turn it off, say "Early access needs MarkItDown: it keeps quotes from your documents exact." and write nothing.
- **Item 12 on Windows** (decision 0110 §9): shown and asked as on a Mac; the schedule runs as a Task Scheduler task (references/first-value.md, "Step 8").
- An item the user can't leave empty (an email, a language) is asked for before the yes: "Item 2 needs your email."
- **The two answers** (SKILL.md, "The two answers"): leave out of "Still to do" each step they leave out, the minutes prompt without `notion-ai` and Notion Brain Assistant with `credits=no`. With `credits=no`, add under the screen the buttons' line, word for word as SKILL.md gives it. Without `notion-ai`, add one line on where the minutes come from: "Your agent writes the minutes of a meeting that has a transcript, for you to check before you set it Ready." A brain whose `prerequisites` line is from before 0.17.0 with `notion_ai=no` leaves out both, as before.

## Item 4: one drop folder per brain

Two brains reading one drop folder take each other's files, so never propose a folder another brain on this machine reads (spec/setup.md §7 item 4). Read `brain status`'s `setup.drop_folder`:

- **`proposed`** is the folder to show when the brain has no `Drop folder:` line. Show it as it is; never fall back to `~/brain-dropbox/` yourself.
- **`default_read_by` set:** another brain reads `~/brain-dropbox/`, so `proposed` is named after this brain. Say why on the item's line, with the other brain's folder (`~` for the home folder):

  ```text
   4. Drop folder: ~/client-brain-dropbox/ (created; ~/brain-dropbox/ is read by your brain at ~/GitHub/brain)
      Files you drop here are read by the next catch-up: documents, exports, notes.
  ```

- **`exists` true:** the folder is already there. Show `(already there: its files are read by the first catch-up)` instead of `(created)`.
- **A change to a folder another brain reads** (a `folder` in `others`, compared after expanding `~`): don't apply it. Say "~/brain-dropbox/ is read by your brain at ~/GitHub/brain, so both brains would take each other's files. Choose another folder." and show the screen again with `proposed`. The same holds for "change my drop folder" later.

The brains this machine knows are the default brain and each brain with a scheduled job; `others` lists them. A brain known neither way can't be seen, which is why an existing folder is always named on the screen.

## "Move my drop folder" (decision 0185)

Said by the warning `drop-folder-protected`, or by the schedule's test when it can't read the folder. On a Mac, Documents, Desktop, Downloads, iCloud Drive and other disks need a permission, and in a scheduled run nobody is there to give it. **You never move, copy or delete a file here:** the user drags them.

1. **The new folder** is `brain status`'s `setup.drop_folder.proposed`. When `exists` is true and it holds anything, propose another new name in the home folder. Ask once: "Your drop folder is in Documents, and macOS holds a scheduled run there until someone gives a permission. Move it to ~/brain-dropbox/? I make the folder, and you drag your files into it." A no: `brain ack drop-folder-protected`, commit `brain.json`, and it isn't offered again.
2. **After the yes,** `mkdir -p` the new folder, then say: "In Finder, open ~/Documents/brain-dropbox/, select everything in it (the folders too) and drag it into ~/brain-dropbox/. If Finder asks about a file with the same name, choose Keep Both. Then say "done"." Until then the brain reads the old folder, so nothing is lost if the user stops here.
3. **On "done",** list the names left in the old folder, hidden ones aside. Any left: name them, and ask whether to wait or leave them there; the brain won't read them there.
4. **Change the `Drop folder:` line** ("The `AGENTS.md` lines" below), commit `setup: drop folder`, and check that `checks.drop_folder` passes and `drop_folder.protected` is `null`. Say: "New files go in ~/brain-dropbox/ from now on. What your brain already took in isn't taken in again: it knows each file by its contents."
5. With a schedule on this computer, run its test (brain-catch-up references/schedule.md section 4).

Never tell the user to give `node`, or the agent, Full Disk Access: it opens every file on the computer to it, and an update of Node may undo it.

## Item 5: the language

Asked once, here (spec/setup.md §18). The answer:

| The item's answer | Written, with the screen's yes |
|---|---|
| Español, in any spelling and in either language | the line `Language: Español`, and `brain config set settings.language '"es"'`. From the next message everything is in Spanish, with [es.md](es.md) |
| any other language | the `Language:` line only |
| two languages, one to be spoken to in and one for the notes | each as said |
| a `Language:` line that was already there, kept as shown | nothing |

- **A user who writes to you in Spanish** has had es.md's texts since the first message: its screen shows Español filled in. A user who names it on the English screen sees the screen again in Spanish, for the yes.
- **Changed later:** "talk to me in Spanish" is `brain config set settings.language '"es"'`; "answer in English" is `brain config unset settings.language`. The `Language:` line changes only when they ask for their notes too. Commit `brain.json` and `AGENTS.md` (`settings: language`), push per `settings.push`, and answer in one line, in the new language: "From now on I speak to you in English. Your Notion space keeps its names, and the notes you have stay as they are."
- **The Notion space** keeps the language it was made in: never offer to convert it.

### Spanish replies, offered once

After an upgrade you ran, or when setup is finished, and only in a session. All three must hold: the `Language:` line names Spanish, `brain config get settings` has no `language`, and `brain log find language` has no line (`LOG_UNREADABLE`: ask nothing). Ask once, in the language the user writes in: "Your notes are in Spanish. Shall I speak to you in Spanish too, with the program's messages? Your Notion space keeps its names. (yes / no)"

- **Yes:** `brain config set settings.language '"es"'`, `brain log language - answer=yes`, and commit (`settings: language`).
- **Anything else:** `brain log language - answer=no`, commit, and never ask again.

## Item 13: how the brain talks to you

The response style (decision 0081, spec/setup.md §7). It shapes only what you write in your own words; text a command returns that a skill shows exactly as returned stays as it is.

- **What the line shows:** read `brain status`'s `settings.style` (its `preset` and each dial's effective value). The preset's name when every dial has the preset's value (`Standard`, `Simple`); else `Custom:` and the three values in words (`Custom: plain words, short answers, the answer first`). A new brain has no `settings.style`, so the line shows `Standard`.
- **Standard is the default.** "Keep these" keeps the line as shown. Nothing is written for this item before the user's yes to the whole screen; a setup stopped before that yes writes no `settings.style`.
- **Custom** ("style: custom"): before showing the screen again, ask the three dials in one message, each with its levels and what it changes, Standard's level first:

  ```text
  Choose one level for each, or say "keep" for the first:
   - Explaining: some (a new term is defined once) · expert (no terms defined) · plain (no jargon, and an example for each term)
   - Length: normal · short (at most five items at a time, "more" shows the rest) · full (the details and the reasons)
   - What comes first: context first · the answer first (and "step 3 of 5" in work with several steps)
  ```

  The screen shown again has the three choices on the item's line.
- **The value written,** in "Applying it" step 5: Standard `'{ "preset": "standard" }'`, Simple `'{ "preset": "simple" }'`, Custom the three dials with no preset (`'{ "explain": "plain", "length": "normal", "directness": "answer-first" }'`).
- **From the next message of the setup,** answer in the new style: the brain's `AGENTS.md` now has it (or, for Standard, no longer has a style block).

## Item 14: the status line

Off unless the user turns it on, here or with "show my brain in the status line". Offer it nowhere else. In Codex, the item's second line reads: `The same line, first in each session.`

- **On a yes:** `brain status-line on --agent <claude|codex>`, the agent you are running in, then commit `brain.json`, and with Claude Code the brain's `.claude/settings.json`.
- **Claude Code** shows it under the prompt, only in sessions in the brain folder, and only once the folder is trusted: until the user accepts the trust question, it stays blank. The user's own settings aren't touched.
- **Codex** has no such line: the session's first line says it instead.
- **"Remove it"** ("turn off the status line"): `brain status-line off`, which puts back what was there. Commit the same files.

## Changing the response style

The user asks in their own words, in any session in the brain: "talk to me more simply", "shorter answers", "more detail", "skip the jargon", "get to the point", "go back to normal". This is not a setup step: it writes no `setup` log line, and it works whether or not setup has finished (spec/setup.md §7.1).

1. **Map the request to one write,** with `brain config set` (it rewrites the style block in `AGENTS.md` and reports it in `files`):

   | Asked | Write |
   |---|---|
   | the whole style: "talk to me more simply", "simple mode" | `brain config set settings.style '{ "preset": "simple" }'` |
   | back to the default: "go back to normal", "use Standard", "talk to me as before" | `brain config set settings.style '{ "preset": "standard" }'` |
   | how much it explains: "skip the jargon", "explain more" · "you don't need to explain terms" · "explain like before" | `settings.style.explain` `'"plain"'` · `'"expert"'` · `'"some"'` |
   | length: "shorter answers" · "more detail", "longer answers" · "normal length" | `settings.style.length` `'"short"'` · `'"full"'` · `'"normal"'` |
   | what comes first: "get to the point", "answer first" · "give me the context first" | `settings.style.directness` `'"answer-first"'` · `'"context-first"'` |

   A whole-style write clears every dial set before; a dial write keeps the other keys. A request that maps to none of these, or to two that pull apart ("simpler but more detail"), gets one question naming the choices, and nothing is written before the answer.
2. **Read `files`:** `AGENTS.md` `skipped` (warning `AGENTS_BLOCK_NOT_FOUND`) means the setting is saved but the brain's instructions don't show it: say "Saved, but your AGENTS.md has lost its markers, so the brain can't follow it yet. Run `brain upgrade` to restore them." and go on to commit.
3. **Commit** `brain.json` and `AGENTS.md` when they changed, as `settings: response style`, then push per `settings.push`.
4. **Answer in one line, in the new style:** what changed ("From now on: plain words, short answers, the answer first."). When `brain status` lists `repos`, or the user has linked a folder with `brain link` (the brain keeps no list of those, so add it when unsure), add: `Linked folders follow the next time brain link runs there, or brain upgrade for a linked project registered in the brain.`

The working principles and reply rules in the rules block are not part of the style and don't change with it.

## Applying it, after the yes

In this order; a failure stops the step with its fix, and logs `step=settings result=failed reason=<code>`.

1. **Git identity.** `git config --global user.name "<name>"` and `user.email`, or without `--global` in the brain folder when the user chose "this repository only".
2. **The backup** (decision 0086 §3), always with `gh`, on the brain's working branch (`brain status`'s `branch.working`; a new brain has one branch):
   - **No `origin`:** `gh repo create <brain folder name> --private --source <brain folder> --push`. A failure (the name is taken, no network): reason `remote-failed`; say which, offer another name, and stop at step 2 until it succeeds.
   - **An `origin` already set** is kept, and nothing is created.
   - **The privacy check,** before anything more is pushed: `gh repo view --json isPrivate` must say `true`. `false`: reason `remote-public`; say "Your backup is a public repository. Make it private? I'll run `gh repo edit --visibility private --accept-visibility-change-consequences`." On a yes, run it and check again; on a no, stop at step 2. An `origin` that `gh` can't read (another host, no access): reason `remote-failed`, and stop: another host is 1.0's path.
3. **The drop folder:** create it (`mkdir -p`, with `~` expanded).
4. **The two `AGENTS.md` lines** (below).
5. **Settings:** `brain config set settings.<key> '"<value>"'` for `publish`, `push` and `recall`, and `markitdown` and `gh` (both always `on`), each one the screen shows, whether changed or not, so the choice is recorded, `settings.language` when item 5 says so, then `brain config set settings.style '<value>'` for item 13 ("Item 13" above), which also writes the style block in `AGENTS.md`. Item 14, when turned on: `brain status-line on` ("Item 14" above). `settings.schedule` waits for step 8.
6. **Modules:** `brain modules on|off <module>` for each change.
7. **Check** with `brain status`: `checks` `git_identity`, `remote`, `drop_folder` and `language` must pass. One that doesn't is fixed now.
8. **Log, commit and push:** commit `rules: drop folder and language` for the `AGENTS.md` lines, on their own (with the style block too when step 5 changed it, for the style or for Spanish: `rules: drop folder, language and response style`); log `step=settings result=done`; commit `setup: settings` with `brain.json`, `.claude/settings.json` when item 14 changed it, and the `setup` log lines not yet committed (`started`, `prerequisites`, this one); then `git push -u origin <working branch>`, which creates `origin/<working branch>`, and after it succeeds `git remote set-head origin <working branch>`, so `brain status` finds the working branch from `origin/HEAD` from then on (it writes only in `.git`). A failed push is reported with [backup.md](backup.md)'s words ("Not backed up: <reason>. Say "fix my backup".") and reason `push-failed`; setup goes on.

## The `AGENTS.md` lines

`Drop folder: <path>` and `Language: <name>` go under the `## My rules` heading, which follows the rules block's end marker `<!-- ultimate-brain:rules:end -->`. Upgrades never touch anything after that marker.

- Each line on its own, after the heading's comment.
- An earlier line of the same name anywhere after the marker is replaced, not duplicated.
- The heading missing: add `## My rules` at the end of the file first.
- **The rules block's markers missing** (no `<!-- ultimate-brain:rules:start` line or no `<!-- ultimate-brain:rules:end -->` line, or out of order): write nothing. Say: "Your AGENTS.md has lost the markers around the brain's rules, so I can't tell where your own rules start. Run `brain upgrade`, or restore the markers by hand, then say "set up my brain" again." Setup stops at step 2.
- Edit only these lines; the rest of the user's rules stay byte for byte.

## Another Git host (1.0's path, not offered in early access)

Decision 0086 §3 keeps these steps written for 1.0, whose opening grill decides how `gh` becomes optional again. Don't offer them before then: create an empty private repository (no README) on the host; copy the URL it shows (`https:` or `ssh`); in the brain folder, `git remote add origin <that URL>` and `git push -u origin HEAD`, which also needs a token or an SSH key for the host; then check that `git remote get-url origin` has a URL and `git ls-remote origin` lists the branch, else reason `remote-failed`.

## Changing one setting later

Asked outside the screen ("back up: remind me", "change my drop folder"): apply that item alone as above, commit `setup: <item>`, and say what it changes. An optional item set to `off` is never asked again; this is how the user changes it. "Turn off gh" and "turn off markitdown" are answered as items 10 and 11 say, and nothing is written.
