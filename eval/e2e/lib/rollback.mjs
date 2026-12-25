import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { Ajv2020 } from "ajv/dist/2020.js";

const schemaOf = (version) => join(import.meta.dirname, "..", "..", "..", "tests", "fixtures", `brain-${version}.schema.json`);
export const ROLLBACK_BINDING = { projects: { key_facts: "prop-e2e-key-facts" } };
export const NO_STORE = { UB_SCHEDULE_PLATFORM: "other" };
export const SAVED_BY_0_23_0 = {
  "notion.tasks.properties.agent": "Agent",
  "settings.unattended.max_usd": 5,
  "settings.schedule.catch_up.model": "claude-sonnet-5-5",
  "settings.schedule.weekly_review.model": "claude-opus-5-6",
};
const SAVED_BY_0_22_0 = { "notion.properties": ROLLBACK_BINDING };
const SAVED = { ...SAVED_BY_0_23_0, ...SAVED_BY_0_22_0 };

const parentOf = (config, path) => path.split(".").slice(0, -1).reduce((at, key) => at?.[key], config);
const leafOf = (path) => path.split(".").at(-1);
const valueAt = (config, path) => parentOf(config, path)?.[leafOf(path)];
const readConfig = (brain) => JSON.parse(readFileSync(join(brain, "brain.json"), "utf8"));

export function prepNotionSettings(brain) {
  const config = readConfig(brain);
  config.notion = { ...config.notion, token: "notion-token", tasks: { ...config.notion.tasks, properties: { ...config.notion.tasks?.properties } } };
  config.settings = {
    ...config.settings,
    unattended: { ...config.settings?.unattended },
    schedule: { runner: "system", agent: "claude", model: "claude-sonnet-5-5", catch_up: { at: ["07:30"] }, weekly_review: { at: ["08:00"], days: ["mon"] } },
  };
  for (const [path, value] of Object.entries(SAVED)) parentOf(config, path)[leafOf(path)] = value;
  writeFileSync(join(brain, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  return "eval: the settings 0.22.0 and 0.23.0 save, which an earlier version can't read";
}

const errorsIn = (version, config) => {
  const valid = new Ajv2020({ allErrors: true, strict: false }).compile(JSON.parse(readFileSync(schemaOf(version), "utf8")));
  return valid(config) ? [] : valid.errors.map((e) => `${e.instancePath || "/"} ${e.message}`);
};

const withoutNewer = (before) => {
  const config = structuredClone(before);
  delete config.notion.token;
  for (const path of Object.keys(SAVED)) delete parentOf(config, path)[leafOf(path)];
  return config;
};

const whatRan = (reply) => (reply.json?.ok ? JSON.stringify(reply.json.data) : reply.json?.error?.code ?? reply.stderr.slice(0, 200));

export async function rollbackChecks({ check, cli, brain, git, before }) {
  const commit = (message) => { git(["add", "brain.json"]); git(["commit", "--allow-empty", "-m", message]); };
  const accepted = (version, config, name) => { const errors = errorsIn(version, config); return check(name, errors.length === 0, errors.join("; ") || "valid"); };
  const refused = (version) => { const errors = errorsIn(version, before); return check(`${version}'s schema refuses the brain.json this version saved`, errors.length > 0, errors.length ? "refused" : "accepted"); };
  const unset = async (paths) => { const replies = {}; for (const path of paths) replies[path] = await cli(["config", "unset", path], undefined, NO_STORE); return replies; };
  const removeToken = () => cli(["notion", "token", "remove"], undefined, NO_STORE);

  if (git(["status", "--porcelain", "--", "brain.json"]) !== "") commit("eval: the brain.json this version saved");
  const head = git(["rev-parse", "HEAD"]);
  const newest = await unset(Object.keys(SAVED_BY_0_23_0));
  const for0220 = readConfig(brain);
  const removed = await removeToken();
  const older = await unset(Object.keys(SAVED_BY_0_22_0));
  const after = readConfig(brain);
  const notion = (await cli(["config", "get", "notion"], undefined, NO_STORE)).json?.data?.value ?? null;
  commit("config: remove the settings an earlier version can't read");
  const kept = git(["rev-parse", "HEAD~1"]) === head;
  const changed = git(["show", "--name-only", "--format=", "HEAD"]);
  const again = { token: await removeToken(), ...await unset(Object.keys(SAVED)) };
  const same = readFileSync(join(brain, "brain.json"), "utf8") === `${JSON.stringify(after, null, 2)}\n`;
  const nothingLeft = Object.values(again).every((reply) => reply.json?.ok === true && (reply.json.data.removed ?? reply.json.data.previous ?? false) === false);
  const outputs = [removed, ...Object.values(newest), ...Object.values(older), ...Object.values(again)].map((r) => `${r.stdout}${r.stderr}`).join("\n");
  return [
    refused("0.22.0"),
    refused("0.21.0"),
    ...Object.entries({ ...newest, ...older }).map(([path, reply]) => check(`brain config unset ${path} gives back what it removed`, reply.json?.ok === true && JSON.stringify(reply.json.data.previous) === JSON.stringify(SAVED[path]) && valueAt(after, path) === undefined, whatRan(reply))),
    accepted("0.22.0", for0220, "with 0.23.0's settings removed, the brain.json passes 0.22.0's schema"),
    check("brain notion token remove runs and removes the token's name", removed.json?.ok === true && after.notion?.token === undefined, whatRan(removed)),
    check("brain config get notion holds none of them", notion !== null && !("token" in notion) && !("properties" in notion) && notion.tasks?.properties?.agent === undefined, notion === null ? "not read" : Object.keys(notion).join(", ")),
    accepted("0.21.0", after, "the recovered brain.json passes 0.21.0's schema"),
    check("every other setting keeps its value", JSON.stringify(after) === JSON.stringify(withoutNewer(before)), "compared with the brain.json before, less the removed settings"),
    check("the change is one new commit of brain.json on top of the history", kept && changed === "brain.json", `${kept ? "history kept" : "history rewritten"}; ${changed || "nothing committed"}`),
    check("running the steps again changes nothing", nothingLeft && same, same ? "no-op" : "brain.json changed"),
    check("no token is in any output", !/ntn_|secret_[A-Za-z0-9]{20}/.test(outputs), "outputs scanned"),
  ];
}
