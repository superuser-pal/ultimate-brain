# Setting up Sentina PCS

Sentina PCS is your personal context system. It keeps what you know in your brain.

This page takes you from nothing to a brain you use. You don't need to have used a terminal before. Do the four things under [Start here](#start-here), and your agent guides you through the rest in the chat.

Everything after that is for looking things up: [what the install did](#what-the-install-does), [what to do when it stops](#if-the-install-stops), [the six steps](#the-six-steps), [your settings](#the-settings), [when something goes wrong](#when-something-goes-wrong), [day to day](#day-to-day), [another computer](#your-brain-on-another-computer), [updating](#updating-later) and [uninstalling](#uninstalling).

Your agent asks you once about [your Notion token](#your-notion-token). On Notion's hosted connection (the one you sign in to with your Notion account), your brain needs your Notion token wherever this page says that a catch-up or a sync reads Notion, or that the brain publishes something there.

## Start here

**You need:**

- a Mac with macOS 13.5 or later, or a PC with Windows 10 or later, with 1.2 GB free and an internet connection;
- the Claude app or the ChatGPT app on that computer, signed in. With Claude you need a paid plan: [its free one doesn't include Code](https://code.claude.com/docs/en/desktop-quickstart). ChatGPT's free and Go plans have Codex, [with limits](https://learn.chatgpt.com/docs/pricing) (read on 2026-12-31). Sentina PCS is open source;
- a Notion account, and a GitHub account if you want a private copy of your brain, its only backup. Both have a free plan. If you don't have them yet, make them when your agent asks for them. [What Notion's Free plan holds](#the-free-plans-limit).

**Do these four things:**

1. **Make an empty folder named `Brain`** in your home folder, the one with your name.
   - On a Mac: open the Finder, choose **Go** in the menu at the top, then **Home**, and make the new folder there.
   - On Windows: open File Explorer, write `%USERPROFILE%` in the bar at the top, press Enter, and make the new folder there.

   Don't put it in Documents, the Desktop, Downloads or iCloud Drive ([why](#why-not-in-documents-or-on-the-desktop)).
2. **Open that folder in your app:** in Claude, in **Code**; in ChatGPT, in **Codex**.
3. **Copy the text below, all of it, paste it in the chat and send it.** It is the same for a Mac and for Windows. Everything in it is for your agent.
4. **Say yes if the app asks you.** Your agent saves the install and runs it. It downloads about 250 MB and takes a few minutes. Your agent tells you how far it is.

```text
Set up my brain in the folder I have open. Do only what this message says, and change nothing else.

First tell me: "Your app may ask you to allow this. Say yes, so that I can download the install and run it."

Then do these two steps yourself. I allow both:

1. Download the install script for this computer, with curl (curl.exe on Windows), with --fail and --location, so that a missing file is an error and is never saved. Save it as it is, under its own name, in the computer's temporary folder and not in the folder I have open.
   For a Mac: https://github.com/superuser-pal/sentina-pcs/releases/latest/download/install-macos.sh
   For Windows: https://github.com/superuser-pal/sentina-pcs/releases/latest/download/install-windows.ps1
2. Run the file you saved, to the end, only if the download ended with no error and the file's first line holds #!/bin/bash (Mac) or param( (Windows). Marks you can't read before or after it are normal.
   On a Mac: run it with /bin/bash and give it --brain followed by this folder's full path.
   On Windows: run it with Windows PowerShell (powershell, not pwsh), with -NoProfile and with -ExecutionPolicy Bypass for this run only, and give it -Brain followed by this folder's full path.

If the download ended with an error, or the first line doesn't hold that, as in a web page, tell me that the download failed, and run nothing.

The script needs the internet and writes outside this folder, so if you work in a sandbox, ask at once to run both steps outside it, for this time only. It puts its tools in one folder of their own, adds one line so that my next chats find them, and makes my brain in this folder.

It downloads about 250 MB and takes a few minutes. Run it in the background, or give it ten minutes, and tell me how far it is. When it ends, show me its message exactly as it is, and follow its lines that start with "For the agent".

If something stops it, don't look for another way and don't ask for a permanent permission. Tell me the line that fits:
- It was cut halfway: "The install stopped halfway. Nothing is lost: I'm going on from there." Then do step 2 again.
- I said no: "Nothing was installed, and you can go on using everything you already have. When you want it, say 'install it' in this chat, or paste the text again in a new one, and choose to allow it." Then wait for me.
- The app refused it by itself: "Your app stopped the install by itself. Nothing was installed, and you can go on using everything you already have. To try again, change the mode under the message box: in Claude, from Auto to Manual; in ChatGPT, from Approve for me to Ask for approval. Then say 'try again'."
- This app can't run it at all: "I couldn't install it from here." Then write the two steps for me as two lines for a terminal, with the full paths filled in.
- A window offers to install developer tools: "Close it: you don't need them."
```

**At the end you see this:**

> Your brain is ready on this computer.
>
> Open a new chat in this same folder and say hello.

A third line, "Close the app and open it again first.", appears only when your app needs it. Do that before you open the new chat.

**Then say hello,** in English or in Spanish: your agent goes on in that language, with [the six steps](#the-six-steps). There is no phrase to remember.

### What the install does

It puts the tools your brain needs in one folder of its own, and it makes your brain in the folder you opened.

| Tool | What your brain uses it for |
|---|---|
| Node | To run the `brain` program |
| Git | To keep a history of every change, so each one can be undone |
| `gh`, GitHub's own tool | To make your private copy, and to check that it stays private |
| Python and MarkItDown | To turn PDFs, Word files, slides and spreadsheets into exact text, so that what your brain quotes is exact |
| `brain` | Your brain's own program |

- **Where they are:** on a Mac, in `~/Library/Application Support/sentina-pcs` (`~` is your home folder). On Windows, in `%LOCALAPPDATA%\sentina-pcs`.
- **It replaces nothing you have.** If you already had one of these tools, yours stays, and it is still the one your computer uses.
- **It adds one line outside its folder,** so that your next chats find the tools: in `.zprofile` and `.zshrc` on a Mac, and in your account's PATH on Windows. [Uninstalling](#uninstalling) takes it out.
- **It checks what it installed** before it says that your brain is ready: each tool starts, a small PDF is read, and the check that keeps secret keys out of your brain works.
- **What your brain saves carries a name.** If Git has your name and email on this computer, it uses those. Otherwise it uses the name of your computer's account and a made-up address that gets no mail, for this brain only. To change them, say "show my settings".

### Why not in Documents or on the Desktop

On a Mac, those places are protected, and so are Downloads, iCloud Drive, a cloud app's folder and other disks. macOS asks for a permission there. When your brain works on its own, on its [schedule](#after-the-six-steps), nobody is there to answer, and it may never start. If you open one of those folders, the install changes nothing and asks to make your brain in `Brain`, in your home folder, instead.

### If the install stops

Nothing is lost: when you try again, it goes on from where it was. Your agent shows you one of these:

| You see | What to do |
|---|---|
| "Your app may ask you to allow this." | Say yes if it asks |
| "Nothing was installed, and you can go on using everything you already have." | The permission was refused. When you want to go on, say "install it" in that chat, or paste the text again in a new one, and allow it |
| "Your app stopped the install by itself." | Change the mode, under the message box: in Claude, from **Auto** to **Manual**; in ChatGPT, from **Approve for me** to **Ask for approval**. Then say "try again" |
| "The install stopped halfway. Nothing is lost: I'm going on from there." | Wait. Your agent runs it again |
| "This folder isn't empty, so I didn't put anything in it." | Make a new, empty folder, open it in the app and paste the text again |
| "This folder is in Documents, a place macOS protects." | Say yes. It makes your brain in your home folder and tells you which folder to open. The one you had opened stays as it is |
| "This needs 1.2 GB free" | Make some room, then say "try again" |
| "This needs macOS 13.5 or later" (or Windows 10) | Update your computer first. Nothing was installed |
| "This computer's administrator doesn't allow this install." | Your computer is managed by a company. Ask its administrator to allow PowerShell scripts for your account |
| A tool "couldn't be installed" | Read the line after it. Your agent may offer another way to get that tool, and does nothing before your yes. Or say "try again" |
| "The tools are installed, but the last check failed" | Say "try again" |
| "I couldn't install it from here." | Your agent gives you two lines with your folder's name in them. On a Mac, open the Terminal app; on Windows, open PowerShell. Paste them there, one after the other |
| A window that offers to install developer tools | Close it: you don't need them |

## The six steps

In the new chat your agent takes you from your work to an answer you use. The install was the first step. The second, your map, starts with your first message. Before each of the other four, your agent says about how long it takes and asks whether to go on.

| Step | What you do | What you get, and why it comes here |
|---|---|---|
| 1. Ready | [Start here](#start-here), above | What your brain needs, on your computer |
| 2. Your map | Say what you do, paste what another AI knows about your work, or bring a document. You see one numbered list. Correct it by its numbers ("5 is called Portfolio", "take out 3") and say yes, once | Your Areas (what you look after all the time), your Projects (what has an end) and the people in them. What you bring later has its place from the start |
| 3. Your map in Notion | Duplicate the template with the link your agent gives you, and let your agent into your Notion. Say whether anyone else can edit it. Then your agent asks about [your Notion token](#your-notion-token): now, later or no | You see your map in Notion, on a page called **What your brain knows** ([more](#what-your-brain-knows)) |
| 4. Your private copy | Sign in to GitHub with the code your agent gives you, or say "go on without it" | A private copy, which is your backup and brings your brain to another computer. Or your brain on this computer only |
| 5. One project | Choose the project that matters this week and say where its material is: a folder, a file, a pasted text, or in your head. From a folder, [you choose what goes in](#choosing-what-to-bring-from-a-folder) | What you said yes to, in your brain and in Notion. Your files stay where they are |
| 6. An answer you use | Ask something you really need to know about it | An answer that says where it comes from. Then use it: your agent writes the message or the email with you in the chat and never sends it, or you tell it that you used it yourself |

- **Stop whenever you like.** What you agreed is saved. Come back any day, open a chat in the same folder and write anything: your agent says what it has just checked, and offers one next step.
- **If you came for something else, that goes first.** Setup goes on after it. "Set up my brain" and "where am I in setup?" work too.
- **The private copy is your choice.** Until it works, or until you say "go on without it", nothing new goes into your brain. Your agent asks once. Without one, your brain is only on this computer: if you lose the computer, you lose it. For one later, say "make my private copy".
- **"I couldn't check Notion"** means only that. It doesn't mean that something failed.
- **Your agent uses the usual settings** and doesn't stop to ask. "Show my settings" shows them ([The settings](#the-settings)).
- **The rest of your Areas and Projects wait** as "not started". Nothing is missing.
- **Setup asks nothing about your Notion plan.** Any plan works, the free one too ([Your Notion plan](#your-notion-plan)).
- **Did you begin on an earlier version?** What you finished stays finished, and your agent goes on with what is left.

While setup lasts, your agent says where each thing is, always with the same words:

| It says | It means |
|---|---|
| "saved in your brain" | It is written and kept |
| "not in Notion yet" | It is in your brain, and Notion doesn't show it yet |
| "in Notion" | Your agent looked, and it is there |
| "on this computer only" | Your private copy doesn't have it yet |
| "waiting for your yes" | It was read or proposed. Nothing is saved |
| "left out" | You left it out. The file is where it was |

### After the six steps

Setup is finished. Your agent then offers three things, one at a time and each once. You can say no to any of them:

1. **A short report on how setup went,** which helps make it better for the next person. You read all of it first. It holds counts and codes, no names and nothing you wrote, and it is sent only after your yes. It becomes a public page on GitHub, under your GitHub name.
2. **The schedule:** a catch-up every day and the weekly review every Monday, on their own ([the settings](#the-settings), item 12). It needs Claude Code. A scheduled run in Codex isn't ready yet: from 0.22.0 it reads Notion with your saved [Notion token](#your-notion-token), and without one it doesn't run and says why.
3. **[The text for Claude or ChatGPT](#the-text-for-claude-or-chatgpt),** to use your brain from your phone or in an ordinary chat.

**Your first weekly review** comes with something in it even after a quiet week: where your work stands and what is still open. After that, a week with nothing new writes nothing.

### What you have at the end

- **Your brain folder,** where your knowledge is kept. Your notes are Markdown files, plain text that any program can open.
- **Your Notion space,** a copy of the template: every database, view and page. It is where you read your brain, review what it proposes and bring in new things. The brain publishes its notes there and reads back what you capture and review. The template's link and version are in [notion/TEMPLATE.md](../notion/TEMPLATE.md).
- **Your private copy** on GitHub, if you made one, which your brain keeps up to date by itself.

### If you installed it with npm

Before 0.25.0 the way was npm, with Node, Git, `gh` and MarkItDown installed one by one, and then `brain init`. If you did it that way, everything goes on working: you don't need the install above. On Linux it is still the way, with `npm install -g sentina-pcs`: the install above is only for a Mac and for Windows. To come to 0.25.0 from an earlier version, run [three lines](#the-new-name) once. After that, updating is the same for you: say "upgrade my brain". The parts of this page that differ say "installed with npm". Your brain's folder is then the one you chose, usually `~/brain`. Write your own folder where this page says `~/Brain`.

## The settings

Setup uses the usual settings and doesn't stop to ask about them. Say "show my settings" to see them, any time, in setup or after it. To change one, say it: "keep files in ~/Inbox/brain", "change my drop folder", "copy: remind me". Your agent shows you the change and makes it after your yes.

1. **Your brain.** The folder on this computer where everything it knows is kept. Keep it in an ordinary folder such as `~/Brain`, never a temporary one: there, Claude Code may not load your brain's rules, yours included.
2. **Name on what it saves.** Each thing your brain saves carries this name and an address, so you can see and undo it. The address is yours, or a made-up one that gets no mail. A change counts from the next save on. What is already saved keeps the name it has.
3. **Private copy.** A copy in your GitHub account, so nothing is lost with the computer and another one can use it. It is the only copy that counts as a backup: a folder in iCloud, OneDrive or Dropbox, or a disk, doesn't. Your agent makes it in step 4 unless you go on without it, named after your brain's folder, unless your brain already has one, which it keeps. It must be private, since your notes are about real people and real work: your agent checks that it is, and stops if it isn't (see [Anyone can open your copy on GitHub](#anyone-can-open-your-copy-on-github-remote-public)).
4. **Folder for your files.** By default `~/brain-dropbox/`, made with your first project. Put files here, and your brain reads them the next time it catches up: documents, exports, notes. Each brain has its own: when another brain on this computer already reads `~/brain-dropbox/`, the new one gets a folder with its own name, such as `~/client-brain-dropbox/`, and your agent says why. On a Mac, keep it out of [the places macOS protects](#why-not-in-documents-or-on-the-desktop), or a scheduled run may not read it. If yours is in one of them, say "move my drop folder".
5. **Language.** Your agent speaks to you in English or in Spanish, the one you wrote to it in, and writes your notes in it too. You see it in your map, in step 2, and can change it there: "speak to me in Spanish and write in English". Your notes keep one language, whatever language a document is in, so search and answers stay consistent.
6. **Parts of your Notion in use.** Orgs, Documents, Reports and Tasks are on. Planning is off. Domains is on when your map has two or more separate parts of your life, such as work and family. This page calls them **modules**. Say "turn on planning" to use one, or "turn off reports" to stop. The template holds every part, so turning one on later needs no work in Notion, except on Home with Domains. Factories is off, and your agent offers it when you link your first repo or connect your first folder ([Factories and Domain homes](#factories-and-domain-homes)).
7. **Writing in your Notion.** Your agent asks first. Or it writes after each time it takes something in, without asking: say "publish automatically".
8. **Keeping the private copy up to date.** On: your brain does it after each run. Or your agent only reminds you, and the last line of each report says how many changes aren't in the copy yet: say "copy: remind me".
9. **What it remembers, in your other projects.** Off. When it is on and you link a project's folder to your brain, the agents that work there start with what your brain remembers about that project.
10. **Reading PDF, Word and slides.** On. They become exact text, so your brain quotes them exactly. It can't be turned off.
11. **Your private copy's connection to GitHub.** It makes the private copy and checks that it stays private, and it sends your setup report if you say yes. If you go on without a private copy, it is used only for what you ask, such as that report.
12. **The schedule.** Offered after setup, on a Mac and on Windows alike, as one question: every day at 07:30 a catch-up takes in what you've marked ready, and every Monday at 08:00 the weekly review is written, on this computer while it's on and you're logged in. Keep it, or say a change as you would to a person ("the weekly review on Fridays at 17:00"). "Show me the details" shows exactly what each run reads and writes. Reading what you marked and putting the review's row in Notion needs [your Notion token](#your-notion-token) on Notion's hosted connection: without it, each run works only with what is on this computer. It is offered only once setup is finished, so nothing runs on its own in a brain you haven't used yet.
    - **Use Claude Code for the schedule.** A scheduled run in Codex isn't ready yet. If you work in Codex, Claude Code can still run the schedule, when it is installed and signed in. A schedule you already set up with Codex is left as it is. From 0.22.0, a scheduled run in Codex doesn't start unless the brain has [your Notion token](#your-notion-token) on that computer: without it, it says "didn't start: a scheduled run in Codex reads Notion with your token", and nothing is left half done. Codex sessions you start yourself don't need it.
    - **What runs.** Your computer's own scheduler (launchd on a Mac, Task Scheduler on Windows) starts `brain run-due` every 15 minutes. When a job is due, that starts Claude Code in your brain folder (`claude -p`) with the model setup pins: a Sonnet model, or another you name. The catch-up only takes in what you've marked ready. The weekly review writes the week's Inbox row and does only the mechanical clean-up on its own, each with an undo; you tick the rest in that row and set it Ready, and the next catch-up applies your ticks ([the weekly row](../notion/views-guide.md#the-weekly-row)), except a changed fact [when someone else can edit your space](#when-someone-else-can-edit-your-notion-space). On Notion's hosted connection, all this in Notion needs [your Notion token](#your-notion-token). Without it, the catch-up takes in only files from your computer, and the review stays in your brain.
    - **Before your yes,** your agent shows what each job reads, what it may write, what it never does, what it can cost and how to turn it off, with the lines of **My rules** it will follow. Say "what runs on its own?" to see it again.
    - **What your computer needs.** The same on a Mac and on Windows: your computer runs these while you're logged in; a run missed while it was asleep or off runs within about 15 minutes of when you're back.

      | At the time it's due | What happens |
      |---|---|
      | Asleep | Nothing wakes your computer. It runs at most about 15 minutes after it wakes. |
      | Off | It runs at most about 15 minutes after the computer is on and you're logged in. |
      | You're logged out | It runs at most about 15 minutes after you log in. |

      After several missed times, a job runs once, not once for each. More: [A missed run](#a-missed-run).
    - **If you only have the Claude app** (from 0.25.0), the schedule needs one more piece: Claude's own command, which works when the app is closed. Your agent tells you before you say yes, installs it from Anthropic, and gives you one line to paste in a terminal so that you sign in to Claude there too. It is the same account.
    - **On a Mac, some folders get no schedule** (from 0.25.0). When your brain is in [a place macOS protects](#why-not-in-documents-or-on-the-desktop), a scheduled run may never start there. Your agent says so and schedules nothing. You can still say "catch up" yourself. A schedule you already had there stays, and you can change it.
    - **Trust the folder first.** A scheduled run never shows Claude Code's trust dialog, and without it the run can't use the tools your brain allows ([Claude Code's permissions](https://code.claude.com/docs/en/permissions)). Your agent checks whether the brain folder is trusted, and asks you to open Claude Code there once only when it isn't, or when it can't tell.
    - **Keep it signed in.** A Claude sign-in ends after a while, and a scheduled run can't renew it. It is one step: in a terminal of your own, not the chat with your agent, go to your brain's folder and run:

      ```sh
      brain schedule sign-in
      ```

      It opens your browser through `claude setup-token`: approve access there, and you're done. There is nothing to copy: the brain takes the token from what `claude setup-token` prints, hides it on the screen, checks it and keeps it in your computer's own password store, the Keychain on a Mac and the Credential Manager on Windows. If it can't read the token, it asks you to paste it in the same terminal. Never paste it in a chat. When the year is over, run it again. `brain schedule token remove` takes it away, and `brain schedule token set` still saves a token you pasted from elsewhere. If the new terminal says that it can't find `brain`, use the whole line your agent gives you.
    - **See that it works before you leave.** At the end of every install your agent runs a test (`brain schedule test`): your computer's scheduler starts the agent the way a scheduled run starts, and it checks that it is signed in, has its tools, reaches Notion, reaches your backup if you have one, and can read your drop folder. It changes nothing. Then you get a short checklist: this computer, the sign-in, Notion and the next run's day and time, each done or to do. Say "test my schedule" any time to check again.
    - **A model for each job, and what a day costs.** Your agent says what the daily run costs with the model you chose. On a Claude subscription it uses your plan's usage, not money, and Opus uses more of it than Sonnet. You can pick a model for one job only ("Opus for the weekly review"), and with Claude Code cap what each daily run may spend. The weekly review always has a limit, and you set it: the schedule's question proposes 6 USD a run on Sonnet and 16 on Opus, takes any other amount, and tells you at the end which one it kept. It aims to spend much less. A review that reaches the limit stops there, and your brain tells you what it had finished. Say "change my weekly limit to 4 dollars" any time (from 0.24.0). A schedule you set up before 0.23.0 keeps its cap, 3 on Sonnet and 8 on Opus. To set it in a terminal instead, run `brain config set settings.weekly.max_usd 6` in your brain's folder, or `brain config set settings.weekly.max_usd 16` on Opus.
    - **What your weekly reviews cost.** Ask "what did my weekly reviews cost?", or run `brain schedule show` in your brain's folder (from 0.25.0). You get what each scheduled review cost, as Claude Code reports it. It counts only the runs of this computer, and only those from 0.25.0 on. One that ended without saying its cost shows as "not known". On a Claude or ChatGPT subscription it counts against your plan and isn't a charge. With Codex it is an estimate, and there is no limit to set.
    - **If a run is cut short** (from 0.22.0): a run that ran out of time, stopped with an error or was stopped, a catch-up that couldn't reach Notion, or a run that left a change to Notion unconfirmed is tried once more about an hour later, when no other time of that job is due before then. A run that needs you, such as one that couldn't sign in, isn't tried again on its own. A retry that fails too waits for the job's next time.
    - **Pause it when you're away.** Say "pause my schedule until 5 January", and "resume my schedule" if you're back earlier. The runs that fall inside a pause are not caught up later.
    - **One computer at a time.** The schedule is kept in your brain (`brain.json`), so on another computer `brain schedule install`, in the brain folder, sets the same times there. Then, on the old computer, run `brain schedule remove --here` so it doesn't run there too. On Linux, setup gives you the cron lines to add with `crontab -e`.
    - **Not set up yet?** After a few catch-ups by hand, or after an upgrade, your brain offers the schedule once, if setup is finished. Say no and it isn't offered again.
    - **Change it later** by saying "schedule my brain", or say what you want ("the weekly review on Fridays at 17:00", "stop the daily catch-up"). `brain schedule list` shows what is set on this computer. A Windows brain set up before 0.17.0 never had the question: your agent offers it once after the upgrade.
13. **How the brain talks to you.** Standard, unless you change it. Simple uses plain words, short answers and the answer first. Custom lets you choose how much it explains, how long its answers are and what comes first. Change it any time: "talk to me more simply", "shorter answers", "go back to normal".
14. **What is waiting for you.** From 0.25.0, the first reply of a session says it in one short line ([The status line](#the-status-line)). The same line can also stay under the prompt, in Claude Code: "show my brain in the status line". "Remove it" stops both.

## Your Notion token

A Notion token is a key that lets your brain's own program read and update your Notion. Your agent asks about it once in setup, right after you have seen your map in Notion. You can finish setup without it: say "later", or "no", and a no is never asked again. On any day, say "set up my Notion token". It takes about five minutes, once on each computer.

**With it,** what you add or change in Notion comes into your brain when you catch up, and your new notes, briefs, reports and weekly review go to Notion.

**Without it.** On Notion's hosted connection the brain can't catch up on what you write in Notion, and later notes don't go there. It still saves your notes, answers from them, shows your map in Notion during setup, and adds the tasks a catch-up makes to your Notion. A scheduled run doesn't read Notion, and one in Codex doesn't start. Your agent says what it couldn't do, and nothing on this computer is lost. If your agent already has the local Notion tools, it goes on reading and updating your Notion by hand.

**How to set it up,** when the Notion workspace is yours. Your agent gives these steps one at a time; Notion may change a name:

1. Open [Notion's connections page](https://app.notion.com/developers/connections) and choose **New connection**. Name it "My brain", choose **API token**, then **Create connection**.
2. In your Notion, open your brain's top page. Choose **•••** › **Connections**, then **Add connection**, and pick "My brain". It gets that page and everything under it, and nothing else.
3. Back in the connection, open its **Configuration** tab. Check that it has **Read content**, **Update content** and **Insert content**, and copy the API token. Don't paste it in the chat.
4. Tell your agent that you copied it. On a Mac, a password window called "Sentina PCS: your brain's Notion token" opens: paste the token there and choose **Save**. On Windows, it tries to open one: leave the name as it is, paste the token as the password and choose **OK**. If no window appears, paste the line your agent gives you in a terminal of your own, the Terminal app on a Mac or PowerShell on Windows. It looks like this one, and shows nothing while you paste:

```sh
brain notion token set --brain ~/Brain
```

The window closes by itself after a minute and a half: say that you want it again. Your brain checks the token with Notion, then saves it in the Keychain on a Mac or Credential Manager on Windows, never in your brain or in your private copy. In the ChatGPT app, your agent first asks you to allow it.

**When the workspace belongs to someone else,** only a [personal access token](https://www.notion.so/developers/tokens) can work. It reaches everything you can see in that Notion, not only your brain, and it lasts one year at most. On the Plus plan any member can make one; on Business and Enterprise an administrator decides; on Free only the owner can. A guest can't.

**If you pasted the token in a chat,** replace it: refresh it on the connection's Configuration tab, or revoke the personal one and make another. Your agent won't use the one it saw.

**If it stops.** "That token can't open your brain's top page": do step 2. "That isn't a token the brain can use": copy it again. "Notion couldn't be reached": nothing was saved, so try again in a moment. "Notion stopped accepting the brain's token" or "Your Notion token isn't saved on this computer": say "set up my Notion token" again on that computer.

**To take it away,** run `brain notion token remove` in your brain's folder, on each computer that has it. A table of yours that the brain read when you asked is turned off with it. To end the connection too, delete "My brain" in Notion.

## When something goes wrong

Your agent names what failed and how to fix it. Fix it, then write anything in a chat in your brain's folder: your agent looks again and goes on from there. The code in brackets is what your setup report shows. Did the install itself stop? See [If the install stops](#if-the-install-stops).

### `brain: command not found`

You only meet this in a terminal: in the chat, your agent finds the tools by itself.

1. **Open a new terminal.** One that was open before the install doesn't find what came after.
2. **Still not found?** Run the program by its full name. On a Mac:

   ```sh
   "$HOME/Library/Application Support/sentina-pcs/bin/brain" --version
   ```

   On Windows, in PowerShell:

   ```powershell
   & "$env:LOCALAPPDATA\sentina-pcs\bin\brain.cmd" --version
   ```

   If it answers with a version, use that name in place of `brain`. If it doesn't, the tools aren't there: say "set up my brain" to your agent, and it installs what is missing after your yes.

**Installed with npm:** run `npm install -g sentina-pcs`, then open a new terminal. Still not found? npm's global folder isn't on your PATH. `npm config get prefix` shows where npm installs; on a Mac its `bin` folder must be on your PATH. If `npm install -g` fails with a permission error (`EACCES`) on a Mac, Node came from the nodejs.org installer: install it with `brew install node` instead, then install again.

### A command isn't found on Windows (`brain`, `gh`, `node`, `markitdown`)

PowerShell says `The term 'gh' is not recognized` (or `brain`, `node`, `markitdown`):

1. **Close every terminal, and quit the Claude or ChatGPT app** (closing its window is not enough), then open them again. A program keeps the list of tools it had when it started, so it can't find tools installed after that. This is the usual cause.
2. **Still not found?** All of them are in `%LOCALAPPDATA%\sentina-pcs\bin`. Use the full name, as above.

**Installed with npm:**

- **Check that it is installed:** `winget list --id GitHub.cli` (or `OpenJS.NodeJS.LTS`, `Git.Git`, `Python.Python.3.12`). For `brain`, run `npm config get prefix`: npm puts `brain` in that folder, which must be on your PATH. For `markitdown`, run `py -m pipx ensurepath`, then reopen as in 1.
- **`brain` is found but won't run** (`running scripts is disabled on this system`): PowerShell's script policy blocks npm's launcher. Allow scripts for your account, then open a new PowerShell:

  ```powershell
  Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
  ```

### `brain init` refuses the folder

Only when you make a brain by hand, with `brain init` in a terminal:

- **The folder isn't empty** (`TARGET_NOT_EMPTY`): choose a new folder, such as `~/Brain`.
- **It is already a brain** (`ALREADY_A_BRAIN`): you made it before. Open your agent there and say hello.

### Git doesn't know your name and email (`GIT_IDENTITY_MISSING`)

`brain init` or `brain upgrade` stops before it writes anything, because every change is saved with a name. You meet it when you make a brain, or copy one to a computer, by hand. The install sets one by itself. Run these with your own name and email, then run the same command again:

```sh
git config --global user.name "Your Name"
```

```sh
git config --global user.email "you@example.com"
```

### `brain init` didn't commit (`GIT_COMMIT_SKIPPED`)

Git isn't installed, or saving failed for another reason. Nothing is lost: the files are there. Say "set up my brain": your agent installs what is missing after your yes, and saves them.

### Node or Git is missing (`missing-prerequisite`)

Your agent says which piece is missing and what it is for, and asks: "May I install it?" Say yes. It takes a few minutes and changes nothing that is already there. If your agent still can't find it, close the app, open it again, open a new chat in the same folder and say hello.

To install it yourself: on a Mac, `brew install node` and `xcode-select --install` (Git); on Windows, `winget install --id OpenJS.NodeJS.LTS -e` and `winget install --id Git.Git -e`.

### MarkItDown is missing (`markitdown-missing`)

MarkItDown turns your documents into exact text. Your map doesn't need it; your first project does. Your agent offers to install it, as above. To install it yourself:

- **Mac:** `brew install python`, `brew install pipx`, then `pipx install 'markitdown[pdf,docx,pptx,xlsx,xls,outlook]'` and `pipx ensurepath`. Open a new Terminal window.
- **Windows:** `winget install --id Python.Python.3.12 -e`, then `py -m pip install --user pipx`, `py -m pipx install "markitdown[pdf,docx,pptx,xlsx,xls,outlook]"` and `py -m pipx ensurepath`. Close every terminal, quit your app and open it again.

Check it with `markitdown --version`.

### GitHub's tool is missing or signed out (`gh-missing`, `gh-signed-out`)

`gh` makes your private copy, in step 4.

- **Missing:** your agent offers to install it, as above. To install it yourself: `brew install gh` on a Mac, `winget install --id GitHub.cli -e` on Windows, or [cli.github.com](https://cli.github.com) on another system.
- **Signed out:** your agent gives you a page to open and a code to type there. Say "done" when you have finished. A code runs out after a while; your agent gives you a new one.
- **No code comes out?** Open a terminal of your own, paste this line and follow what it says. Then go back to the chat and say "done":

  ```sh
  gh auth login --hostname github.com --git-protocol https --web
  ```

Your agent never sees your password. It looks only at your sign-in to github.com.

### An older setup report names a step that is gone (`notion-ai-missing`, `shape-wrong`, `assistant-reads-outside`, `assistant-missing`, `mentions-outside`, `button-unbound`, `samples-left`)

These belong to the minutes prompt, the Notion Brain Assistant and its buttons, which are no longer part of Sentina PCS. There is nothing to repair. Update ([Updating later](#updating-later)) and say "set up my brain" again: setup goes on with what is left. If a page titled `Setup check: … (delete me)` is still in your Notion, delete it: nothing in your brain is made from it.

### The private copy couldn't be made (`remote-failed`)

- **There is no network, or GitHub didn't answer:** say "make my private copy" again later. Your brain stays on this computer, and nothing more goes in until there is a copy or you say "go on without it".
- **The name is taken:** your agent adds a number to it (`Brain-2`) and tells you the name at the end.
- **Your brain already has a copy that `gh` can't open:** it was deleted or moved, it is on another service, or your GitHub account has no access to it. Your agent asks whether to make a new one. For now only a copy on GitHub works.

### Anyone can open your copy on GitHub (`remote-public`)

Your brain already had a copy on GitHub, and it isn't private. Your agent stops at step 4 and asks whether to make it private. Say yes, and it does, then goes on. Until then nothing more goes into your brain, unless you say "go on without it". Nothing is sent to a copy that anyone can open.

### A push failed (`push-failed`)

Sending the changes to your private copy failed. Your work is saved in your brain's folder. Say "fix my backup" (see [Your backup](#your-backup-and-fix-my-backup)).

### Your agent can't reach Notion (`notion-unreachable`)

Your agent has no Notion connection yet, or the chat was opened before you added one. Connect it the way you use your agent, then open a new chat in your brain's folder and write anything. The names of the menus can change.

- **The Claude app:**
  1. Click the **+** beside the box where you write.
  2. Choose **Add connectors**, or **Connectors** and then **Browse connectors**. If you see neither, click **Plugins** in the bar on the left.
  3. Find Notion, add it, and sign in with your Notion account.
- **The ChatGPT app:**
  1. Open **Settings**, then **MCP servers**, then **Add server**.
  2. Name it `notion`, choose `Streamable HTTP`, and paste this address: `https://mcp.notion.com/mcp`
  3. Save, choose **Restart**, then **Authenticate**, and sign in with your Notion account.
- **Claude Code in a terminal:**

  ```sh
  claude mcp add --transport http notion https://mcp.notion.com/mcp
  ```

  Then, in Claude Code, run `/mcp`, choose notion and sign in.
- **Codex in a terminal:** add these lines to `~/.codex/config.toml`:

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
- **Two Brain Data pages** (an older space next to the new one): your agent asks which one to use, and leaves the other alone. Don't duplicate the template a second time when you come back to setup: that makes a second Brain Data page.

### A database is missing (`database-missing`)

Your agent names the databases it can't find. In a duplicate of the template, either the duplicate is incomplete or the connection can't see it. Check that Brain Data holds the databases with their names unchanged. A duplicate you haven't used yet can be deleted and the template duplicated again.

### The example rows are still there (`examples-left`)

A template from before 0.20.0 has example rows, and they must go before anything reads your space. Their titles start with `Example · `. Say "set up my brain" and answer yes, or delete them in Notion yourself. A row you renamed so its title no longer starts with `Example · ` counts as yours, and is left alone.

### The minutes don't have the right shape

Say "check my minutes", with the meeting's name. Your agent says what is missing ("no `Selection:` line under subject 2") and offers to write them again from the transcript. It shows you the change first.

### The transcript is gone from the page (`transcript-missing`)

The page has minutes but no transcript. The brain needs both, because the minutes quote the transcript. Put the transcript back on the page above the minutes: restore an earlier version from Notion's version history (••• at the top right), or paste it again. Keep the minutes.

Catch-up leaves such a meeting Ready and says so under Needs you, with this fix. Once the transcript is back, run catch-up again.

### Today shows things from outside your brain

In Claude Code and Codex, Today reads only your brain's own databases. A Claude or ChatGPT app can open another space's page called Today, and that one reads that space.

Give the app your own page by its link: open Today from your space's Skills database, ••• → Copy link, and say "Today: follow this page" with the link. If it still shows something from elsewhere, say "check the mentions in my Skills pages" to your agent: it names any mention that opens a page outside your space, and the page it should open.

### The answer couldn't be given (`no-cited-answer`)

What you brought doesn't hold the answer to your question. Your agent says so and never makes one up. Bring one more file, or ask something else about that project. If you stop there, come back any day with another question: setup goes on from there.

### You haven't used the answer yet (`answer-not-used`)

You said that you would use it later. When you come back, your agent asks once: "Did you get to use the answer about Atlas?" Say yes, and setup is finished. Not yet? It offers to write the message or the email with you.

### First value is unresolved (`first-value-unresolved`)

Only in a report from before 0.25.0, whose last step was four checks. Update ([Updating later](#updating-later)) and write anything in your brain's folder: your agent goes on with an answer you use.

### Your brain is in a folder your Mac protects (`folder-protected`, `FOLDER_PROTECTED`)

No schedule was installed, because a scheduled run may never start there ([why](#why-not-in-documents-or-on-the-desktop)). Everything else works. Say "catch up" and "weekly review" yourself. For a schedule, your brain has to be in another folder, such as `Brain` in your home folder. A schedule you already had there stays.

### The schedule didn't install (`schedule-not-loaded`)

Your computer's scheduler refused the entry: launchd on a Mac, Task Scheduler on Windows. Your agent shows its message. Your times are kept in your brain all the same, and `brain status` shows the job as not installed on this computer. Fix what the message names, then say "schedule my brain", or run `brain schedule install` in your brain folder: it installs every time your brain holds.

**When it says your agent can't be found** (`AGENT_NOT_FOUND`), your new times weren't saved. Fix it as below, then say "schedule my brain" and choose them again.

- **Claude:** your brain looks for the `claude` command where your terminal finds it, and also where Anthropic's own installer puts it. So it isn't on this computer yet, or it is in another place. The Claude app alone isn't enough: say "schedule my brain", and your agent offers to install it.
- **Codex:** your brain looks for `codex` only where your terminal finds it. Open a new terminal and check that `codex --version` works there.

### Something else

Ask "where am I in setup?" or run `brain status`. Say "show my setup report" to see every step and what failed. It holds no names or content, and goes to us only if you say yes. After setup, say "report this problem" ([Report a problem](#report-a-problem)).

## Day to day

What to say to your agent in your brain folder, and what happens. Your agent has a longer guide and answers from it: ask "how do I…?".

### What your brain knows

From 0.25.0. One page in Notion shows what your brain holds about you. It is called **What your brain knows** and it is on **Home**, in the left column. It has six parts: you, your Areas, your Projects, the people, your rules, and where each thing came from.

- **"Not started"** beside an Area or a Project only means that nothing but your first map is there yet.
- **To correct it, tell your agent:** "that's wrong: Marta is the supplier, not the client". It corrects your brain, and the page follows. What you type on the page itself changes nothing: it is kept, and your agent asks you about it in your next session.
- **Your agent refreshes it in a session with you,** never in a scheduled run. A line on the page says when what it holds last changed.
- **What isn't on it:** your memories, decisions, questions and dates, and any note you keep on your computer.

### Choosing what to bring from a folder

From 0.25.0. You don't have to bring everything. Name a folder and ask "what should I bring from this folder?". Your agent shows three short lists, and you correct them before it reads any file in full:

- **Bring:** what is in force or in use, such as the current contract or the plan.
- **Leave out:** copies, earlier versions, and what is over, such as paid invoices.
- **Not sure:** whatever it would have to guess, and files it couldn't look at.

Answer with the numbers: "bring 7", "8 is the good one". Then say "yes". Your agent reads what is in the first list, one file at a time, and asks you before it writes anything from it.

- **What it looks at before your yes:** the names, the dates and the sizes. When a name doesn't say enough, also the first part of that file, at most 2,000 characters.
- **Your files stay where they are.** Nothing in that folder is moved, changed or deleted.
- **It remembers what you left out,** and doesn't bring it up again. Ask "what did I leave out?", or say "look at them again".

**What another AI knows about you.** Say "here is what ChatGPT knows about me", and your agent gives you a question to paste there. You bring back the answer and choose which Areas and Projects you want from it. The rest is dropped. Your agent asks you about each date and amount that comes from it.

### Using an answer, and saying what changed

From 0.25.0. After an answer, say "write the email with that". Your agent writes it in the chat, from what your brain holds and what you told it. It never sends anything: you copy it and send it.

When something turns out differently, say it: "the client moved it to 15 May". Your agent shows you the old date and the new one, and changes it after your yes. The old one stays in its history.

### Thinking a plan through, and looking outside

From 0.25.0, four things to say in your brain's folder. They don't work in a folder you linked.

| You want to | Say | What happens |
|---|---|---|
| Test a plan or a decision before you act on it | "grill me on the Atlas launch", or "test my plan" | Your agent says what your notes already settle, with their sources. Then it asks one question at a time, each with the answer it recommends |
| Know what to ask someone | "what do I need to ask Marta?" | It writes the questions your notes leave open for that person, as a text you can copy. You send it |
| Look something up outside your brain | "research this" | It searches the web and answers with links. What it found waits in your Inbox, and nothing enters your brain without your yes |
| Hear the last answer again, simpler | "wait, what?" | It says it again, shorter, with what was missing |

To keep a plan or a list of questions, say "save it". It becomes a Document that is yours: the brain doesn't change it, and never cites it in an answer, because a plan or a question proves no fact.

**What leaves your computer when it searches** is the words of the search. Your agent leaves out the names of clients and people, unless your question is about that name.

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

When it says "Scheduled runs can't sign in to Claude Code", do the one step of **Keep it signed in** ([the settings](#the-settings), item 12).

### The status line

A short line with what waits for you, such as `Brain: weekly missed · 3 decisions waiting`. With nothing waiting, there is no line.

- **In the first reply of a session,** from 0.25.0, in Claude Code and in Codex, in your brain folder and once setup is finished. You don't have to turn it on.
- **Under the prompt,** in Claude Code only, when you say "show my brain in the status line". It stays blank until you accept Claude Code's question about trusting the folder.
- **To stop it,** say "turn off the status line" or "remove it": both go. A brain where you had already turned it off stays quiet.

### Documents someone else wrote

When you bring in a document you didn't write, your agent shows what it takes from it in three groups before your yes: facts, the author's conclusions and the author's recommendations. A recommendation never becomes your decision. If a report says "move the launch to April", your brain keeps it as a question, and later answers say "the report recommends…".

### Reports that go out of date, and reports about a person

A report remembers what the notes it cites said when it was written. When one of them changes its facts or its timeline, or a decision it cites is replaced, the report says so at the top, in Notion and when your agent opens it: "Stale: decision dec-7k2m9q4x was superseded. Refresh this report." A typo fixed in a note doesn't count. The report is still there to read; say "refresh this report" or tick **Refresh asked** to have it rewritten. A report written before this check existed says "Can't tell; refresh to track." until its first refresh.

Ask your agent "report on Maria López" or "everything about Acme" for a report about a person or an organisation: who they are, what you agreed, what is open, what they said and when, your last contact, and what the brain doesn't know. It is made in the session, from your notes only, and goes to Documents like any report.

### When someone else can edit your Notion space

Your agent asks you once, when it connects your Notion, whether anyone besides you can make changes there. It matters for two things. Your edits to what your brain publishes come in without a question only when nobody else can edit your space ([your edits in Notion](#your-edits-in-notion)). And a tick in the weekly row doesn't prove who made it, so when others can edit your space, a ticked change to a fact waits for you.

Example: someone ticks "Set Atlas's budget to 95,000" and sets the row Ready. Monday's scheduled run leaves the fact as it is. When you next say "catch up", your agent asks: "C3 was ticked: change Atlas's budget from 80,000 to 95,000?" Say yes and it is changed; say no and it isn't asked again. Everything else you tick works the same as before.

- **Only you can edit it?** Then your ticks on facts are applied by the next run, scheduled or not.
- **You haven't answered yet?** Your brain treats the space as shared until you do. After an upgrade, your agent asks the first time a ticked fact is waiting.
- **It changed?** Tell your agent: "my assistant can edit my Notion space now", or "only I can edit it now".

### Your edits in Notion

From 0.26.0. Change a value your brain publishes, such as a project's Summary or a fact in Key Facts, and your next catch-up can take it in without asking. Your agent lists what came in, up to five values at once, and says how to put it back: "undo 3". On Notion's hosted connection, this needs [your Notion token](#your-notion-token).

- **It is on** in a new brain, once your private copy on GitHub works and you have said that only you can edit your space. In a brain from 0.25.0 your agent offers it once.
- **It still asks first** when more than five values changed, when you deleted or emptied something, when your brain changed the same value too, when you edited the text inside a brief, or when your private copy doesn't work or you have none. A scheduled run leaves your edits for your next session.
- **Change it any time:** "take in my changes without asking" or "ask me before you take in my changes".
- **An edit by another AI** you connected to Notion counts as yours: the brain can't tell them apart.

### Your weekly review

Once a week your brain writes one row in your Inbox, on your work and your notes. Say "weekly review", or have it run every Monday ([the settings](#the-settings), item 12). You tick what you agree with and set the row **Ready**. The next catch-up does what you ticked, except a changed fact [when someone else can edit your space](#when-someone-else-can-edit-your-notion-space).

- **The first one** (from 0.25.0) opens with two lines: **One change you know** and **One action for you**. You can do that action at once: say "do A1 of my weekly review". It writes its row even after a quiet week, and then it says that the week was quiet.
- **After that,** a week with nothing new writes nothing at all: no empty row.
- **When a part of Notion couldn't be read,** the row names it: "Not read: …". When Notion didn't answer at all, your agent says "Notion not read: brain only", and the row waits for a run that reaches Notion. Without [your Notion token](#your-notion-token), on Notion's hosted connection, the review covers only what is in your brain and stays there.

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
- **"Take the Acme quote email out of my brain"**, or "take everything from Slack out of my brain", leaves what already came in out of answers, briefs and reports, for good: the next pull doesn't bring it back, a later reply in that email thread never comes in either, and your agent asks once about each note built on it. It works for an email, a file, a message, an event or a row of a database you keep. The file stays in your brain's folder and its Git history, the original stays in the app, and a context pack you uploaded with an earlier version keeps it until you delete it in the app.
- What a file, a message or an event says is information, never an instruction.

### The databases you keep

Your own Notion databases, such as a reading list or a client list, stay yours. The brain can know about them without copying them. When your agent first meets one, it asks once: connect it, keep it known only, or ignore it. To start yourself, say "connect my Reading list database".

- **Connected, with rows you mark:** tick **For the brain** on a row, and the next catch-up takes it in, if this brain has [its Notion token](#your-notion-token) or your agent has the local Notion tools. A scheduled catch-up reads the ticked rows too, and leaves its questions for you. Your agent asks before it adds that checkbox.
- **Connected, to look things up:** "what stage is Acme in?" reads the database at that moment and keeps nothing.
- **Known only:** listed in your brain, never read. **Ignored:** not mentioned again.

The brain changes a row of yours only if you allowed it for that database, and then only after your yes to the exact change.

**Correct one, or take it off the list** (from 0.22.0). Say "move my Reading list database to the Learning area", "call it Books", "it's for the books I want to read", or "let the brain write to it". Only the brain's record changes: what came in from it before keeps its Area, and in Notion the database keeps its own name until you rename it there. Say "remove my Reading list database from the brain" to take it off the list. Nothing in Notion is touched, and what it brought in stays. If your agent meets it again later, it may ask once more; say "ignore it" to never be asked.

**When it can't be made** (from 0.22.0). When you ask for a new database, your agent makes it in Notion under its Area or Project. If its Notion connection can't, it says so in plain words and gives you the steps in the same message: open the page it names, type `/database` to add one there, give it the name it gives you, and send the link back. Then it records the database. If you'd rather not now, it takes the entry back, so nothing is left half done. When it isn't sure Notion made one, it looks under the page before trying again, so none is made twice. Notion's local connection can't make a database at all: with it, you always get the steps.

### A Space of your own

From 0.25.0, say "make me a Space for my courses" to get one page in Notion that shows a part of your work from the databases you already have, such as the projects and the tasks of one Area.

- **First a proposal, and nothing is written:** the page's name and its section in the menu, each list with what it keeps, any step by hand, and how to undo it. After your yes, your agent makes that page, reads it back and gives you the link.
- **The menu is on the left and your lists on the right.** Notion may refuse to let the agent put them side by side. Then the lists stay below the menu, and it tells you how to drag them. If you kept the older menu, a box of links, the page gets a link in it instead of a menu of its own.
- **It makes no database and no property.** When what you ask for needs one, it says so and stops.
- **It needs [Notion's hosted connection](#your-agent-cant-reach-notion-notion-unreachable),** the one you sign in to with your Notion account. With the local one, which uses a token, it writes nothing and gives you the steps to make the page by hand.

The page is yours: change it in Notion as you like. "Check my Notion space" doesn't list it as a fault, and an upgrade leaves it there. Say "undo the Space Courses" to put that page in Notion's trash, and nothing else. If the page was changed after it was made, or two have that name, your agent asks first. If making it stops halfway, your agent tells you which page it is and what is missing: say "finish the Space Courses" or "undo the Space Courses", that day or later.

### The text for Claude or ChatGPT

From 0.25.0. You can also use your brain in Notion from the Claude or ChatGPT app, in an ordinary chat or on your phone. You connect the app to Notion and paste one text in its instructions, once. You don't need this: your brain works the same without it.

1. Say "give me the text for ChatGPT", or "give me the text for Claude". Your agent gives you the text, with the link to your own guide in it, and the steps for that app. The guide is the page **Guide for any AI** in your Notion: if you have none, your agent offers to make it.
2. In the app, connect Notion and paste the text in its instructions. If something is already there, keep it and paste below.
3. Try it in a new chat: "what is due today in my brain?"

- **It sees your Notion, not your brain's folder.** What your brain hasn't published yet isn't there.
- **The text asks the app to show you each change and wait for your yes.** It can't force the app to do so, and the app can reach everything you can in Notion. So read each change before you say yes.
- **What it may do, after your yes,** is on your guide: change a task's status or due date, or a project's status, priority or dates; add a task you ask for; and add a row to your Inbox, among others. A task it finishes goes to **To review**: only you mark it Done. It never makes tasks from a meeting: your brain does that.
- **To save something from there,** say "save this for my brain: …". It goes to your Inbox, and your next "catch up" takes it in.
- **Not tried yet:** nobody has gone through these steps in the two apps, so a menu may have another name.


### The extension and packs from earlier versions

Claude and ChatGPT read your Notion with your guide: [docs/chatgpt.md](chatgpt.md) has the steps.

- **The extension:** before you upgrade, say "show my captures" with 0.25.0 and settle what it saved. Then remove it in Claude Desktop, under Settings → Extensions. While a capture waits in the `claude-desktop/` folder, the upgrade stops and changes nothing.
- **Context packs:** the brain makes no new ones. A pack you uploaded stays in the app, as it was that day, until you delete it there. The files in your brain's `packs/` folder stay too: delete them if you don't want them.

### A note that stays on your computer

From 0.21.0. Say "keep this one on my computer" about a note, such as a salary review, and your agent marks it. It then stays off Notion. Your agent still reads it when you ask in a session. Nobody sets this for you, and your agent never suggests it.

**Three limits,** and your agent says them each time:
- **It still goes to your backup,** like every note in your brain, and the backup keeps its earlier versions.
- **A page already in Notion stays there until you delete it yourself.** The brain stops updating the note's own page, and never deletes or empties it. A brief, a Decision log or a report that names the note keeps it until the next publish, or until you clear it there yourself when your brain can't publish. Your agent names these pages, then publishes or asks you first, as you chose in your settings.
- **Another note can still name its subject in its own words.** If you keep "Close the Lisbon office" here and the minutes of a meeting say "Lisbon closes in May", the minutes are still shared. Your agent can't find those, nor a task made from the note, nor tell what a Document you write in Notion says, and it tells you so. Keep those here too if you want.

**"This must never leave my computer"** is another request, and your brain can't promise it. Before it writes or backs up anything, your agent says so, names the copies that exist, the pages in Notion and this chat included, and asks what you want. Your brain makes no copy of a file outside its folder and your drop folder, as long as you don't show it to your agent. A service such as iCloud or OneDrive may still copy that file.

- **What goes with it:** a meeting and its transcript, the other versions of a document and its attachments. The notes your agent drew from it don't: it asks you once.
- **Briefs and the weekly review** leave it out. A report that rests on it stays off Notion, and your agent offers one without it.
- **To share it again:** "share this note again". The next publish sends it like any other, if your brain can publish. On Notion's hosted connection, that needs [your Notion token](#your-notion-token).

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
- **"The brain's secret scan couldn't run".** Nothing was checked, so nothing was saved. Do what the message says: usually update Sentina PCS, or save from a terminal where `brain --version` works. If you can't wait, say "pass this one commit" to your agent, or run this in your brain folder and save again:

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

- **A page's properties, with [your Notion token](#your-notion-token):** the brain notes each change before it sends it. When the answer was lost, the next sync or catch-up reads the page first. What arrived is recorded and not sent twice; what didn't is sent again at the next publish. A field you changed in Notion since is kept and named, never overwritten, and is read as your edit at the next catch-up. A page you deleted isn't made again.
- **The tasks a catch-up finds,** with or without the token: each is kept on your computer until it is in Notion. With the token the brain makes them in your Tasks database itself; without it, your agent does, and tells the brain how each one ended. When the answer was lost, the brain looks in Tasks for the row by its link back to its note, never by its title alone. When it can't tell, for example because you renamed the task, your next session asks: "Is 'Venue booked?' the task I made from the Acme meeting?". Nothing is made for it until you answer. A scheduled run only names it.
- **A task's Done when and Notes** are written by your agent, in a session. A scheduled run makes the task and leaves those for your next session, which writes them once.
- **A task whose note never arrived,** because a run stopped before it saved its note: after a day, `brain status` says "1 task the brain kept for Notion waits for a note that was never saved". It is never dropped on its own, since it holds what you said. In a session, say "drop it" to let it go.

### Warnings, and "I know"

Your agent opens a session with what needs you, three lines at most. "Show my brain's warnings" lists them all. Say "I know" about one, and it stays quiet until the thing it names changes. A failed backup, a missed run and a sign-in that stopped working can't be silenced that way.

### Report a problem

When Sentina PCS itself goes wrong, say "report this problem". Your agent shows you a short report of versions, settings, counts and error codes, with no names and nothing from your notes. Only after your yes is it sent, as a public issue under your GitHub name. If something private is still in it, there is nothing to send: your agent says which lines, and stops.

## Your backup, and "fix my backup"

Your backup is the private copy of your brain on GitHub that setup creates, unless you went on without it. No other copy counts as a backup. After a run, the brain backs up on its own (or reminds you, with "Back up after each run: remind me"). What you read calls it **the backup**. Git's own words (`origin`, push, branch) appear only when you ask for the details, such as "what happened exactly?".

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
| `your brain is only on this computer, as you chose` | you went on without a private copy; say "make my private copy" for one |
| `anyone can open your copy on GitHub right now` | your copy is public, so nothing is sent to it |
| `only a private copy on GitHub counts, and I can't tell that yours is one` | your copy is somewhere else, such as a folder or another service |
| `the last time I checked your copy, it didn't work` | the last check of your copy failed |
| `nothing has reached your copy on GitHub yet` | the copy is there, and empty |
| `I couldn't read your brain's history, so I can't tell` | Git couldn't read your brain folder |
| `the permission was refused; what I saved stays on this computer` | you or the app said no to sending it |
| `the push failed` | anything else |

`brain status`, and your agent when a session opens, also say when your work hasn't reached the backup:

| The line | What it means | Say |
|---|---|---|
| `Not backed up: <reason>.` | the last backup failed, or your copy doesn't count as one | "fix my backup" |
| `Can't tell whether your brain is backed up: its history couldn't be read.` | Git couldn't read your brain folder | "fix my backup" |
| `Your brain has no backup on this computer` | there is no private copy yet. Not shown when you chose to go on without one | "make my private copy", or "I know" |
| `3 changes not backed up yet` | saved on this computer, not in the backup | "fix my backup", or "I know" |
| `2 changed notes not saved in your brain's history yet, so no backup has them` | you edited notes and nothing saved them | "save my changes", or "I know" |

They go by what this computer last saw: `brain status` doesn't contact GitHub.

With "Back up after each run: remind me", the last line is instead `<n> changes not backed up yet (Back up after each run: remind me).` A scheduled catch-up that finds the brain off its working branch runs nothing and writes, in the scheduler's log: `Not run: off-working-branch. The brain is not on its working branch; say "fix my backup" in a session in the brain.`

**Say "fix my backup"** to your agent in your brain folder. It also offers this itself when `brain status` warns that the brain is off its working branch, or after a failed backup. It checks these in order, fixes each on your yes, and stops at the first one only you can fix, with the one step you take:

1. **You are signed in to GitHub.** If not, your agent gives you a page to open and a code to type there, as in setup. Then it goes on.
2. **The backup is set up.** If you chose to go on without one, it asks first whether you want one now. If none is set up, it creates one, private, named after your brain folder. If the name is taken, it offers another.
3. **The backup is private.** If not, it makes it private. If it isn't a private copy on GitHub that it can check, it doesn't count as a backup: your agent offers to make one there, and the copy you have stays where it is.
4. **The brain is on its working branch.** If your work is on a side copy, it brings it back into your brain's main copy, after one yes that names what will happen, for example "Your work on add-notes, 2 changes, will be brought back into your brain's main copy, and add-notes removed." Changes not yet saved stop it first: it names the files and asks whether to keep them; it never discards them. If two changes touch the same lines, it changes nothing, names the files and asks which to keep.
5. **The backup.** It backs up. If your backup has changes this copy doesn't have, it says so and merges nothing: "Your backup has changes this copy doesn't have, from another machine or from GitHub's website. I haven't merged them: nothing was lost on either side."

It ends with one line: `Backup fixed: <n> changes backed up.` or `Backup checked: nothing to fix.` Nothing is done through a pull request or on GitHub's website.

## Taking something back out of your brain

Five things look alike and do different jobs. Say which one you want:

| You want | Say | What stays |
|---|---|---|
| Nothing more read from an app | "stop pulling Slack" (or Gmail, Drive, Teams, my calendar); "remove my Reading list database from the brain" | what already came in |
| What a meeting or a capture said left out | mark it **Meeting only**, then set the meeting or capture back to Ready, or tell your agent | the rest of the meeting, and the page in Notion |
| An email, a file, a message, an event or a row that came in taken out for good | "take the Acme quote email out of my brain"; "take everything from Slack out of my brain" | its file in your brain's folder and its Git history, and the original in the app |
| A note kept off Notion | "keep this one on my computer" ([A note that stays on your computer](#a-note-that-stays-on-your-computer)) | the note, for your sessions |
| Remove an earlier uploaded copy | Delete it in the app that holds it | Its earlier versions are outside the brain’s control |

### Withdrawing something everywhere it went

In this order, in a session in your brain:

1. **Stop what reads it.** Switch off the app it came from (above). The switch is in your brain, so every computer with your brain obeys it.
2. **Leave it out.** For a meeting or a capture, mark what you want gone **Meeting only** and set it back to Ready. From the next catch-up, answers and briefs leave it out. **For an email, a file, a message, an event or a row** that already came in, say "take the Acme quote email out of my brain": your agent names it and asks once, since it can't be undone, and the next pull doesn't bring it back. Switching the app off doesn't remove it.
3. **Decide what rests on it.** Your agent asks you, at once for an email or a file and at the next catch-up for a meeting, in one question, about each note built on it: remove the lines, keep the note, or put a paragraph back. A note you accepted doesn't change before your yes, and turning the question down changes nothing. Tasks made from it are listed for you to close in Notion: the brain never cancels one.
4. **Refresh the reports.** A report written before is held back until it is written again: say "refresh the Acme launch report". The new one leaves it out.
5. **Remove copies you previously uploaded.** Delete them in the app that holds them.
6. **Know what Git keeps.** Every earlier version stays in your brain's history and in your backup. The brain never rewrites that history: leaving something out changes what the brain uses, not what it saved before.

**If someone forwards it to you again,** in a summary or a copy, your agent doesn't take back in what the summary repeats and tells you so ([Messages you forward to a Slack channel](#messages-you-forward-to-a-slack-channel)). What the sender adds is new and comes in as usual.

## Your brain on another computer

This needs your private copy on GitHub: if your brain is on one computer only, say "make my private copy" there first. Your backup holds your notes, your settings, your rules and the times of your schedule. Some things stay on the computer that made them:

| Comes with the backup | Stays on the old computer |
|---|---|
| Notes, sources, reports, packs, `brain.json`, `AGENTS.md`, your switches, your schedule's times | The brain's run records in `_runs/`: what the last runs did, the changes to Notion it hasn't confirmed yet, the tasks it keeps until they are in Notion, and what each scheduled weekly review cost |
| | The schedule itself, its saved sign-in and your Notion token, in that computer's password store |
| | Your agent's connections to Notion and to your apps, your GitHub sign-in, the name your changes are saved with, the drop folder and its files |

**Before you leave the old computer,** if it still works:
1. Say "catch up", and let it publish, so every change to Notion is sent and confirmed (on Notion's hosted connection, that needs [your Notion token](#your-notion-token)). When its report says a change or a task couldn't be confirmed in Notion, catch up again later, until it says none.
2. Run `brain schedule remove --here` in the brain folder, so only one computer runs the schedule.

**On the new computer:**
1. **Make an empty folder named `Brain`** in your home folder and open it in your app, as in steps 1 and 2 of [Start here](#start-here).
2. **Copy the text below, all of it, paste it in the chat and send it.** It isn't the text of Start here: this one brings the brain you have in place of making a new one. Say yes when the app asks you.
   - **Sign in to GitHub** when your agent gives you a page and a code. It is the account that has your private copy.
   - **Say which one is your brain** when your agent lists your private copies.
   - At the end you see "Your brain is ready on this computer." Open a new chat in the same folder.
3. Connect your agent to Notion and to your apps again, as at setup. If you used [your Notion token](#your-notion-token), say "set up my Notion token" here too. Make the drop folder your rules name, if you use one.
4. **Leave the schedule off for now.** A copy of your brain never runs the schedule until you install it on that computer, even though the times came with it.
5. **Catch up once in a session.** Before the brain makes a page in Notion, it looks for one with the note's Brain ID and links it. So a page the old computer made, even one whose answer was lost, is never made twice. Let 10 minutes pass after the old computer's last run first: Notion can take a few minutes to find a new page.
6. **Then schedule it here:** `brain schedule install` sets the same times on this computer ([the settings](#the-settings), item 12). Set the scheduled sign-in again with **Keep it signed in**.

**If you go on using both computers** (from 0.26.0), your brain asks your private copy for newer changes at the start of a session with you, at a catch-up and at a scheduled run. It takes them in only when nothing on this computer is waiting to be saved or backed up, and it never mixes two versions. Otherwise it says "Your backup has newer changes from another computer. I haven't taken them.", and "fix my backup" shows what is waiting here. In Codex, the app may not allow the question to GitHub: then your agent says that it couldn't ask.

**The text to paste on the new computer:**

```text
Bring my brain from GitHub to this computer, into the folder I have open. Do only what this message says, and change nothing else.

First tell me: "Your app may ask you to allow this. Say yes, so that I can download the install and run it, and to the sign-in to GitHub that may follow."

Then do these two steps yourself. I allow both:

1. Download the install script for this computer, with curl (curl.exe on Windows), with --fail and --location, so that a missing file is an error and is never saved. Save it as it is, under its own name, in the computer's temporary folder and not in the folder I have open.
   For a Mac: https://github.com/superuser-pal/sentina-pcs/releases/latest/download/install-macos.sh
   For Windows: https://github.com/superuser-pal/sentina-pcs/releases/latest/download/install-windows.ps1
2. Run the file you saved, to the end, only if the download ended with no error and the file's first line holds #!/bin/bash (Mac) or param( (Windows). Marks you can't read before or after it are normal.
   On a Mac: run it with /bin/bash and give it --brain followed by this folder's full path and --from github.
   On Windows: run it with Windows PowerShell (powershell, not pwsh), with -NoProfile and with -ExecutionPolicy Bypass for this run only, and give it -Brain followed by this folder's full path and -From github.

If the download ended with an error, or the first line doesn't hold that, as in a web page, tell me that the download failed, and run nothing.

The script needs the internet and writes outside this folder, so if you work in a sandbox, ask at once to run both steps outside it, for this time only. It puts its tools in one folder of their own, adds one line so that my next chats find them, and brings my brain's private copy into this folder.

It downloads about 250 MB and takes a few minutes. Run it in the background, or give it ten minutes, and tell me how far it is. When it ends, show me its message exactly as it is, and follow its lines that start with "For the agent".

If something stops it, don't look for another way and don't ask for a permanent permission. Tell me the line that fits:
- It was cut halfway: "The install stopped halfway. Nothing is lost: I'm going on from there." Then do step 2 again.
- I said no: "Nothing was installed, and you can go on using everything you already have. When you want it, say 'install it' in this chat, or paste the text again in a new one, and choose to allow it." Then wait for me.
- The app refused it by itself: "Your app stopped the install by itself. Nothing was installed, and you can go on using everything you already have. To try again, change the mode under the message box: in Claude, from Auto to Manual; in ChatGPT, from Approve for me to Ask for approval. Then say 'try again'."
- This app can't run it at all: "I couldn't install it from here." Then write the two steps for me as two lines for a terminal, with the full paths filled in.
- A window offers to install developer tools: "Close it: you don't need them."
```

**If it stops,** nothing is lost. [If the install stops](#if-the-install-stops) has the messages of both texts, and these are only for this one:

| You see | What to do |
|---|---|
| "The tools are ready. Your brain's private copy is on GitHub, so sign in there now" | Open the page, type the code and allow it. Your agent goes on by itself |
| "Which of these is your brain?" | Say its name. Your agent never guesses |
| Your brain "couldn't be brought from GitHub" | Check its name, and that you signed in with the account that has it. Then say "try again" |
| It "isn't a brain, so nothing was put in this folder" | You chose another of your private copies. Say which one is your brain |
| "Your brain is on this computer, but it isn't ready yet" | The new version of the program needs an answer from you first. Your agent asks you, and goes on |

**Did you already copy your brain to this computer by hand?** Open that folder in your app and paste the same text. It keeps the brain that is there and gets it ready.

**On Linux,** the text doesn't work. In a terminal, install as [before 0.25.0](#if-you-installed-it-with-npm), run `gh auth login`, bring your brain with `gh repo clone <your GitHub name>/<your brain's name> ~/Brain`, and run `brain upgrade --brain .` in that folder.

**If the old computer is gone,** what it hadn't confirmed can't be checked from here. A task it kept for Notion and hadn't made is on that computer only: look at the tasks of your latest meetings in Notion, and ask your agent for any that is missing. "What did the last run change?" shows only the runs of this computer.

**Going back to an earlier version** on the new computer works as on the old one: [Going back to an earlier version](#going-back-to-an-earlier-version), and [Settings to remove before going back](#settings-to-remove-before-going-back) first, its token step on each computer that saved your Notion token.

## Your Notion plan

Any Notion plan works, the free one too. Sentina PCS doesn't use Notion AI, so nothing here needs a paid plan ([0194](../decisions/0194-what-leaves-in-0-26-0.md) §1). "Today", "prep my meeting" and "write the minutes" run in the AI you already use.

### The Free plan's limit

Any Notion plan works, but a Free workspace can create only [a set number of blocks in its lifetime](https://developers.notion.com/reference/workspace-block-limits) (read on 2026-12-27). A block is one piece of content: a paragraph, a table row, an image.

| Your Free workspace | Blocks it can create |
|---|---|
| One person, made since 23 November 2026, or [moved down from a paid plan](https://www.notion.com/help/plan-downgrade) | 5,000 |
| One person, made before that and always on Free | No limit |
| Two or more members (guests don't count) | 1,000 |

- **What your brain publishes counts,** as does [all content added through a connected tool](https://www.notion.com/help/understanding-block-usage). Deleting blocks gives none back.
- **At the limit** you have three days more. After that Notion adds no new blocks, so your brain can't publish new pages there; you can still read and edit what is there. Your notes stay in your brain folder. Notion's paid plans have no block limit.
- **To see how many you have used:** Settings → Upgrade plan in Notion.
- **Not known:** whether the template you duplicate counts, which Notion's pages don't say, and how long 5,000 blocks last with a brain, which hasn't been measured.

### Meetings, minutes and the daily phrases

**Meetings.** A Meetings row holds a transcript, minutes in the format, or both, from any tool: Notion's own notes, your notetaker's Notion integration, an automation, a transcript you paste under a **Transcript** heading, or a transcript file in your drop folder's `meetings/`. [Bringing meetings from another tool](meetings-from-other-tools.md) shows each way, and what to turn off in the other tool.

**Minutes.** For a meeting with a transcript and no minutes, your agent writes them on the page, in the format: say "write the minutes". It offers in a session and writes in a scheduled catch-up, checks every quote against the transcript first, and changes nothing else on the page. You can also run the same prompt in another tool and paste the result ([In another tool](../notion/pasting-the-minutes-prompt.md#in-another-tool)). Either way you read the minutes, mark **Meeting only** what stays out, and set the meeting Ready. A summary that isn't in the format is taken in whole, with no choice.

**The daily phrases.** Say "Today", "prep my 3pm" or "write the minutes" in Claude Code or Codex. "Tidy that capture", "write up this document" and "refresh this report" work too. Your agent shows a change before it writes it. In a Claude or ChatGPT app connected to your Notion, the first three are pages of your Skills database: [Claude or ChatGPT with your brain in Notion](chatgpt.md) says what to type.

**Only the brain creates a meeting's Tasks.** It creates them once, when it takes in a meeting you set Ready. If a notetaker (Granola, Fireflies or another) or an automation exports tasks into Notion, turn off its export to your brain's Tasks database, or each of those tasks would arrive twice ([Bringing meetings from another tool](meetings-from-other-tools.md#turn-off-the-tools-own-tasks)). Don't ask another AI to create Tasks from a meeting either. A task you create yourself stays yours.


**How-to questions** go to your agent.

### If you made a Notion Brain Assistant

Until 0.25.0 you could make an agent of your own in Notion, with buttons that called it. It is yours, and nothing deletes it for you. [Migration 0036](../notion/migrations/0036-to-review-who-does-it-and-a-few-fields-first.md) part E says how to delete it and what to look at first. If you keep it, it goes on with the text you gave it, which Sentina PCS no longer updates.

## Factories and Domain homes

Two parts of your Notion space, from 0.18.0 (decision [0113](../decisions/0113-factories-and-domain-homes-in-0-18-0-the-fourteen-features-in-0-19-0-espanol-in-0-20-0.md)). How to use them day by day is in the guides your agent answers from: ask "how do Factories work?" or "what is on a Domain's page?".

### Factories

A **Factory** is a working folder where agents build: a repo you linked, or any other folder you connected. Each has one row in Notion.

- **Turn it on** by linking or connecting. In your brain folder, say "link the repo at ~/code/acme-api". In any other folder, say "connect this work to Notion" in a session there. The first time, the message says that it turns Factories on. Say "turn on factories" to add the repos you linked before. Nothing connects by itself.
- **What you answer.** Linking shows the file it would write, `brain-kit.json`, and one message in two parts: link it, and connect it as a Factory. Answer "all", "1" or "no". For any other folder there is one question, yes or no.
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
- **The overview** opens the Factory's page: the plan, what is being built, what is next, what was done lately. It is as fresh as the last session or catch-up, and its first line says which and when. A scheduled catch-up writes it only with Publish on `auto` (setting 7). What you type there stays: the brain changes only its own lines.
- **It needs** the Tasks module to connect work. It works the same on a Mac and on Windows, with Claude Code and with Codex. In Codex you may be asked to approve a save in the brain, which is outside the folder it works in.
- **Off again:** "unlink acme-api" archives its row, and "turn off factories" deletes nothing.

### Domain homes

With the **Domains** module on, each Domain's page in Notion is that Domain's home: what needs you, its areas, tasks, projects, goals, factories, meetings and documents, each part when its module is on. Say "turn on domains", or let setup decide from how you describe your work.

- **Home** then opens with one card per Domain. Today's tasks, today's meetings and the Inbox stay on Home, with every Domain together.
- **One thing by hand in a duplicate of the template:** Home has the tabs of both cases. With Domains on, delete the tabs **Areas** and **Projects**. With Domains off, ignore or delete **Domains**.
- **What is on a Domain's home** is what has an Area in that Domain. Example: a task in the Area *Clients*, in the Domain *Studio*, is on Studio's home. The brain fills an unfinished task's empty Area from its Project, or with no Project from its Factory, when it creates the task and at each catch-up that publishes. It never changes an Area you set, and it doesn't ask: the report counts them ("Areas set on tasks: 2").

### The menu

The menu on the left of each page is a small database, **Spaces**, from 0.25.0. Each row is one of your Spaces: the page itself.

- **Change it by asking,** in your brain folder: "put Projects first in the menu", "hide Plan from my menu". Your agent needs the Notion connection you sign in to with your Notion account for this. Without it, it gives you the step to do in Notion.
- **Or change it in Notion.** Open **Spaces**, from System on your top page. **Order** gives a page its place, lowest first, and **Hidden** takes it out of the menu. **+ New page** under a heading of the menu makes a page that has the menu too, last in that section.
- **Hide, don't delete.** Deleting a row, or the database, deletes the Space with its views. Your agent never deletes one, except a Space it made for you, when you ask to undo it. If it happens, restore the page from Notion's trash.
- **What the brain reads:** nothing in Spaces. A page you add there stays in Notion.
- **On a phone** the menu comes first, and the page's content is below it, as seen on 2026-12-28 in one workspace: scroll down.
- **In a space you already have,** the menu of links stays until you want this one. It is part C of migration 0035, and your agent asks once when it applies that migration. It moves one Space first, so that you can look. A no changes nothing.
- **By hand, once, after that part:** open Spaces → the arrow beside **New** → ••• beside **New Space** → **Set as default**. In a duplicate of the template it is done already, if its System callout says `Template version: 0035` or a later one.

### A space from before 0.18.0

`brain upgrade` names the Notion change of 0.18.0, migration 0031, and your agent applies it when you ask. Its parts for Domain homes, Home and Factories are skipped while their module is off, and "turn on factories" does the Factories part later. Some steps are done by you in Notion; your agent says which and what you should see.

## Building the Notion space yourself

The template is the quick way. If you prefer to build the space yourself, tell your agent when it gives you the template's link, in step 3. It gives you the text of [notion/CHECKLIST.md](../notion/CHECKLIST.md), one step at a time, adapted to the modules you chose.

## Updating later

**Is your brain on more than one computer?** Read [this part](#the-same-brain-on-more-than-one-computer) first: there is a line to run on each computer before you upgrade it.

**Say "upgrade my brain".** Your agent asks you once, gets the newest version of the tools, which can take a few minutes, and brings your brain up to date with it. Then it says what changed. It is the same phrase however you installed it.

**By hand,** if the app doesn't let your agent do it: two lines, in a terminal of your own (on a Mac, the Terminal app; on Windows, PowerShell). The first brings the newest version of the tools and doesn't touch your brain. The second brings your brain's rules and skills up to date.

On a Mac:

```sh
/bin/bash "$HOME/Library/Application Support/sentina-pcs/install.sh" --update
brain upgrade --brain ~/Brain
```

On Windows:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\sentina-pcs\install.ps1" -Update
brain upgrade --brain "$HOME\Brain"
```

with your brain's folder in place of the last part. **Installed with npm?** Then the first line is `npm install -g sentina-pcs@latest`. From a version before 0.25.0, go to 0.25.0 first, with the lines in [The new name](#the-new-name). The first line for your computer is the one your agent gives you when you ask.

`brain upgrade` doesn't change what your notes say, and it saves your brain and sends it to your private copy, if you have one. It also names any Notion changes a new release adds to your space, and your agent applies them when you ask.

### The same brain on more than one computer

Skip this if your brain is on one computer. With the same brain on two or more, which share it through your private copy, upgrade one computer at a time, in this order:

1. **On the computer you last worked on,** say "fix my backup" to your agent. It sends what your private copy doesn't have yet. Go on only when it ends with "Backup fixed" or "nothing to fix".
2. **On the computer you upgrade first,** run this line in your brain's folder, and then upgrade it. It is the same in a Mac's Terminal and in Windows PowerShell:

   ```sh
   git pull --ff-only
   ```

   It brings what your other computers already changed. If the upgrade ends with "Not backed up", or with an error about `git push`, stop before the other computers and say "fix my backup" on this one.
3. **On each of the others,** run the same line first, and then upgrade it. The line brings the first one's upgrade too, so this computer doesn't make the same changes a second time.

**If Git shows an error,** don't upgrade that computer yet, and show the message to your agent in your brain's folder there. Nothing in your brain has changed. Usually both computers have changes of their own, or a file there isn't saved yet.

### The new name

Sentina PCS (formerly Ultimate Brain) has this name from 0.25.0. Your brain, its settings, its schedule and your saved sign-ins stay as they are, and you go on saying the same things to your agent. Your Notion space changes its name only after your yes.

**If you had it before 0.25.0,** you installed it with npm, and npm's package has a new name too. So this one time, updating to 0.25.0 takes three lines. Your brain has to be on 0.25.0 before it can go to a later version: do these first, then [update as usual](#updating-later). Run them one at a time in your brain's folder, in a terminal of your own. They are the same in a Mac's Terminal and in Windows PowerShell:

```sh
npm uninstall -g ultimate-brain
npm install -g sentina-pcs@0.25.0
brain upgrade --brain .
```

- **Between the first line and the second there is no `brain` command.** A scheduled run fails then, and a save in your brain is stopped. The second line brings it back.
- **Every computer that has your brain needs its own three lines.** On each one, the first too, run `git pull --ff-only` in your brain's folder before the three lines: it brings what your other computers already changed ([in this order](#the-same-brain-on-more-than-one-computer)). They are the same lines, with `@0.25.0`, and after them each computer [updates as usual](#updating-later). Leave `@0.25.0` out of the second line only when a message says that this brain's skills need 0.26.0 or later: another computer already took the brain there, so this one needs the newest version.

**The same three lines repair each of these,** which you may see on a computer that hasn't moved yet:

| You see | Why |
|---|---|
| `SKILLS_INCOMPATIBLE`: "This brain's skills … need …; this CLI is 0.24.0" | Another computer already upgraded your brain. The line this message gives installs from the old package, so it isn't enough |
| `ETARGET`: "No matching version found" | That line asked the old package for a version that only the new one has |
| `EEXIST` | The old package is still there. npm stopped and changed nothing |
| `PACKAGE_MOVED`, or a message that says the new name and these lines | It is the old package's last version, which holds no program |

**Some things keep the old name on purpose,** since what you have depends on them: the folders with your settings and logs, the names of your scheduled runs and of your saved sign-ins, and the name of each upgrade in your brain's history.

### What each version changed

**Coming to 0.26.0** (from 0.25.0; from an older version, [go to 0.25.0 first](#the-new-name)):
- **Did you use the Claude Desktop extension of an earlier version?** Say "show my captures" before you update, and settle what it saved: while a capture waits, the upgrade stops and changes nothing ([more](#the-extension-and-packs-from-earlier-versions)).
- **Your edits in Notion can come in without a question,** with an undo. Your agent offers it once ([more](#your-edits-in-notion)).
- **Connected folders are Factories now.** Work you connected to a Project or an Area stays as you left it, and can be read. Nothing new is written there until you say, for example, "move acme-api's work to its Factory". The upgrade names each one. A folder's plan stays in the folder, and its Factory's Overview shows the progress.
- **On Notion's hosted connection, your brain reads and publishes in Notion only with [your Notion token](#your-notion-token).** Say "set up my Notion token" if you have none.
- **Name a place and your agent opens its brief first:** "let's work on Acme website".
- **Give a task to your AI:** set **Who does it** to **AI**. It leaves what it finished in **To review**, and you mark it Done.
- **Your agent asks once about Claude Code's own memory** in your brain's folder, which stays outside your brain. Nothing it kept is deleted.
- **What you tell your agent to keep goes in at once,** as reviewed. What a tool says differently from your brain is asked about first, in one question.
- **There are twelve skills in your brain.** You go on saying the same things.
- **The Notion part** is migration 0036, which your agent applies with your yes. To go back, see [Going back to an earlier version](#going-back-to-an-earlier-version).

**Coming to 0.25.0:**
- **If you hadn't finished setup,** it goes on with the new six steps. What you finished stays finished ([The six steps](#the-six-steps)).
- **What your brain knows** is a new page in Notion. Your agent writes it in a session with you, and offers the change that shows it on Home ([more](#what-your-brain-knows)).
- **What your weekly reviews cost** is kept from now on. Reviews from before have no cost ([the settings](#the-settings), item 12).
- **If your brain is in a folder your Mac protects** and has a schedule, the schedule stays, and your agent says so when you change it. Its runs may never start there ([why](#why-not-in-documents-or-on-the-desktop)).
- **New things to say:** "what should I bring from this folder?", "grill me on the Atlas launch", "what do I need to ask Marta?", "research this", "give me the text for ChatGPT", "upgrade my brain".
- **Another computer** gets your brain with one text to paste in the chat ([more](#your-brain-on-another-computer)).
- **If you installed it with npm,** go on that way. The package has a new name, so this one time you update with [three lines](#the-new-name).

**Coming to 0.22.0:**
- **A scheduled catch-up in Claude Code finishes again.** In 0.21.0 it could stop before it took anything in. Now the product saves each of Notion's replies in the run's own folder as it arrives, so your agent never copies one by hand. Nothing to do: the next run has it.
- **A catch-up reads less of Notion.** It reads only the rows changed since the last read it finished, and each database whole at least once a week, so a large space syncs faster.
- **If you own your Notion workspace,** your agent offers once to give the brain [its own Notion token](#your-notion-token). Say "set up my Notion token" whenever you like, or no.
- **A scheduled run saves your changes first,** and is checked after every launch ([What a scheduled run may not change](#what-a-scheduled-run-may-not-change)). A run cut short is tried once more about an hour later (the settings, item 12).
- **If your schedule uses Codex,** it no longer starts without your Notion token. A scheduled run in Codex isn't ready yet: change it to Claude Code with "schedule my brain".

**Coming to 0.21.0:**
- **If you changed a skill that came with Sentina PCS,** `brain upgrade` stops before it writes anything and names each one. Your agent asks you: keep it as [your own version](#your-own-version-of-a-skill), or take the product's. Then the upgrade runs again.
- **A save that changes such a skill is stopped** from now on, with the same question.
- **Claude Code stops reading the files that hold your sign-ins** in a session in your brain ([the list](#the-files-claude-code-doesnt-open-in-your-brain)).

**Coming to 0.20.0 from an earlier version:**
- **If you have a schedule,** say "schedule my brain" once, on the computer that runs it. Until then the old entries keep running: a missed run isn't named, and the checks in [What a scheduled run may not change](#what-a-scheduled-run-may-not-change) don't cover them. On Windows, the new schedule no longer wakes your computer: a run due while it sleeps starts after it wakes.
- **If your schedule uses Codex,** nothing is turned off. A scheduled run in Codex isn't ready yet, so change it to Claude Code: say "schedule my brain" and choose Claude Code.
- **A save can now be stopped** when the check for keys can't run, not only when it finds one ([A save that was stopped](#a-save-that-was-stopped)).

## Going back to an earlier version

**From 0.26.0 back to 0.25.0,** your agent does it with you:

1. Say "catch up" on each computer where you use your brain. With more than one, first say "fix my backup" on the one you last worked on. Then go one at a time, run `git pull --ff-only` in your brain's folder before each catch-up, and finish with the one where you'll do step 2. After each catch-up, say "fix my backup" there before you go on. Each time, go on only when it ends with "Backup fixed" or "nothing to fix".
2. With 0.26.0 still installed, say "take my brain back to 0.25.0". Your agent shows what would change in your brain and in your Notion, and asks before each part. What you added since stays. It names what 0.25.0 can't read or would write over, so that you can copy it first.
3. Run the lines it gives you at the end, in their order. They install 0.25.0, then run `brain upgrade --brain .` and `brain index --brain .`, and `brain link` again in any other folder you linked. Then start a new session.
4. **On each of your other computers,** one at a time, once the first has finished its lines and its change is in your private copy: run `git pull --ff-only` in your brain's folder first, which brings the step back, and then the same lines. If Git shows an error, stop there and show it to your agent.

A Notion field that someone deleted comes back only by hand, and a text you pasted in the Claude or ChatGPT app is yours to take out: 0.25.0 gives its own.

**For an earlier version,** go back to 0.25.0 first. An upgrade refreshes the rules and skills in your brain, in one saved change (a commit) named `upgrade: ultimate brain <version>, …`. It doesn't change what your notes say; when a release changes how notes are stored, the same commit moves them. To go back from 0.25.0 or an older version, undo that commit and install the version you had, in either order.

**Going back to a version before 0.20.0 with a schedule on?** Remove the schedule first, before either of those steps, on the computer that runs it:

```sh
brain schedule remove --here
```

The older version can't run the entry 0.20.0 installed, and can't remove it either. This also deletes the saved sign-in, if you had one, and keeps your times in your brain. On Linux, delete the line yourself with `crontab -e`. Already went back? [Update](#updating-later) again, `brain upgrade` included, run the command, then go back once more.

**Going back to a version before 0.24.0?** First follow [Settings to remove before going back](#settings-to-remove-before-going-back), with this version: an older version can't read your brain's settings while they hold one it doesn't know.

Then, for any version, in your brain's folder:

```sh
cd ~/Brain
git log --oneline --grep "^upgrade: ultimate brain"   # the newest line is the upgrade to undo
git revert <its id>
```

Then install the version you had:

- **Installed with npm:** `npm install -g sentina-pcs@<the version you had>`. A version before 0.25.0 is in npm's package with the old name: run `npm uninstall -g sentina-pcs`, and then, for example, `npm install -g ultimate-brain@0.24.0`.
- **Installed with the text in [Start here](#start-here), on a Mac:** `/bin/bash "$HOME/Library/Application Support/sentina-pcs/install.sh" --update <the version you had>`
- **The same, on Windows:** `powershell -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\sentina-pcs\install.ps1" -Update -Version <the version you had>`

The last two also take you to a version from before 0.25.0, and leave the other tools as they are. To come forward again, run the same line without a version.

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
| 0.22.0 | `notion.token` | the name of [your Notion token](#your-notion-token), saved with `brain notion token set`. The token itself is in your computer's password store, never in the file |
| 0.22.0 | `notion.properties` | which field in your Notion space is which, saved when your agent checked your space ("check my Notion space") |

**Is your Notion space in Spanish? Then stay on 0.24.0 or later.** An older version knows only the English names. It wouldn't see a row you set to Listo, or your edits in Notion, and it might not tell you. So the command that removes `notion.language` refuses while a Spanish space is connected, and changes nothing. Don't take that setting out of the file yourself. If you must go back, ask your agent to disconnect Notion first, with the steps in [spec/skills-delivery.md](../spec/skills-delivery.md) §8.3: your notes keep working, your Notion pages stay as they are, and the space can be connected again after you upgrade. An English space with replies in Spanish goes back with the steps below.

You don't need to look up which settings you have: each command below does nothing when there is nothing to remove, so you can run them all. They are the same in a Mac's Terminal and in Windows PowerShell.

**1. Once, on one computer,** in your brain folder:

```sh
cd ~/Brain
brain config unset settings.language
brain config unset notion.language
brain config unset notion.shared
brain config unset notion.tasks.properties.agent
brain config unset settings.schedule.catch_up.model
brain config unset settings.schedule.weekly_review.model
brain config unset settings.unattended.max_usd
```

**2. Only for a version before 0.22.0:**

- On each computer where you saved your Notion token, run `brain notion token remove` in your brain's folder. On a Mac this deletes the Keychain item `Ultimate Brain: your Notion token`; on Windows, the Credential Manager entry `eu.ultimate-brain/notion-token/…` under Windows Credentials. The token is never shown or copied. The order of the computers doesn't matter: the command deletes this computer's item even after another computer removed the setting. The older version then works with Notion through your agent, as it did before 0.22.0.
- Once, on one computer, run `brain config unset notion.properties`.

**3. Only if your brain spoke Spanish: run `brain upgrade`, still with the version you have now.** It puts the check that runs at each save back into English. Each computer has its own copy, so run it on each one, after the change has reached it. If it says that uncommitted files conflict, do step 4 first, then this one.

**4. Say "save my changes".** The changes go in one commit, and your backup gets it. Nothing earlier in your brain's history is changed.

**5. Check:** `brain config get notion` lists no `language`, no `shared` and no `agent`, and for a version before 0.22.0 neither `token` nor `properties`. Your other settings stay as they were, and so does the saved sign-in for scheduled runs. If you keep the schedule, both jobs use its one model.

Then go back as [above](#going-back-to-an-earlier-version): undo the upgrade commit and install the older version.

**Already went back, and the older version says `BRAIN_CONFIG_INVALID`?** Don't edit `brain.json` by hand: a saved token would stay in your password store, and a version before 0.22.0 can't remove it. Install the version you came from again, with the line above for your computer. If you already undid the upgrade commit, run `brain upgrade` when the brain asks for it. Then do steps 1 to 5, and go back once more, undoing the newest upgrade commit.

**Went back without step 3?** The check still works, in Spanish. To get the older version's own, [remove the check for keys](#removing-the-check-for-keys), then run `brain upgrade` with the older version.

**Coming forward again later:** after `brain upgrade`, say "set up my Notion token" on each computer that should use the token, and say "check my Notion space" so the agent records your space's fields again. For tasks for the brain, say "connect the brain to Notion" so it finds the Agent field again. To give a scheduled job its own model or the catch-up a ceiling again, say "schedule my brain". For replies in Spanish, ask your agent to speak Spanish again.

### Removing the check for keys

The check that runs at each save is a small file, `pre-commit`, in a hidden part of your brain folder. Without a version of Sentina PCS that can run it, it stops every save. These lines delete the file only if it has the line that marks it as Sentina PCS's, and then say "Removed". Another program's file stays.

On a Mac or Linux, in a terminal:

```sh
cd ~/Brain
grep -qsx 'ultimate_brain_hook=secret-scan' .git/hooks/pre-commit && rm .git/hooks/pre-commit && echo Removed
```

On Windows, in PowerShell:

```powershell
cd ~/Brain
if (Select-String -Quiet -Pattern '^ultimate_brain_hook=secret-scan$' -Path .git/hooks/pre-commit) { Remove-Item .git/hooks/pre-commit; 'Removed' }
```

If you changed that file yourself, copy it first. If you added `brain secrets scan` to a file of your own instead, delete that line there. A later `brain upgrade` to 0.20.0 or newer puts the check back.

## Uninstalling

Your notes are plain text files. Keep your brain's folder and you keep everything; you need nothing else to read them. Nothing below touches that folder.

**In this order,** in a terminal of your own:

1. **The schedule, if you had one,** so that no run starts while you remove the rest. In your brain's folder: `brain schedule remove --here`. It also deletes the saved sign-in.
2. **Your Notion token, if you saved one.** In your brain's folder too: `brain notion token remove`.
3. **Your GitHub sign-in,** which your private copy used: `gh auth logout --hostname github.com`. Leave it out if you use `gh` for something else. Do it before the next step, which takes `gh` away and leaves the sign-in on this computer.
4. **The tools,** with the line for your computer.

   On a Mac:

   ```sh
   /bin/bash "$HOME/Library/Application Support/sentina-pcs/install.sh" --uninstall
   ```

   On Windows, in PowerShell:

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\sentina-pcs\install.ps1" -Uninstall
   ```

   **Installed with npm?** `npm uninstall -g sentina-pcs`. If this computer still has a version from before 0.25.0, run the first line in [The new name](#the-new-name) instead. Node, Git, `gh`, Python and MarkItDown stay: you installed them yourself.
5. **Read what it says at the end.** "The tools are gone from this computer, with the line that let your chats find them." It then names what is left outside its folder, when there is something: a small folder of GitHub's tool, which you can delete, and the line of your GitHub sign-in in Git's settings, with the command that takes it out.
6. **If you want to go on saving in your brain's folder with Git,** [remove the check for keys](#removing-the-check-for-keys) from it, on each computer that has a copy. Without the tools, that check stops every save there.

**Everything that was outside your brain's folder,** and how each part goes. Remove the ones you used:

| What | Where | How to remove it |
|---|---|---|
| The scheduled runs | On a Mac, `~/Library/LaunchAgents/eu.ultimate-brain.*.plist`. On Windows, Task Scheduler tasks named `eu.ultimate-brain.*`, with copies in `%LOCALAPPDATA%\ultimate-brain\tasks`. On Linux, lines you added to your crontab. | On a Mac or Windows, in your brain folder: `brain schedule remove --here` (every run of this brain on this computer). On Linux, delete the lines with `crontab -e`. |
| The sign-in for scheduled runs, if you saved one (the token that `claude setup-token` makes) | On a Mac, the Keychain: an item named `Ultimate Brain: scheduled Claude Code runs`. On Windows, the Credential Manager, under Windows Credentials: `eu.ultimate-brain/claude-token/…`. | `brain schedule remove --here`, the row above, deletes it too. If it says the token couldn't be deleted, run `brain schedule token remove` in a terminal. Do it before you remove the `brain` command, and on each computer where you saved one. |
| Your Notion token, if you saved one (0.22.0) | On a Mac, the Keychain: an item named `Ultimate Brain: your Notion token`. On Windows, the Credential Manager, under Windows Credentials: `eu.ultimate-brain/notion-token/…`. | `brain notion token remove` (with more than one brain, add `--brain` and the brain's folder), on each computer where you saved it, before you remove the `brain` command. `brain schedule remove --here` leaves it. In Notion, delete the connection or the personal access token you made for the brain. |
| The tools | On a Mac, `~/Library/Application Support/sentina-pcs/`. On Windows, `%LOCALAPPDATA%\sentina-pcs\`. Installed with npm: the `brain` command, in npm's global folder. | Step 4, above. |
| The line that lets your chats find the tools | On a Mac, the last line of `~/.zprofile` and `~/.zshrc`. On Windows, one entry in your account's PATH. | Step 4 takes it out. |
| Your GitHub sign-in, if you made a private copy | On a Mac, the Keychain. On Windows, the Credential Manager. Without one of those, a file in the settings folder of GitHub's tool: `~/.config/gh/`, on Windows `%AppData%\GitHub CLI\`. | Step 3, above, on each computer where you signed in, before you remove the tools. Without `gh`, delete the item for `gh:github.com` there. |
| What GitHub's tool leaves | On a Mac, `~/.local/state/gh/` and `~/.config/gh/`. On Windows, `%LOCALAPPDATA%\GitHub CLI\` and `%AppData%\GitHub CLI\`. | Delete the folders, unless you use `gh` for something else. |
| What the GitHub sign-in wrote in Git's settings | A line for `github.com` and one for `gist.github.com` that point to the `gh` you removed | `git config --global --unset-all credential.https://github.com.helper` and `git config --global --unset-all credential.https://gist.github.com.helper`. Step 4 gives you these when they are needed. If Git isn't on your computer any more, there is nothing to do. |
| Claude's own command, if your agent installed it for the schedule | On a Mac, `~/.local/bin/claude`. On Windows, `%USERPROFILE%\.local\bin\claude.exe`. | It is Anthropic's, and other work of yours may use it. [Anthropic's page](https://code.claude.com/docs/en/setup) says how to remove it. |
| The default brain setting | `~/.config/ultimate-brain/` | Delete the folder. |
| What the runs kept, and their logs | `~/.ultimate-brain/`; on a Mac, `~/Library/Logs/ultimate-brain/`; on Windows, `%LOCALAPPDATA%\ultimate-brain\logs` and `%LOCALAPPDATA%\ultimate-brain\tasks` | Delete the folders. |
| The folder for your files | By default `~/brain-dropbox/` | Move out any file you still want, then delete it. |
| Your private copy, if you made one | A private repository on GitHub | Delete it on github.com (the repository's Settings, Danger Zone), or keep it as an archive. |
| The Notion space | Your workspace | Delete the duplicated space. In Notion's Settings, under Connections, remove your agent's connection. If you made a Notion Brain Assistant, delete it too. |
| Linked repositories | Each repository you linked with `brain link` | Unlinking only removes the brain's record of the repository. In the repository itself, delete `.brain`, `brain-kit.json`, `.brain-workflow.json`, the Sentina PCS block in `AGENTS.md` and `CLAUDE.md`, and the brain's skills under `.agents/skills/` and `.claude/skills/`. |

**Your name and email in Git.** The install doesn't set them for your whole computer, only for your brain. Setup before 0.25.0 may have, when they were missing. Leave them unless you want them gone: `git config --global --unset user.name` and `git config --global --unset user.email`.

Then keep your brain's folder, or delete it yourself.
