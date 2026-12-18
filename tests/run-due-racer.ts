import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { runCli } from "../src/cli.ts";
import type { AgentProcess } from "../src/lib/agent-start.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { testPackageRoot } from "./helpers.ts";

const [brain, home, now, host, bin] = process.argv.slice(2) as [string, string, string, string, string];
const send = (message: Record<string, unknown>) => new Promise<void>((resolve) => process.send!(message, () => resolve()));
const told = (word: string) => new Promise<void>((resolve) => {
  const heard = (message: unknown) => {
    if (message !== word) return;
    process.off("message", heard);
    resolve();
  };
  process.on("message", heard);
});
const lockNow = () => readFile(join(brain, "_runs", "lock"), "utf8").catch(() => null);

const agent: AgentProcess = {
  async run() {
    await send({ event: "launched", lock: await lockNow() });
    await told("finish");
    await send({ event: "finishing", lock: await lockNow() });
    return { code: 0, stdout: "Run outcome: complete. Done.\n", stderr: "", timedOut: false };
  },
};

setInstalledProductRootForTests(await testPackageRoot());
const out: string[] = [];
await runCli(["run-due", "--brain", brain, "--now", now, "--json"], {
  io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: () => undefined } },
  env: { PATH: bin, UB_SCHEDULE_PLATFORM: "darwin" }, homeDirectory: home, hostname: host, agentProcess: agent,
  secureStore: { available: true, async prompt() { return { problem: null, copyLeft: null }; }, async read() { return null; }, async presence() { return "missing"; }, async remove() { return { removed: false, message: "" }; } },
  async runDueHold(point) {
    if (point !== "stale-lock-seen") return;
    await send({ event: "seen", lock: await lockNow() });
    await told("go");
  },
});
await send({ event: "done", data: JSON.parse(out.join("")).data, lock: await lockNow() });
process.disconnect();
