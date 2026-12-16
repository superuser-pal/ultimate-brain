import { readFileSync } from "node:fs";
import { join } from "node:path";

export function releasePage(productRoot: string, version: string): string {
  const { repository } = JSON.parse(readFileSync(join(productRoot, "package.json"), "utf8")) as { repository: { url: string } };
  return `${repository.url.replace(/^git\+/, "").replace(/\.git$/, "")}/releases/tag/v${version}`;
}
