import type { Command, CommandContext } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { atomicWriteFile } from "../lib/fs-safe.ts";
import { isRecord, readJsonInput } from "../lib/input.ts";
import { checkNotionSpace } from "../lib/notion-check.ts";
import { checkAgainstNotion, clearRefusal, databaseIds, NOTION_API, NOTION_TOKEN_NAME, notionTokenItem, storeFor, testApi } from "../lib/notion-token.ts";
import { describeErrors, loadSchemas } from "../lib/schemas.ts";
import { copyLeftMessage, SignInUnconfirmed, type PromptResult } from "../lib/secure-store.ts";
import { notionTokenTexts } from "../text/access.ts";

const checkCommand: Command = {
  name: "notion check",
  usage: "brain notion check --input <file|-> [--remove <page>.<tab|view>]... [--json]",
  summary: "Report where a snapshot of a Notion space differs from the product's design, what that holds back, and what in it is yours.",
  options: { input: "string", remove: "list" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain }) {
    const input = await readJsonInput(args.options.input as string | undefined, "notion check");
    const data = checkNotionSpace(input, brain!.config, (args.options.remove as string[] | undefined) ?? []);
    return { data, human: `${data.lines.length === 0 ? notionTokenTexts().matches : data.lines.join("\n")}\n` };
  },
};

function refusedMessage(pasted: PromptResult): string {
  const told = notionTokenTexts();
  if (pasted.problem === "top-page-not-shared") return told.notShared(Array.isArray(pasted.details?.unreached) ? pasted.details.unreached.length : 0, told.stillInUse);
  const why: Readonly<Record<string, string>> = told.whyRefused;
  return told.notUsable(why[pasted.problem!] ?? String(pasted.problem), told.stillInUse);
}

const envOf = (context: CommandContext) => context.environment.env ?? process.env;

async function writeNotionToken(context: CommandContext, saved: boolean): Promise<void> {
  const config = context.brain!.config;
  const notion = isRecord(config.notion) ? { ...config.notion } : {};
  if (saved) notion.token = NOTION_TOKEN_NAME;
  else if (notion.token === undefined) return;
  else delete notion.token;
  const next = { ...config, notion };
  const schemas = loadSchemas();
  if (!schemas.brain(next)) throw new BrainError("BRAIN_CONFIG_INVALID", `notion.token would make brain.json invalid: ${describeErrors(schemas.brain.errors).join("; ")}`);
  await atomicWriteFile(context.brain!.root, "brain.json", `${JSON.stringify(next, null, 2)}\n`);
}

const tokenSetCommand: Command = {
  name: "notion token set",
  usage: "brain notion token set",
  summary: "In a terminal of your own: save your Notion integration's token in this computer's secure store, once it reaches your brain's top page, for the brain's own Notion reads and property writes. Running it again replaces it.",
  options: {},
  maxPositionals: 0,
  needsBrain: true,
  async run(context) {
    const root = context.brain!.root;
    const env = envOf(context);
    if (testApi(env) !== null) throw new BrainError("NOTION_TEST_API_SET", "brain notion token set doesn't run while UB_TEST_NOTION_API is set: a token is checked only with Notion itself, never sent to a test address. Unset it and run the command again.");
    const databases = databaseIds(context.brain!.config);
    if (databases.length === 0) throw new BrainError("USAGE", 'Connect the brain to Notion first: say "connect the brain to Notion".');
    const base = context.environment.notionApi ?? NOTION_API;
    const store = storeFor(env, context.environment.secureStore);
    if (!store.available) throw new BrainError("SECRET_STORE_UNAVAILABLE", notionTokenTexts().noStore);
    const terminal = context.environment.terminal ?? (process.stdin.isTTY === true && process.stdout.isTTY === true);
    if (!terminal) throw new BrainError("NOT_A_TERMINAL", notionTokenTexts().ownTerminal);
    const item = notionTokenItem(root);
    let read = 0;
    let pasted: PromptResult;
    try {
      pasted = await store.prompt(item, async (value) => {
        const checked = await checkAgainstNotion(base, value, databases);
        read = checked.read;
        return checked.refusal;
      });
    } catch (error) {
      if (error instanceof BrainError) throw error;
      throw new BrainError("SECRET_STORE_UNAVAILABLE", error instanceof SignInUnconfirmed ? error.message : notionTokenTexts().notSaved(error instanceof Error ? error.message : String(error)));
    }
    const copyLeft = pasted.copyLeft === null ? null : copyLeftMessage(pasted.copyLeft, item);
    if (pasted.problem !== null) {
      const message = refusedMessage(pasted);
      throw new BrainError("INPUT_INVALID", copyLeft === null ? message : `${message} ${copyLeft}`, { reason: pasted.problem, ...(pasted.problem === "top-page-not-shared" ? { unreached: pasted.details?.unreached ?? [] } : {}) });
    }
    await writeNotionToken(context, true);
    await clearRefusal(root);
    return {
      data: { name: NOTION_TOKEN_NAME, state: "saved", databases: read },
      warnings: copyLeft === null ? [] : [{ code: "SIGN_IN_COPY_LEFT", message: copyLeft }],
      human: notionTokenTexts().saved,
    };
  },
};

const tokenRemoveCommand: Command = {
  name: "notion token remove",
  usage: "brain notion token remove [--json]",
  summary: "Delete this computer's saved Notion token and stop using one: the brain reads and writes Notion through your agent, as before.",
  options: {},
  maxPositionals: 0,
  needsBrain: true,
  async run(context) {
    const root = context.brain!.root;
    const store = storeFor(envOf(context), context.environment.secureStore);
    const result = store.available ? await store.remove(notionTokenItem(root)) : { removed: false as const, message: "" };
    if (result.removed === "refused") throw new BrainError("SECRET_STORE_UNAVAILABLE", notionTokenTexts().notDeleted(result.message));
    await writeNotionToken(context, false);
    await clearRefusal(root);
    return { data: { name: NOTION_TOKEN_NAME, removed: result.removed }, human: result.removed ? notionTokenTexts().removed : notionTokenTexts().noneSaved };
  },
};

export const NOTION_COMMANDS: readonly Command[] = [checkCommand, tokenSetCommand, tokenRemoveCommand];
