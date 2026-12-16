import { BrainError, type ErrorCode } from "../lib/errors.ts";
import { isRecord } from "../lib/input.ts";
import { installedProduct } from "../lib/skills.ts";
import { isNewerThanRange } from "../lib/skills-range.ts";
import { releasePage } from "./release-page.ts";

export class Refusal extends Error {
  readonly code: ErrorCode;
  readonly tryInstead: string;
  readonly more: Readonly<Record<string, unknown>>;

  constructor(code: ErrorCode, message: string, tryInstead: string, more: Readonly<Record<string, unknown>> = {}) {
    super(message);
    this.name = "Refusal";
    this.code = code;
    this.tryInstead = tryInstead;
    this.more = more;
  }

  content(): Record<string, unknown> {
    return { code: this.code, message: this.message, try: this.tryInstead, ...this.more };
  }
}

const CHOOSE_FOLDER = "Choose your brain folder in the settings of the Ultimate Brain extension in Claude Desktop, then ask again.";
const IN_A_SESSION = "Open a brain session in your agent and run brain status, then ask again.";
const FIXED: Readonly<Partial<Record<ErrorCode, readonly [string, string]>>> = {
  BRAIN_NOT_FOUND: ["The folder chosen in the extension isn't a brain, or it can't be read.", CHOOSE_FOLDER],
  BRAIN_IS_PRODUCT_REPO: ["The folder chosen in the extension is the Ultimate Brain product's own repository, not a brain.", CHOOSE_FOLDER],
  BRAIN_CONFIG_INVALID: ["The brain's settings file, brain.json, can't be read.", IN_A_SESSION],
  SCHEMA_VERSION_UNSUPPORTED: ["The brain is in a format this extension doesn't read.", IN_A_SESSION],
  SWITCH_OFF: ["Claude Desktop is switched off in this brain, so nothing is read from it or sent to the app.", "Say \"switch on Claude Desktop\" in your agent session."],
  RECOVERY_NEEDED: ["A write in the brain was interrupted, so nothing is read until it is put right.", "Say \"recover\" in a brain session, then ask again."],
  SUPPRESSIONS_UNREADABLE: ["What you excluded from the brain can't be read, so nothing is answered.", "Open a brain session and run brain lint."],
  DROP_FOLDER_NOT_SET: ["The brain has no drop folder on this computer that a capture can wait in.", "Say \"set my drop folder\" in a brain session. Nothing was saved."],
  CAPTURE_KEY_USED: ["This capture_key was already used for something with other words, and that one is kept as it was.", "Call capture again with a new capture_key. Nothing was saved."],
  CAPTURE_NOT_SAVED: ["The capture couldn't be written to the drop folder.", "Make the same call again, with the same capture_key, title and text."],
};
const UNEXPECTED = ["Something unexpected went wrong in the extension.", "Ask again. If it happens again, say \"report this problem\" in a brain session."] as const;

export function refusalFor(error: unknown): Refusal {
  if (error instanceof Refusal) return error;
  if (!(error instanceof BrainError)) return new Refusal("INTERNAL", ...UNEXPECTED);
  const fixed = FIXED[error.code];
  if (fixed !== undefined) return new Refusal(error.code, ...fixed);
  if (error.code === "SKILLS_INCOMPATIBLE") return incompatible(isRecord(error.details) ? error.details : {});
  if (error.code === "SKILLS_PIN_INVALID" || error.code === "SKILLS_SNAPSHOT_MISSING") return new Refusal(error.code, error.message, "Say \"upgrade my brain\" in your agent session, then ask again.");
  return new Refusal("INTERNAL", ...UNEXPECTED);
}

function incompatible({ cli, running, installed_by: installedBy }: Record<string, unknown>): Refusal {
  const needs = `This brain needs Ultimate Brain ${cli}; this Claude Desktop extension is ${running}.`;
  const install = `nstall the extension of version ${installedBy}: ${releasePage(installedProduct().root, String(installedBy))}`;
  const way = isNewerThanRange(String(running), String(cli)) ? `Say "upgrade my brain" in your agent session, or i${install}` : `I${install}`;
  return new Refusal("SKILLS_INCOMPATIBLE", `${needs} ${way}`, way);
}
