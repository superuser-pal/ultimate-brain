import type { Warning } from "./command.ts";
import type { ScanProblem } from "./notes.ts";

const KINDS: Readonly<Record<ScanProblem["code"], { reason: string; names: string }>> = {
  UNPARSEABLE: { reason: "frontmatter that can't be parsed", names: "brain lint" },
  NOT_A_NOTE: { reason: "no frontmatter, or no id in it", names: "brain lint" },
  UNREADABLE: { reason: "can't be opened", names: "brain lint" },
  SKIPPED_SYMLINK: { reason: "symbolic links are not followed", names: "brain index --check" },
};

export function leftOutCounts(problems: readonly ScanProblem[]): Warning[] {
  return (Object.keys(KINDS) as ScanProblem["code"][]).flatMap((code) => {
    const count = problems.filter((problem) => problem.code === code).length;
    if (count === 0) return [];
    const { reason, names } = KINDS[code];
    return [{ code, message: `${count} file${count === 1 ? "" : "s"} left out: ${reason}. Run ${names} to see which.` }];
  });
}

export function leftOutPaths(problems: readonly ScanProblem[]): Warning[] {
  return problems.map(({ code, path }) => ({ code, message: `${path}: ${KINDS[code].reason}`, path }));
}
