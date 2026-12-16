import { lstat, readFile, realpath, stat } from "node:fs/promises";
import { join, resolve } from "node:path";

import type { Command, Warning } from "../lib/command.ts";
import { isProductRepository } from "../lib/brain-path.ts";
import { BrainError } from "../lib/errors.ts";
import { applyLinkedRepo, plannedAction, planLinkedRepo, type LinkSource } from "../lib/managed-block.ts";
import { scanNotes } from "../lib/notes.ts";
import { installedProduct } from "../lib/skills.ts";
import { ownNames } from "../lib/own-skills.ts";
import { competingCopies } from "../lib/skills-competing.ts";
import { homeOf, pinState, snapshotInvalid } from "../lib/skills-pin.ts";
import { packageProblem, packageSnapshot, sha256 } from "../lib/skills-snapshot.ts";

export const linkCommand: Command = {
  name: "link",
  usage: "brain link <repo-path> [--project <id>] [--area <id>] [--stack <name>]… [--repo-name <name>] [--json]",
  summary: "Link a consuming repository to this brain and install its consult instruction.",
  options: { project: "string", area: "string", stack: "list", "repo-name": "string" },
  maxPositionals: 1,
  needsBrain: true,
  async run({ args, brain, environment }) {
    const [requested] = args.positionals;
    if (requested === undefined) throw new BrainError("USAGE", "brain link needs a repository path");
    const root = await openRepo(requested);
    if (root === brain!.root || await isProductRepository(root)) {
      throw new BrainError("OUTSIDE_ROOT", "Refusing to write a brain or product repository as a consuming repository");
    }

    const warnings: Warning[] = [];
    const source = await linkSource(brain!.root, warnings);
    const { notes } = await scanNotes(brain!.root);
    const { planned, marker, retired, names } = await planLinkedRepo(root, { notes, config: brain!.config, brainRoot: brain!.root, home: environment.homeDirectory, source, options: args.options });
    await applyLinkedRepo(root, planned, retired, `brain link "${root}" again with the same options`);

    const competing = competingCopies({ treeRoot: root, names, home: homeOf(environment.env), brainRoot: brain!.root });
    if (competing.length > 0) warnings.push({ code: "SKILLS_COMPETING", message: `${competing.length} competing skill copies; see data.skills.competing and remove them.` });

    const yours = [...source.folders?.keys() ?? []];

    return {
      data: {
        repo_abs: root,
        marker: { path: ".brain", written: planned[0]!.before !== planned[0]!.after, value: marker },
        files: planned.slice(1).map((file) => ({ path: file.path, action: plannedAction(file) })),
        skills: { source: source.source, name: source.manifest.name, version: source.manifest.version, integrity: source.manifest.integrity, names, competing, yours },
      },
      warnings,
      human: `Linked ${root} to the brain.\n${yours.map((name) => `${name} here is the product's; your version stays in your brain.\n`).join("")}`,
    };
  },
};

async function openRepo(requested: string): Promise<string> {
  const path = resolve(requested);
  try {
    if (!(await stat(path)).isDirectory()) throw new BrainError("USAGE", `Repository path is not a directory: ${path}`);
    return await realpath(path);
  } catch (error) {
    if (error instanceof BrainError) throw error;
    throw new BrainError("USAGE", `Repository path does not exist or cannot be read: ${path}`);
  }
}

async function linkSource(brainRoot: string, warnings: Warning[]): Promise<LinkSource> {
  const product = installedProduct();
  const pin = pinState(brainRoot, () => product.version, { drift: false });
  if (pin.lock !== null) {
    const manifest = pin.lock.snapshot;
    const skills = manifest.skills.filter((skill) => skill.targets.includes("linked_repo"));
    const own = ownNames(brainRoot);
    const replaced = skills.filter((skill) => own.has(skill.name));
    const pkg = replaced.length > 0 ? packageSnapshot(product.root, product.version) : null;
    for (const skill of skills) {
      if (replaced.includes(skill)) {
        const shipped = pkg!.reason === null && pkg!.manifest!.name === manifest.name && pkg!.manifest!.version === manifest.version ? pkg!.manifest!.skills.find((entry) => entry.name === skill.name) : undefined;
        if (shipped === undefined || JSON.stringify(shipped.files) !== JSON.stringify(skill.files)) {
          throw new BrainError("SKILLS_SNAPSHOT_MISSING", `The installed ultimate-brain ${product.version} doesn't ship the pinned ${skill.name} (${manifest.name} ${manifest.version}), and the brain holds your version of it, which a linked folder never gets. Run brain upgrade in the brain, then brain link again.`, {
            state: pin.state, name: manifest.name, version: manifest.version, cli: manifest.cli, running: product.version, installed_by: pin.lock.installed_by, path: `.agents/skills/${skill.name}`,
          });
        }
        continue;
      }
      for (const file of skill.files) {
        const path = `.agents/skills/${skill.name}/${file.path}`;
        let bytes: Buffer | null = null;
        try { if ((await lstat(join(brainRoot, path))).isFile()) bytes = await readFile(join(brainRoot, path)); } catch {}
        if (bytes === null || bytes.length !== file.bytes || sha256(bytes) !== file.sha256) {
          throw new BrainError("SKILLS_SNAPSHOT_MISSING", `${path} differs from the pinned skills (${manifest.name} ${manifest.version}). Run brain upgrade in the brain, then brain link again.`, {
            state: pin.state, name: manifest.name, version: manifest.version, cli: manifest.cli, running: product.version, installed_by: pin.lock.installed_by, path,
          });
        }
      }
    }
    return { source: "brain", manifest, folder: join(brainRoot, ".agents", "skills"), skills, folders: new Map(replaced.map((skill) => [skill.name, join(pkg!.folder, skill.name)])) };
  }
  const pkg = packageSnapshot(product.root, product.version);
  const problem = packageProblem(pkg);
  if (problem !== null) throw snapshotInvalid(problem, product.version);
  warnings.push({ code: "SKILLS_UNPINNED", message: `The brain's skills are not pinned; the linked repo got the skills of ultimate-brain ${product.version}. Run brain upgrade in the brain.` });
  return { source: "package", manifest: pkg.manifest!, folder: pkg.folder, skills: pkg.manifest!.skills.filter((skill) => skill.targets.includes("linked_repo")) };
}

