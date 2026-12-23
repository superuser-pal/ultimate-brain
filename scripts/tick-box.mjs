import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fail, ROOT, tryCommand } from "./common.mjs";

const USAGE = "Usage: node scripts/tick-box.mjs <PR> '<text of the box>' '<evidence>' ['<text of another box>' '<evidence>' …]";
const OPEN_BOX = /^[ \t]*- \[ \][^\r\n]*/gm;
const LINE_BREAK = /[\r\n\p{Zl}\p{Zp}]/u;

function pullEndpoint(pr) {
  const { repository } = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8"));
  const [, name] = /github\.com\/([^/]+\/[^/]+?)(?:\.git)?$/.exec(repository.url);
  return `repos/${name}/pulls/${pr}`;
}

function readDescription(endpoint) {
  const result = tryCommand("gh", ["api", endpoint]);
  if (!result.ok) return { problem: `cannot read the description: ${result.message}` };
  try {
    const { body } = JSON.parse(result.stdout);
    return typeof body === "string" && body.trim() !== "" ? { body } : { problem: "the description reads as empty" };
  } catch {
    return { problem: "cannot read the description: GitHub's reply is not JSON" };
  }
}

function writeDescription(endpoint, body) {
  return tryCommand("gh", ["api", "--method", "PATCH", endpoint, "--input", "-"], { input: JSON.stringify({ body }), stdio: ["pipe", "pipe", "pipe"] });
}

function tickBox(body, text, evidence) {
  const matches = [...body.matchAll(OPEN_BOX)].filter(([line]) => line.includes(text));
  if (matches.length === 0) return { problem: `no open box holds "${text}"` };
  if (matches.length > 1) return { problem: `${matches.length} open boxes hold "${text}"; use text that only one holds, or tick the longer one first:\n${matches.map(([line]) => line).join("\n")}` };
  const [{ 0: line, index }] = matches;
  const ticked = `${line.replace("- [ ]", "- [x]")} — ${evidence}`;
  return { ticked, body: body.slice(0, index) + ticked + body.slice(index + line.length) };
}

function tickBoxes(body, boxes) {
  const change = { body, ticked: [] };
  for (const { text, evidence } of boxes) {
    const { problem, ticked, body: next } = tickBox(change.body, text, evidence);
    if (problem !== undefined) return { problem };
    change.body = next;
    change.ticked.push(ticked);
  }
  return change;
}

function run(pr, boxes) {
  const refuse = (problem) => fail(`#${pr}: nothing written: ${problem}`);
  for (const { text, evidence } of boxes) {
    if (evidence === "") return refuse(`the evidence is empty for "${text}"`);
    if (LINE_BREAK.test(evidence)) return refuse(`the evidence holds a line break for "${text}"`);
  }
  const endpoint = pullEndpoint(pr);
  const before = readDescription(endpoint);
  if (before.problem !== undefined) return refuse(before.problem);
  const change = tickBoxes(before.body, boxes);
  if (change.problem !== undefined) return refuse(change.problem);
  const again = readDescription(endpoint);
  if (again.problem !== undefined) return refuse(again.problem);
  if (again.body !== before.body) return refuse("the description changed since it was read; run it again");
  const written = writeDescription(endpoint, change.body);
  if (!written.ok) return fail(`#${pr}: the write failed, so read the description on GitHub before trying again: ${written.message}`);
  const after = readDescription(endpoint);
  if (after.problem !== undefined) return fail(`#${pr}: written, but not checked: ${after.problem}`);
  if (after.body !== change.body) return fail(`#${pr}: the description reads back differently from what was written; read it on GitHub before trying again`);
  process.stdout.write(`#${pr}: ticked\n${change.ticked.join("\n")}\n`);
}

const [pr, ...rest] = process.argv.slice(2);
const boxes = [];
for (let index = 0; index < rest.length; index += 2) boxes.push({ text: rest[index].trim(), evidence: rest[index + 1]?.trim() });
if (!/^[1-9]\d*$/.test(pr ?? "") || boxes.length === 0 || boxes.some(({ text, evidence }) => text === "" || evidence === undefined)) fail(USAGE);
else run(pr, boxes);
