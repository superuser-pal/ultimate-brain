import { execFileSync } from "node:child_process";
import { dirname } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkPreparedEdit } from "../eval/e2e/lib/prepared-edit.mjs";

test("two Inbox receipts apply one prepared project fact and replay leaves its commit intact", () => {
  const entry = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
  checkPreparedEdit((root, args) => JSON.parse(execFileSync(process.execPath, ["--experimental-strip-types", entry, ...args, "--brain", root, "--json"], { encoding: "utf8", cwd: dirname(root) })));
});
