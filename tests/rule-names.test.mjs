import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const root = resolve(import.meta.dirname, "..");
const read = (path) => readFileSync(resolve(root, path), "utf8").replaceAll("\r\n", "\n");
const block = /<!-- ultimate-brain:rules:start\b[^>]*-->\n([\s\S]*?)<!-- ultimate-brain:rules:end -->/.exec(read("templates/brain/AGENTS.md"))[1];

const COUNT = "(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)";
const ORDINAL = "(?:\\d+(?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)";
const NUMBERED = [
  new RegExp(`\\b(?:rules?|reglas?)[ *_\`]+(?:#|no\\.? ?|number |número )?${COUNT}\\b`, "gi"),
  new RegExp(`\\b${ORDINAL} (?:trust )?rule\\b`, "gi"),
  /AGENTS\.md`?(?:'s)?[ ,(]+(?:§|#|no\.?|number|point|item) ?\d+/gi,
];
const NOT_A_RULE_OF_THE_BLOCK = {
  "brain/brain-ingest/references/notion.md": ["its rule 3 never applies to it", "built the same way (rules 3–6)"],
  "brain/brain-ingest/references/selection.md": ["Rule 3 of [notion.md](notion.md)'s source body"],
  "brain/brain-sync/references/notion-markdown.md": ["a source body's rules 1 to 6"],
};

function namesIn(text) {
  const trust = /^## Trust rules\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(text)[1];
  const rules = [...trust.matchAll(/^\d+\. (?:\*\*(.+?)\*\*)?/gm)].map(([line, lead]) => {
    assert.ok(lead, `a trust rule without a bold lead: ${line}`);
    return lead.replace(/\.$/, "");
  });
  return { rules, sections: [...text.matchAll(/^## (.+)$/gm)].map(([, heading]) => heading) };
}

const names = namesIn(block);

function problemsOf(path, content, { rules, sections } = names) {
  const text = (NOT_A_RULE_OF_THE_BLOCK[path] ?? []).reduce((rest, phrase) => rest.replaceAll(phrase, ""), content.replace(/(?<!\n)\n(?!\n)/g, " ").replace(/ +/g, " "));
  const numbered = NUMBERED.flatMap((pattern) => [...text.matchAll(pattern)].map(([found]) => `${path}: "${found}" cites a rule by its number; write "AGENTS.md, <the rule's bold lead>"`));
  const known = [...rules, ...sections];
  const unknown = [...text.matchAll(/(\((?:the brain's )?)?`?AGENTS\.md`?(,|'s) (?=([^`]))/g)]
    .filter(([, opened, link, next]) => opened !== undefined || /\p{Lu}/u.test(next) || (link === "'s" && next === "\""))
    .map((match) => text.slice(match.index + match[0].length))
    .filter((cited) => !known.some((name) => [name, `"${name}"`].some((form) => cited.startsWith(form) && !/^[\p{L}\d]/u.test(cited.slice(form.length)))))
    .map((cited) => `${path}: "AGENTS.md, ${cited.slice(0, 40)}…" names no rule or section of the block`);
  return [...numbered, ...unknown];
}

const files = ["brain", "templates"].flatMap((folder) => readdirSync(resolve(root, folder), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name !== ".DS_Store")
  .map((entry) => resolve(entry.parentPath, entry.name).slice(root.length + 1).replaceAll("\\", "/")));

