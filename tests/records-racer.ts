import { runCli } from "../src/cli.ts";
import { setRecordHoldForTests } from "../src/lib/records-lock.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { recordPublication, recordSnapshot } from "../src/lib/sync-pull.ts";
import { testPackageRoot } from "./helpers.ts";

const [kind, brain, home, now, ...rest] = process.argv.slice(2) as [string, string, string, string, ...string[]];
const send = (message: Record<string, unknown>) => new Promise<void>((resolve) => process.send!(message, () => resolve()));
const told = (word: string) => new Promise<void>((resolve) => {
  const heard = (message: unknown) => {
    if (message !== word) return;
    process.off("message", heard);
    resolve();
  };
  process.on("message", heard);
});

setRecordHoldForTests(async (record) => {
  setRecordHoldForTests(undefined);
  await send({ event: "read", record });
  await told("go");
});

try {
  if (kind === "snapshot") {
    await recordSnapshot(brain, JSON.parse(rest[0]!));
    await send({ event: "done", code: 0 });
  } else if (kind === "publication") {
    await recordPublication(brain, new Date(now));
    await send({ event: "done", code: 0 });
  } else {
    setInstalledProductRootForTests(await testPackageRoot());
    const out: string[] = [];
    const code = await runCli([...rest, "--brain", brain, "--now", now, "--json"], {
      io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: () => undefined } }, env: {}, homeDirectory: home,
    });
    await send({ event: "done", code, json: JSON.parse(out.join("")) });
  }
} catch (error) {
  await send({ event: "done", code: -1, error: { code: (error as { code?: string }).code, message: String(error) } });
}
process.disconnect();
