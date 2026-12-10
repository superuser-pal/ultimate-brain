Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.45 `brain secrets` (0.20.0, decision [0123](../../decisions/0123-the-access-layer-and-connected-sources-join-0-20-0.md) §3; #550 contract defaults 25, 26)

```text
brain secrets scan
brain secrets allow <fingerprint> --reason "<why>"
```

**The brain's secret scan.** Mail and chat bring pasted keys in; a pre-commit hook in the brain runs `secrets scan`, which stops a commit that would add a key or token to the brain's history. A finding names only its file, line, rule and fingerprint, never the value; a false finding is allowed by its fingerprint with a reason (0123 §3).

#### 5.45.1 The rules

Keys and tokens only (#550 default 26): formats that a provider issues and that a person rarely writes by chance, so that a finding is nearly always a real key. Emails, ids, names and paths are not this scan's: a brain holds them by design, and the private-content scan (§5.43.1) checks them in what leaves the computer. One module holds the rules (`src/lib/secret-rules.ts`), read by this scan, by the private-content scan's `key` kind and by `note new`, which takes keys out of a pulled item (§5.5).

| Rule | A match is |
|---|---|
| `private-key` | a PEM private key's first line: `-----BEGIN `, optional words, `PRIVATE KEY` (and ` BLOCK` for PGP), `-----` |
| `aws-access-key` | `AKIA`, `ASIA`, `ABIA` or `ACCA` and 16 capital letters or digits, as a whole word |
| `github-token` | `ghp_`, `gho_`, `ghu_`, `ghs_` or `ghr_` and at least 36 letters or digits; or `github_pat_` and at least 22 letters, digits or `_` |
| `gitlab-token` | `glpat-` and 20 letters, digits, `_` or `-` |
| `anthropic-key` | `sk-ant-`, a lowercase word and two digits (`api03`, `oat01`), `-` and at least 40 letters, digits, `_` or `-` |
| `openai-key` | `sk-proj-`, `sk-svcacct-` or `sk-admin-` and at least 40 letters, digits, `_` or `-`; or `sk-` and exactly 48 letters or digits, as a whole word |
| `slack-token` | `xoxb-`, `xoxp-`, `xoxa-`, `xoxo-`, `xoxr-` or `xoxs-` and at least 10 letters, digits or `-` |
| `slack-webhook` | `https://hooks.slack.com/services/`, `/workflows/` or `/triggers/` and at least 20 letters, digits, `/` or `+` |
| `google-api-key` | `AIza` and 35 letters, digits, `_` or `-`, as a whole word |
| `stripe-key` | `sk_live_`, `sk_test_`, `rk_live_` or `rk_test_` and at least 20 letters or digits |
| `sendgrid-key` | `SG.`, 22 letters, digits, `_` or `-`, `.`, and 43 more |
| `notion-token` | `ntn_` and at least 40 letters or digits; or `secret_` and exactly 43 letters or digits, as a whole word |
| `npm-token` | `npm_` and exactly 36 letters or digits, as a whole word |

A rule is added or changed only in this table and its module, with a test that matches a made-up key of that format and none of the near misses the test lists (a placeholder such as `ntn_…`, a word such as `sk-learn`).

#### 5.45.2 `secrets scan`

Scans **what is being committed**: the lines that the staged changes add, read from Git's index (`git diff --cached -M`, so a hook running inside `git commit -a` or `git commit --only` reads the index that commit uses). Lines already in the history, lines removed, binary files and submodules aren't read; a renamed file's unchanged lines aren't added lines. Every text file is scanned, notes, sources and `brain.json` alike.

- **The fingerprint** of a finding is `sha256:` and the 64 lowercase hex digits of the SHA-256 of `<rule>`, a line feed, the file's path relative to the brain, a line feed and the matched text. It never shows the value and can't be turned back into it; it stays the same when the line moves, and changes when the file moves, so an allowance covers one text in one file.
- **Allowed:** a finding whose fingerprint is in `brain.json` `secret_scan.allowed` (schema §12) passes, and is counted. A `brain.json` that can't be read, or whose `secret_scan` isn't the schema's, allows nothing.
- **Nothing found:** `data` = `{ "files": <files with added lines>, "findings": [], "allowed": <n> }`, exit 0, and no output without `--json`.
- **Found:** `SECRET_FOUND` (exit 5) with `details` = `[ { "path", "line", "rule", "fingerprint" } ]`, sorted by path and line, one per match; the value is printed nowhere, in the message, the details or the human output. Human output (stderr, which Git shows the user when the hook stops the commit):

  ```text
  The brain's secret scan stopped this commit: 1 key or token in what you're committing.
    sources/text/2026-12-07-mail-from-acme.md:14  slack-token  sha256:4f1c…(64 hex)
  Take the key out of the file, then commit again. A source the brain wrote can't be edited: delete it and capture the message again without the key. If a brain command was making this commit, it has put its files back as they were, so nothing is left to delete: run it again once the key is out of what it read.
  If it isn't a key, allow it: brain secrets allow <fingerprint> --reason "<why>"
  ```

- It reads only; it runs even while a journal waits for `brain recover` and whatever the skills' pin says (the hook must never be stopped by either), and it needs no Git identity. In a brain that isn't a Git work tree → `BRAIN_NOT_GIT`.

**Who meets it, and what is left on disk.** A commit the agent makes itself (a capture written with `note new`, a note it edited) is stopped with its files left as they are, so the key can be taken out, or the source deleted. A commit a brain command makes through its journal (§3.6; `cleanup apply` and `undo`, `factory overview --written`, `sync apply` with review decisions, `source extract`, a workflow write) is stopped the same way, and the command then puts back every file it wrote and removes its journal, as for any refused commit, so nothing of it is left on disk; it fails with the error it gives for a refused commit (`INTERNAL`, `The write failed and was rolled back: …`, `The extract write failed and was rolled back: …` for `source extract`, whose text holds the hook's finding lines and never the value). Running it again once the key is out of what it read is the way through.

**What the session does with a finding** (the skills' words, CC-381): it names the file, the line and the rule, never quotes the line, and offers the two ways out above. An unattended run whose commit the hook stops ends `waiting` (0123 §7): its first sentence says a key or token is in an item it took in, and the next session asks. Nothing is committed with the key, and the item stays for the session. A pulled item's keys are taken out when its source is first written (§5.5, capture-and-review §14.7), so this scan meets only what came in another way.

#### 5.45.3 The hook, installed by `init` and `upgrade`

The hook is a product-owned file in Git's hooks folder of the brain's clone (`git rev-parse --git-path hooks/pre-commit`, so a linked worktree shares its clone's), installed by `brain init` (§5.1 step 6a) and `brain upgrade` (§5.15 step 8a; #550 default 25). Git never commits it, so each computer's clone gets it from that computer's `init` or `upgrade`. Its bytes, LF line endings, mode 755:

```sh
#!/bin/sh
ultimate_brain_hook=secret-scan
if ! command -v brain >/dev/null 2>&1; then
  echo "The brain's secret scan didn't run: the brain command isn't on PATH here. Run brain upgrade in a terminal where it is." >&2
  exit 0
fi
brain secrets scan --brain .
code=$?
if [ "$code" -eq 5 ]; then exit 1; fi
if [ "$code" -ne 0 ]; then
  echo "The brain's secret scan couldn't run (exit $code), so this commit wasn't checked. Run brain upgrade." >&2
fi
exit 0
```

- **It stops a commit only for a finding** (exit 5). A scan that can't run (no `brain` on `PATH`, an older CLI without the command, a broken install) says so and lets the commit through: a scheduled run commits with nobody there, and a hook that failed closed for a missing CLI would stop every run and every command that commits, with no key involved. `brain upgrade` repairs it. Git runs hooks from the top of the working tree, so `--brain .` is the brain.
- **Installing:** the line `ultimate_brain_hook=secret-scan` marks the product's hook. No file there → written (`installed`); the product's hook with other bytes → replaced (`updated`); the same bytes → `unchanged`. Never written over: a pre-commit hook without that line, or a symbolic link or folder at that path (`not_installed`, `hook_exists`); and nothing is written when Git's `core.hooksPath` is set in any configuration (`not_installed`, `hooks_path`), since Git then reads its hooks from that folder, which may serve other repositories. Either adds warning `SECRET_SCAN_NOT_INSTALLED`: `The brain's secret scan isn't on in this clone: <a pre-commit hook of your own is there | Git reads hooks from core.hooksPath>. Add these lines to that pre-commit hook: brain secrets scan --brain . ; [ $? -ne 5 ] || exit 1`.
- **macOS and Windows:** the same file. On Windows, Git for Windows runs hooks with its own `sh`, which finds npm's `brain` shell launcher on `PATH`; the mode bit isn't needed there, and the LF bytes are written as they are (Git never checks a hook out). A brain cloned on another computer gets the hook at its first `brain upgrade` there, as it gets its skills.
- `git commit --no-verify` skips every hook; the brain's skills never pass it.

#### 5.45.4 `secrets allow`

`allow <fingerprint> --reason "<why>"` adds `{ "fingerprint", "reason", "at": <now> }` to `brain.json` `secret_scan.allowed` (replacing an entry with the same fingerprint), validated against brain.schema.json; it writes nothing else, and the skill commits `brain.json`. The skill runs it only after the user says the finding is not a key, with the user's reason. `fingerprint` must be `sha256:` and 64 lowercase hex digits, and `reason` 1 to 200 characters (`USAGE` otherwise). `data` = `{ "fingerprint", "reason", "at" }`.

Errors: `USAGE`, `SECRET_FOUND` (`scan`), `BRAIN_NOT_GIT` (`scan`), `BRAIN_CONFIG_INVALID` (`allow`).
