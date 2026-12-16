import { SUB_AGENTS } from "./skills.ts";
import { sha256 } from "./skills-snapshot.ts";
import { unixLines } from "./tree-files.ts";

export const RELEASED_SUB_AGENTS: Readonly<Record<(typeof SUB_AGENTS)[number], readonly string[]>> = {
  ".claude/agents/ultimate-assistant.md": [
    "eacd56ab23fab9cf1b7ba0d1ef559bca4a90eee1ece0c88e5c360ca0fd591d7e",
    "05a0beda702ba11061f84a048f826a217c491ffecd9db8a10da418d6f0fa68ff",
  ],
  ".claude/agents/brain-reader.md": [
    "5d757ad9c33a55af74899b4c0bbd33e98856b47cc4b10db5db871c39ee721b7a",
    "0caefbdea560fcb095c797f265cfb531fcafffb4fe8c45248d6252329b4f7f38",
  ],
};

export const isSubAgent = (path: string): path is (typeof SUB_AGENTS)[number] => (SUB_AGENTS as readonly string[]).includes(path);

export function isReleasedSubAgent(path: (typeof SUB_AGENTS)[number], bytes: Buffer): boolean {
  return RELEASED_SUB_AGENTS[path].includes(sha256(unixLines(bytes)));
}
