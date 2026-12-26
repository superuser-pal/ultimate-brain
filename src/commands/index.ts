import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import type { Command, Warning } from "../lib/command.ts";
import { atomicWriteFile } from "../lib/fs-safe.ts";
import { buildIndex } from "../lib/index-builder.ts";
import { scanNotes } from "../lib/notes.ts";
import { withIndexedProposals } from "../lib/proposal-read.ts";
import { leftOutPaths } from "../lib/scan-warnings.ts";
import { planStructure, structureStale } from "../lib/structure.ts";
import { contextFor, indexNotes, requireSuppressions } from "../lib/suppressions.ts";
import { indexTexts } from "../text/remaining.ts";

export const indexCommand: Command = {
  name: "index",
  usage: "brain index [--check] [--json]",
  summary: "Regenerate index.md and the structure block of AGENTS.md from note frontmatter. --check writes nothing and exits 1 if either is out of date.",
  options: { check: "boolean" },
  maxPositionals: 0,
  needsBrain: true,
  async run({ args, brain }) {
    const root = brain!.root;
    const check = args.options.check === true;
    const say = indexTexts();
    const { notes, problems } = await scanNotes(root);
    const suppressions = requireSuppressions(root);
    const published = withIndexedProposals(indexNotes(notes, suppressions, { exists: (path) => existsSync(join(root, path)) }), notes, contextFor(notes, suppressions));
    const built = buildIndex(published);
    const structure = await planStructure(root, published, brain!.config);

    const warnings: Warning[] = [
      ...leftOutPaths(problems),
      ...built.duplicates.map((duplicate) => ({
        code: "DUPLICATE_ID",
        message: say.duplicate(duplicate.id, duplicate.path, duplicate.kept),
        path: duplicate.path,
        id: duplicate.id,
      })),
    ];

    let current: string | null;
    try {
      current = await readFile(join(root, "index.md"), "utf8");
    } catch {
      current = null;
    }
    const differs = current !== built.markdown;
    const written = !check && differs;
    if (written) await atomicWriteFile(root, "index.md", built.markdown);
    const structureDiffers = structureStale(structure);
    if (!check && structureDiffers) await atomicWriteFile(root, "AGENTS.md", structure.after!);
    if (structure.warn) {
      warnings.push({ code: "AGENTS_BLOCK_NOT_FOUND", message: say.agents_markers });
    }
    const stale = check && (differs || structureDiffers);

    const indexLine = check ? (differs ? say.stale : say.current) : written ? say.updated(built.entries.length) : say.already;
    const structureLine = !structureDiffers ? "" : check ? say.structure_stale : say.structure(structure.action);
    const human = `${indexLine}${structureLine}`;

    return {
      data: {
        written,
        stale,
        path: "index.md",
        structure: { path: "AGENTS.md", action: structure.action },
        counts: built.counts,
        notes: built.entries,
        backlinks: built.backlinks,
      },
      warnings,
      exitCode: check && stale ? 1 : 0,
      human,
    };
  },
};
