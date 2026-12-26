#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { BASE_NOTES, LAYER } from "./translations.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const product = join(here, "../..");
const english = { base: join(product, "eval/search-0.5/make-brain.mjs"), layer: join(product, "eval/retrieval-0.13/make-brain.mjs") };

export function translated(text, pairs) {
  return pairs.reduce((left, [from, to]) => {
    if (!left.includes(from)) throw new Error(`the English generator no longer has: ${from}`);
    return left.replaceAll(from, () => to);
  }, text);
}

export function spanishBase() {
  return translated(readFileSync(english.base, "utf8"), [
    [`fileURLToPath(new URL("../../src/cli.ts", import.meta.url))`, JSON.stringify(join(product, "src/cli.ts"))],
    ...BASE_NOTES,
  ]);
}

export function spanishLayer(baseGenerator) {
  const text = translated(readFileSync(english.layer, "utf8"), [
    [`import { CASES } from "./cases.mjs";\n`, ""],
    [`"./world.mjs"`, JSON.stringify(pathToFileURL(join(here, "world.mjs")).href)],
    [`"yaml"`, JSON.stringify(import.meta.resolve("yaml"))],
    [`const here = dirname(fileURLToPath(import.meta.url));`, `const here = ${JSON.stringify(here)};`],
    [`join(product, "eval/search-0.5/make-brain.mjs"), original`, `${JSON.stringify(baseGenerator)}, original`],
    [`const committedQuestions = readFileSync(join(product, "eval/search-0.5/questions.json"));`,
      `const committedQuestions = readFileSync(questionsAt);\nwriteFileSync(join(out, "questions.json"), committedQuestions);`],
    ...LAYER,
  ]);
  const cases = text.indexOf("const resolveRef");
  if (cases < 0) throw new Error("the English generator no longer has: const resolveRef");
  return `${text.slice(0, cases)}writeFileSync(join(out, "ids.json"), \`\${JSON.stringify(Object.fromEntries(ids), null, 1)}\\n\`);\n`;
}

function main(out, gateOnly) {
  const work = mkdtempSync(join(tmpdir(), "retrieval-0.24-es-"));
  try {
    const base = join(work, "base.mjs");
    writeFileSync(base, spanishBase());
    mkdirSync(out, { recursive: true });
    for (const [name, generator] of gateOnly ? [["es", base]] : [["es", base], ["mixed", english.base]]) {
      const layer = join(work, `${name}.mjs`);
      writeFileSync(layer, spanishLayer(generator));
      execFileSync("node", [layer, join(out, name)], { stdio: "inherit" });
    }
    if (!gateOnly) execFileSync("node", [english.layer, join(out, "en"), "--cases", join(work, "cases.json"), "--answers", join(work, "answers.json")], { stdio: ["ignore", "ignore", "inherit"] });
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = process.argv[2];
  if (!out || out.startsWith("--")) {
    console.error("usage: make-brain.mjs <out-dir> [--gate]");
    process.exit(2);
  }
  main(resolve(out), process.argv.includes("--gate"));
}
