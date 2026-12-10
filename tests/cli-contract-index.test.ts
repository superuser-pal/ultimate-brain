import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(root, path), "utf8");

async function indexed(): Promise<Map<string, string>> {
  const rows = [...(await read("spec/cli.md")).matchAll(/^\| (5\.[\d.]+) \| .* \| \[(.+)\]\(cli\/(.+)\) \|$/gm)];
  for (const [, number, label, file] of rows) assert.equal(label, file, `§${number}`);
  assert.equal(new Set(rows.map((row) => row[1])).size, rows.length, "a section number is listed twice");
  return new Map(rows.map((row) => [row[1]!, row[3]!]));
}

test("the index of cli.md names the file of every command section, and no other (CC-505)", async () => {
  const found = new Map<string, string>();
  for (const file of await readdir(join(root, "spec/cli"))) {
    const text = await read(`spec/cli/${file}`);
    assert.ok(text.startsWith("Part of the [CLI contract](../cli.md)"), `${file} doesn't point back to cli.md`);
    const numbers = [...text.matchAll(/^#{3,4} (5\.\d+(?:\.\d+)?) /gm)].map((match) => match[1]!);
    assert.ok(numbers.length > 0, `${file} holds no numbered section`);
    for (const number of numbers) {
      assert.ok(!found.has(number), `§${number} is in ${found.get(number)} and in ${file}`);
      found.set(number, file);
    }
  }
  const byNumber = (map: Map<string, string>) => Object.fromEntries([...map].sort(([a], [b]) => a.localeCompare(b)));
  assert.deepEqual(byNumber(await indexed()), byNumber(found));
});

test("every cli.md §5 reference in the vendored skills, the specs and the source is in the index (CC-505)", async () => {
  const index = await indexed();
  let references = 0;
  for (const dir of [".agents/skills", "spec", "src"]) {
    for (const entry of await readdir(join(root, dir), { recursive: true })) {
      if (!/\.(md|ts)$/.test(entry)) continue;
      for (const [, number] of (await read(join(dir, entry))).matchAll(/cli\.md\)?`? §(5\.\d+(?:\.\d+)?)/g)) {
        references++;
        assert.ok(index.has(number!), `${dir}/${entry}: cli.md §${number}`);
      }
    }
  }
  assert.ok(references > 0);
});
