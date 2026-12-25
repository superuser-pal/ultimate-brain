import type { Warning } from "./command.ts";
import type { ScanProblem } from "./notes.ts";
import { staysEnglish } from "../text/language.ts";
import { scanTexts } from "../text/status.ts";

const NAMED_BY: Readonly<Record<ScanProblem["code"], string>> = {
  UNPARSEABLE: "brain lint",
  NOT_A_NOTE: "brain lint",
  UNREADABLE: "brain lint",
  SKIPPED_SYMLINK: staysEnglish("brain index --check"),
};

export function leftOutCounts(problems: readonly ScanProblem[]): Warning[] {
  return (Object.keys(NAMED_BY) as ScanProblem["code"][]).flatMap((code) => {
    const count = problems.filter((problem) => problem.code === code).length;
    if (count === 0) return [];
    return [{ code, message: scanTexts().left_out(count, scanTexts().reasons[code], NAMED_BY[code]) }];
  });
}

export function leftOutPaths(problems: readonly ScanProblem[]): Warning[] {
  return problems.map(({ code, path }) => ({ code, message: `${path}: ${scanTexts().reasons[code]}`, path }));
}
