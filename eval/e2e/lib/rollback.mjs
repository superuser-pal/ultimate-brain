import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { Ajv2020 } from "ajv/dist/2020.js";

export const SCHEMA_0_21_0 = join(import.meta.dirname, "..", "..", "..", "tests", "fixtures", "brain-0.21.0.schema.json");
export const ROLLBACK_BINDING = { projects: { key_facts: "prop-e2e-key-facts" } };
export const NO_STORE = { UB_SCHEDULE_PLATFORM: "other" };

export function prepNotionSettings(brain) {
  const file = join(brain, "brain.json");
  const config = JSON.parse(readFileSync(file, "utf8"));
  config.notion = { ...config.notion, token: "notion-token", properties: ROLLBACK_BINDING };
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
  return "eval: the token's name and a binding, as 0.22.0 saves them";
}

const valid0210 = () => new Ajv2020({ allErrors: true, strict: false }).compile(JSON.parse(readFileSync(SCHEMA_0_21_0, "utf8")));

const withoutNewer = (config) => {
  const { token: _token, properties: _properties, ...notion } = config.notion ?? {};
  return { ...config, notion };
};

export async function rollbackChecks({ check, cli, brain, git, before }) {
  const valid = valid0210();
  const refusedBefore = !valid(before);
  const head = git(["rev-parse", "HEAD"]);
  const removed = await cli(["notion", "token", "remove"], undefined, NO_STORE);
  const unset = await cli(["config", "unset", "notion.properties"], undefined, NO_STORE);
  const after = JSON.parse(readFileSync(join(brain, "brain.json"), "utf8"));
  const notion = (await cli(["config", "get", "notion"], undefined, NO_STORE)).json?.data?.value ?? null;
  const accepted = valid(after);
  const errors = (valid.errors ?? []).map((e) => `${e.instancePath} ${e.message}`).join("; ");
  git(["add", "brain.json"]);
  git(["commit", "--allow-empty", "-m", "config: remove the Notion settings an earlier version can't read"]);
  const kept = git(["rev-parse", "HEAD~1"]) === head;
  const changed = git(["show", "--name-only", "--format=", "HEAD"]);
  const again = [await cli(["notion", "token", "remove"], undefined, NO_STORE), await cli(["config", "unset", "notion.properties"], undefined, NO_STORE)];
  const same = readFileSync(join(brain, "brain.json"), "utf8") === `${JSON.stringify(after, null, 2)}\n`;
  const outputs = [removed, unset, ...again].map((r) => `${r.stdout}${r.stderr}`).join("\n");
  return [
    check("0.21.0's schema refuses the brain.json 0.22.0 saved", refusedBefore, refusedBefore ? "refused" : "accepted"),
    check("brain notion token remove runs and removes the token's name", removed.json?.ok === true && after.notion?.token === undefined, removed.json?.ok ? `removed: ${removed.json.data.removed}` : removed.json?.error?.code ?? removed.stderr.slice(0, 200)),
    check("brain config unset notion.properties gives back the binding it removed", unset.json?.ok === true && JSON.stringify(unset.json.data.previous) === JSON.stringify(ROLLBACK_BINDING), unset.json?.ok ? JSON.stringify(unset.json.data.previous) : unset.json?.error?.code ?? unset.stderr.slice(0, 200)),
    check("brain config get notion holds neither key", notion !== null && !("token" in notion) && !("properties" in notion), notion === null ? "not read" : Object.keys(notion).join(", ")),
    check("the recovered brain.json passes 0.21.0's schema", accepted, accepted ? "valid" : errors),
    check("every other setting keeps its value", JSON.stringify(after) === JSON.stringify(withoutNewer(before)), "compared with the brain.json before, less the two keys"),
    check("the change is one new commit of brain.json on top of the history", kept && changed === "brain.json", `${kept ? "history kept" : "history rewritten"}; ${changed || "nothing committed"}`),
    check("running the steps again changes nothing", again.every((r) => r.json?.ok === true) && again[0].json.data.removed === false && again[1].json.data.previous === null && same, same ? "no-op" : "brain.json changed"),
    check("no token is in any output", !/ntn_|secret_[A-Za-z0-9]{20}/.test(outputs), "outputs scanned"),
  ];
}
