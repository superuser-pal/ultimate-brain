import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { lstat, readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

import { AGREED_PATH, agreedUnreadable, baselineNotes, entryAfterWrite, isKnowledge, readAgreed, serializeAgreed } from "../lib/agreed.ts";
import { AGENT_SETTINGS, givenSignInRules, planAgentSettings, settingsProblem, shippedSignInRules, withGivenSignInRules } from "../lib/agent-settings.ts";
import type { Command, Warning } from "../lib/command.ts";
import { planConceptConversion } from "../lib/concept-upgrade.ts";
import { IDENTITY_COMMANDS } from "./init.ts";
import { BrainError, type ErrorCode } from "../lib/errors.ts";
import { ownNames } from "../lib/own-skills.ts";
import { comparableLock } from "../lib/own-skills-write.ts";
import { failedWrite, keepEvidence, writeLog } from "../lib/journal.ts";
import { isRecord } from "../lib/input.ts";
import { lintBrain } from "../lib/lint.ts";
import { storedBlock, storedModules, withModules } from "../lib/modules.ts";
import { compareCodePoints, isNotePath, parseNote, scanNotes, type Note } from "../lib/notes.ts";
import { planStructureText, readAgentsMarkdown, structureBlock } from "../lib/structure.ts";
import { indexNotes, loadSuppressions, type Loaded } from "../lib/suppressions.ts";
import { assertPlainPath, installedProduct, SUB_AGENTS } from "../lib/skills.ts";
import { notionMigrations, notionMigrationsLine } from "../lib/notion-migrations.ts";
import { competingCopies } from "../lib/skills-competing.ts";
import { styleLines, withStyleBlock } from "../lib/style.ts";
import { homeOf, LOCK, readLock, serializeLock, snapshotInvalid, type Lock } from "../lib/skills-pin.ts";
import { causeOf, namedPaths, nextAfter, putBack, writeFailed, type Restoration, type Unresolved, type Written } from "../lib/restoration.ts";
import { comparePrecedence } from "../lib/skills-range.ts";
import { packageProblem, packageSnapshot, serializeManifest, TREES, type Manifest } from "../lib/skills-snapshot.ts";
import { planProjects, projectsHuman, projectWarnings, nextLines, skillsDiffer, writeProjects } from "../lib/upgrade-projects.ts";
import {
  commitOnly, commitSubjects, compare, compareUncommitted, conflictLines, fingerprint, firstChange, gitContext, gitOperation, gitOperationMessage, GitFailure,
  hasIdentity, headBytes, headCommit, ignoredPaths, indexEntries, isCommitOn, leftAsTheyWere, readStatus, restoreIndex, stageOnly, type Footprint, type GitContext, type StatusRead,
  type UncommittedReport,
} from "../lib/upgrade-git.ts";
import { listFiles, pruneEmpty, readOptionalBuffer, writeChanges, type Change } from "../lib/tree-files.ts";
import { needsError, needsLines, uncheckedWarning, upgradeNeeds, yourVersionLines, yourVersions, type Needs } from "../lib/upgrade-needs.ts";
import { waitForIndex } from "../lib/workflow-store.ts";
import { RUNS_IGNORE } from "../lib/run-log.ts";
import { clearFailedPush, recordFailedPush } from "../lib/backup.ts";
import { hookLine, hookWarnings, installSecretScanHook, scanStoppedMessage } from "../lib/secret-scan.ts";

const exec = promisify(execFile);
const START = /^<!-- ultimate-brain:rules:start\b[^\n]*-->$/gm;
const END = /^<!-- ultimate-brain:rules:end -->$/gm;

const WEEKLY_IGNORE = "_weekly/attempt.json";
const LF_ATTRIBUTE = "* text=auto eol=lf";

const IDENTITY_MESSAGE = [
  "Git doesn't know your name and email yet, and the upgrade commits its changes with them. Run these two lines, with your own name and email:",
  ...IDENTITY_COMMANDS,
  "Then run brain upgrade again. Nothing was written.",
].join("\n");

const hooks: { afterPlanning?: () => Promise<void>; beforeCommit?: () => Promise<void> } = {};
export function setUpgradeHooksForTests(next: typeof hooks): void {
  hooks.afterPlanning = next.afterPlanning;
  hooks.beforeCommit = next.beforeCommit;
}

export const upgradeCommand: Command = {
  name: "upgrade",
  usage: "brain upgrade [--dry-run] [--anyway] [--json]",
  summary: "Update the brain's product-owned AGENTS.md block and skills to the installed version.",
  options: { "dry-run": "boolean", anyway: "boolean" },
  maxPositionals: 0,
  needsBrain: true,
  allowInvalidBrainConfig: true,
  async run({ args, brain, now, environment }) {
    const root = brain!.root;
    const product = installedProduct();
    if (product.source) throw new BrainError("UNRELEASED_BUILD", "brain upgrade requires a published ultimate-brain package");
    const warnings: Warning[] = [];
    const changes: Change[] = [];
    let unchanged = 0;
    const dryRun = args.options["dry-run"] === true;

    const context = await gitContext(root);
    let status: StatusRead | null = null;
    let wouldRefuse: ErrorCode | null = null;
    let operation: string | null = null;
    if (context !== null) {
      if (!dryRun) await waitForIndex(root);
      status = await readStatus(root, context);
      operation = await gitOperation(root, status.unmerged);
      if (operation !== null) {
        if (!dryRun) throw new BrainError("GIT_OPERATION_IN_PROGRESS", gitOperationMessage(operation));
        wouldRefuse = "GIT_OPERATION_IN_PROGRESS";
      }
    }
    const plannedFrom = context !== null && !dryRun ? await fingerprint(root, []) : null;

    const template = await readFile(join(product.root, "templates/brain/AGENTS.md"), "utf8");
    await assertPlainPath(root, "AGENTS.md");
    const current = await readOptional(join(root, "AGENTS.md"));
    const readable = await parses(join(root, "brain.json"));
    const scanned = await scanNotes(root);
    const { rules, styled, structure, text: agentsText } = planAgents(current, template, brain!.config, readable, scanned.notes, loadSuppressions(root));
    if (structure?.warn) warnings.push({ code: "AGENTS_BLOCK_NOT_FOUND", message: "AGENTS.md's structure markers are missing, out of order or duplicated; the structure block was left as it is." });
    if (rules === undefined) {
      changes.push({ path: "AGENTS.md", action: "skipped" });
      warnings.push({ code: "AGENTS_BLOCK_NOT_FOUND", message: "AGENTS.md has no single ultimate-brain rules block; left unchanged." });
    } else if (styled === undefined) {
      changes.push({ path: "AGENTS.md", action: "skipped" });
      warnings.push({ code: "AGENTS_BLOCK_NOT_FOUND", message: "AGENTS.md's style markers are missing, out of order or duplicated; left unchanged." });
    } else if (current === null) changes.push({ path: "AGENTS.md", action: "created", content: agentsText! });
    else if (agentsText === current) unchanged += 1;
    else changes.push({ path: "AGENTS.md", action: "updated", content: agentsText! });
    if (!(await exists(join(root, "CLAUDE.md")))) changes.push({ path: "CLAUDE.md", action: "created", content: "@AGENTS.md\n" });
    else unchanged += 1;
    for (const path of SUB_AGENTS) {
      const agentTemplate = await readFile(join(product.root, "templates/brain", path));
      await assertPlainPath(root, path);
      const agentBefore = await readOptionalBuffer(join(root, path));
      if (agentBefore === null) changes.push({ path, action: "created", content: agentTemplate });
      else if (agentBefore.equals(agentTemplate)) unchanged += 1;
      else changes.push({ path, action: "updated", content: agentTemplate });
    }

    await assertPlainPath(root, ".gitignore");
    const ignoreBefore = await readOptionalBuffer(join(root, ".gitignore"));
    const ignoreText = ignoreBefore?.toString("utf8") ?? null;
    const ignoreMissing = [WEEKLY_IGNORE, RUNS_IGNORE].filter((entry) => !(ignoreText ?? "").split(/\r?\n/).some((line) => line.trim() === entry));
    if (ignoreText === null) changes.push({ path: ".gitignore", action: "created", content: ignoreMissing.map((entry) => `${entry}\n`).join("") });
    else if (ignoreMissing.length === 0) unchanged += 1;
    else changes.push({ path: ".gitignore", action: "updated", content: `${ignoreText}${ignoreText === "" || ignoreText.endsWith("\n") ? "" : "\n"}${ignoreMissing.map((entry) => `${entry}\n`).join("")}` });

    await assertPlainPath(root, ".gitattributes");
    const attributesText = (await readOptionalBuffer(join(root, ".gitattributes")))?.toString("utf8") ?? null;
    if (attributesText === null) changes.push({ path: ".gitattributes", action: "created", content: await readFile(join(product.root, "templates/brain/gitattributes"), "utf8") });
    else if (attributesText.split(/\r?\n/).some((line) => line.trim() === LF_ATTRIBUTE)) unchanged += 1;
    else changes.push({ path: ".gitattributes", action: "updated", content: `${LF_ATTRIBUTE}\n${attributesText}${attributesText === "" || attributesText.endsWith("\n") ? "" : "\n"}` });

    await assertPlainPath(root, AGENT_SETTINGS);
    const signInRules = shippedSignInRules(await readFile(join(product.root, "templates/brain", AGENT_SETTINGS), "utf8"));
    const settingsBefore = await readOptional(join(root, AGENT_SETTINGS));
    let given: string[] | null = null;

    const brainJson = "brain.json";
    await assertPlainPath(root, brainJson);
    const brainText = await readOptional(join(root, brainJson));
    if (brainText !== null) {
      try {
        let config = JSON.parse(brainText) as Record<string, unknown>;
        let changed = false;
        const notion = config.notion;
        if (isRecord(notion) && isRecord(notion.databases)) {
          let databases = notion.databases;
          for (const [old, key] of [["capture_inbox", "inbox"], ["references", "documents"]] as const) {
            if (databases[old] === undefined) continue;
            databases = renameKey(databases, old, key);
            changed = true;
          }
          if ("concepts" in databases) {
            databases = Object.fromEntries(Object.entries(databases).filter(([name]) => name !== "concepts"));
            changed = true;
          }
          if (changed) config = { ...config, notion: { ...notion, databases } };
        }
        if (isRecord(config) && !("modules" in config)) {
          config = withModules(config, storedBlock(config));
          changed = true;
        }
        if (isRecord(config.modules) && "knowledge" in config.modules) {
          config = { ...config, modules: Object.fromEntries(Object.entries(config.modules).filter(([name]) => name !== "knowledge")) };
          changed = true;
        }
        const stored = storedModules(config);
        if (stored.reports && !stored.documents) {
          config = withModules(config, { ...storedBlock(config), documents: true });
          changed = true;
          warnings.push({ code: "DOCUMENTS_TURNED_ON", message: `Reports now live in Documents, so the Documents module is on. Apply Notion migration 0019 before the next publish: ${join(installedProduct().root, "notion", "migrations", "0019-reports-move-to-documents.md")}` });
        }
        given = givenSignInRules(config);
        const fresh = planAgentSettings(settingsBefore, signInRules, given).given;
        if (fresh.length > 0) {
          config = withGivenSignInRules(config, fresh);
          changed = true;
        }
        if (changed) changes.push({ path: brainJson, action: "updated", content: `${JSON.stringify(config, null, 2)}\n` });
      } catch {
        changes.push({ path: brainJson, action: "skipped" });
        warnings.push({ code: "BRAIN_JSON_UNPARSEABLE", message: "brain.json is not valid JSON; left unchanged." });
      }
    }

    const settings = planAgentSettings(settingsBefore, signInRules, given);
    if (settings.action === "unchanged") unchanged += settingsBefore === null ? 0 : 1;
    else changes.push({ path: AGENT_SETTINGS, action: settings.action, content: settings.content });
    if (settings.problem !== undefined) warnings.push({ code: "SETTINGS_UNPARSEABLE", message: settingsProblem(settings.problem, given, signInRules) });

    const indexBefore = await readOptional(join(root, "index.md"));
    const concepts = planConceptConversion(root, scanned.notes, (path) => existsSync(join(root, path)), indexBefore);
    for (const change of concepts.changes) {
      await assertPlainPath(root, change.path);
      changes.push(change);
    }
    for (const { path, links } of concepts.unresolved) {
      warnings.push({ code: "CONCEPT_LINK_UNRESOLVED", message: `${path}: ${links.join(", ")} ${links.length === 1 ? "points" : "point"} at a concept note that no longer exists, and no learned Document has its file name. Fix ${links.length === 1 ? "it" : "them"} by hand.` });
    }

    await assertPlainPath(root, AGREED_PATH);
    const agreed = readAgreed(root);
    const convertsKnowledge = changedKnowledge(scanned.notes, concepts.notes).length > 0;
    let agreedRefusal: BrainError | null = null;
    if (agreed.kind === "unreadable") {
      const refusal = agreedUnreadable(agreed.reason);
      if (!convertsKnowledge) {
        changes.push({ path: AGREED_PATH, action: "skipped" });
        warnings.push({ code: "AGREED_UNREADABLE", message: refusal.message.replace("Nothing was written", "It was left as it is") });
      } else if (!dryRun) throw refusal;
      else agreedRefusal = refusal;
    } else if (agreed.kind === "missing") {
      const content = serializeAgreed(baselineNotes(concepts.notes, new Set((status?.entries ?? []).map(({ path }) => path)), context === null ? [] : await committedNotes(root, context, status, concepts.changes)));
      changes.push({ path: AGREED_PATH, action: "created", content });
    } else if (convertsKnowledge) {
      const notes = { ...agreed.notes };
      for (const { before, after } of changedKnowledge(scanned.notes, concepts.notes)) {
        const entry = entryAfterWrite(notes[after.id], before, after);
        if (entry === undefined) delete notes[after.id]; else notes[after.id] = entry;
      }
      const content = serializeAgreed(notes);
      if (content !== agreed.text) changes.push({ path: AGREED_PATH, action: "updated", content });
      else unchanged += 1;
    } else unchanged += 1;

    const pkg = packageSnapshot(product.root, product.version);
    const previous = readLock(root);
    await assertPlainPath(root, LOCK);
    let refusal: BrainError | undefined;
    let manifest: Manifest | undefined;
    let from: { name: string; version: string } | null = null;
    const retired: string[] = [];
    const prune = new Map<string, boolean>();
    let lock: Lock | undefined;
    let previousCli: string | null = null;
    let own = new Set<string>();
    let needs: Needs = { items: [], owners: new Map(), warnings: [] };
    const problem = packageProblem(pkg);
    if (problem !== null) refusal = snapshotInvalid(problem, product.version);
    else {
      manifest = pkg.manifest!;
      const old = previous.kind === "valid" ? previous.lock : undefined;
      if (previous.kind === "invalid") warnings.push({ code: "SKILLS_LOCK_REPLACED", message: `${LOCK} was invalid (${previous.reason}) and was replaced.` });
      if (old !== undefined) {
        from = { name: old.snapshot.name, version: old.snapshot.version };
        if (old.snapshot.name === manifest.name) {
          const order = comparePrecedence(old.snapshot.version, manifest.version);
          if (order > 0) {
            refusal = new BrainError("SKILLS_DOWNGRADE", `This brain pins ${manifest.name} ${old.snapshot.version}; this CLI ships the older ${manifest.version}. Install ultimate-brain@${old.installed_by}, or roll back as docs/releasing.md says.`, { name: manifest.name, pinned: old.snapshot.version, shipped: manifest.version, installed_by: old.installed_by });
          } else if (order === 0 && serializeManifest(old.snapshot) !== serializeManifest(manifest)) {
            refusal = snapshotInvalid("same version, different content", product.version);
          }
        }
      }
      if (refusal === undefined) {
        own = ownNames(root);
        const compared = old ?? await comparableLock(root);
        needs = await upgradeNeeds({ root, config: brain!.config, old: compared, pinned: old !== undefined, manifest, folder: pkg.folder, templates: join(product.root, "templates/brain"), running: product.version, home: environment.homeDirectory });
        warnings.push(...needs.warnings);
        const asked = args.options.anyway === true ? needs.items.filter((item) => item.kind !== "surface") : needs.items;
        if (asked.length > 0) {
          if (!dryRun) throw needsError({ ...needs, items: asked });
          wouldRefuse ??= "UPGRADE_NEEDS_YOU";
        }
        const names = new Set(manifest.skills.map((skill) => skill.name));
        for (const tree of TREES) {
          for (const skill of manifest.skills) {
            if (own.has(skill.name)) continue;
            const folder = `${tree}/${skill.name}`;
            await assertPlainPath(root, folder, "folder");
            prune.set(folder, false);
            const listed = new Set(skill.files.map((file) => file.path));
            for (const file of skill.files) {
              const path = `${folder}/${file.path}`;
              await assertPlainPath(root, path);
              const content = await readFile(join(pkg.folder, skill.name, file.path));
              const existing = await readOptionalBuffer(join(root, path));
              if (existing === null) changes.push({ path, action: "created", content });
              else if (existing.equals(content)) unchanged += 1;
              else changes.push({ path, action: "updated", content });
            }
            for (const file of await listFiles(join(root, folder))) {
              await assertPlainPath(root, `${folder}/${file}`);
              if (!listed.has(file)) changes.push({ path: `${folder}/${file}`, action: "removed" });
            }
          }
          for (const skill of old?.snapshot.skills ?? []) {
            if (names.has(skill.name) || own.has(skill.name)) continue;
            const folder = `${tree}/${skill.name}`;
            await assertPlainPath(root, folder, "folder");
            if (!(await exists(join(root, folder)))) continue;
            prune.set(folder, true);
            for (const file of await listFiles(join(root, folder))) {
              await assertPlainPath(root, `${folder}/${file}`);
              changes.push({ path: `${folder}/${file}`, action: "removed" });
            }
          }
        }
        retired.push(...(old?.snapshot.skills ?? []).map((skill) => skill.name).filter((name) => !names.has(name) && !own.has(name)).sort());
        if (compared === null) {
          const replaced = changes.filter(({ path, action }) => (action === "updated" || action === "removed") && TREES.some((tree) => path.startsWith(`${tree}/`)));
          warnings.push(...uncheckedWarning([...new Set(replaced.map(({ path }) => path.split("/").slice(0, 3).join("/")))]));
        }
        const newer = old === undefined || comparePrecedence(product.version, old.installed_by) > 0;
        const installedBy = newer ? product.version : old.installed_by;
        const write = newer || old.snapshot.name !== manifest.name || old.snapshot.version !== manifest.version;
        lock = { format: 1, installed_by: installedBy, snapshot: manifest };
        if (write) {
          changes.push({ path: LOCK, action: previous.kind === "absent" ? "created" : "updated", content: serializeLock(installedBy, manifest) });
          previousCli = old !== undefined ? old.installed_by : await lastUpgradeCli(root, context, product.version);
        } else unchanged += 1;
      }
    }

    changes.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    const written = changes.filter((change) => change.action !== "skipped");
    const version = product.version;
    if (refusal !== undefined) throw refusal;

    const logPath = `log/${now.toISOString().slice(0, 7)}.md`;
    const footprint = footprintOf(root, written, written.length > 0 ? logPath : null, concepts.converted);
    let uncommitted: UncommittedReport | null = null;
    if (context !== null && status !== null && operation === null) {
      const inputs = new Map<string, string[]>();
      const agentsBuilt = footprint.files.has("AGENTS.md") && agentsText !== undefined;
      const indexBuilt = concepts.index !== null;
      for (const { path } of status.entries) {
        if (footprint.files.has(path)) continue;
        const note = isNotePath(path);
        const suppression = /^_suppressions\/[^/]+\.json$/.test(path);
        if (!(note || suppression || path === "brain.json") || !(agentsBuilt || (indexBuilt && path !== "brain.json"))) continue;
        const committed = (await headBytes(root, context, path))?.toString("utf8") ?? null;
        const notes = note ? withNote(scanned.notes, path, committed) : scanned.notes;
        const records = suppression ? loadSuppressions(root, new Map([[path.slice("_suppressions/".length), committed]])) : loadSuppressions(root);
        const affects: string[] = [];
        if (agentsBuilt) {
          const config = path === "brain.json" ? configOf(committed) : brain!.config;
          const configReadable = path === "brain.json" ? committed !== null && parsesText(committed) : readable;
          if (planAgents(current, template, config, configReadable, notes, records).text !== agentsText) affects.push("AGENTS.md");
        }
        if (indexBuilt && path !== "brain.json") {
          const again = planConceptConversion(root, notes, (taken) => existsSync(join(root, taken)), indexBefore, records);
          if ((again.index ?? indexBefore) !== concepts.index) affects.push("index.md");
        }
        if (affects.length > 0) inputs.set(path, affects);
      }
      const ignorable = [...footprint.files].filter(([, action]) => action !== "removed").map(([path]) => path);
      const asked = needs.items.filter((item) => item.kind !== "surface").flatMap((item) => item.paths);
      const entries = status.entries.filter(({ path }) => !asked.some((other) => path === other || path.startsWith(`${other}/`)));
      uncommitted = compareUncommitted(entries, footprint, inputs, await ignoredPaths(root, ignorable), context.ignoreCase);
      if (uncommitted.conflicts.length > 0) {
        const lines = conflictLines(uncommitted);
        if (!dryRun) {
          const message = `Upgrade stopped before writing anything: ${lines[0]}`;
          throw new BrainError("BRAIN_DIRTY", message, uncommitted, [message, ...lines.slice(1)].join("\n"));
        }
        wouldRefuse ??= "BRAIN_DIRTY";
      }
    }
    if (context !== null && written.length > 0 && !(await hasIdentity(root))) {
      if (!dryRun) throw new BrainError("GIT_IDENTITY_MISSING", IDENTITY_MESSAGE);
      wouldRefuse ??= "GIT_IDENTITY_MISSING";
    }
    if (agreedRefusal !== null) wouldRefuse ??= "AGREED_UNREADABLE";
    const home = homeOf(environment.env);
    const projects = await planProjects({ brainRoot: root, config: brain!.config, notes: scanned.notes, manifest: manifest!, folder: pkg.folder, homeDirectory: environment.homeDirectory, home });
    const files = [...footprint.files.keys()].sort(compare);
    let entriesBefore = new Map<string, string>();
    const undo: Written = { kept: [], folders: [] };
    if (!dryRun && written.length > 0) {
      await hooks.afterPlanning?.();
      if (context !== null) {
        const moved = (await headCommit(root)) !== context.head ? "HEAD" : null;
        const again = moved === null ? await readStatus(root, context) : null;
        const changed = moved ?? (again === null ? null : firstStatusChange(status!, again)) ?? firstChange(plannedFrom!, await fingerprint(root, [...footprint.files.keys()]));
        if (changed !== null) throw new BrainError("BRAIN_CHANGED", `The brain changed while the upgrade was planning (${changed}). Nothing was written; run brain upgrade again.`);
        entriesBefore = await indexEntries(root, context, files);
      }
      try {
        await writeChanges(root, written, undo);
        for (const [folder, self] of prune) await pruneEmpty(join(root, folder), self);
        if (concepts.converted.length > 0) await pruneEmpty(join(root, "knowledge/concepts"), true);
        await writeLog(root, now, [{ op: "upgrade", id: "-", title: version, pairs: [["files", written.length]] }], undo);
      } catch (error) {
        throw await failedWrite(root, "The upgrade", error, undo, now);
      }
    }
    let commit: string | null = null;
    let pushed = false;
    if (!dryRun && written.length > 0 && context !== null) {
      const paths = files.filter((path) => entriesBefore.has(path) || existsSync(join(root, path)));
      const subject = `upgrade: ultimate brain ${version}, skills ${manifest!.name} ${manifest!.version}`;
      let staged = entriesBefore;
      try {
        await hooks.beforeCommit?.();
        if ((await headCommit(root)) !== context.head) throw new Error("HEAD moved since the upgrade planned");
        await waitForIndex(root);
        staged = await stageOnly(root, context, paths);
        await commitOnly(root, paths, subject);
      } catch (error) {
        const stands = await isCommitOn(root, context.head, subject).catch(() => null);
        if (stands !== true) {
          const reason = (error instanceof GitFailure ? scanStoppedMessage(error.stderr) : null) ?? (error instanceof Error ? error.message : String(error));
          const unread = (path: string): GitLeft => ({ outcome: "unknown", paths: [{ path, reason: "unreadable" }] });
          const left = await restoreIndex(root, context, paths, entriesBefore, staged)
            .then((entries): GitLeft => ({ outcome: entries.length === 0 ? "restored" : "not-restored", paths: entries }), () => unread("the staging area"));
          throw await notCommitted({ root, now, undo, reason, git: stands === null ? unread("the brain's history") : left, noHead: context.head === null });
        }
      }
      commit = (await exec("git", ["rev-parse", "--short", "HEAD"], { cwd: root })).stdout.trim();
      if (commit !== null) {
        try {
          await exec("git", ["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"], { cwd: root });
        } catch {
          warnings.push({ code: "PUSH_SKIPPED", message: "Git branch has no upstream; commit was not pushed." });
        }
        if (!warnings.some((warning) => warning.code === "PUSH_SKIPPED")) {
          try {
            await exec("git", ["push"], { cwd: root });
            pushed = true;
            await clearFailedPush(root).catch(() => undefined);
          } catch (error) {
            warnings.push({ code: "PUSH_FAILED", message: String(error) });
            await recordFailedPush(root, now, error).catch(() => undefined);
          }
        }
      }
    }
    const { notes, problems } = dryRun ? { notes: concepts.notes, problems: scanned.problems } : await scanNotes(root);
    const plannedProductFiles = new Map<string, string | null>();
    for (const change of changes) if (change.action !== "skipped") plannedProductFiles.set(change.path, change.action === "removed" ? null : Buffer.from(change.content!).toString("utf8"));
    const agentsMarkdown = dryRun && plannedProductFiles.has("AGENTS.md") ? plannedProductFiles.get("AGENTS.md")! : await readAgentsMarkdown(root);
    const lint = lintBrain({ root, notes, problems, brainConfig: brain!.config, indexMarkdown: dryRun && concepts.index !== null ? concepts.index : await readOptional(join(root, "index.md")), agentsMarkdown,
      pendingPaths: dryRun ? new Set(concepts.changes.filter((change) => change.action === "created").map((change) => change.path)) : undefined, plannedProductFiles, skillsLock: lock, home, checkAgreed: !dryRun });
    const competing = competingCopies({ treeRoot: root, names: manifest!.skills.map((skill) => skill.name), home, brainRoot: root, brainSettings: plannedProductFiles.get(".claude/settings.json") });
    if (competing.length > 0) warnings.push({ code: "SKILLS_COMPETING", message: `${competing.length} competing skill copies; see data.skills.competing and remove them.` });
    const hook = await installSecretScanHook(root, dryRun);
    const secretScan = hook.result;
    warnings.push(...hookWarnings(hook));
    const migrations = await notionMigrations(product.root, brain!.config);
    let definitionsDiffer = false;
    if (!dryRun) {
      await writeProjects(projects, manifest!);
      const differs = await skillsDiffer(root, manifest!.skills.filter((skill) => !own.has(skill.name)));
      if (differs !== null) {
        definitionsDiffer = true;
        warnings.push({ code: "DEFINITIONS_DIFFER", message: `${differs}; run brain upgrade again.` });
      }
    }
    const reports = projects.map((project) => project.report);
    const yours = yourVersions(root, manifest!);
    const wouldAsk = wouldRefuse === "UPGRADE_NEEDS_YOU";
    warnings.push(...projectWarnings(reports));
    return {
      warnings,
      exitCode: definitionsDiffer || reports.some((report) => report.state === "unfinished") || wouldRefuse !== null ? 1 : 0,
      data: { dry_run: dryRun, dirty: dryRun ? status !== null && status.entries.length > 0 : undefined, version, files: changes.map(({ path, action }) => ({ path, action })), unchanged, converted: concepts.converted,
        skills: { from, to: { name: manifest!.name, version: manifest!.version }, retired, previous_cli: previousCli, competing, yours }, needs_you: needs.items,
        lint: { errors: lint.filter((x) => x.severity === "error").length, warnings: lint.filter((x) => x.severity === "warning").length }, notion_migrations: migrations, commit, pushed, secret_scan: secretScan,
        uncommitted, would_refuse: dryRun ? wouldRefuse : undefined,
        projects: reports, next: nextLines(reports) },
      human: [
        `${written.length} files ${dryRun ? "would change" : "changed"}, ${unchanged} unchanged`,
        ...(wouldRefuse !== null ? [`The upgrade would stop before writing: ${wouldAsk ? needsError(needs).human : refusalText(wouldRefuse, operation, uncommitted, agreedRefusal)}`] : []),
        ...(wouldAsk || needs.items.length === 0 ? [] : needsLines(needs)),
        ...yourVersionLines(yours),
        ...(wouldRefuse === null && uncommitted !== null && uncommitted.unrelated.length > 0 ? [leftAsTheyWere(uncommitted.unrelated.length)] : []),
        ...(hookLine(secretScan) === null ? [] : [hookLine(secretScan)!]),
        `${notionMigrationsLine(product.root, migrations)}\n${projectsHuman(reports)}`,
      ].join("\n"),
    };
  },
};

function rulesBlock(text: string): string | undefined {
  const starts = [...text.matchAll(START)]; const ends = [...text.matchAll(END)];
  if (starts.length !== 1 || ends.length !== 1 || ends[0]!.index! < starts[0]!.index!) return undefined;
  return text.slice(starts[0]!.index!, ends[0]!.index! + ends[0]![0].length);
}

async function parses(path: string): Promise<boolean> {
  try { JSON.parse((await readOptional(path)) ?? ""); return true; } catch { return false; }
}

async function exists(path: string): Promise<boolean> {
  try { await lstat(path); return true; } catch { return false; }
}

async function readOptional(path: string): Promise<string | null> {
  const buffer = await readOptionalBuffer(path);
  return buffer === null ? null : buffer.toString("utf8");
}

interface GitLeft { outcome: Restoration["outcome"]; paths: Unresolved[] }
interface Refused { root: string; now: Date; undo: Written; reason: string; git: GitLeft; noHead: boolean }

async function notCommitted({ root, now, undo, reason, git, noHead }: Refused): Promise<BrainError> {
  const refused = `Git didn't commit the upgrade (${reason})`;
  const files = await putBack(root, undo);
  if (files.outcome === "restored" && git.outcome === "restored") return new BrainError("UPGRADE_NOT_COMMITTED", `${refused}. Nothing of the upgrade was kept, and your own changes are untouched. Fix the cause, then run brain upgrade again.`);
  const error = new BrainError("UPGRADE_NOT_COMMITTED", refused);
  const staged = git.paths.filter((entry) => entry.reason === "still-staged").map(({ path }) => `"${path}"`).join(" ");
  const unstage = staged === "" ? "" : `Run \`git ${noHead ? "rm --cached" : "restore --staged"} -- ${staged}\` in the brain's folder`;
  if (files.outcome === "restored") {
    const state = git.outcome === "unknown" ? "what Git holds isn't known" : "what Git has staged isn't";
    return new BrainError("UPGRADE_NOT_COMMITTED", `${refused}. Every file is back as it was, but ${state}. ${namedPaths(git.paths)}. ${unstage === "" ? "Look at `git status`" : unstage}, fix the cause, then run brain upgrade again.`, { outcome: git.outcome, paths: git.paths, cause: causeOf(error) });
  }
  const op = await keepEvidence(root, now, undo.kept);
  const outcome = git.outcome === "unknown" ? "unknown" : files.outcome;
  return writeFailed("The upgrade", error, { outcome, paths: [...files.paths, ...git.paths] }, op, [nextAfter(op), unstage].filter(Boolean).join(". "));
}

function planAgents(current: string | null, template: string, config: Record<string, unknown>, readable: boolean, notes: readonly Note[], suppressions: Loaded) {
  const own = current === null ? undefined : rulesBlock(current);
  const rules = current === null ? template : own === undefined ? undefined : current.replace(own, () => rulesBlock(template)!);
  const styled = rules === undefined ? undefined : readable ? withStyleBlock(rules, styleLines(config)) : { text: rules };
  const structure = styled === undefined || !readable
    ? undefined
    : planStructureText(styled.text, structureBlock(indexNotes(notes, suppressions), config));
  return { rules, styled, structure, text: styled === undefined ? undefined : structure?.after ?? styled.text };
}

function footprintOf(root: string, written: readonly Change[], log: string | null, converted: ReadonlyArray<{ from: string; to: string }>): Footprint {
  const files: Footprint["files"] = new Map(written.map((change) => [change.path, change.action as "created" | "updated" | "removed"]));
  if (log !== null) files.set(log, "log");
  const folders = new Set<string>();
  for (const [path, action] of files) {
    if (action === "removed") continue;
    const parts = path.split("/");
    for (let index = 1; index < parts.length; index += 1) {
      const folder = parts.slice(0, index).join("/");
      if (!existsSync(join(root, folder))) folders.add(folder);
    }
  }
  return { files, folders, moved: new Set(converted.flatMap(({ from, to }) => [from, to])), log };
}

function withNote(notes: readonly Note[], path: string, text: string | null): Note[] {
  const others = notes.filter((note) => note.path !== path);
  const parsed = text === null ? null : parseNote(path, text);
  if (parsed !== null && !("code" in parsed)) others.push(parsed);
  return others.sort((a, b) => compareCodePoints(a.path, b.path));
}

function changedKnowledge(before: readonly Note[], after: readonly Note[]): Array<{ before: Note; after: Note }> {
  const earlier = new Map(before.map((note) => [note.id, note]));
  return after.flatMap((note) => {
    const was = earlier.get(note.id);
    return isKnowledge(note) && was !== undefined && was.raw !== note.raw ? [{ before: was, after: note }] : [];
  });
}

async function committedNotes(root: string, context: GitContext, status: StatusRead | null, written: ReadonlyArray<{ path: string }>): Promise<Note[]> {
  const upgraded = new Set(written.map(({ path }) => path));
  const notes: Note[] = [];
  for (const { path } of status?.entries ?? []) {
    if (!isNotePath(path) || upgraded.has(path)) continue;
    const text = (await headBytes(root, context, path))?.toString("utf8");
    const parsed = text === undefined ? null : parseNote(path, text);
    if (parsed !== null && !("code" in parsed)) notes.push(parsed);
  }
  return notes;
}

function configOf(text: string | null): Record<string, unknown> {
  try {
    const value = JSON.parse(text ?? "") as unknown;
    return isRecord(value) ? value : {};
  } catch {
    return {};
  }
}

function parsesText(text: string): boolean {
  try { JSON.parse(text); return true; } catch { return false; }
}

function firstStatusChange(before: StatusRead, after: StatusRead): string | null {
  const paths = [...new Set([...before.raw.keys(), ...after.raw.keys()])].sort(compare);
  return paths.find((path) => before.raw.get(path) !== after.raw.get(path)) ?? null;
}

function refusalText(code: ErrorCode, operation: string | null, uncommitted: UncommittedReport | null, agreed: BrainError | null): string {
  if (code === "AGREED_UNREADABLE" && agreed !== null) return agreed.message;
  if (code === "BRAIN_DIRTY" && uncommitted !== null) return conflictLines(uncommitted).join("\n");
  if (code === "GIT_IDENTITY_MISSING") return IDENTITY_MESSAGE;
  return gitOperationMessage(operation ?? "conflicts");
}

function renameKey(values: Record<string, unknown>, old: string, key: string): Record<string, unknown> {
  const value = typeof values[key] === "string" && values[key] !== "" ? values[key] : values[old];
  const next: Record<string, unknown> = {};
  for (const [name, existing] of Object.entries(values)) {
    if (name === old) next[key] = value;
    else if (name !== key) next[name] = existing;
  }
  return next;
}

async function lastUpgradeCli(root: string, context: GitContext | null, running: string): Promise<string | null> {
  if (context === null || context.head === null) return null;
  for (const subject of await commitSubjects(root)) {
    const match = /^upgrade: ultimate brain (\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)(?:, skills .*)?$/.exec(subject);
    if (match !== null && match[1] !== running) return match[1]!;
  }
  return null;
}
