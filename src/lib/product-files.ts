import { PRODUCT_FILES } from "./skills.ts";
import { sha256 } from "./skills-snapshot.ts";
import { unixLines } from "./tree-files.ts";

export type ProductFile = (typeof PRODUCT_FILES)[number];

export const RELEASED_PRODUCT_FILES: Readonly<Record<ProductFile, readonly string[]>> = {
  ".claude/agents/ultimate-assistant.md": [
    "eacd56ab23fab9cf1b7ba0d1ef559bca4a90eee1ece0c88e5c360ca0fd591d7e",
    "05a0beda702ba11061f84a048f826a217c491ffecd9db8a10da418d6f0fa68ff",
  ],
  ".claude/agents/brain-reader.md": [
    "5d757ad9c33a55af74899b4c0bbd33e98856b47cc4b10db5db871c39ee721b7a",
    "0caefbdea560fcb095c797f265cfb531fcafffb4fe8c45248d6252329b4f7f38",
  ],
  ".agents/write-path.md": [
    "35512988c9c649dd54335996a21f80589f4840aacbea35d3b12d8213a924fc68",
  ],
};

export const isProductFile = (path: string): path is ProductFile => (PRODUCT_FILES as readonly string[]).includes(path);

export function isReleasedProductFile(path: ProductFile, bytes: Buffer): boolean {
  return RELEASED_PRODUCT_FILES[path].includes(sha256(unixLines(bytes)));
}
