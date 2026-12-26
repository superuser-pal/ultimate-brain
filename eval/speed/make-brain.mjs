#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

import { speedNotes } from "./notes.mjs";

const [out, countText] = process.argv.slice(2);
if (out === undefined || countText === undefined) {
  console.error("Usage: node eval/speed/make-brain.mjs <new folder> <notes>");
  process.exit(2);
}
if (existsSync(out) && readdirSync(out).length > 0) {
  console.error(`${out} exists and isn't empty`);
  process.exit(2);
}
const { files, suppressions, numbers, asked } = speedNotes(Number(countText));
const bin = resolve(import.meta.dirname, "../../bin/brain.js");
const brain = (...args) => execFileSync(process.execPath, [bin, ...args, "--now", "2026-12-24T12:00:00Z"], { stdio: ["ignore", "ignore", "inherit"] });
const git = (...args) => execFileSync("git", ["-C", out, "-c", "user.name=Sam Ortiz", "-c", "user.email=sam@studio.example", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...args], { stdio: ["ignore", "ignore", "inherit"] });
const write = (path, text) => {
  const file = join(out, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};

brain("init", out, "--owner", "Sam Ortiz");
for (const [path, text] of files) write(path, text);
for (const [path, record] of suppressions) write(path, `${JSON.stringify(record, null, 2)}\n`);
write(".speed-brain.json", `${JSON.stringify(asked)}\n`);
brain("status-line", "on", "--agent", "codex", "--brain", out);
brain("index", "--brain", out);
git("add", "-A");
git("commit", "-qm", "Synthetic brain");
const bytes = [...files.values()].reduce((sum, text) => sum + Buffer.byteLength(text), 0);
console.log(JSON.stringify({ notes: files.size, megabytes: Number((bytes / 1e6).toFixed(1)), numbers }));