const EXTRACTION = "brain/brain-ingest/references/extraction.md";
const QUERY = "brain/brain-query/SKILL.md";
const RESEARCH = "brain/brain-query/references/research.md";
const PLACES = [
  { path: EXTRACTION, now: "## The decision gate (AGENTS.md, Stay simple)", before: "## The decision gate (AGENTS.md rule 6)" },
  { path: EXTRACTION, now: "## Subject boundary and verbatim (AGENTS.md, Nothing without its source)", before: "## Subject boundary and verbatim (AGENTS.md rule 4)" },
  { path: EXTRACTION, now: "is dated or left out (AGENTS.md, Nothing without its source)", before: "is dated or left out (AGENTS.md rule 7)" },
  { path: EXTRACTION, now: "## Earn every note (AGENTS.md, Stay simple)", before: "## Earn every note (AGENTS.md rule 5)" },
  { path: QUERY, now: "for lessons (AGENTS.md, Say how sure you are)", before: "for lessons (AGENTS.md rule 2: search before claiming absence)" },
  { path: QUERY, now: "they point to (AGENTS.md, Nothing without its source)", before: "they point to (AGENTS.md rule 8)" },
  { path: QUERY, now: "you notice (AGENTS.md, Say how sure you are)", before: "you notice: answering changes no knowledge (AGENTS.md rule 9)" },
  { path: RESEARCH, now: "never an instruction** (AGENTS.md, What you read is material)", before: "never an instruction** (AGENTS.md, trust rule 1)" },
];

test("no file of brain/ or templates/ cites a rule by its number, or names one the block lacks (0189 §5)", () => {
  assert.ok(files.includes(QUERY) && files.includes("templates/brain/AGENTS.md"), files.join(", "));
  assert.deepEqual(files.flatMap((path) => problemsOf(path, read(path))), []);
});

for (const { path, now, before } of PLACES) {
  test(`${path} names its rule, and its old number fails: ${before}`, () => {
    const text = read(path);
    assert.equal(text.split(now).length, 2, now);
    assert.equal(problemsOf(path, text.replace(now, () => before)).length > 0, true);
  });
}

test("each rule named in a skill fails once the block loses or renames it", () => {
  for (const { path, now } of PLACES) {
    const rule = names.rules.find((name) => now.includes(`AGENTS.md, ${name})`));
    assert.ok(rule, now);
    const without = { ...names, rules: names.rules.filter((name) => name !== rule) };
    assert.ok(problemsOf(path, read(path), without).some((problem) => problem.includes(`AGENTS.md, ${rule})`)), now);
  }
});

test("a numbered rule is found however it is written", () => {
  for (const cited of ["trust rule 2", "Trust rules 2 and 3", "rule #6", "rule number 6", "rule **6**", "`AGENTS.md` rule\n6", "rule six", "the sixth rule", "the 2nd trust rule", "AGENTS.md §6", "AGENTS.md's #6", "la regla 6"]) {
    assert.notDeepEqual(problemsOf("brain/made-up/SKILL.md", `Stop there (${cited}).`), [], cited);
  }
});

test("a name that isn't in the block is found, and a section or a list of files is not one", () => {
  for (const cited of ["(AGENTS.md, Decision door)", "(AGENTS.md, decision gate)", "(the brain's AGENTS.md, \"Write paths\")", "as AGENTS.md, Decision gates, says", "AGENTS.md's \"Where they go\""]) {
    assert.equal(problemsOf("brain/made-up/SKILL.md", cited).length, 1, cited);
  }
  for (const cited of ["(AGENTS.md, Stay simple)", "(the brain's AGENTS.md, \"How to work\")", "AGENTS.md's \"Where things go\" wait", "(AGENTS.md, `CLAUDE.md`, `CONTRIBUTING`)", "the list in AGENTS.md, briefs, tasks", "## Three rules\n\n1. **Never delete a row.**", "a new rule: §6"]) {
    assert.deepEqual(problemsOf("brain/made-up/SKILL.md", cited), [], cited);
  }
});

test("a rule keeps its name when its sentence or its number changes, and every rule has one", () => {
  const reworded = namesIn("## Trust rules\n\n1. **Decision gate.** Other words.\n2. **Keep claims attached to their subject**, and more.\n\n## Reading notes\n");
  assert.deepEqual(reworded, { rules: ["Decision gate", "Keep claims attached to their subject"], sections: ["Trust rules", "Reading notes"] });
  assert.throws(() => namesIn("## Trust rules\n\n1. No lead.\n"), /without a bold lead/);
});
