import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

export { BODIES_WITH_AGENT, PLANTED_KEY, programPullChecks, TRUST_CASES } from "./scenario-parts.mjs";

const FOLDER = new URL("./scenarios/", import.meta.url);
const FILE = /^\d{4}-[a-z0-9]+(?:-[a-z0-9]+)*\.mjs$/;

export function scenarioFiles(names) {
  const misnamed = names.filter((name) => !FILE.test(name));
  if (misnamed.length > 0) throw new Error(`eval/e2e/lib/scenarios/ takes files named <4-digit place>-<id>.mjs, not ${misnamed.join(", ")}`);
  return [...names].sort((a, b) => (a < b ? -1 : 1));
}

export async function readScenarios(folder) {
  const modules = await Promise.all(scenarioFiles(readdirSync(fileURLToPath(folder))).map((name) => import(new URL(name, folder).href)));
  const list = modules.flatMap((module) => module.default);
  const repeated = list.map(({ id }) => id).filter((id, index, ids) => ids.indexOf(id) !== index);
  if (repeated.length > 0) throw new Error(`two scenarios have the id ${repeated.join(", ")}`);
  return list;
}

const loaded = await readScenarios(FOLDER);

export function scenarios() {
  return loaded.map((scenario) => ({ ...scenario }));
}
