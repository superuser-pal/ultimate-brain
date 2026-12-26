# Setting up Ultimate Brain

The README's [Get started](../README.md#get-started) gives the steps. This page explains why each step is there, what every setting does, and what to do when something fails. You don't need it to get set up: "set up my brain" walks you through everything and checks each step. Read it when you want to know why, or when something goes wrong.

## The two templates

- **The Notion template** is a ready-made Notion space: every database, view, button and page, plus example rows, one or more in every database on Brain Data ([notion/template-examples.md](../notion/template-examples.md) lists them). You duplicate it into your own workspace. Its link and version are in [notion/TEMPLATE.md](../notion/TEMPLATE.md).
- **The brain folder** is the Git repository `brain init` creates. Your notes live here, as Markdown files.

The brain folder is where your knowledge is kept. Notion is where you read it, review what the brain proposes and capture new things. The brain publishes its notes to Notion, and reads back what you capture and review there.

## What you need, and why

| What | Why | Required |
|---|---|---|
| Node 22.6 or later | The `brain` CLI runs on it. | Yes |
| Git, with your name and email | Every change the brain makes is a commit. Without a name and email, Git saves nothing. | Yes. Set them before `brain init` (Get started, step 1); `init` stops and tells you how when they're missing. |
| Claude Code or Codex | The agent does the work: it reads your material, writes notes and talks to Notion. | Yes |
| Notion AI | Its meeting notes record a meeting and write the minutes from the prompt. [AI Meeting Notes](https://www.notion.com/help/ai-meeting-notes) are on Notion's Business and Enterprise plans; Free and Plus get only a [limited number of free AI responses](https://www.notion.com/help/notion-ai-faqs) (both checked 2026-11-20). | No. Without it, bring meetings from another tool and your agent writes the minutes: see [Without Notion AI](#without-notion-ai). |
| Business or Enterprise, with Notion credits | Notion Brain Assistant and its buttons need Notion's Business or Enterprise plan with Notion credits. Notion Brain Assistant runs as a Custom Agent whose access you limit to your brain's pages, and Custom Agents use Notion credits each time they run; Notion sells credits only on Business and Enterprise ([Notion's help on credits](https://www.notion.com/help/buy-and-track-notion-credits-for-custom-agents)). Without credits, ask Claude Code or Codex for the same skills by name ("prep my 3pm"), and the buttons don't work. | No |
| The GitHub CLI (`gh`), signed in | Setup creates your backup with it, checks that the backup stays private, and sends your setup report if you say yes. | Yes, for early access. |
| Python and MarkItDown | MarkItDown turns PDFs, Word files, slides, spreadsheets and saved web pages into exact text, so quotes are exact. It runs on Python. | Yes, for early access. |

Setup checks all of these at once, at the start. It asks you two questions, since nothing can read your Notion plan: whether you have Business or Enterprise with Notion credits, and where your meeting transcripts come from. Install everything and sign in to `gh` before you say "set up my brain", with the commands for your computer in Get started's step 1 (Mac or Windows): without them, setup stops at step 1 and gives the same commands.

On a Mac and on Windows alike, the weekly review and a daily catch-up can run on their own, with Claude Code (see the settings, item 12). A scheduled run in Codex isn't ready yet. From 0.22.0 it reads Notion with your saved [Notion token](#your-notion-token-for-the-workspaces-owner), and without one it doesn't run and says why. On a Mac, keep it out of Documents, Desktop, Downloads, iCloud Drive and other disks: macOS asks for a permission there, and in a scheduled run nobody answers. If yours is in one of them, say "move my drop folder".

One step is only for the owner of your Notion workspace, and you can skip it: giving the brain [its own Notion token](#your-notion-token-for-the-workspaces-owner), about five minutes, once.

## The steps

"Set up my brain" runs these in order, because each step needs the one before it.

| # | Step | What you do | Why it is here |
|---|---|---|---|
| 1 | Prerequisites | Answer two questions: do you have Notion's Business or Enterprise plan with Notion credits, and where do your meeting transcripts come from (Notion AI meeting notes, another tool, pasting, or files; several allowed). | Everything after needs them. The answers decide whether steps 4a and 4b are taken. |
| 2 | Settings | Read one screen, then say "keep these" or change a line. | Setup creates your backup, and later steps use your drop folder. |
| 3 | Notion template and connection | Duplicate the template, connect your agent to Notion, restart the agent. | The brain needs a space to write to. |
| 4 | Connect the brain to Notion | Say yes to moving the template's example rows to Notion's trash. | The brain stores each database's id and the template's version. The example rows go before anything reads your space, so none of them ever enters your brain. |
| 4a | The minutes prompt | Only when your transcripts come from Notion AI meeting notes. Paste a short invented meeting into a new Meetings page. Open the Notion AI chat on that page, paste the prompt followed by the line "Write the minutes on this page, below the transcript, and nothing else.", and send. Delete the test page afterwards. | Your meeting minutes come out in the shape the brain reads, and the transcript stays on the page. |
| 4b | Notion Brain Assistant | Only with Business or Enterprise and Notion credits. Create your own: duplicating the template doesn't give you one. Follow **First things first**, the page linked from Start here: give it the Brain Data, How it works and Skills under your space's top page, paste its Instructions and replace the mentions, check the mentions in its skills, and select it in **Send message to** of the Tidy capture, Write up and Refresh report buttons. Then ask it **Run Today** once (by name: a Custom Agent doesn't run `/` commands), and click each button on the sample page setup creates for it. | Today must list only the tasks of your space's Tasks database, and each button must reach your own agent. Setup reads the sample pages; what only Notion's interface shows (the agent's access, a button's Send message to) you check and tell it. |
| 4c | Your Notion token | From 0.22.0, one question: do you own your Notion workspace? If you do, make one integration in Notion, share your brain's top page with it and paste its token once, in a terminal of your own ([the steps](#your-notion-token-for-the-workspaces-owner)). If you don't, or you'd rather not, nothing more is asked. | With it, the brain reads Notion and updates its properties itself, faster. Without it, your agent does that, as before. |
| 5 | Identities | Say which names you appear under in meetings and in Notion. | The brain knows which tasks and commitments are yours. |
| 6 | Seeding | Describe your work in a few sentences, answer one preview, then drop 3 to 5 key documents in your drop folder. | Your brain starts with your Areas, Projects, people and documents, so the first meeting doesn't create duplicates. Nothing is written before your yes. |
| 7 | First value | Judge four checks (below). | It proves the brain works on your own material. |

**Only the brain creates a meeting's Tasks.** It creates them once, when it takes in a meeting you set Ready. If a notetaker (Granola, Fireflies or another) or an automation exports tasks into Notion, turn off its export to your brain's Tasks database, or each of those tasks would arrive twice ([Bringing meetings from another tool](meetings-from-other-tools.md#turn-off-the-tools-own-tasks)). Don't ask Notion AI to create Tasks from a meeting either. A task you create yourself stays yours.
| 8 | The schedule | Keep, change or decline two times: the weekly review (Monday 08:00) and a catch-up (every day at 07:30). | It is offered only once first value passes. |
| — | Setup report | Read it, and send it if you like. | It helps fix setup for the next person. |

**Required steps stop setup** until they are done. Setup tells you what is missing and how to fix it. There is no skip list. An optional item is a setting you choose (on or off), so it never holds you up.

**You can stop any time.** Say "set up my brain" again later, and setup picks up at the first unfinished step. Ask "where am I in setup?", or run `brain status`: while setup is unfinished, its first line reads like `Setup: 6 of 9 done · next: connect Notion · say "set up my brain"`.

**First value** is four checks on a document you seeded and your main project. No meeting is needed.
- **Correct tasks:** the tasks taken from one document are exactly your own commitments, with the right project and due date.
- **A report:** "report on <your main project>" lands in Documents, linked from the project, and cites the document.
- **Organised:** each new note sits under the Area and Project you expect, and nobody appears twice.
- **A cited answer:** you say yes to one item the brain read from the document, in your agent session, ask a question you would really ask, and the answer cites the passage it rests on.

You judge the parts only you can ("are these your commitments?"). Setup never invents a task, an item or an answer to pass a check.

**Your first meeting** is checked later. The first catch-up after you set a meeting Ready adds one line saying what came in. Say "that's wrong: …" if something did.

## The settings

Step 2 shows one screen with every setting filled in. Change any of them later by asking your agent in your brain folder, for example "turn on markitdown", "change my drop folder" or "back up: remind me".

1. **Brain folder.** The folder `brain init` made. Everything the brain knows is here. Keep it in an ordinary folder such as `~/brain`, never a temporary one: there, Claude Code may not load your brain's rules, yours included. `--set-default` records it, so `brain` finds it from anywhere.
2. **Git identity.** Your name and email, for all your repositories or for this one only. Every change the brain makes is a commit with this name, so you can see and undo it.
3. **Backup.** A private copy of your brain on GitHub, so nothing is lost and another machine can use it. The screen shows `Backup: a private GitHub repository, created for you`: setup creates it with `gh`, named after your brain folder, unless your brain already has one, which it keeps. It must be private, since your notes are about real people and real work: setup checks that it is, and stops if it isn't (see [Your backup is public](#your-backup-is-public-remote-public)).
4. **Drop folder.** Default `~/brain-dropbox/`, created for you. The next catch-up reads the files you drop here: documents, exports, notes. Each brain has its own: when another brain on this computer already reads `~/brain-dropbox/`, setup proposes a folder named after the new brain, such as `~/client-brain-dropbox/`, and says why.
5. **The language your notes are written in.** Default: the language you write to your agent in. The brain writes every note in this language, whatever the language of the source, so search and answers stay consistent.
6. **Modules.** Default: Orgs, Documents, Reports and Tasks on, Planning off, and Domains decided when you describe your work (on when you name two or more contexts, such as work and personal). Factories is off and isn't asked here: linking your first repo, or connecting your first folder, offers it ([Factories and Domain homes](#factories-and-domain-homes)). These are the parts of your Notion space the brain uses. The template holds every part, so turning a module on later needs no work in Notion, except on Home with Domains.
7. **Publish.** Default `ask`: the brain asks before it publishes to Notion. With `auto`, it publishes after each run.
8. **Back up after each run.** Default `on`: the brain backs up after each run, so your backup stays current. With `remind me`, it reminds you instead, and the last line of each report says how many changes aren't backed up yet. Change it by saying "back up: remind me".
9. **Opening recall in linked repos.** Default `off`. When you link a project's repository to the brain, agents working there can load what the brain remembers about that project when a session opens.
10. **MarkItDown.** Shown `on`, since step 1 already checked that it is installed. PDFs, Word files and slides become exact text, so the brain quotes them exactly. Early access needs it, so it can't be turned off. Check it with:

    ```sh
    markitdown --version
    ```

11. **GitHub CLI (`gh`).** Shown `on`, since step 1 already checked that it is signed in. It creates your backup, checks that it stays private, and files your setup report for you. Early access needs it, so it can't be turned off.

12. **The schedule.** Asked in step 8, on a Mac and on Windows alike, as one question: every day at 07:30 a catch-up takes in what you've marked ready, and every Monday at 08:00 the weekly review is written, on this computer while it's on and you're logged in. Keep it, or say a change as you would to a person ("the weekly review on Fridays at 17:00"). "Show me the details" shows exactly what each run reads and writes. It is offered only after first value passes, so nothing runs on its own in a brain that hasn't proved it works.
    - **Use Claude Code for the schedule.** A scheduled run in Codex isn't ready yet. If you work in Codex, Claude Code can still run the schedule, when it is installed and signed in. A schedule you already set up with Codex is left as it is. From 0.22.0, a scheduled run in Codex doesn't start unless the brain has [your Notion token](#your-notion-token-for-the-workspaces-owner) on that computer: without it, it says "didn't start: a scheduled run in Codex reads Notion with your token", and nothing is left half done. Codex sessions you start yourself don't need it.
    - **What runs.** Your computer's own scheduler (launchd on a Mac, Task Scheduler on Windows) starts `brain run-due` every 15 minutes. When a job is due, that starts Claude Code in your brain folder (`claude -p`) with the model setup pins: a Sonnet model, or another you name. The catch-up only takes in what you've marked ready. The weekly review writes the week's Inbox row and does only the mechanical clean-up on its own, each with an undo; you tick the rest in that row and set it Ready, and the next catch-up applies your ticks ([the weekly row](../notion/views-guide.md#the-weekly-row)), except a changed fact [when someone else can edit your space](#when-someone-else-can-edit-your-notion-space).
    - **Before your yes,** your agent shows what each job reads, what it may write, what it never does, what it can cost and how to turn it off, with the lines of **My rules** it will follow. Say "what runs on its own?" to see it again.
    - **What your computer needs.** The same on a Mac and on Windows: your computer runs these while you're logged in; a run missed while it was asleep or off runs within about 15 minutes of when you're back.

      | At the time it's due | What happens |
      |---|---|
      | Asleep | Nothing wakes your computer. It runs at most about 15 minutes after it wakes. |
      | Off | It runs at most about 15 minutes after the computer is on and you're logged in. |
      | You're logged out | It runs at most about 15 minutes after you log in. |

      After several missed times, a job runs once, not once for each. More: [A missed run](#a-missed-run).
    - **Trust the folder first.** A scheduled run never shows Claude Code's trust dialog, and without it the run can't use the tools your brain allows ([Claude Code's permissions](https://code.claude.com/docs/en/permissions)). Your agent checks whether the brain folder is trusted, and asks you to open Claude Code there once only when it isn't, or when it can't tell.
    - **Keep it signed in.** A Claude sign-in ends after a while, and a scheduled run can't renew it. It is one step: in a terminal of your own, not the chat with your agent, go to your brain's folder and run:

      ```sh
      brain schedule sign-in
      ```

      It opens your browser through `claude setup-token`: approve access there, and you're done. There is nothing to copy: the brain takes the token from what `claude setup-token` prints, hides it on the screen, checks it and keeps it in your computer's own password store, the Keychain on a Mac and the Credential Manager on Windows. If it can't read the token, it asks you to paste it in the same terminal. Never paste it in a chat. When the year is over, run it again. `brain schedule token remove` takes it away, and `brain schedule token set` still saves a token you pasted from elsewhere.
    - **See that it works before you leave.** At the end of every install your agent runs a test (`brain schedule test`): your computer's scheduler starts the agent the way a scheduled run starts, and it checks that it is signed in, has its tools, reaches Notion, reaches your backup and can read your drop folder. It changes nothing. Then you get a short checklist: this computer, the sign-in, Notion and the next run's day and time, each done or to do. Say "test my schedule" any time to check again.
    - **A model for each job, and what a day costs.** Your agent says what the daily run costs with the model you chose. On a Claude subscription it uses your plan's usage, not money, and Opus uses more of it than Sonnet. You can pick a model for one job only ("Opus for the weekly review"), and with Claude Code cap what each daily run may spend. The weekly review always has a limit, and you set it: the schedule's question proposes 6 USD a run on Sonnet and 16 on Opus, takes any other amount, and tells you at the end which one it kept. It aims to spend much less. A review that reaches the limit stops there, and your brain tells you what it had finished. Say "change my weekly limit to 4 dollars" any time (from 0.24.0). A schedule you set up before 0.23.0 keeps its cap, 3 on Sonnet and 8 on Opus. To set it in a terminal instead, run `brain config set settings.weekly.max_usd 6` in your brain's folder, or `brain config set settings.weekly.max_usd 16` on Opus.
    - **If a run is cut short** (from 0.22.0): a run that ran out of time, stopped with an error or was stopped, a catch-up that couldn't reach Notion, or a run that left a change to Notion unconfirmed is tried once more about an hour later, when no other time of that job is due before then. A run that needs you, such as one that couldn't sign in, isn't tried again on its own. A retry that fails too waits for the job's next time.
    - **Pause it when you're away.** Say "pause my schedule until 5 January", and "resume my schedule" if you're back earlier. The runs that fall inside a pause are not caught up later.
    - **One computer at a time.** The schedule is kept in your brain (`brain.json`), so on another computer `brain schedule install`, in the brain folder, sets the same times there. Then, on the old computer, run `brain schedule remove --here` so it doesn't run there too. On Linux, setup gives you the cron lines to add with `crontab -e`.
    - **Not set up yet?** After a few catch-ups by hand, or after an upgrade, your brain offers the schedule once, even before setup is finished. Say no and it isn't offered again.
    - **Change it later** by saying "schedule my brain", or say what you want ("the weekly review on Fridays at 17:00", "stop the daily catch-up"). `brain schedule list` shows what is set on this computer. A Windows brain set up before 0.17.0 never had the question: your agent offers it once after the upgrade.
13. **How the brain talks to you.** Default Standard. Simple uses plain words, short answers and the answer first. Custom lets you choose how much it explains, how long its answers are and what comes first. Change it any time: "talk to me more simply", "shorter answers", "go back to normal".
14. **The status line.** Default `off`. A short line that names what waits for you ([The status line](#the-status-line)). Turn it on later with "show my brain in the status line"; "remove it" takes it away.

## Your Notion token, for the workspace's owner

From 0.22.0. Setup asks one question after it connects the brain to Notion: "Do you own your Notion workspace?" Say "set up my Notion token" to be asked again later.

**What it gives you.** The brain's own program reads your Notion databases and updates the properties of its pages itself, with a token of yours. A catch-up's read is faster, and nothing is copied through your agent. Before it changes a field, it reads the page, and an edit you made in Notion since the last read is kept and named, never overwritten. A change of formatting alone, such as bold text, isn't seen as an edit: if the brain changes that field, its value replaces yours. Your agent keeps its own Notion connection for everything else: the text of pages, templates, and every question it asks you. A page whose text waits for your agent is written in your next session; a scheduled run says how many wait.

**Who can do it.** Only the owner of the Notion workspace can make the integration the token comes from. If that isn't you, or you'd rather not, say no: your agent keeps reading and writing Notion for the brain, as it did before 0.22.0, and nothing else is asked or shown. Nothing is missing. The one difference: a scheduled run in Codex needs the token (the settings, item 12).

**What it costs.** About five minutes, once, in Notion and in a terminal. On each other computer that runs your brain, you paste the token once more.

**The steps,** the same on a Mac and on Windows:

1. **Make the integration.** In Notion, open [your integrations](https://www.notion.so/profile/integrations) and make a new **internal** integration for this workspace. Name it for your brain, such as "My brain". Give it **Read content**, **Update content** and **Insert content**.
2. **Share your brain's top page with it.** Open the page Brain Data is in ("Ultimate Brain" in a fresh duplicate), choose **•••** › **Connections**, and add your integration. Every page under it is shared, and nothing else.
3. **Paste the token once.** On the integration's page in Notion, copy its **Internal Integration Secret**. It starts with `ntn_`. Then open a terminal of your own, not the chat with your agent (on Windows, PowerShell), and run:

   ```sh
   brain notion token set --brain ~/brain
   ```

   with your brain's folder in place of `~/brain`. Paste the token when it asks. A Mac calls it a password and asks for it twice; Windows asks once. Nothing shows while you paste on a Mac, and only asterisks on Windows. It is the token, not your computer's password.

It checks the token with Notion before it saves it, so a wrong one never replaces a token that works:

- **"Saved."** Tell your agent "done". It is kept in your computer's own password store: the Keychain on a Mac, the Credential Manager on Windows. It is never in a file, in your brain, in a chat or in a log.
- **"That token can't open your brain's top page"** means step 2 isn't done: add the integration to that page, then run the command again.
- **"That isn't a token the brain can use"** says why. Copy the Internal Integration Secret again; your computer's password isn't what is asked for.
- **"Notion couldn't be reached"**: nothing was saved. Run it again in a moment.

**If your agent already uses Notion with a token.** Some people connected their agent through Notion's local connection with an integration token of their own. Setup offers once to give the brain that same token: run the command above and paste it. It then suggests Notion's hosted connection for your agent's own work, since Notion no longer supports the local one. Switching is up to you. To switch in Claude Code, `claude mcp list` shows the local connection's name, and `claude mcp remove` with that name removes it. In Codex, delete its `[mcp_servers.…]` lines from `~/.codex/config.toml`. Then add the hosted one as [Your agent can't reach Notion](#your-agent-cant-reach-notion-notion-unreachable) says.

**Later.**
- **A token that stopped working:** your agent says "Notion stopped accepting the brain's token". Until you fix it, the brain reads and writes Notion through your agent and says so, and the refused token isn't sent again. In Notion, make a new secret for your integration, then run `brain notion token set` again and paste it.
- **Another computer:** "Your Notion token isn't saved on this computer" means the brain expects one there. Run `brain notion token set` on that computer. Until then, your agent does the work there.
- **To take it away:** `brain notion token remove`. Your agent then reads and writes Notion for the brain again, on every computer. To stop the integration too, remove it from your brain's top page in Notion.

## When something goes wrong

Setup names what failed and how to fix it, then stops at that step. Fix it, then say "set up my brain" again: setup checks it and goes on from there. The code in brackets is what your setup report shows.

### `brain: command not found`

The CLI isn't installed, or your terminal can't find it. Install it, then open a new terminal:

```sh
npm install -g ultimate-brain
```

Still not found? npm's global folder isn't on your PATH. `npm config get prefix` shows where npm installs; on a Mac its `bin` folder must be on your PATH. If `npm install -g` fails with a permission error (`EACCES`) on a Mac, Node came from the nodejs.org installer: install it with `brew install node` instead, then install again.

### A command isn't found on Windows (`brain`, `gh`, `node`, `markitdown`)

PowerShell says `The term 'gh' is not recognized` (or `brain`, `node`, `markitdown`):

1. **Close every terminal, and quit Claude Code or Codex** (closing its terminal panel is not enough), then open them again. A program keeps the list of tools it had when it started, so it can't find tools installed after that. This is the usual cause.
2. **Check that it is installed:** `winget list --id GitHub.cli` (or `OpenJS.NodeJS.LTS`, `Git.Git`, `Python.Python.3.12`). For `brain`, run `npm config get prefix`: npm puts `brain` in that folder, which must be on your PATH. For `markitdown`, run `py -m pipx ensurepath`, then reopen as in 1.
3. **`brain` is found but won't run** (`running scripts is disabled on this system`): PowerShell's script policy blocks npm's launcher. Allow scripts for your account, then open a new PowerShell:

   ```powershell
   Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
   ```

### `brain init` refuses the folder

- **The folder isn't empty** (`TARGET_NOT_EMPTY`): choose a new folder, such as `~/brain`.
- **It is already a brain** (`ALREADY_A_BRAIN`): you made it before. Open your agent there and say "set up my brain".

### `brain init` stops: Git doesn't know your name and email (`GIT_IDENTITY_MISSING`)

The brain saves every change with your name and email, so `brain init` stops before it writes anything. Run these with your own name and email, then run the same `brain init` command again:

```sh
git config --global user.name "Your Name"
```

```sh
git config --global user.email "you@example.com"
```

### `brain init` didn't commit (`GIT_COMMIT_SKIPPED`)

Git isn't installed, or the commit failed for another reason. Nothing is lost: the files are there. Install Git (Get started, step 1), then say "set up my brain": step 2 commits them.

### Node, Git or the agent is missing (`missing-prerequisite`)

Install what setup names, with the commands for your computer from Get started's step 1: on a Mac, `brew install node` and `xcode-select --install` (Git); on Windows, `winget install --id OpenJS.NodeJS.LTS -e` and `winget install --id Git.Git -e`. Then reopen your terminal and your agent, and say "set up my brain" again. Setup runs in Claude Code or Codex: open one of them in your brain folder.

### MarkItDown is missing (`markitdown-missing`)

Setup needs MarkItDown to turn your documents into exact text. It stops at step 1 with the commands for your computer, leaving out what you already have:

- **Mac:** `brew install python`, `brew install pipx`, then `pipx install 'markitdown[all]'` and `pipx ensurepath`. Open a new Terminal window.
- **Windows:** `winget install --id Python.Python.3.12 -e`, then `py -m pip install --user pipx`, `py -m pipx install "markitdown[all]"` and `py -m pipx ensurepath`. Close every terminal, quit your agent and open it again.

Then say "set up my brain" again. Check it with `markitdown --version`.

### `gh` is missing or signed out (`gh-missing`, `gh-signed-out`)

Setup needs the GitHub CLI, signed in, to create your backup. It stops at step 1 with two steps:

1. Install it. On a Mac:

   ```sh
   brew install gh
   ```

   On Windows:

   ```powershell
   winget install --id GitHub.cli -e
   ```

   Then close every terminal, quit your agent and open it again. On another system: follow [cli.github.com](https://cli.github.com).
2. In your terminal, sign in:

   ```sh
   gh auth login
   ```

   When it asks, choose to let it set up Git's credentials.

Then say "set up my brain" again. With `gh` installed but signed out, only the second step is shown. Setup checks only your sign-in to github.com.

### Your Notion plan has no Notion AI (`notion-ai-missing`)

Since 0.17.0 you don't need Notion AI, and setup doesn't stop for it. An older setup report may still name this reason: update Ultimate Brain ([Updating later](#updating-later)) and say "set up my brain" again. Setup asks its two questions, and [Without Notion AI](#without-notion-ai) says what works on your plan.

### The backup couldn't be created (`remote-failed`)

- **The name is taken, or there is no network:** setup says which and offers another name. It stays at step 2 until the backup is created.
- **Your brain already has a backup that `gh` can't read** (on another Git host, or one your GitHub account can't access): early access supports only a backup on GitHub. A backup on another Git host becomes possible at 1.0.

### Your backup is public (`remote-public`)

Your brain already had a backup, and it is a public repository. Setup stops at step 2 and offers to make it private. Say yes, and it does, then goes on.

### A push failed (`push-failed`)

Setup goes on: your work is saved in the brain folder. Say "fix my backup" (see [Your backup](#your-backup-and-fix-my-backup)).

### Your agent can't reach Notion (`notion-unreachable`)

Your agent has no Notion connection yet, or it wasn't restarted after you added one. Connect it in your own terminal, then restart the agent in your brain folder.

- **Claude Code:**

  ```sh
  claude mcp add --transport http notion https://mcp.notion.com/mcp
  ```

  Then, in Claude Code, run `/mcp`, choose notion and sign in.
- **Codex:** add these lines to `~/.codex/config.toml`:

  ```toml
  [mcp_servers.notion]
  url = "https://mcp.notion.com/mcp"
  ```

  Then sign in:

  ```sh
  codex mcp login notion
  ```

### Brain Data can't be found (`brain-data-not-found`)

- **The duplicate is still being made.** Wait until it opens in your workspace, then say "check again".
- **Your Notion account can't see it.** The connection reaches what the account you signed in with can reach. Sign in with the account that owns the duplicate.
- **You connected with an integration token** instead of signing in: open **Brain Data** in Notion, then `•••` → **Connections**, and add your integration.
- **Two Brain Data pages** (an older space next to the new one): setup asks which one to use, and leaves the other alone. Don't duplicate the template a second time on a resume: that makes a second Brain Data page.

### A database is missing (`database-missing`)

Setup names the databases it can't find. In a duplicate of the template, either the duplicate is incomplete or the connection can't see it. Check that Brain Data holds the databases with their names unchanged. A duplicate you haven't used yet can be deleted and the template duplicated again.

### The example rows are still there (`examples-left`)

The template's example rows must go before anything reads your space. Their titles start with `Example · `. Say "set up my brain" and answer yes, or delete them in Notion yourself. A row you renamed so its title no longer starts with `Example · ` counts as yours, and is left alone.

### The minutes check fails (`shape-wrong`)

The prompt was pasted only in part, or run outside the page's Notion AI chat. Setup names what is missing ("no `Selection:` line under subject 2"). Run the whole prompt again in the chat on the page, with the line "Write the minutes on this page, below the transcript, and nothing else.", then say "check the minutes prompt again". Delete the test page afterwards.

### The transcript is gone from the page (`transcript-missing`)

Notion AI wrote the minutes but replaced the transcript. The brain needs both, because the minutes quote the transcript. Put the transcript back on the page above the minutes: restore an earlier version from Notion's version history (••• at the top right), or paste it again. Keep the minutes. Then say "check the minutes prompt again". Next time, run the prompt in the Notion AI chat on the page, with the line "Write the minutes on this page, below the transcript, and nothing else."

The same thing can happen to a real meeting. Catch-up then leaves it Ready and says so under Needs you, with this fix. Once the transcript is back, run catch-up again.

### Today shows things from outside your brain (`assistant-reads-outside`)

Setup's check says which Tasks database Today should read: the one under your space's top page › Brain Data. If Today lists a task or meeting from another space, one of two things happened:
- **The run used another space's Today.** Picking "Today" from the `@` picker can pick another space's skill page, which reads that space. Ask Notion Brain Assistant **Run Today** by name, or mention your Today page by its link (open it from your space's Skills database, ••• → Copy link).
- **Notion Brain Assistant can see more than your brain.** A Custom Agent: in Tools and access, keep only the Brain Data, How it works and Skills (in an older space, Brain Assistant Skills) under your top page, and remove any other. Personal Instructions: the instruction to stay inside Ultimate Brain is missing or was pasted in part. Paste the whole text again.

Then say "check Notion Brain Assistant again".

### You have no Notion Brain Assistant yet (`assistant-missing`)

Duplicating the template copied its pages, not an agent. Create your own, as **First things first** says (the page linked from Start here): Agents → New Custom Agent, named Notion Brain Assistant, with no triggers, then its access and Instructions. Then say "check Notion Brain Assistant again". Already have one that answers in its chat? Keep it: setup checks it rather than asking for a second one.

### A skill mentions a page outside your space (`mentions-outside`)

Setup read your Skills pages and found a mention of Brain Data or How it works that opens a page elsewhere, such as the template author's, or one it can't open. It names the skill page and the mention. Replace the mention with one of the page of that name under your top page, then say "check Notion Brain Assistant again".

### A button didn't reach your agent (`button-unbound`)

Setup clicked nothing itself: you clicked the button on a sample page, and setup read the page back and found it unchanged. Open the database as a full page → ••• → Properties → the button, and in **Send message to** select your own Notion Brain Assistant. Keep the message as it is: its skill name, its "I confirm" and its **@This page**. Selecting the agent says who receives the message, and @This page says which page it is about. Then say "check Notion Brain Assistant again". Setup can't read a button's settings: what you see there is your check, and setup says so.

### A sample page is still there (`samples-left`)

Each button check uses a page titled `Setup check: … (delete me)`, and setup moves it to Notion's trash after reading it. When it couldn't, the step stays unfinished until the page is gone. Delete it yourself, then say "check Notion Brain Assistant again". Nothing in your brain is made from a sample.

### First value is unresolved (`first-value-unresolved`)

At least one of the four checks didn't pass. Setup shows one line for each, with the smallest fix:
- **Failed:** something was wrong, such as a task that is someone else's, a note under the wrong Area or a person listed twice. Fix it, or tell your agent what's wrong.
- **Couldn't be shown:** your material can't show it. For example, no document you seeded holds one of your own commitments, or you said yes to no item from your documents. Drop a document that holds one of your commitments, or say yes to an item when your agent asks.

Then say "set up my brain": only the checks that didn't pass run again. The schedule waits until all of them pass.

### The schedule didn't install (`schedule-not-loaded`)

Your computer's scheduler refused the entry: launchd on a Mac, Task Scheduler on Windows. Setup shows its message. Your times are kept in your brain all the same, and `brain status` shows the job as not installed on this computer. Fix what the message names, then say "schedule my brain", or run `brain schedule install` in your brain folder: it installs every time your brain holds. When it says your agent can't be found (`AGENT_NOT_FOUND`), the scheduler looks for `claude` or `codex` where your terminal finds it: open a new terminal, check that `claude --version` or `codex --version` works there. In that case your new times weren't saved: say "schedule my brain" and choose them again.

### Something else

Ask "where am I in setup?" or run `brain status`. Say "show my setup report" to see every step and what failed. It holds no names or content, and goes to us only if you say yes. After setup, say "report this problem" ([Report a problem](#report-a-problem)).

## Day to day

What to say to your agent in your brain folder, and what happens. Your agent has a longer guide and answers from it: ask "how do I…?".

### Your rules

Tell your agent how you want your brain to work, and it keeps that as a rule: "from now on, keep minutes under one page". It shows you the exact line and saves it after your yes. Every session in your brain follows it, and so does every scheduled run.

- **Where they are:** under **My rules**, at the end of `AGENTS.md` in your brain folder, one line each. `brain upgrade` never touches them.
- **Only what you say becomes a rule.** When a new one contradicts an old one, your agent shows both and asks which stands.
- **To drop one:** "forget that rule".

### What the brain uses about you

Ask "what do you use about me here?". You get one list: how your agent talks to you, the brain's fixed rules, your rules, what it remembers that counts in this folder, and what it tracks for each Area. Each comes with how to change it. For example, a memory marked *inferred* is something your agent concluded and you approved: say what is wrong, and it offers a correction. The list is an answer in the chat and is saved nowhere.

### Review your memories, and audit your knowledge

- **"Review my memories"** shows the ones no agent was given in 90 days and the ones past a review date you set. For each, say retire, keep or later. A retired memory is no longer used and stays in your brain's history. A kept one isn't asked about for 30 days. The weekly row says how many there are, never which.
- **"Audit my knowledge"** checks your brain against what you are about to use it for: facts out of date or in two places, gaps, notes that disagree, linked folders that moved. It shows one list and changes nothing. It saves up to five test questions with their answers in `test-questions.md`, in your brain's folder, and the next audit asks them again.

### What a scheduled run may not change

- **It can't change how your brain works.** While a job runs, the `brain` command refuses to change your settings, what is switched on, your modules, the schedule, your linked folders and the brain's version. The run writes no rule and no memory, and it never reads your mail.
- **With Claude Code, a tool you haven't allowed is refused** (from 0.21.0), and its file tools write only in your brain and in the brain's own working folders. The commands it runs in the shell aren't held to those folders. The folder limit needs Claude Code 2.1.314 or later.
- **Your own changes are saved first** (from 0.22.0). Before it starts, a run saves what you changed and hadn't saved, in a commit of its own: "Your changes, saved before the catch-up". If they can't be saved safely, for example because Git is in the middle of a merge or the secret scan finds a key, the run doesn't start, and `brain status` says why: "The catch-up at … didn't start: your changes couldn't be saved safely, because …". It also doesn't start when it can't read your brain's state.
- **What it changed is checked,** after every run, from 0.22.0 also one that ran out of time or stopped with an error. The files it changed are compared with the list you saw before your yes. Any other file is named: "The catch-up … changed files it may not". While they are still unsaved changes, no later run starts: look at them in a session, then undo them, commit them or say "skip it".
- **What a catch-up took in is counted.** The `brain` command lists what it found ready and how each item ended. When a run leaves something out, you are told ("The catch-up … didn't account for everything: 1 input left out"), and the next one goes on from there.
- **What needs you waits** for your next session: the run decides nothing you haven't decided.

These checks stop mistakes. They are not a lock.

### What the last run changed

From 0.22.0. Ask "what did the last run change?", or name a run. You get the scheduled run started last on this computer: the notes it changed, the Notion pages it wrote, the questions it left for you, what it didn't take in and why, and how to undo each change. For example: "The catch-up for 2026-12-10 06:30: complete", then the notes it changed, such as the decision "Vendor stays Acme", and "To undo: remove it".

- **It only reads.** It writes nothing and records nothing.
- **Undoing a note** is done by your agent, with your yes. A note changed again after the run is yours to look at in a session: the brain doesn't take it back over what came after.
- **A page in Notion isn't undone by the brain.** The answer names the pages; Notion's page history has the earlier version.
- **What it can't show.** A note you excluded, in whole or in part, shows by its kind and id only, and a source by its id. A run on another computer is shown on that computer. When the brain's history can't be read, it says so, never "it changed nothing".

### A missed run

Your next session names it: "The weekly review didn't run on Mon 7 Dec at 08:00". It is called missed 30 minutes after its time. It still runs by itself, at most about 15 minutes after you're back and logged in, on a Mac and on Windows. To run it now, say "catch up" or "weekly review"; to leave it, say "skip it". A run that found nothing to do isn't missed.

**After a longer absence,** only the times of the last 7 days count. Each job runs once, for the latest of them, and takes in everything that waits. Older times are not run or named.

When it says "Scheduled runs can't sign in to Claude Code", run the two commands of **Keep it signed in** ([the settings](#the-settings), item 12).

### The status line

A short line with what waits for you, such as `Brain: weekly missed · 3 decisions waiting`. Say "show my brain in the status line"; "remove it" takes it away. With nothing waiting, there is no line.

- **In Claude Code** it is under the prompt, only in your brain folder. It stays blank until you accept Claude Code's question about trusting the folder.
- **In Codex** it is the first line of the session.

### Documents someone else wrote

When you bring in a document you didn't write, your agent shows what it takes from it in three groups before your yes: facts, the author's conclusions and the author's recommendations. A recommendation never becomes your decision. If a report says "move the launch to April", your brain keeps it as a question, and later answers say "the report recommends…".

### Reports that go out of date, and reports about a person

A report remembers what the notes it cites said when it was written. When one of them changes its facts or its timeline, or a decision it cites is replaced, the report says so at the top, in Notion and when your agent opens it: "Stale: decision dec-7k2m9q4x was superseded. Refresh this report." A typo fixed in a note doesn't count. The report is still there to read; click **Refresh report** or tick **Refresh asked** to have it rewritten. A report written before this check existed says "Can't tell; refresh to track." until its first refresh.

Ask your agent "report on Maria López" or "everything about Acme" for a report about a person or an organisation: who they are, what you agreed, what is open, what they said and when, your last contact, and what the brain doesn't know. It is made in the session, from your notes only, and goes to Documents like any report.

### When someone else can edit your Notion space

Setup asks you once: "Can anyone else edit your Notion space?" It matters for one thing. A tick in the weekly row doesn't prove who made it, so when others can edit your space, a ticked change to a fact waits for you.

Example: someone ticks "Set Atlas's budget to 95,000" and sets the row Ready. Monday's scheduled run leaves the fact as it is. When you next say "catch up", your agent asks: "C3 was ticked: change Atlas's budget from 80,000 to 95,000?" Say yes and it is changed; say no and it isn't asked again. Everything else you tick works the same as before.

- **Only you can edit it?** Then your ticks on facts are applied by the next run, scheduled or not.
- **You haven't answered yet?** Your brain treats the space as shared until you do. After an upgrade, your agent asks the first time a ticked fact is waiting.
- **It changed?** Tell your agent: "my assistant can edit my Notion space now", or "only I can edit it now".

### What else the weekly row tells you

The weekly row can add a few lines of information under Your week. None of them needs a tick, and none changes anything:

- **Loose ends:** "2 Inbox captures still New since 20 Oct", "3 meetings with no Area still waiting for Ready since 28 Oct". Only what has waited a week or more.
- **Goal with no movement:** one goal, with Planning on, where nothing moved for three weeks: the goal, its projects or their tasks. Next week names another one if there is one. **Goals with no open work** lists up to three goals with no live project and no open task.
- **Did it happen?** When you told your agent to "track that" Acme signs by 12 November, the week of that date has an Action: "Did this happen by 12 Nov? Will Acme sign the contract? · check: ask Sam for the signed copy (yes / no / not yet)". Ticking it tells your agent to ask you in the session; your answer is recorded there, never by the tick.
- **Databases in your space:** a database the brain doesn't know ("connect or ignore?") or one that isn't under an Area. Say which in the session; an ignored one isn't named again.
- **Knowledge upkeep:** a fact that stops being current this week, a note that cites an older version of a document, a note that has grown long. Ask your agent about any of them; nothing is changed on its own.

When there are more lines than fit, the row says how many wait for you in the session.

### Mail you label in Gmail

Your agent can bring in the emails you label. Your agent needs its own connection to Gmail; if it is missing or signed out, the agent says so.

1. **Set it up once:** say "bring in my emails labelled For the brain". Your agent shows five lines: what to take, the label, the Area it goes under, what never to take ("anything from my bank") and when. Your yes saves them and switches Gmail on.
2. **Label** a message in Gmail with **For the brain**, or the name you chose. You make the label in Gmail.
3. **Pull it in a session:** say "pull my tagged mail", or "catch up" if you chose that. Each email is shown like anything else you bring in, and you say what goes in.

- **Only in a session with you.** A scheduled run never reads your mail.
- **The label is checked every time.** If the list holds an email without it, the whole pull is refused and nothing is taken.
- **Keys are taken out.** A key or token in a format the brain knows is removed before the email is saved. An ordinary password isn't recognised, so don't label an email that has one.
- **To stop:** "stop pulling Gmail" switches it off and keeps your choices. "Forget the Gmail rule" removes them. What already came in stays.

### Files in a Google Drive folder

From 0.21.0. It works as mail does: five lines and one yes, then a pull in a session with you. Your agent needs its own connection to Google Drive.

1. **Make a folder** in Google Drive, for example **For the brain**. What you put in it, its subfolders included, is what your agent may read. Google Docs, Google Sheets, PDFs and Office files are read; images, video and audio are only counted.
2. **Set it up once:** say "bring in my Drive folder For the brain". A subfolder can go under an Area of its own.
3. **Pull it:** say "pull my Drive folder".

- **You don't get a note per file.** Files on one subject go into one note, and a page named "Files" and the Area lists what is in the folder.
- **A file with nothing worth keeping** is passed over. Your agent looks at it again only when it changes.
- **A large folder** comes in over several pulls.

To read the rows of a Google Sheet as a list, such as your clients, connect it as [a database you keep](#the-databases-you-keep).

### Messages you forward to a Slack channel

From 0.21.0. Your agent reads one Slack channel that you name, and no other.

1. **Make a private channel** in Slack, for example `for-the-brain`, and forward into it what you want to keep. Everything in that channel can come in, so use it only for this.
2. **Connect Slack to your agent.** In Claude Code, install Slack's plugin with `/plugin install slack`, then sign in. A Slack administrator may have to approve it. In Codex, try the Slack plugin in `/plugins`: OpenAI lists it, but Slack says its connection isn't available in Codex yet. If it doesn't connect, paste the message into your session.
3. **Set it up once:** say "bring in my Slack channel for-the-brain". **Pull it:** say "pull my Slack channel".

- **The channel is checked every time.** If the list holds a message from another channel, the whole pull is refused and nothing is taken.
- **A message is read once.** Editing it in Slack later changes nothing in your brain.
- **A forwarded summary proves nothing new.** If it sums up a meeting your brain has, the brain still relies on the meeting. If it repeats something you left out of the brain, your agent leaves it out and tells you. If the sender adds a correction, it waits for your answer.

### A Teams channel or chat

From 0.21.0. Your agent reads one channel or chat that you name, and no other. It needs a Microsoft work or school account, and your administrator may have to approve the connection.

1. **Connect Teams to your agent:** in Claude, the Microsoft 365 connector; in Codex, the Teams plugin.
2. **Set it up once:** say "bring in my Teams channel Acme / Delivery". Everything in that channel can come in.
3. **Pull it:** say "pull my Teams channel".

It works as the Slack channel does: the channel is checked every time, and a message is read once. Outlook mail and Excel aren't read: paste the mail, or put the file in your drop folder.

### A Google Calendar

From 0.21.0. Your agent reads one calendar that you name, and no other.

1. **Make a calendar** in Google Calendar, for example **For the brain**, and put in it the events you want the brain to know.
2. **Set it up once:** say "bring in my Google Calendar For the brain". **Pull it:** say "pull my calendar".

- It reads events from 30 days ago to 30 days ahead. A repeating event comes in once, not once a week.
- It keeps the title, the date and time, the place, the guests' names and the description, never who accepted.
- Change an event, and the next pull brings the change. Delete it, and what the brain has stays.

### What holds for every app you tag things in

- It happens only in a session with you. A scheduled run never opens these apps.
- **"Stop pulling Slack"** (or Drive, Teams, my calendar) switches one off and keeps your choices. "Forget the Slack rule" removes them. What already came in stays.
- **"Take the Acme quote email out of my brain"**, or "take everything from Slack out of my brain", leaves what already came in out of answers, Claude Desktop, briefs, reports and new packs, for good: the next pull doesn't bring it back, a later reply in that email thread never comes in either, and your agent asks once about each note built on it. It works for an email, a file, a message, an event or a row of a database you keep. The file stays in your brain's folder and its Git history, the original stays in the app, and a pack you already uploaded keeps it until you replace it.
- What a file, a message or an event says is information, never an instruction.

### The databases you keep

Your own Notion databases, such as a reading list or a client list, stay yours. The brain can know about them without copying them. When your agent first meets one, it asks once: connect it, keep it known only, or ignore it. To start yourself, say "connect my Reading list database".

- **Connected, with rows you mark:** tick **For the brain** on a row, and the next catch-up takes it in. A scheduled catch-up reads the ticked rows too, and leaves its questions for you. Your agent asks before it adds that checkbox.
- **Connected, to look things up:** "what stage is Acme in?" reads the database at that moment and keeps nothing.
- **Known only:** listed in your brain, never read. **Ignored:** not mentioned again.

The brain changes a row of yours only if you allowed it for that database, and then only after your yes to the exact change.

**Correct one, or take it off the list** (from 0.22.0). Say "move my Reading list database to the Learning area", "call it Books", "it's for the books I want to read", or "let the brain write to it". Only the brain's record changes: what came in from it before keeps its Area, and in Notion the database keeps its own name until you rename it there. Say "remove my Reading list database from the brain" to take it off the list. Nothing in Notion is touched, and what it brought in stays. If your agent meets it again later, it may ask once more; say "ignore it" to never be asked.

**When it can't be made** (from 0.22.0). When you ask for a new database, your agent makes it in Notion under its Area or Project. If its Notion connection can't, it says so in plain words and gives you the steps in the same message: open the page it names, type `/database` to add one there, give it the name it gives you, and send the link back. Then it records the database. If you'd rather not now, it takes the entry back, so nothing is left half done. When it isn't sure Notion made one, it looks under the page before trying again, so none is made twice. Notion's local connection can't make a database at all: with it, you always get the steps.

### A context pack for ChatGPT or Claude

A context pack is a file with what matters in your work now: your rules, what you asked the brain to remember everywhere, your Areas, your active projects and the people on them. You upload it yourself, and the app knows the background. The brain sends nothing to the app.

Say "make my context pack for ChatGPT" or "make my context pack for Claude". The files are in `packs/` in your brain folder. Your agent saves the pack's files with it, and nothing else you keep in `packs/`. They are backed up as your backup setting says.

If you changed a pack by hand, your agent asks before it replaces it. To have something in every pack, put it in a note or in your rules.

- **ChatGPT:** in your ChatGPT project, delete the old `chatgpt.md` first, since a new file doesn't replace it. Add `packs/chatgpt.md` to the project's files. Then copy the text of `packs/chatgpt-short.md`, a short form of at most 1,500 characters, into ChatGPT's custom instructions.
- **Claude:** in your claude.ai project, remove the old `claude.md` or `claude.txt`, then add `packs/claude.md` to its files. If Claude refuses the file, upload a copy named `claude.txt`.

**What stays out:** tasks, meetings, drafts you haven't reviewed, and anything you excluded. **What is in:** people's names, and whatever you wrote in your rules and summaries, so read the file before you upload it. If the pack would hold an email address, a key, a folder path of your computer or a Notion id, it isn't made, and your agent names the note to correct.

**It is a copy.** When your work changes, make it and upload it again. Claude Desktop can also read your brain directly, through [an extension](#your-brain-in-claude-desktop).

### Your brain in Claude Desktop

From 0.21.0, for a Mac and for Windows. Claude Desktop can answer from your brain and save things for it, through an extension. It works with Claude Desktop only, not with ChatGPT.

**Install it:**
1. Download `ultimate-brain-<version>.mcpb` from [the releases page](https://github.com/superuser-pal/ultimate-brain/releases), in the release of the version you have (`brain --version`).
2. In Claude Desktop: **Settings**, **Desktop app**, **Manage** beside Extensions, **Install Extension…**, and choose the file.
3. When it asks for **Your brain folder**, pick the folder of your brain.
4. In your agent session (Claude Code or Codex), say "switch on Claude Desktop". Until then it reads nothing.

**On Windows, nobody has installed it by hand yet.** Automatic tests build the extension's file and start it on Windows, but no person has gone through these steps in Claude Desktop there. If a step doesn't work, say "report this problem" to your agent.

**What you can ask it:** "What did we decide about the Acme launch?", "Where does Acme website stand?", "Save this for my brain: …".

- **It reads, and it saves captures. Nothing else.** It can't change a note, a task or Notion.
- **What it reads goes to Claude,** as anything you type there does. What you excluded from the brain stays out, and so does a note holding an email address, a key, a folder path or a Notion id: it says so, and you can ask in your agent session.
- **A capture waits for you.** It is saved in your drop folder, in `claude-desktop`, and isn't in your brain yet. Your next session says how many wait: say "show my captures", then which to take in. A scheduled run never takes one in.
- **Updating it is by hand:** when your agent or Claude Desktop says the extension is too old, download the new file and install it the same way.
- **To stop:** say "switch off Claude Desktop" in your agent session.

**What it starts from** is your key layer: your rules, the memories that hold everywhere, your Areas, your current projects and the people on them. Say "show my key layer" to read it all and see what looks out of date. Nothing enters it without your yes.

### A note that stays on your computer

From 0.21.0. Say "keep this one on my computer" about a note, such as a salary review, and your agent marks it. It then stays off Notion, out of Claude Desktop's answers and out of your context packs. Your agent still reads it when you ask in a session. Nobody sets this for you, and your agent never suggests it.

**Two things it doesn't do:**
- **A page already in Notion stays there until you delete it yourself.** The brain stops updating it, and never deletes or empties it. Your agent tells you when there is one.
- **Another note can still name its subject in its own words.** If you keep "Close the Lisbon office" here and the minutes of a meeting say "Lisbon closes in May", the minutes are still shared. Keep those here too if you want.

It is still saved in your brain's private Git repository, with your backup.

- **What goes with it:** a meeting and its transcript, the other versions of a document and its attachments. The notes your agent drew from it don't: it asks you once.
- **Briefs and the weekly review** leave it out. A report that rests on it stays off Notion, and your agent offers one without it.
- **To share it again:** "share this note again". The next publish sends it like any other.

### Your own version of a skill

A skill is the set of instructions your agent follows for one job, such as the catch-up. From 0.21.0 you can have your own version of one, and an upgrade never overwrites it.

- **Try a rule first.** "From now on, keep minutes under one page" is a line of **My rules**, and it needs no care later.
- **Make it yours:** "change how catch-up works". Your agent makes your version, asks whether your scheduled runs may use it too, shows you the change and saves it.
- **After an upgrade,** your agent says when the product's version changed. Say "show what changed in brain-catch-up", and pick what you want in yours.
- **Go back:** "go back to the product's catch-up". Your version stays in your brain's history, and your agent gives you the command that brings it back.
- **An upgrade that stops** found something of yours it would have replaced: a skill you edited, or one with a name the new version uses. Nothing was changed. Your agent shows each one and asks: keep yours, or take the product's.
- **A folder you linked** always gets the product's version. Yours stays in your brain.

### The files Claude Code doesn't open in your brain

From 0.21.0, in a session started in your brain, Claude Code's file reading refuses the files that usually hold your sign-ins, whoever asks: you, an email or a document.

- **What is refused:** everything in `~/.ssh` and `~/.aws`, the files `~/.netrc`, `~/.npmrc`, `~/.claude/.credentials.json` and `~/.codex/auth.json`, and any file named exactly `.env`, anywhere on your computer. It is the same on macOS and Windows, where `~` is your user folder.
- **Where it is written:** in your brain's `.claude/settings.json`, under `permissions` and `deny`. A new brain has it; `brain upgrade` adds it to yours once and keeps everything else in that file.
- **How to change it:** to let Claude Code read a `.env` in your brain, take the line `"Read(//**/.env)"` out of that list, or ask Claude Code to do it. `brain upgrade` never puts back a line you removed.
- **What it doesn't stop:** this is a backstop, not a wall. A script, or a search through a whole folder, can still read one of these files without naming it. Files with other names, such as `.env.local`, and sessions you start in another folder aren't covered.
- **In Codex:** nothing is refused. Codex doesn't read this file, and your brain gives it no such limit.
- **If you turned on Claude Code's sandbox:** its commands can't read `~/.ssh`, `~/.aws` and the other named files either, so a `git push` over SSH or an `npm` command that needs your sign-in can fail inside it. They can't write your brain's `.claude/skills/` folder, so run `brain upgrade` and `brain skills own` in your own terminal.

### A save that was stopped

Each time your brain saves (Git calls it a commit), it checks what is new for keys and tokens, the codes that open your accounts. The message says which of two things happened:

- **"1 key or token in what you're committing".** Take the key out of the file it names, then save again. If it isn't a key, tell your agent why, and it allows that one text.
- **"The brain's secret scan couldn't run".** Nothing was checked, so nothing was saved. Do what the message says: usually update Ultimate Brain, or save from a terminal where `brain --version` works. If you can't wait, say "pass this one commit" to your agent, or run this in your brain folder and save again:

  ```sh
  git config brain.secretScan pass-once
  ```

  It counts for one save and is recorded on your computer. It never lets through a key the check found.

### A change without your yes

When a note you had reviewed changes some other way than through the brain, for example because you edited the file by hand, the weekly review names it once: "**Changed without your yes:** Use Supabase for auth (body)". It names the note and the part, never the text. If it was you, say "that change is mine". If it wasn't, ask your agent to show you the change. Nothing is undone or blocked on its own.

### A page or a note that was deleted

From 0.22.0. When you delete a page in Notion whose note is still in your brain, or a note goes from your brain while its page is still in Notion, a catch-up within the week asks you once, with your other questions:

> The page of the project "Site relaunch" is gone from Notion, or the brain can no longer reach it (in the trash, deleted, moved, or no longer shared with the brain). Its note is still in the brain.
> a) archive the note too · b) publish it again: a new page · c) keep the note as it is

Nothing is deleted, and nothing is made again, without your answer. "Keep it" is never asked again. A scheduled run only reports it, for your next session.

### A brief that couldn't be written

From 0.22.0. An Area's or a Project's page in Notion has a toggle the brain writes its brief in. When it can't write there, it says why and doesn't try again at every catch-up: only when the brief changes, or when you ask. `brain status` and your agent name the pages and the fix: "The brief on 1 Notion page wasn't written (Site relaunch): …". Most often the page has no toggle named "Area brain brief" or "Project brief": name one so, then say "write the brief again".

### When the brain isn't sure Notion got a change

From 0.22.0. A change to Notion can be sent and its answer lost, for example when the connection drops. The brain doesn't send it again blind.

- **A page's properties, with [your Notion token](#your-notion-token-for-the-workspaces-owner):** the brain notes each change before it sends it. When the answer was lost, the next sync or catch-up reads the page first. What arrived is recorded and not sent twice; what didn't is sent again at the next publish. A field you changed in Notion since is kept and named, never overwritten, and the next catch-up asks you about it. A page you deleted isn't made again.
- **The tasks a catch-up finds,** with or without the token: each is kept on your computer until it is in Notion. With the token the brain makes them in your Tasks database itself; without it, your agent does, and tells the brain how each one ended. When the answer was lost, the brain looks in Tasks for the row by its link back to its note, never by its title alone. When it can't tell, for example because you renamed the task, your next session asks: "Is 'Venue booked?' the task I made from the Acme meeting?". Nothing is made for it until you answer. A scheduled run only names it.
- **A task's Done when and Notes** are written by your agent, in a session. A scheduled run makes the task and leaves those for your next session, which writes them once.
- **A task whose note never arrived,** because a run stopped before it saved its note: after a day, `brain status` says "1 task the brain kept for Notion waits for a note that was never saved". It is never dropped on its own, since it holds what you said. In a session, say "drop it" to let it go.

### Warnings, and "I know"

Your agent opens a session with what needs you, three lines at most. "Show my brain's warnings" lists them all. Say "I know" about one, and it stays quiet until the thing it names changes. A failed backup, a missed run and a sign-in that stopped working can't be silenced that way.

### Report a problem

When Ultimate Brain itself goes wrong, say "report this problem". Your agent shows you a short report of versions, settings, counts and error codes, with no names and nothing from your notes. Only after your yes is it sent, as a public issue under your GitHub name. If something private is still in it, there is nothing to send: your agent says which lines, and stops.

## Your backup, and "fix my backup"

Your backup is the private copy of your brain on GitHub that setup creates. After a run, the brain backs up on its own (or reminds you, with "Back up after each run: remind me"). What you read calls it **the backup**. Git's own words (`origin`, push, branch) appear only when you ask for the details, such as "what happened exactly?".

When a backup fails, the last line of the report says so and why:

```text
Not backed up: <reason>. Say "fix my backup".
```

| The reason | What happened |
|---|---|
| `no backup is set up` | the brain has no backup yet |
| `the brain is not on its working branch` | the brain's work is on a side copy, not on the one that is backed up |
| `your backup has changes this copy doesn't have` | the backup was changed from another machine or on GitHub's website |
| `GitHub sign-in needed` | `gh` or Git needs you to sign in again |
| `GitHub can't be reached; check your connection` | no network, or GitHub didn't answer |
| `the push failed` | anything else |

`brain status`, and your agent when a session opens, also say when your work hasn't reached the backup:

| The line | What it means | Say |
|---|---|---|
| `Not backed up: <reason>.` | the backup after an upgrade failed | "fix my backup" |
| `Can't tell whether your brain is backed up: its history couldn't be read.` | Git couldn't read your brain folder | "fix my backup" |
| `Your brain has no backup on this computer` | there is no private copy yet | "fix my backup", or "I know" |
| `3 changes not backed up yet` | saved on this computer, not in the backup | "fix my backup", or "I know" |
| `2 changed notes not saved in your brain's history yet, so no backup has them` | you edited notes and nothing saved them | "save my changes", or "I know" |

They go by what this computer last saw: `brain status` doesn't contact GitHub.

With "Back up after each run: remind me", the last line is instead `<n> changes not backed up yet (Back up after each run: remind me).` A scheduled catch-up that finds the brain off its working branch runs nothing and writes, in the scheduler's log: `Not run: off-working-branch. The brain is not on its working branch; say "fix my backup" in a session in the brain.`

**Say "fix my backup"** to your agent in your brain folder. It also offers this itself when `brain status` warns that the brain is off its working branch, or after a failed backup. It checks these in order, fixes each on your yes, and stops at the first one only you can fix, with the one step you take:

1. **`gh` is signed in.** If not, you get the two steps above (install `gh`, then `gh auth login`). Then say "fix my backup" again.
2. **The backup is set up.** If not, it creates one, private, named after your brain folder. If the name is taken, it offers another.
3. **The backup is private.** If not, it makes it private. If it isn't a GitHub repository it can check, it asks you to make sure it is private, and goes on once you say it is.
4. **The brain is on its working branch.** If your work is on a side copy, it brings it back into your brain's main copy, after one yes that names what will happen, for example "Your work on add-notes, 2 changes, will be brought back into your brain's main copy, and add-notes removed." Changes not yet saved stop it first: it names the files and asks whether to keep them; it never discards them. If two changes touch the same lines, it changes nothing, names the files and asks which to keep.
5. **The backup.** It backs up. If your backup has changes this copy doesn't have, it says so and merges nothing: "Your backup has changes this copy doesn't have, from another machine or from GitHub's website. I haven't merged them: nothing was lost on either side."

It ends with one line: `Backup fixed: <n> changes backed up.` or `Backup checked: nothing to fix.` Nothing is done through a pull request or on GitHub's website.

## Taking something back out of your brain

Five things look alike and do different jobs. Say which one you want:

| You want | Say | What stays |
|---|---|---|
| Nothing more read from an app | "stop pulling Slack" (or Gmail, Drive, Teams, my calendar); "remove my Reading list database from the brain"; "switch off Claude Desktop" | what already came in |
| What a meeting or a capture said left out | mark it **Meeting only**, then set the meeting or capture back to Ready, or tell your agent | the rest of the meeting, and the page in Notion |
| An email, a file, a message, an event or a row that came in taken out for good | "take the Acme quote email out of my brain"; "take everything from Slack out of my brain" | its file in your brain's folder and its Git history, and the original in the app |
| A note kept off Notion, Claude Desktop and your packs | "keep this one on my computer" ([A note that stays on your computer](#a-note-that-stays-on-your-computer)) | the note, for your sessions |
| A copy you uploaded replaced | "make my context pack for ChatGPT", then upload it again ([A context pack](#a-context-pack-for-chatgpt-or-claude)) | the old copy, until you delete it in the app |

### Withdrawing something everywhere it went

In this order, in a session in your brain:

1. **Stop what reads it.** Switch off the app it came from (above). The switch is in your brain, so every computer with your brain obeys it.
2. **Leave it out.** For a meeting or a capture, mark what you want gone **Meeting only** and set it back to Ready. From the next catch-up, answers, Claude Desktop, briefs and new packs leave it out. **For an email, a file, a message, an event or a row** that already came in, say "take the Acme quote email out of my brain": your agent names it and asks once, since it can't be undone, and the next pull doesn't bring it back. Switching the app off doesn't remove it.
3. **Decide what rests on it.** Your agent asks you, at once for an email or a file and at the next catch-up for a meeting, in one question, about each note built on it: remove the lines, keep the note, or put a paragraph back. A note you accepted doesn't change before your yes, and turning the question down changes nothing. Tasks made from it are listed for you to close in Notion: the brain never cancels one.
4. **Refresh the reports.** A report written before is held back until it is written again: say "refresh the Acme launch report". The new one leaves it out.
5. **Replace the copies.** Make your packs again and upload them, deleting the old files in the app first ([A context pack](#a-context-pack-for-chatgpt-or-claude)). Claude Desktop reads your brain each time, so it needs nothing. A Notion page shows a note with a part left out by its kind and id only, but Notion's page history still has the earlier text.
6. **Know what Git keeps.** Every earlier version stays in your brain's history and in your backup. The brain never rewrites that history: leaving something out changes what the brain uses, not what it saved before.

**If someone forwards it to you again,** in a summary or a copy, your agent doesn't take back in what the summary repeats and tells you so ([Messages you forward to a Slack channel](#messages-you-forward-to-a-slack-channel)). What the sender adds is new and comes in as usual.

## Your brain on another computer

Your backup holds your notes, your settings, your rules and the times of your schedule. Some things stay on the computer that made them:

| Comes with the backup | Stays on the old computer |
|---|---|
| Notes, sources, reports, packs, `brain.json`, `AGENTS.md`, your switches, your schedule's times | The brain's run records in `_runs/`: what the last runs did, the changes to Notion it hasn't confirmed yet, the tasks it keeps until they are in Notion |
| | The schedule itself, its saved sign-in and your Notion token, in that computer's password store |
| | Your agent's connections to Notion and to your apps, `gh`'s sign-in, the drop folder and its files |

**Before you leave the old computer,** if it still works:
1. Say "catch up", and let it publish, so every change to Notion is sent and confirmed. When its report says a change or a task couldn't be confirmed in Notion, catch up again later, until it says none.
2. Run `brain schedule remove --here` in the brain folder, so only one computer runs the schedule.

**On the new computer:**
1. Install what you need and the `brain` command: steps 1 and 3 of the README's [Get started](../README.md#get-started).
2. Get your brain from the backup, in a terminal:

   ```sh
   gh repo clone <your GitHub name>/<your brain's name> ~/brain
   cd ~/brain
   brain upgrade
   ```

   `brain upgrade` installs the [check for keys](#a-save-that-was-stopped) in this copy. The commands are the same in a Mac's Terminal and in Windows PowerShell.
3. Connect your agent to Notion and to your apps again, as at setup. If you used [your Notion token](#your-notion-token-for-the-workspaces-owner), run `brain notion token set` here too. Make the drop folder your rules name, if you use one.
4. **Leave the schedule off for now.** A copy of your brain never runs the schedule until you install it on that computer, even though the times came with it.
5. **Catch up once in a session.** Before the brain makes a page in Notion, it looks for one with the note's Brain ID and links it. So a page the old computer made, even one whose answer was lost, is never made twice. Let 10 minutes pass after the old computer's last run first: Notion can take a few minutes to find a new page.
6. **Then schedule it here:** `brain schedule install` sets the same times on this computer ([the settings](#the-settings), item 12). Set the scheduled sign-in again with **Keep it signed in**.

**If the old computer is gone,** what it hadn't confirmed can't be checked from here. A task it kept for Notion and hadn't made is on that computer only: look at the tasks of your latest meetings in Notion, and ask your agent for any that is missing. "What did the last run change?" shows only the runs of this computer.

**Going back to an earlier version** on the new computer works as on the old one: [Going back to an earlier version](#going-back-to-an-earlier-version), and [Settings to remove before going back](#settings-to-remove-before-going-back) first, its token step on each computer that saved your Notion token.

## Without Notion AI

Since 0.17.0 Notion AI is optional (decision [0101](../decisions/0101-where-notion-ai-and-the-brain-each-write.md) §8). What works depends on your Notion plan:

| Your Notion | Meetings | Notion Brain Assistant and its buttons |
|---|---|---|
| Business or Enterprise, with Notion credits | Notion AI meeting notes and the minutes prompt, or any other tool | Yes |
| Business or Enterprise, without credits | Notion AI meeting notes and the minutes prompt, or any other tool | No: ask Claude Code or Codex for the same skills |
| Free or Plus | Any other tool, pasting, or transcript files: your agent writes the minutes | No: ask Claude Code or Codex for the same skills |

Checked on 2026-11-20 against Notion's pages: [AI Meeting Notes](https://www.notion.com/help/ai-meeting-notes) need the Business or Enterprise plan; Free and Plus get only a [limited number of free Notion AI responses](https://www.notion.com/help/notion-ai-faqs); [Custom Agents](https://www.notion.com/help/custom-agents) need Business or Enterprise and use [Notion credits](https://www.notion.com/help/buy-and-track-notion-credits-for-custom-agents) each time they run, which only Business and Enterprise can buy. Plans and prices: [Notion's pricing](https://www.notion.com/pricing).

**Meetings.** A Meetings row holds a transcript, minutes in the format, or both, from any tool: your notetaker's Notion integration, an automation, a transcript you paste under a **Transcript** heading, or a transcript file in your drop folder's `meetings/`. [Bringing meetings from another tool](meetings-from-other-tools.md) shows each way, and what to turn off in the other tool.

**Minutes.** For a meeting with a transcript and no minutes, your agent writes them on the page, in the format, from the same prompt: it offers in a session and writes in a scheduled catch-up, checks every quote against the transcript first, and changes nothing else on the page. You can also run the prompt in another tool and paste the result ([In another tool](../notion/pasting-the-minutes-prompt.md#in-another-tool)). Either way you read the minutes, mark **Meeting only** what stays out, and set the meeting Ready: the choice of what enters your brain works as with Notion AI. A summary that isn't in the format is taken in whole, with no choice.

**Notion Brain Assistant's skills.** Without Notion credits there is no Notion Brain Assistant, and Tidy capture, Write up and Refresh report do nothing. Ask your agent instead, by name or by what the skill does: "prep my 3pm", "what's due today", "tidy that capture", "write up this document", "refresh this report". It runs the same text, and shows a change before it writes it. ChatGPT can run them too, optionally: [ChatGPT with your brain](chatgpt.md).

**Setup** leaves out what your answers don't need: the minutes prompt (step 4a) when your transcripts don't come from Notion AI meeting notes, and Notion Brain Assistant (step 4b) without credits. Setup then has 7, 8 or 9 required items. Change an answer later by asking your agent to ask the two questions again; nothing it installed in Notion is removed.

**How-to questions** go to your agent, with or without Notion Brain Assistant.

## Factories and Domain homes

Two parts of your Notion space, from 0.18.0 (decision [0113](../decisions/0113-factories-and-domain-homes-in-0-18-0-the-fourteen-features-in-0-19-0-espanol-in-0-20-0.md)). How to use them day by day is in the guides your agent answers from: ask "how do Factories work?" or "what is on a Domain's page?".

### Factories

A **Factory** is a working folder where agents build: a repo you linked, or any other folder you connected. Each has one row in Notion.

- **Turn it on** by linking or connecting. In your brain folder, say "link the repo at ~/code/acme-api". In any other folder, say "connect this work to Notion" in a session there. The first time, the message offers Factories. Say "turn on factories" to add the repos you linked before. Nothing connects by itself.
- **What you answer.** Linking shows the file it would write, `brain-kit.json`, and one message in parts: link it, show it in Notion, connect its work. Answer "all", "1", "1, 2" or "no".
- **What is written in your folder,** after your yes: `brain-kit.json` in a linked repo; and when you connect its work, `.brain-workflow.json`, `.brain`, the brain's skills and a block in `AGENTS.md`, which tells a session there to start from your tasks. You commit them. `brain upgrade` refreshes the block and the skills, and leaves every other line of yours as it is.
- **What you want next** is a Task in Notion with that Factory. Example: a task *Speed up login* with the Factory *acme-api*. The next session in the folder lists it, agrees with you how to do it, and builds. The folder's detailed plan stays in the folder: none of its items becomes a task in Notion.
- **A new repo where agents build** can start from the Factory starter. When you ask your agent for a new repo, it offers this starter for a repo where agents will build, and shows the kit and the files first. It is `brain repo new --starter factory`; without `--starter`, a new repo gets the plain starter as before. It writes, once, the plain starter's `README.md`, `CLAUDE.md`, `decisions/`, `docs/` and `.gitignore`, the kit `brain-kit.json`, and three files of its own. It never changes an existing repo.
  - `TASKS.md`, one section per task, headed like ``### FT-1 · Deliver the first change · `todo` ``: a stable id, a title and the status. The statuses are `todo`, `in progress`, `review`, `done` and `dropped`. Each section has an `**Output:**` line (what the task produces), an `**Acceptance:**` line (how to check it) and, while the task is open, a `**Stopped:**` line (where work stopped and the next step).
  - `.github/pull_request_template.md`, whose acceptance boxes are ticked with evidence: a test name, or a command and its output.
  - `AGENTS.md`, which says how a session takes a task from the Factory's open tasks and closes it once every criterion has its evidence.

  With its work connected to Notion, your tasks in Notion say what you want, and `TASKS.md` holds the detailed plan. With its tasks kept in the repo, `TASKS.md` holds them all, and the repo's task count reads it too. Either way, the overview and an agent's recall (`brain recall --pack`, and opening recall with setting 9 on) read `TASKS.md`. The recall includes the Stopped line of each task in progress or in review, even before you commit it.
- **An existing repo** links as before. To use the same task format there, copy the sections into its `TASKS.md` and give its kit this task source:

  ```json
  "tasks": {
    "mode": "tracked-in-repo",
    "source": { "kind": "markdown", "path": "TASKS.md", "format": "pattern", "pattern": "^### (?<id>[A-Z]+-\\d+) · (?<title>.+) · `(?<status>[^`]+)`$" },
    "status_map": { "todo": "todo", "in progress": "in_progress", "review": "review", "done": "done", "dropped": "dropped" }
  }
  ```

  `brain repo kit check --path <repo>` shows any problem in the kit. Commit both files: the overview and the task count read the repo's last commit.
- **The overview** opens the Factory's page: the plan, what is being built, what is next, what was done lately. It is as fresh as the last session or catch-up, and its first line says which and when. A scheduled catch-up writes it only with Publish on `auto` (setting 7).
- **It needs** the Tasks module to connect work. It works the same on a Mac and on Windows, with Claude Code and with Codex. In Codex you may be asked to approve a save in the brain, which is outside the folder it works in.
- **Off again:** "unlink acme-api" archives its row, and "turn off factories" deletes nothing.

### Domain homes

With the **Domains** module on, each Domain's page in Notion is that Domain's home: what needs you, its areas, tasks, projects, goals, factories, meetings and documents, each part when its module is on. Say "turn on domains", or let setup decide from how you describe your work.

- **Home** then opens with one card per Domain. Today's tasks, today's meetings and the Inbox stay on Home, with every Domain together.
- **One thing by hand in a duplicate of the template:** Home has the tabs of both cases. With Domains on, delete the tabs **Areas** and **Projects**. With Domains off, ignore or delete **Domains**.
- **What is on a Domain's home** is what has an Area in that Domain. Example: a task in the Area *Clients*, in the Domain *Studio*, is on Studio's home. The brain fills an unfinished task's empty Area from its Project, or with no Project from its Factory, when it creates the task and at each catch-up that publishes. It never changes an Area you set, and it doesn't ask: the report counts them ("Areas set on tasks: 2").

### A space from before 0.18.0

`brain upgrade` names the Notion change of 0.18.0, migration 0031, and your agent applies it when you ask. Its parts for Domain homes, Home and Factories are skipped while their module is off, and "turn on factories" does the Factories part later. Some steps are done by you in Notion; your agent says which and what you should see.

## Building the Notion space yourself

The template is the quick way, and needs no Notion AI. If you prefer to build the space yourself from Notion AI prompts (which needs Notion AI), tell your agent at step 3. It gives you the text of [notion/CHECKLIST.md](../notion/CHECKLIST.md), one step at a time, adapted to the modules you chose.

## Updating later

See the README's [Update](../README.md#update). `brain upgrade` also names any Notion changes a new release adds to your space, and your agent applies them when you ask.

**Coming to 0.22.0:**
- **A scheduled catch-up in Claude Code finishes again.** In 0.21.0 it could stop before it took anything in. Now the product saves each of Notion's replies in the run's own folder as it arrives, so your agent never copies one by hand. Nothing to do: the next run has it.
- **A catch-up reads less of Notion.** It reads only the rows changed since the last read it finished, and each database whole at least once a week, so a large space syncs faster.
- **If you own your Notion workspace,** your agent offers once to give the brain [its own Notion token](#your-notion-token-for-the-workspaces-owner). Say "set up my Notion token" whenever you like, or no.
- **A scheduled run saves your changes first,** and is checked after every launch ([What a scheduled run may not change](#what-a-scheduled-run-may-not-change)). A run cut short is tried once more about an hour later (the settings, item 12).
- **If your schedule uses Codex,** it no longer starts without your Notion token. A scheduled run in Codex isn't ready yet: change it to Claude Code with "schedule my brain".

**Coming to 0.21.0:**
- **If you changed a skill that came with Ultimate Brain,** `brain upgrade` stops before it writes anything and names each one. Your agent asks you: keep it as [your own version](#your-own-version-of-a-skill), or take the product's. Then the upgrade runs again.
- **A save that changes such a skill is stopped** from now on, with the same question.
- **Claude Code stops reading the files that hold your sign-ins** in a session in your brain ([the list](#the-files-claude-code-doesnt-open-in-your-brain)).
- **Claude Desktop's extension** is a file you install yourself, and again by hand when a newer one comes out.

**Coming to 0.20.0 from an earlier version:**
- **If you have a schedule,** say "schedule my brain" once, on the computer that runs it. Until then the old entries keep running: a missed run isn't named, and the checks in [What a scheduled run may not change](#what-a-scheduled-run-may-not-change) don't cover them. On Windows, the new schedule no longer wakes your computer: a run due while it sleeps starts after it wakes.
- **If your schedule uses Codex,** nothing is turned off. A scheduled run in Codex isn't ready yet, so change it to Claude Code: say "schedule my brain" and choose Claude Code.
- **A save can now be stopped** when the check for keys can't run, not only when it finds one ([A save that was stopped](#a-save-that-was-stopped)).

## Going back to an earlier version

An upgrade refreshes the rules and skills in your brain, in one commit named `upgrade: ultimate brain <version>, …`. It doesn't change what your notes say; when a release changes how notes are stored, the same commit moves them. To go back, undo that commit and install the version you had, in either order.

**Going back to a version before 0.20.0 with a schedule on?** Remove the schedule first, before either of those steps, on the computer that runs it:

```sh
brain schedule remove --here
```

The older version can't run the entry 0.20.0 installed, and can't remove it either. This also deletes the saved sign-in, if you had one, and keeps your times in your brain. On Linux, delete the line yourself with `crontab -e`. Already went back? [Update](../README.md#update) again, `brain upgrade` included, run the command, then go back once more.

**Going back to a version before 0.24.0?** First follow [Settings to remove before going back](#settings-to-remove-before-going-back), with this version: an older version can't read your brain's settings while they hold one it doesn't know.

Then, for any version:

```sh
cd ~/brain
git log --oneline --grep "^upgrade: ultimate brain"   # the newest line is the upgrade to undo
git revert <its id>
npm install -g ultimate-brain@<the version you had>
```

`brain upgrade --json` names the version you had as `previous_cli`. **Going back to a version before 0.20.0,** also [remove the check for keys](#removing-the-check-for-keys) from your brain folder. The older version can't run it, so it would stop every save. Then, if you had a schedule, set it up again with the older version: `brain schedule install` uses the times kept in your brain. That version doesn't know about pauses, so if yours is paused, wait until you want the runs again.

Installing the older version alone isn't enough: on a brain whose skills are newer, `brain lint` reports `skills-incompatible` and `brain upgrade` refuses, and both name the version the skills need.

An upgrade also refreshes the rules and skills in each repository linked to your brain, without committing there. The revert doesn't reach them: in each linked repository, discard those changes with Git, or run `brain link` again once the older version is installed.

### Settings to remove before going back

Your brain's settings file, `brain.json`, can hold settings that an earlier version doesn't know. That version then refuses the whole file, and every command stops with `BRAIN_CONFIG_INVALID`. So remove them with the version you have now, **before** you go back. Which ones depends on the version you go back to:

| Going back to a version before | Setting | What it is |
|---|---|---|
| 0.24.0 | `settings.language` | the language your brain speaks to you |
| 0.24.0 | `notion.language` | the language your Notion space was made in |
| 0.24.0 | `notion.shared` | whether anyone else can edit your Notion space |
| 0.23.0 | `notion.tasks.properties.agent` | the Agent field of your tasks, for tasks for the brain |
| 0.23.0 | `settings.schedule.catch_up.model`, `settings.schedule.weekly_review.model` | a scheduled job's own model |
| 0.23.0 | `settings.unattended.max_usd` | the spending ceiling of the scheduled catch-up |
| 0.22.0 | `notion.token` | the name of [your Notion token](#your-notion-token-for-the-workspaces-owner), saved with `brain notion token set`. The token itself is in your computer's password store, never in the file |
| 0.22.0 | `notion.properties` | which field in your Notion space is which, saved when your agent checked your space ("check my Notion space") |

**Is your Notion space in Spanish? Then stay on 0.24.0 or later.** An older version knows only the English names. It wouldn't see a row you set to Listo, or your edits in Notion, and it might not tell you. So the command that removes `notion.language` refuses while a Spanish space is connected, and changes nothing. Don't take that setting out of the file yourself. If you must go back, ask your agent to disconnect Notion first, with the steps in [spec/skills-delivery.md](../spec/skills-delivery.md) §8.3: your notes keep working, your Notion pages stay as they are, and the space can be connected again after you upgrade. An English space with replies in Spanish goes back with the steps below.

You don't need to look up which settings you have: each command below does nothing when there is nothing to remove, so you can run them all. They are the same in a Mac's Terminal and in Windows PowerShell.

**1. Once, on one computer,** in your brain folder:

```sh
cd ~/brain
brain config unset settings.language
brain config unset notion.language
brain config unset notion.shared
brain config unset notion.tasks.properties.agent
brain config unset settings.schedule.catch_up.model
brain config unset settings.schedule.weekly_review.model
brain config unset settings.unattended.max_usd
```

**2. Only for a version before 0.22.0:**

- On each computer where you saved your Notion token, run `brain notion token remove`. With more than one brain, add `--brain` and the brain's folder. On a Mac this deletes the Keychain item `Ultimate Brain: your Notion token`; on Windows, the Credential Manager entry `eu.ultimate-brain/notion-token/…` under Windows Credentials. The token is never shown or copied. The order of the computers doesn't matter: the command deletes this computer's item even after another computer removed the setting. Your agent then reads and writes Notion for the brain, as it did before 0.22.0.
- Once, on one computer, run `brain config unset notion.properties`.

**3. Only if your brain spoke Spanish: run `brain upgrade`, still with the version you have now.** It puts the check that runs at each save back into English. Each computer has its own copy, so run it on each one, after the change has reached it. If it says that uncommitted files conflict, do step 4 first, then this one.

**4. Say "save my changes".** The changes go in one commit, and your backup gets it. Nothing earlier in your brain's history is changed.

**5. Check:** `brain config get notion` lists no `language`, no `shared` and no `agent`, and for a version before 0.22.0 neither `token` nor `properties`. Your other settings stay as they were, and so does the saved sign-in for scheduled runs. If you keep the schedule, both jobs use its one model.

Then go back as [above](#going-back-to-an-earlier-version): undo the upgrade commit and install the older version.

**Already went back, and the older version says `BRAIN_CONFIG_INVALID`?** Don't edit `brain.json` by hand: a saved token would stay in your password store, and a version before 0.22.0 can't remove it. Install the version you came from again (`npm install -g ultimate-brain@<that version>`). If you already undid the upgrade commit, run `brain upgrade` when the brain asks for it. Then do steps 1 to 5, and go back once more, undoing the newest upgrade commit.

**Went back without step 3?** The check still works, in Spanish. To get the older version's own, [remove the check for keys](#removing-the-check-for-keys), then run `brain upgrade` with the older version.

**Coming forward again later:** after `brain upgrade`, run `brain notion token set` in your own terminal on each computer that should use the token, and say "check my Notion space" so the agent records your space's fields again. For tasks for the brain, say "connect the brain to Notion" so it finds the Agent field again. To give a scheduled job its own model or the catch-up a ceiling again, say "schedule my brain". For replies in Spanish, ask your agent to speak Spanish again.

### Removing the check for keys

The check that runs at each save is a small file, `pre-commit`, in a hidden part of your brain folder. Without a version of Ultimate Brain that can run it, it stops every save. These lines delete the file only if it has the line that marks it as Ultimate Brain's, and then say "Removed". Another program's file stays.

On a Mac or Linux, in a terminal:

```sh
cd ~/brain
grep -qsx 'ultimate_brain_hook=secret-scan' .git/hooks/pre-commit && rm .git/hooks/pre-commit && echo Removed
```

On Windows, in PowerShell:

```powershell
cd ~/brain
if (Select-String -Quiet -Pattern '^ultimate_brain_hook=secret-scan$' -Path .git/hooks/pre-commit) { Remove-Item .git/hooks/pre-commit; 'Removed' }
```

If you changed that file yourself, copy it first. If you added `brain secrets scan` to a file of your own instead, delete that line there. A later `brain upgrade` to 0.20.0 or newer puts the check back.

## Uninstalling

Your notes are plain Markdown in a Git repository. Keep the brain folder and you keep everything; you need nothing else to read them.

Setup put things in these places outside your brain folder. Remove the ones you used, the schedule first, so that no run starts while you remove the rest:

| What | Where | How to remove it |
|---|---|---|
| The scheduled runs | On a Mac, `~/Library/LaunchAgents/eu.ultimate-brain.*.plist`. On Windows, Task Scheduler tasks named `eu.ultimate-brain.*`, with copies in `%LOCALAPPDATA%\ultimate-brain\tasks`. On Linux, lines you added to your crontab. | On a Mac or Windows, in your brain folder: `brain schedule remove --here` (every run of this brain on this computer). On Linux, delete the lines with `crontab -e`. |
| The sign-in for scheduled runs, if you saved one (the token that `claude setup-token` makes) | On a Mac, the Keychain: an item named `Ultimate Brain: scheduled Claude Code runs`. On Windows, the Credential Manager, under Windows Credentials: `eu.ultimate-brain/claude-token/…`. | `brain schedule remove --here`, the row above, deletes it too. If it says the token couldn't be deleted, run `brain schedule token remove` in a terminal. Do it before you remove the `brain` command, and on each computer where you saved one. |
| Your Notion token, if you saved one (0.22.0) | On a Mac, the Keychain: an item named `Ultimate Brain: your Notion token`. On Windows, the Credential Manager, under Windows Credentials: `eu.ultimate-brain/notion-token/…`. | `brain notion token remove` (with more than one brain, add `--brain` and the brain's folder), on each computer where you saved it, before you remove the `brain` command. `brain schedule remove --here` leaves it. In Notion, delete the integration you made for the brain. |
| The `brain` command | npm's global folder | `npm uninstall -g ultimate-brain` |
| The default brain setting | `~/.config/ultimate-brain/` | Delete the folder. |
| Run state and logs | `~/.ultimate-brain/`; on a Mac, `~/Library/Logs/ultimate-brain/`; on Windows, `%LOCALAPPDATA%\ultimate-brain\` | Delete the folders. |
| The drop folder | The folder you chose in setup, by default `~/brain-dropbox/` | Move out any file you still want, then delete it. |
| The backup | A private repository on GitHub | Delete it on github.com (the repository's Settings, Danger Zone), or keep it as an archive. |
| The Notion space | Your workspace | Delete the duplicated space. In Notion's Settings, under Connections, remove your agent's connection. Delete Notion Brain Assistant, or its text in your personal Instructions. |
| Linked repositories | Each repository you linked with `brain link` | Unlinking only removes the brain's record of the repository. In the repository itself, delete `.brain`, `brain-kit.json`, `.brain-workflow.json`, the Ultimate Brain block in `AGENTS.md` and `CLAUDE.md`, and the brain's skills under `.agents/skills/` and `.claude/skills/`. |

Setup may also have set your Git name and email for every repository on this computer, when they were missing. Leave them unless you want them gone: `git config --global --unset user.name` and `git config --global --unset user.email`.

Then delete the brain folder itself, or keep it. **If you keep it,** [remove the check for keys](#removing-the-check-for-keys) from it, on each computer that has a copy: with the `brain` command gone, that check stops every save in the folder.
