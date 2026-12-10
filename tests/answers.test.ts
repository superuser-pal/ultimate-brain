import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { ANSWERS, answersWorld, recordedAnswer } from "./answers-world.ts";

test("each mode of query and recall answers as recorded before the answer module (CC-502)", async (context) => {
  const { dir, repo } = await answersWorld(context);
  const recorded = JSON.parse(await readFile(join(import.meta.dirname, "fixtures/answers/recorded.json"), "utf8"));
  assert.deepEqual(recorded.map((answer: { args: string[] }) => answer.args), ANSWERS);
  for (const answer of recorded) assert.deepEqual(await recordedAnswer(answer.args, dir, repo), answer, answer.args.join(" "));
});
