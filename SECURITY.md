# Security

## Reporting a problem

Please don't open a public issue for a security problem. Use **Report a vulnerability** on this repository's Security tab, which reaches the maintainers privately. Say what you found, how to reproduce it and which version (`brain --version`).

## What is in scope

- The `brain` command and the skills it installs.
- Anything that makes an agent run a command, push, change knowledge without your approval or send data out because of text it read (a note, an email, a meeting, a web page, a Notion page).
- Anything that puts a token into the brain folder, its backup or a log.
- Anything that puts private content where it doesn't belong: a public issue, a linked repository, or a context pack that should have left it out.

## Sign-ins and tokens

- The `brain` command contacts no service of ours. It pushes to your backup only after an upgrade, with your own Git sign-in. Your agent does the other pushes.
- Your sign-ins to Notion, Gmail and GitHub belong to your agent, Git and the GitHub CLI (`gh`). The `brain` command doesn't store them.
- It can store one secret, and only if you save it: the token that lets scheduled Claude Code runs sign in. You paste it in a terminal of your own, not in the agent session. It is kept in the Keychain on a Mac, or in the Credential Manager on Windows. Your brain's settings hold only its name.
- Only the command that starts a scheduled run reads that token, and it passes it to Claude Code. The secure store doesn't hide it from everything: another program running under your own user account may be able to read it.
- To delete the token from a computer, run `brain schedule token remove` there.

## What the checks do, and what they don't stop

**The secret scan** runs before each commit in your brain. It stops a commit that adds a key or token in a format it knows, such as GitHub's, Slack's or Notion's. It also stops the commit when the scan itself can't run, unless you choose to let that one commit through unchecked.
- It doesn't find passwords, keys in other formats, keys inside files that aren't text, or a key that is already in your brain's history.
- It checks commits only. It doesn't check what your agent reads or what goes to Notion.
- Git can be told to skip it (`--no-verify`). It isn't installed in some setups, for example where you already have a pre-commit hook of your own; `brain upgrade` then says so.
- On another computer, your brain gets the scan when you run `brain upgrade` there.

**Switches.** Gmail and each database you connect are off until you switch them on. While one is off, the `brain` command refuses to plan a pull from it or save an item pulled from it. The switch doesn't disconnect the app from your agent: to do that, remove the connection in your agent.

**Scheduled runs.** While one is going, the `brain` command refuses to change your settings, your switches, the schedule, your list of databases, your rules for pulling mail or what you told the secret scan to allow. It also refuses to make a context pack, or to mark a change to a note as yours. After the run, it compares the files that changed in your brain with the list that run may change, and reports any other file.
- The refusal stops a mistake. It is not a lock: an agent can still edit a file directly.
- The comparison puts nothing back, and it doesn't see what was written to Notion.
- A schedule made before version 0.20.0 gets both only after you set it up again: say "schedule my brain" to your agent.

**Two brains on one computer.** If you are inside one brain and your settings point to another, a command that writes stops and names both.

**Changes you didn't agree to.** If a note you reviewed is changed without the `brain` command, `brain lint` reports it and the weekly review names it once.
- It undoes nothing, and it doesn't cover drafts.
- It is not a lock: a program that can edit a note can also edit the record it is compared with.
- It can't tell who said yes. A change made through the `brain` command counts as agreed.

**Skills.** `brain lint` reports a skill file that differs from the version your brain installed. It reports the change and doesn't undo it.

Where your data goes, and what the review rules protect: [PRIVACY.md](PRIVACY.md).

## Supported versions

During the beta, only the latest release is supported.
