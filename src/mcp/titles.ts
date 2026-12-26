import { isAbsolute } from "node:path";

import { openBrain } from "../lib/brain.ts";
import { desktopTexts } from "../text/desktop.ts";
import { inLanguage, languageOf, type Language } from "../text/language.ts";
import type { ToolName } from "./tools.ts";

export type Titles = Readonly<Record<ToolName, string>>;

export async function titlesFor(brainFolder: string): Promise<Titles> {
  return inLanguage(await languageIn(brainFolder), () => desktopTexts().titles);
}

async function languageIn(brainFolder: string): Promise<Language> {
  if (!isAbsolute(brainFolder)) return "en";
  return openBrain({ brainFlag: brainFolder, env: {} }).then(({ config }) => languageOf(config), () => "en");
}
