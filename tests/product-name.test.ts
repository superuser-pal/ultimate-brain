import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { installLine } from "../src/lib/install-line.ts";
import { OLD_PACKAGE, OLD_PRODUCT, PACKAGE, packageOf, PRODUCT, repositoryAddress } from "../src/lib/product-name.ts";
import { notionTokenTexts, secureStoreTexts } from "../src/text/access.ts";
import { pinTexts } from "../src/text/upgrade.ts";

const root = join(import.meta.dirname, "..");
const read = (path: string) => readFile(join(root, path), "utf8");
const scripts = async (path: string) => import(pathToFileURL(join(root, "scripts", path)).href);
const run = promisify(execFile);

test("the program and the package have the names of scripts/product-name.json", async () => {
  const names = JSON.parse(await read("scripts/product-name.json"));
  const manifest = JSON.parse(await read("package.json"));
  const lock = JSON.parse(await read("package-lock.json"));
  assert.deepEqual([PRODUCT, PACKAGE], [names.product, names.package]);
  assert.deepEqual([manifest.name, lock.name, lock.packages[""].name], [names.package, names.package, names.package]);
  assert.deepEqual([manifest.bin, lock.packages[""].bin], [{ brain: "bin/brain.js" }, { brain: "bin/brain.js" }]);
  assert.equal(manifest.description, `${names.product} is your personal context system. It keeps what you know in your brain.`);
  const address = `https://github.com/${names.repository}`;
  assert.deepEqual([repositoryAddress(root), manifest.homepage, manifest.bugs.url], [address, `${address}#readme`, `${address}/issues`]);
  for (const template of ["beta-feedback", "dogfood"]) assert.ok((await read(`.github/ISSUE_TEMPLATE/${template}.md`)).includes(`${names.package} x.y.z`), template);
});

test("a version is under the old package before 0.25.0, and under the new one from its first candidate on", async () => {
  const inScripts = await scripts("product-name.mjs");
  assert.equal(inScripts.OLD_PACKAGE, OLD_PACKAGE);
  for (const [version, name] of [["0.9.0", OLD_PACKAGE], ["0.16", OLD_PACKAGE], ["0.24.0", OLD_PACKAGE], ["0.24.0-rc.3", OLD_PACKAGE], ["0.25.0-rc.1", PACKAGE], ["0.25.0", PACKAGE], ["0.100.0", PACKAGE], ["1.0.0", PACKAGE], ["latest", PACKAGE], ["<version>", PACKAGE]]) {
    assert.deepEqual([packageOf(version!), inScripts.packageOf(version)], [name, name], version);
  }
});

test("the line that says what to install takes the other package out first, on its own line, and never forces", () => {
  assert.equal(installLine("0.25.1", {}), "npm install -g sentina-pcs@0.25.1");
  assert.equal(installLine("0.24.0", {}), "npm uninstall -g sentina-pcs\nnpm install -g ultimate-brain@0.24.0");
  assert.equal(installLine("0.25.0", {}, OLD_PACKAGE), "npm uninstall -g ultimate-brain\nnpm install -g sentina-pcs@0.25.0");
  assert.equal(installLine("0.16", {}, OLD_PACKAGE), "npm install -g ultimate-brain@0.16");
  const byScript = { HOME: "/Users/ada", BRAIN_INSTALL_SCRIPT: "/Users/ada/x/install.sh" };
  assert.equal(installLine("0.24.0", byScript), '/bin/bash "$HOME/x/install.sh" --update 0.24.0', "the script goes back by itself (install.md §8)");
  assert.equal(installLine("0.25.0", byScript, OLD_PACKAGE), 'npm uninstall -g ultimate-brain\n/bin/bash "$HOME/x/install.sh" --update 0.25.0', "what npm put beside it goes first");
});

