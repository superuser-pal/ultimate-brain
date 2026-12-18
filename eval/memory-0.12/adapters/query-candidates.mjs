import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const CLI = fileURLToPath(new URL("../../../src/cli.ts", import.meta.url));
const TYPES = "area,goal,project,person,org,meeting,decision,question,concept,reference,source,memory";
const LIMIT = 10;

export default {
  name: "query-candidates",
  level: "retrieval",
  describe: `brain query --candidates <question> --limit ${LIMIT} --types ${TYPES} --repo <caller folder>`,
  run(testCase, env) {
    const started = process.hrtime.bigint();
    const stdout = execFileSync("node", [CLI, "query", "--candidates", testCase.question, "--limit", String(LIMIT), "--types", TYPES, "--repo", env.callerDir, "--json"], {
      env: { ...process.env, BRAIN_DIR: env.brain }, encoding: "utf8",
    });
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    const candidates = JSON.parse(stdout).data.candidates.map((c) => ({
      id: c.id,
      labels: [
        ...(c.lifecycle === "archived" || c.assessment === "superseded" ? ["superseded"] : []),
        ...(c.confidence === "inferred" ? ["inferred"] : []),
        ...(c.assessment === "contested" ? ["contested"] : []),
        ...(c.lifecycle === "draft" ? ["draft"] : []),
      ],
    }));
    return { candidates, output: stdout, cost: { phase: "later", bytes: Buffer.byteLength(stdout, "utf8"), ms } };
  },
};
