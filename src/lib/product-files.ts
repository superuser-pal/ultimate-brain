import { PRODUCT_FILES } from "./skills.ts";
import { sha256 } from "./skills-snapshot.ts";
import { unixLines } from "./tree-files.ts";

export type ProductFile = (typeof PRODUCT_FILES)[number];

export const RELEASED_PRODUCT_FILES: Readonly<Record<ProductFile, readonly string[]>> = {
  ".claude/agents/ultimate-assistant.md": [
    "eacd56ab23fab9cf1b7ba0d1ef559bca4a90eee1ece0c88e5c360ca0fd591d7e",
    "05a0beda702ba11061f84a048f826a217c491ffecd9db8a10da418d6f0fa68ff",
    "c2dc584af5d61dab98d0c1ede7192fcfa9954be65e8e9a8d5a855e96ad4640e9",
  ],
  ".claude/agents/brain-reader.md": [
    "5d757ad9c33a55af74899b4c0bbd33e98856b47cc4b10db5db871c39ee721b7a",
    "0caefbdea560fcb095c797f265cfb531fcafffb4fe8c45248d6252329b4f7f38",
  ],
  ".agents/write-path.md": [
    "35512988c9c649dd54335996a21f80589f4840aacbea35d3b12d8213a924fc68",
    "7201961ff057cb7e926954a5a6929133cc54688bbc41e4861e3133f6833d824b",
    "b2a94006d8186bcb7c76d1b34f4cc26f0d979d7e084e4d748707440e17696cb6",
    "76250c17c732bc8278756d465a6921e75f6bd8d9f37d5da06aa269ff9b89e69d",
    "f1cba29f491486dac2e31210b0e5939d9d073ef1b56707599970712a82967ac5",
  ],
};

export const isProductFile = (path: string): path is ProductFile => (PRODUCT_FILES as readonly string[]).includes(path);

export function isReleasedProductFile(path: ProductFile, bytes: Buffer): boolean {
  return RELEASED_PRODUCT_FILES[path].includes(sha256(unixLines(bytes)));
}

const RULES_START = /^<!-- ultimate-brain:rules:start\b[^\n]*-->$/gm;
const RULES_END = /^<!-- ultimate-brain:rules:end -->$/gm;

export function rulesBlock(text: string): string | undefined {
  const starts = [...text.matchAll(RULES_START)];
  const ends = [...text.matchAll(RULES_END)];
  if (starts.length !== 1 || ends.length !== 1 || ends[0]!.index < starts[0]!.index) return undefined;
  return text.slice(starts[0]!.index, ends[0]!.index + ends[0]![0].length);
}