test("a brain's rules undo an upgrade with the lines brain status gives whole, and never with a version to fill in", async () => {
  const block = await read("templates/brain/AGENTS.md");
  assert.match(block, /Before your first write in a session,.*read `\.agents\/write-path\.md` in full/);
  const undo = /To undo an upgrade: (.+)$/m.exec(await read("templates/brain/.agents/write-path.md"))![1];
  assert.equal(undo, "`git revert <upgrade commit>`, then, one at a time, the lines of `brain status`'s `product.go_back` (`null`: docs/setup.md#going-back-to-an-earlier-version), then `brain lint`.");
});

test("a newer program on an older brain offers upgrade first, then what keeps its skills, in both languages", () => {
  const { en, es } = pinTexts.all;
  assert.equal(en.newer_cli("Head.", "one line"), "Head. Run brain upgrade to install the skills this CLI ships, or keep these skills with one line.");
  assert.equal(es.newer_cli("Inicio.", "una línea"), "Inicio. Ejecuta brain upgrade para instalar las skills que trae la versión instalada, o conserva estas con una línea.");
  assert.equal(en.newer_cli("Head.", "one\ntwo"), "Head. Run brain upgrade to install the skills this CLI ships. To keep these skills instead, run these lines, one at a time:\none\ntwo");
  assert.equal(es.newer_cli("Inicio.", "una\ndos"), "Inicio. Ejecuta brain upgrade para instalar las skills que trae la versión instalada. Si prefieres conservar estas, ejecuta estas líneas, una por una:\nuna\ndos");
});

test("a space that kept its old title is still named, and a saved token keeps its own", () => {
  const { en, es } = notionTokenTexts.all;
  assert.ok(en.notShared(2, "x").includes('("Sentina PCS" in a fresh duplicate, or "Ultimate Brain" in one from before 0.25.0)'));
  assert.ok(es.notShared(2, "x").includes("(«Sentina PCS» en un duplicado recién hecho; en uno anterior a la 0.25.0, «Segundo Cerebro», o «Ultimate Brain» si la plantilla era la inglesa)"));
  assert.deepEqual([secureStoreTexts.all.en.notionLabel, secureStoreTexts.all.es.notionLabel], ["Ultimate Brain: your Notion token", "Ultimate Brain: tu token de Notion"]);
});

