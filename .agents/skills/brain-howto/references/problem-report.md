# "Report this problem"

The user asks to report something that went wrong with Ultimate Brain ("report this problem", "send this bug"). The CLI builds a report of versions, counts, settings and codes, with no names and no content. Nothing is sent without a yes, and nothing is written in the brain. This page is for the user's own request: a product fault you find yourself follows the rule in the brain's `AGENTS.md`.

1. **Build it:** `brain problem-report --agent <claude|codex> --json`, the agent you are running in. When a command failed, add `--failed "<the command line>"` and `--code <its error code>`.
2. **Show `text` whole,** then ask: "Send this as an issue to the product? The issue is public and appears under your GitHub name. Nothing else is sent." Add nothing to the text and change nothing in it.
3. **After a yes,** by `brain config get settings.gh`:
   - **`on`, and `gh` is signed in:** `gh issue create --repo <repository> --title <title> --label problem-report --body-file -`, with `text` on standard input. If `gh` refuses the label, send it again without `--label`. Give the user the issue's link.
   - **`gh` off, missing or signed out:** with `url_fits` `true`, give `issue_url` to open and submit. Otherwise give `https://github.com/<repository>/issues/new?title=<title, URL-encoded>` and the text to paste into it.
4. **A no:** nothing is sent or kept.

**`REPORT_NOT_SAFE`:** something private is still in the text, so there is no report to send. Name each line and kind of `details` ("line 3: a path, line 9: a name"), never the text, and offer nothing for sending: no link, no shortened copy, no report written by hand.
