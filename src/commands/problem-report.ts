import { readFile } from "node:fs/promises";
import { homedir } from "node:os";

import type { Command } from "../lib/command.ts";
import { BrainError, EXIT_CODES } from "../lib/errors.ts";
import { readStdin } from "../lib/input.ts";
import { brainTerms, redactText, scanText, type PrivateTerms, type ScanHit } from "../lib/private-scan.ts";
import { fixedText, problemReport, problemReportTitle, repositoryOf } from "../lib/problem-report.ts";
import { reportCheckTexts } from "../text/remaining.ts";

export { reduceCommand } from "../lib/problem-report.ts";

export const URL_LIMIT = 8000;

function refuse(hits: readonly ScanHit[]): never {
  const say = reportCheckTexts();
  const summary = hits.slice(0, 5).map((hit) => say.hit(hit.line, hit.kind)).join(", ");
  throw new BrainError("REPORT_NOT_SAFE", say.not_safe(summary, hits.length - 5), hits);
}

export const problemReportCommand: Command = {
  name: "problem-report",
  usage: "brain problem-report --agent <claude|codex> [--failed \"<command line>\"] [--code <ERROR_CODE>] | --check <file|-> [--json]",
  summary: "Build the problem report for \"report this problem\", redacted and refused when anything private is left; --check runs only the refusing pass on a text. Sends nothing.",
  options: { agent: "string", failed: "string", code: "string", check: "string" },
  maxPositionals: 0,
  needsBrain: true,
  async run(context) {
    const { args, brain, environment } = context;
    const home = environment.homeDirectory ?? homedir();
    const terms: PrivateTerms = await brainTerms(brain!.root, brain!.config, home);
    const fixed = await fixedText();
    const check = args.options.check as string | undefined;
    if (check !== undefined) {
      if (["agent", "failed", "code"].some((option) => args.options[option] !== undefined)) throw new BrainError("USAGE", "--check takes only a file, or - for standard input");
      let text: string;
      try {
        text = check === "-" ? await (environment.stdin?.read(1 << 20, 10_000) ?? readStdin()) : await readFile(check, "utf8");
      } catch (error) {
        throw new BrainError("INPUT_UNREADABLE", `Cannot read ${check}: ${error instanceof Error ? error.message : String(error)}`);
      }
      const hits = scanText(text, terms, fixed);
      if (hits.length > 0) refuse(hits);
      return { data: { safe: true }, human: reportCheckTexts().nothing_private };
    }
    const agent = args.options.agent as string | undefined;
    if (agent !== "claude" && agent !== "codex") throw new BrainError("USAGE", "problem-report needs --agent claude or --agent codex");
    const code = args.options.code as string | undefined;
    if (code !== undefined && !Object.hasOwn(EXIT_CODES, code)) throw new BrainError("USAGE", `--code needs one of the CLI's error codes (spec/cli.md §3.5), not ${code}`);
    const raw = await problemReport(context, agent, args.options.failed as string | undefined, code);
    const text = redactText(raw, terms, fixed);
    const hits = scanText(text, terms, fixed);
    if (hits.length > 0) refuse(hits);
    const title = problemReportTitle(agent, code);
    const repository = repositoryOf();
    const issueUrl = `https://github.com/${repository}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(text)}`;
    return {
      data: { text, title, label: "problem-report", repository, issue_url: issueUrl, url_fits: issueUrl.length <= URL_LIMIT },
      human: text,
    };
  },
};
