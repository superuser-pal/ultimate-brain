import { readFileSync } from "node:fs";

import { Ajv2020, type ErrorObject, type ValidateFunction } from "ajv/dist/2020.js";

const SCHEMA_DIR = new URL("../../spec/schemas/", import.meta.url);

type JsonObject = Record<string, any>;

export interface SchemaSet {
  note: ValidateFunction;
  proposal: ValidateFunction;
  brain: ValidateFunction;
  skillsSnapshot: ValidateFunction;
  skillsLock: ValidateFunction;
  linkKit: ValidateFunction;
  skillBaseline: ValidateFunction;
  migrationRecord: ValidateFunction;
  migrationInput: ValidateFunction;
  notionSnapshot: ValidateFunction;
  workflow(def: string): ValidateFunction;
  assistant(def: string): ValidateFunction;
  weekly(def: string): ValidateFunction;
  agreed: ValidateFunction;
  connected(def: string): ValidateFunction;
  knownKeys(type: string): ReadonlySet<string> | undefined;
}

export const KNOWLEDGE_TYPES: ReadonlySet<string> = new Set([
  "domain", "area", "goal", "project", "person", "org", "meeting", "decision", "question", "concept", "reference", "memory",
]);

let cached: SchemaSet | undefined;

export function loadSchemas(): SchemaSet {
  if (cached !== undefined) return cached;
  const read = (name: string): JsonObject => JSON.parse(readFileSync(new URL(name, SCHEMA_DIR), "utf8"));
  const note = read("note.schema.json");
  const proposal = read("proposal.schema.json");
  const brain = read("brain.schema.json");
  const skillsSnapshot = read("skills-snapshot.schema.json");
  const skillsLock = read("skills-lock.schema.json");
  const linkKit = read("link-kit.schema.json");
  const skillBaseline = read("skill-baseline.schema.json");
  const migrationRecord = read("migration-record.schema.json");
  const workflow = read("workflow.schema.json");
  const assistant = read("assistant.schema.json");
  const weekly = read("weekly.schema.json");
  const agreed = read("agreed.schema.json");
  const connected = read("connected.schema.json");
  const notionSnapshot = read("notion-snapshot.schema.json");

  const ajv = new Ajv2020({ allErrors: true, strict: false });
  ajv.addSchema(note);
  ajv.addSchema(proposal);
  ajv.addSchema(brain);
  ajv.addSchema(skillsSnapshot);
  ajv.addSchema(skillsLock);
  ajv.addSchema(linkKit);
  ajv.addSchema(skillBaseline);
  ajv.addSchema(migrationRecord);
  ajv.addSchema(workflow);
  ajv.addSchema(assistant);
  ajv.addSchema(weekly);
  ajv.addSchema(agreed);
  ajv.addSchema(connected);
  ajv.addSchema(notionSnapshot);

  const keys = (schema: JsonObject | undefined): string[] => [
    ...Object.keys(schema?.properties ?? {}),
    ...(Array.isArray(schema?.allOf) ? (schema.allOf as JsonObject[]).flatMap((part) => Object.keys(part.properties ?? {})) : []),
  ];
  const known = new Map<string, Set<string>>();
  for (const type of [...KNOWLEDGE_TYPES, "source", "view"]) {
    const set = new Set([...keys(note), ...keys(note.$defs?.[type])]);
    if (KNOWLEDGE_TYPES.has(type)) for (const key of keys(note.$defs?.knowledge)) set.add(key);
    known.set(type, set);
  }
  known.set("proposal", new Set(keys(proposal)));

  cached = {
    note: ajv.getSchema(note.$id)!,
    proposal: ajv.getSchema(proposal.$id)!,
    brain: ajv.getSchema(brain.$id)!,
    skillsSnapshot: ajv.getSchema(skillsSnapshot.$id)!,
    skillsLock: ajv.getSchema(skillsLock.$id)!,
    linkKit: ajv.getSchema(linkKit.$id)!,
    skillBaseline: ajv.getSchema(skillBaseline.$id)!,
    migrationRecord: ajv.getSchema(migrationRecord.$id)!,
    migrationInput: ajv.getSchema(`${migrationRecord.$id}#/$defs/input`)!,
    notionSnapshot: ajv.getSchema(notionSnapshot.$id)!,
    workflow: (def) => ajv.getSchema(`${workflow.$id}#/$defs/${def}`)!,
    assistant: (def) => ajv.getSchema(`${assistant.$id}#/$defs/${def}`)!,
    weekly: (def) => ajv.getSchema(`${weekly.$id}#/$defs/${def}`)!,
    agreed: ajv.getSchema(agreed.$id)!,
    connected: (def) => ajv.getSchema(`${connected.$id}#/$defs/${def}`)!,
    knownKeys: (type) => known.get(type),
  };
  return cached;
}

export function describeErrors(errors: readonly ErrorObject[] | null | undefined): string[] {
  const messages = (errors ?? [])
    .filter((error) => !["if", "anyOf", "allOf", "oneOf"].includes(error.keyword))
    .map((error) => {
      const where = error.instancePath === "" ? "frontmatter" : error.instancePath.slice(1).replaceAll("/", ".");
      if (error.keyword === "required") return `${where}: missing ${String(error.params.missingProperty)}`;
      if (error.keyword === "not") return `${where}: has a field this type must not have`;
      return `${where}: ${error.message ?? error.keyword}`;
    });
  return [...new Set(messages)];
}
