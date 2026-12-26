import { readFileSync } from "node:fs";
import { join } from "node:path";

const READ_ONLY: ReadonlySet<string> = new Set(["cat", "cd", "echo", "grep", "head", "jq", "ls", "tail", "wc"]);

const offer = readFileSync(join(import.meta.dirname, "..", "spec", "weekly-review.md"), "utf8").split("\n").find((line) => line.includes("**The tools it may use**"))!;
const LISTED = [...offer.split("CC-255")[0]!.matchAll(/`Bash\(([^`]+):\*\)`/g)].map((match) => match[1]!);

function quotedOut(command: string): string {
  const [first, ...rest] = command.split("\n");
  const word = /<<'(\w+)'/.exec(first!)?.[1];
  const read = word !== undefined && rest.at(-1) === word ? first!.replace(/<<'\w+'/, "") : command;
  return read.replace(/'[^']*'/g, "Q").replace(/"([^"$`]*)"/g, "Q");
}

export function refusedInRun(command: string, files: string): boolean {
  const plain = quotedOut(command);
  if (/[$`]/.test(plain)) return true;
  return plain.split(/&&|\|\||[;|\n]/).some((part) => {
    const targets = [...part.matchAll(/(?<!\d)>>?\s*(\S+)/g)].map((match) => match[1]!);
    if (targets.some((target) => !target.startsWith(`${files}/`))) return true;
    const [name = ""] = part.trim().split(/\s+/);
    return !LISTED.includes(name) && !READ_ONLY.has(name);
  });
}