test("the old package's last version holds only its message, made from the one value, and no text gives --force", async (context) => {
  const { buildOldPackage, notice } = await scripts("old-package/build.mjs");
  const folder = await mkdtemp(join(tmpdir(), "brain-old-package-"));
  context.after(() => rm(folder, { recursive: true, force: true }));
  buildOldPackage(folder);
  const manifest = JSON.parse(await readFile(join(folder, "package.json"), "utf8"));
  assert.deepEqual([manifest.name, manifest.version, manifest.dependencies, manifest.scripts], ["ultimate-brain", "0.25.0", undefined, undefined]);
  assert.deepEqual(manifest.bin, { "ultimate-brain": "bin/brain.js", brain: "bin/brain.js" });
  const program = join(folder, "bin", "brain.js");
  const said = async (...args: string[]) => run(process.execPath, [program, ...args]).then(() => assert.fail("exit 0"), ({ code, stdout, stderr }) => ({ code, stdout, stderr }));
  const move = "\nnpm uninstall -g ultimate-brain\nnpm install -g sentina-pcs\nbrain upgrade --brain .";
  for (const args of [[], ["--version"], ["status"], ["secrets", "scan", "--brain", "."]]) {
    const { code, stdout, stderr } = await said(...args);
    assert.deepEqual([code, stdout], [3, ""], args.join(" "));
    assert.match(stderr, /^Ultimate Brain is now called Sentina PCS\. Your brain, its settings and its schedule stay as they are\..*\nUltimate Brain ahora se llama Sentina PCS\. Tu cerebro, sus ajustes y su horario se quedan como están\./);
    assert.ok(stderr.endsWith(`${move}\n`), stderr);
  }
  const { code, stdout, stderr } = await said("status", "--json");
  const { error, ...rest } = JSON.parse(stdout);
  assert.deepEqual([code, stderr, rest, error.code], [3, "", { ok: false, command: "status", brain: null, warnings: [] }, "PACKAGE_MOVED"]);
  assert.ok(error.message.endsWith(move));
  assert.equal(JSON.parse((await said("--json")).stdout).command, null);
  const texts = [notice(), await readFile(program, "utf8"), await readFile(join(folder, "README.md"), "utf8")];
  for (const text of texts) {
    assert.doesNotMatch(text, /@[A-Z]+@|--force/);
    assert.ok(text.includes("npm uninstall -g ultimate-brain") && text.includes("npm install -g sentina-pcs"), text);
    assert.match(text, /in your brain's folder/);
    assert.doesNotMatch(text, /brain upgrade(?! --brain \.)/);
  }
  assert.doesNotMatch(notice(), /\n/);
});

test("the live run compares with the last finished version: the old package's until the new one has its own", async () => {
  const { previousRelease } = await import(pathToFileURL(join(root, "eval/e2e/lib/delivery.mjs")).href);
  assert.deepEqual(previousRelease([], "0.25.0-rc.1"), { name: "ultimate-brain", version: "0.24.0" });
  assert.deepEqual(previousRelease(["0.25.0-rc.1"], "0.25.0-rc.1"), { name: "ultimate-brain", version: "0.24.0" });
  assert.deepEqual(previousRelease(["0.25.0-rc.1", "0.25.0", "0.25.1-rc.1"], "0.25.1-rc.1"), { name: "sentina-pcs", version: "0.25.0" });
  assert.deepEqual(previousRelease(["0.25.0", "0.25.1"], "0.25.1"), { name: "sentina-pcs", version: "0.25.0" });
});

test("the skills take the old heading of a linked repo's block, and the block the program writes has the new one", async () => {
  assert.match(await read("src/lib/managed-block.ts"), /^ +`## \$\{PRODUCT\}`,$/m);
  const query = await read("brain/brain-query/SKILL.md");
  assert.ok(/^description: (.+)$/m.exec(query)![1]!.includes(`when a repo's "${PRODUCT}" (or "${OLD_PRODUCT}") block says to ask the brain first`));
  assert.ok(query.includes(`a "${PRODUCT}" block in AGENTS.md, "${OLD_PRODUCT}" before 0.25.0)`));
  assert.ok((await read("brain/brain-query/references/memory.md")).includes(`the repo's "${PRODUCT}" block ("${OLD_PRODUCT}" before 0.25.0) has the recall paragraph`));
});

test("the skills take each name the top page of a space may have, in both languages", async () => {
  const older = `"${OLD_PRODUCT}" or "Segundo Cerebro"`;
  assert.ok((await read("brain/brain-connect-notion/references/connect.md")).includes(`"${PRODUCT}" or, before 0.25.0, ${older}`));
  const pages = (await read("brain/brain-setup/references/notion-token.md")).split(`"${PRODUCT}" in a fresh duplicate; ${older} in one from before 0.25.0)`);
  assert.equal(pages.length, 2);
  const names = await read("brain/brain-setup/references/es.md");
  assert.ok(names.includes(`\n| ${PRODUCT} (a fresh duplicate's top page) | ${PRODUCT} |\n| ${OLD_PRODUCT} (the top page of a duplicate from before 0.25.0) | Segundo Cerebro |\n`));
});

test("the one pair of lines the upgrade skill writes itself is the program's own, the uninstall first, and it goes back with brain status's (CC-747)", async () => {
  const skill = await read("brain/brain-setup/references/own-skills.md");
  const given = (version: string, installed?: string) => installLine(version, {}, installed).split("\n").map((line) => `\`${line}\``).join(", then ");
  assert.ok(skill.includes(`is from before 0.25.0, under the program's old name: the lines are ${given("latest", OLD_PACKAGE)}`));
  const undo = /^\*\*Undo it:\*\* .+$/m.exec(skill)![0];
  assert.ok(undo.startsWith("**Undo it:** `git revert <upgrade commit>`, then, one at a time, the lines of `brain status`'s `product.go_back`, then `brain lint`. Read them after the revert"));
  assert.doesNotMatch(undo, /npm |previous_cli|product\.install/);
});
