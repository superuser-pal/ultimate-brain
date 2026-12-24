# Ultimate Brain

An AI-assisted second brain for solo knowledge workers. Knowledge lives in Markdown + Git, is maintained by coding agents (Claude Code, Codex), and is reviewed and navigated in Notion.

This repository is the **product**: CLI, agent skills, schema, templates and the Notion space design. Each user's brain lives in its own private repository.

> **Setting up a brain? You don't need to clone this repository.** Follow [Get started](#get-started): npm installs everything, skills included.

**Status:** a beta for friends and family. Anyone can follow Get started below. Read [This is a beta](#this-is-a-beta) first.

## This is a beta

Ultimate Brain works end to end, and you are among the first people to use it outside its author's own setup.

- **What may change.** Setup steps, wording and the Notion template change between versions. An update may ask you to run one more step.
- **Your notes are safe from the product.** They are Markdown files in a Git repository on your computer, and every change the brain saves there can be undone. New notes go in as drafts. A change to something your brain already knows waits for your yes, apart from a few small things such as repairing a broken link: [PRIVACY.md](PRIVACY.md) lists them. Keep the backup on.
- **Your data.** Read [PRIVACY.md](PRIVACY.md) before you add client material.
- **Expect issues and bugs** during the beta, with Claude Code, with Codex and with Gemini, which has only been tried in passing. When you find one, tell us.
- **Updating, going back and uninstalling:** [Update](#update), below.
- **Telling us what happened.** When Ultimate Brain itself goes wrong, say "report this problem" to your agent. It shows you a short report of versions, settings, counts and error codes, with nothing from your notes, and sends it only if you say yes. For anything else, open an issue on this repository with the **Beta feedback** template. Both are public and appear under your GitHub name, so paste no notes, client names, Notion links or tokens. At the end of setup your agent offers to send a short report of counts and codes the same way, only if you say yes.

## Get started

Six steps take you from nothing to a working brain. Steps 1 to 4 take about ten minutes; step 5 takes about an hour, and you can stop and pick it up later.

Ultimate Brain uses two templates, and you meet both here: the **Notion template**, which you duplicate in step 2, and the **brain folder**, which `brain init` creates in step 4.

### 1. Install what you need

Every grey box on this page is a line to paste into a terminal, then press Return (on Windows: Enter). You also need a Notion account and a free GitHub account. Ultimate Brain itself is free: you pay for your agent's plan, and any Notion plan works, Free included.

You need: **Node 22.6 or later**, **Git**, **the GitHub CLI (`gh`)**, **Python with MarkItDown** (it turns PDFs, Word files and slides into exact text), **Claude Code or Codex**, and **Notion**, on any plan.

**What works on your Notion plan** (checked 2026-11-20 against Notion's [AI Meeting Notes](https://www.notion.com/help/ai-meeting-notes), [Notion AI](https://www.notion.com/help/notion-ai-faqs), [Custom Agents](https://www.notion.com/help/custom-agents) and [Notion credits](https://www.notion.com/help/buy-and-track-notion-credits-for-custom-agents) pages):

| Your Notion | Meetings | Notion Brain Assistant and its buttons |
|---|---|---|
| Business or Enterprise, with Notion credits | Notion AI meeting notes and the minutes prompt, or any other tool | Yes |
| Business or Enterprise, without credits | Notion AI meeting notes and the minutes prompt, or any other tool | No: ask Claude Code or Codex for the same skills |
| Free or Plus | Any other tool, pasting, or transcript files: your agent writes the minutes | No: ask Claude Code or Codex for the same skills |

Notion Brain Assistant is a Custom Agent, and Custom Agents run on Notion credits, which only Business and Enterprise can buy. Meetings from another notetaker or pasted: [docs/meetings-from-other-tools.md](docs/meetings-from-other-tools.md).

#### On a Mac

Open the Terminal app (press ⌘ Space and type "Terminal").

1. Install Apple's developer tools, which include Git. A window opens; the download takes several minutes:

   ```sh
   xcode-select --install
   ```

2. Install Homebrew, the Mac's installer for these tools, then run the lines it prints under "Next steps":

   ```sh
   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
   ```

3. Install Node, the GitHub CLI, Python and MarkItDown, one line at a time:

   ```sh
   brew install node
   ```

   ```sh
   brew install gh
   ```

   ```sh
   brew install python
   ```

   ```sh
   brew install pipx
   ```

   ```sh
   pipx install 'markitdown[all]'
   ```

   ```sh
   pipx ensurepath
   ```

4. Open a new Terminal window, so it finds what you installed.

Node from Homebrew lets step 3 below install the CLI without an administrator password.

#### On Windows

Open PowerShell (press the Windows key and type "PowerShell").

1. Install Node, Git, the GitHub CLI and Python, one line at a time:

   ```powershell
   winget install --id OpenJS.NodeJS.LTS -e
   ```

   ```powershell
   winget install --id Git.Git -e
   ```

   ```powershell
   winget install --id GitHub.cli -e
   ```

   ```powershell
   winget install --id Python.Python.3.12 -e
   ```

   No `winget`? Update "App Installer" from the Microsoft Store.
2. **Close every terminal, and quit Claude Code or Codex if it's open** (closing its terminal panel is not enough). A program keeps the list of tools it had when it started, so it can't find tools installed after that. Then open PowerShell again.
3. Install MarkItDown:

   ```powershell
   py -m pip install --user pipx
   ```

   ```powershell
   py -m pipx install "markitdown[all]"
   ```

   ```powershell
   py -m pipx ensurepath
   ```

4. Close PowerShell and open it again.

#### Then, on either

Tell Git your name and email, which the brain saves every change with (use your own):

```sh
git config --global user.name "Your Name"
```

```sh
git config --global user.email "you@example.com"
```

Sign in to GitHub. Setup uses `gh` to create your backup: a private copy of your brain on GitHub.

```sh
gh auth login
```

When it asks, choose to let it set up Git's credentials. Check with `gh auth status`.

**Or let your agent do it.** Open Claude Code or Codex in any folder and paste:

```text
Help me set up Ultimate Brain by following https://github.com/superuser-pal/ultimate-brain#get-started. Install the published package with npm install -g ultimate-brain. Don't clone the ultimate-brain or ultimate-brain-skills repositories, don't build anything from source, and don't run their tests. Run the install steps for my computer one at a time and tell me before each one. Stop and tell me when a step needs me, like gh auth login or duplicating the Notion template.
```

### 2. Duplicate the Notion template

Open the Notion template and choose **Duplicate**, into the workspace you'll use for your brain:

**[The Ultimate Brain Notion template](https://sentina.notion.site/Ultimate-Brain-42f495661e9980bba571d9ca49f44594)**

Leave the copy as it is. It starts empty, and setup connects it.

### 3. Install the CLI

```sh
npm install -g ultimate-brain
```

```sh
brain --version
```

### 4. Create your brain folder

```sh
brain init ~/brain --set-default
```

This makes `~/brain`: a Git repository of Markdown notes, where everything your brain knows lives. Choose another folder if you like, but an ordinary one, never a temporary folder: there, Claude Code may not load your brain's rules. `--set-default` lets `brain` find it from anywhere.

### 5. Say "set up my brain"

Open your agent in the brain folder:

```sh
cd ~/brain
```

```sh
claude
```

(or `codex`). Then type:

```text
set up my brain
```

Your agent walks you through the rest, one step at a time: your settings, connecting Notion, the brain's own Notion token if you own the Notion workspace (about five minutes, once, and you can say no: [why](docs/setup.md#your-notion-token-for-the-workspaces-owner)), the meeting minutes prompt and Notion Brain Assistant when your plan has them, the names you appear under, a short description of your work, a first check, and then when the weekly review and a daily catch-up run on their own. Stop whenever you like. Say "set up my brain" again to pick up where you left off.

### 6. What you'll have at the end

- **Your brain:** Markdown notes in a private Git repository, backed up to a private remote.
- **Your Notion space,** connected: your Areas, Projects, the people you work with and a few key documents are already in it.
- **Meetings that feed your brain:** Notion AI, another tool or your agent writes the minutes, you set the meeting Ready, and the next catch-up turns it into your tasks and notes.
- **Notion Brain Assistant's skills:** in Notion, with its buttons, when you have Notion credits (ask it "Run Today"); otherwise ask your agent for the same skills ("what's due today").
- **A first check that passed:** tasks that are really yours, a report on your main project, notes in the right place, and an answer that cites its source.
- **A schedule, if you keep it:** on a Mac or on Windows, your computer starts Claude Code for the weekly review every Monday at 08:00 and a catch-up every day at 07:30, or at the times you choose. A scheduled run in Codex isn't ready yet: use Claude Code for the schedule, even if you work in Codex. From 0.22.0 a scheduled run in Codex reads Notion with your saved Notion token, and without one it doesn't run and says why. The weekly review is a row in your Notion Inbox: tick what you agree with, set it Ready, and the next catch-up does it, asking you first about a changed fact if others can edit your space or you haven't said.

### Later: your folders and your Domains

Two parts you turn on when you need them, by saying so in your agent. Each with an example, and what it doesn't do: [docs/setup.md](docs/setup.md#factories-and-domain-homes).

- **Factories.** A Factory is a working folder where agents build. Say "link the repo at ~/code/acme-api" in your brain folder, or "connect this work to Notion" in any other folder, and answer one message part by part. In Notion it has your tasks for it and an overview of what is being built, as fresh as the last session or catch-up. Write a task *Speed up login* with that Factory: the next session in the folder lists it, agrees with you how, and builds. The folder's detailed plan stays in the folder.
- **Domain homes.** Say "turn on domains" to group your areas by part of your life or work. Home then opens with one card per Domain, and a card opens that Domain's page: what needs you there, its tasks, projects, meetings and documents.

### What to say, day to day

Say these to your agent in your brain folder. Each one is explained in [docs/setup.md](docs/setup.md#day-to-day), and your agent answers "how do I…?" from its own guide.

| You want to | Say |
|---|---|
| Set a rule for how your brain works | "from now on, keep minutes under one page" |
| See what it uses about you | "what do you use about me here?" |
| See what runs by itself | "what runs on its own?" |
| Pause the schedule while you're away | "pause my schedule until 5 January", "resume my schedule" |
| Deal with a scheduled run that was missed | "catch up", "weekly review" or "skip it" |
| See what waits for you under the prompt | "show my brain in the status line" |
| Bring in mail you labelled in Gmail | "bring in my emails labelled For the brain" once, then "pull my tagged mail" |
| Bring in the files of a Google Drive folder (from 0.21.0) | "bring in my Drive folder For the brain" once, then "pull my Drive folder" |
| Bring in messages you forward to a Slack channel (from 0.21.0) | "bring in my Slack channel for-the-brain" once, then "pull my Slack channel" |
| Bring in a Teams channel or chat (from 0.21.0) | "bring in my Teams channel Acme / Delivery" once, then "pull my Teams channel" |
| Bring in the events of a Google Calendar (from 0.21.0) | "bring in my Google Calendar For the brain" once, then "pull my calendar" |
| Use your brain from Claude Desktop (from 0.21.0) | "switch on Claude Desktop", once [the extension](docs/setup.md#your-brain-in-claude-desktop) is in; then "show my captures" |
| Keep a note off Notion and Claude Desktop (from 0.21.0) | "keep this one on my computer" |
| Change how a skill works, for your brain only (from 0.21.0) | "change how catch-up works"; after an upgrade, "show what changed in brain-catch-up" |
| Let it read a Notion database of yours | "connect my Reading list database" |
| Correct a database you keep, or take it off the list (from 0.22.0) | "move my Reading list database to the Learning area", "remove my Reading list database from the brain" |
| See what the last scheduled run changed, and how to undo it (from 0.22.0) | "what did the last run change?" |
| Have a project's brief written again in Notion (from 0.22.0) | "write the brief again" |
| Let the brain read and update Notion itself, if you own the workspace (from 0.22.0) | "set up my Notion token" |
| Take your context to another app | "make my context pack for ChatGPT", or "for Claude" |
| Fix or finish the backup | "fix my backup", "save my changes" |
| Answer for a change it didn't see you agree to | "that change is mine" |
| Report a fault in Ultimate Brain | "report this problem" |

Why each step is there, every setting, and what to do when something fails: [docs/setup.md](docs/setup.md).

Where your data goes, and what the review rules do and don't protect: [PRIVACY.md](PRIVACY.md). To report a security problem: [SECURITY.md](SECURITY.md).

**Something went wrong, or felt hard?** During setup, tell your agent "show my setup report"; later, "report this problem". Each shows a short report with no names or content, and sends it to us only if you say yes.

## Update

```sh
npm install -g ultimate-brain@latest
brain --version   # check it's the version you expect before upgrading
cd ~/brain
brain upgrade
```

`brain upgrade` refreshes the brain's product-owned rules and skills, then commits and pushes. It never touches your notes. Your uncommitted work stays as it is and out of its commit; when a change of yours is in a file it must write, it stops before writing and lists each such file with what to do.

**What changes in 0.22.0,** such as a scheduled catch-up in Claude Code that finishes again: [Coming to 0.22.0](docs/setup.md#updating-later).

**Coming from a version before 0.20.0 with a schedule on?** Say "schedule my brain" to your agent once, after the upgrade, on the computer that runs it. What else changes: [Coming to 0.20.0](docs/setup.md#updating-later).

To undo an upgrade, or to remove Ultimate Brain from your computer: [Going back to an earlier version](docs/setup.md#going-back-to-an-earlier-version) and [Uninstalling](docs/setup.md#uninstalling).

## How it's built

| Document | What it is |
|---|---|
| [docs/vision.md](docs/vision.md) | Product intent, v1 scope and success criterion |
| [docs/roadmap.md](docs/roadmap.md) | Pillars, what the product does today, and the roadmap |
| [synthesis/synthesis.md](synthesis/synthesis.md) | The v1 design: schema, meeting-ingest workflow, Notion bridge |
| [docs/notion-space-design.md](docs/notion-space-design.md) | Notion databases, views, and the Notion AI prompts to build them |
| [decisions/](decisions/) | Every accepted architecture decision |
| [build/TASKS.md](build/TASKS.md) | Build plan: Claude Code builds, a reviewer sub-agent reviews (decisions 0044, 0063) |
| [reviews/](reviews/) | Research: reviews of five open-source second-brain repos |

Agent rules live in [AGENTS.md](AGENTS.md); `CLAUDE.md` imports it.
