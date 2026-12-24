import type { Command, CommandContext } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { atomicWriteFile } from "../lib/fs-safe.ts";
import { isRecord, readJsonInput } from "../lib/input.ts";
import { checkNotionSpace } from "../lib/notion-check.ts";
import { checkAgainstNotion, clearRefusal, databaseIds, NOTION_API, NOTION_TOKEN_NAME, notionTokenItem, storeFor, testApi } from "../lib/notion-token.ts";
import { describeErrors, loadSchemas } from "../lib/schemas.ts";
import { copyLeftMessage, SignInUnconfirmed, type PromptResult } from "../lib/secure-store.ts";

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
    return { data, human: `${data.lines.length === 0 ? "The Notion space matches the design." : data.lines.join("\n")}\n` };
  },
};

const STILL_IN_USE = "Nothing was saved, and a token you saved before is still the one in use";

const WHY_REFUSED: Record<string, string> = {
  empty: "nothing was pasted",
  characters: "it has spaces or characters a Notion token never has",
  "not-notion": "it isn't a Notion token, which starts with ntn_. Your computer's password isn't what is asked for",
  "refused-by-notion": "Notion doesn't accept it. Copy the Internal Integration Secret again from your integration's page in Notion",
};

function refusedMessage(pasted: PromptResult): string {
  if (pasted.problem === "top-page-not-shared") {
    const count = Array.isArray(pasted.details?.unreached) ? pasted.details.unreached.length : 0;
    return `That token can't open your brain's top page in Notion, the page Brain Data is in ("Ultimate Brain" in a fresh duplicate): it couldn't read ${count} of your brain's databases. In Notion, open that page, choose ••• › Connections, and add your integration. Then run brain notion token set again. ${STILL_IN_USE}.`;
  }
  return `That isn't a token the brain can use: ${WHY_REFUSED[pasted.problem!] ?? pasted.problem}. ${STILL_IN_USE}. Then run brain notion token set again.`;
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
    if (!store.available) throw new BrainError("SECRET_STORE_UNAVAILABLE", "This system has no secure store the brain uses (the Keychain on macOS, the Credential Manager on Windows): the brain reads and writes Notion through your agent");
    const terminal = context.environment.terminal ?? (process.stdin.isTTY === true && process.stdout.isTTY === true);
    if (!terminal) throw new BrainError("NOT_A_TERMINAL", "Run brain notion token set in a terminal of your own, not through an agent: you paste the token there, and it never passes through the session");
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
      throw new BrainError("SECRET_STORE_UNAVAILABLE", error instanceof SignInUnconfirmed ? error.message : `The token wasn't saved: ${error instanceof Error ? error.message : String(error)}`);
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
      human: "Saved. The brain reads and writes Notion's properties with it on this computer; your agent keeps its own connection for page bodies.\n",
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
    if (result.removed === "refused") throw new BrainError("SECRET_STORE_UNAVAILABLE", `The secure store refused to delete the token: ${result.message}. Nothing changed: the token stays saved and in use`);
    await writeNotionToken(context, false);
    await clearRefusal(root);
    return { data: { name: NOTION_TOKEN_NAME, removed: result.removed }, human: result.removed ? "Removed the saved Notion token. Your agent reads and writes Notion for the brain, as before.\n" : "No Notion token was saved on this computer.\n" };
  },
};

export const NOTION_COMMANDS: readonly Command[] = [checkCommand, tokenSetCommand, tokenRemoveCommand];
