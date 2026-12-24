import { readFileSync } from "node:fs";

const file = process.env.NATIVE_ANSWERS;
if (!file) throw new Error("NATIVE_ANSWERS must name a run's <agent>/answers.json (run by native/run.mjs or native/results.mjs)");
const recorded = JSON.parse(readFileSync(file, "utf8"));

export default {
  name: `native-${recorded.agent}`,
  level: "answer",
  describe: `one fresh ${recorded.agent} session per case in its caller repo, on the packaged CLI (eval/memory-0.12/native/run.mjs)`,
  run(testCase) {
    const entry = recorded.cases[testCase.id];
    if (!entry) throw new Error(`no session recorded for ${testCase.id}`);
    if (entry.error) throw new Error(entry.error);
    return entry.result;
  },
};
