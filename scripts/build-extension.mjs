import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, posix, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { crc32, deflateRawSync } from "node:zlib";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ENTRY = "dist/mcp/main.js";
const SPANISH_LOCALES = ["es-419", "es-ES"];
const USAGE = "Usage: node scripts/build-extension.mjs [--out <folder>]   (after npm run build)";

export async function buildExtension(outFolder, root = ROOT) {
  const product = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const built = (path) => import(pathToFileURL(join(root, "dist", ...path.split("/"))).href);
  const { TOOLS } = await built("mcp/tools.js");
  const { desktopTexts, TOOLS_FOR_A_SPANISH_READER } = await built("text/desktop.js");
  const files = [
    ...modulesFrom(root, ENTRY),
    ...filesUnder(root, "spec/schemas"),
    ...dependenciesOf(root, product).flatMap((name) => filesUnder(root, `node_modules/${name}`)),
    "package.json", "LICENSE",
  ].map((path) => ({ path, content: readFileSync(join(root, path)) }));
  const english = manifestOf(product, TOOLS, desktopTexts.all.en.extension);
  const spanish = {
    display_name: english.display_name,
    description: desktopTexts.all.es.extension,
    tools: TOOLS.map(({ name }) => ({ name, description: TOOLS_FOR_A_SPANISH_READER[name] })),
  };
  const jsonFile = (path, value) => ({ path, content: Buffer.from(`${JSON.stringify(value, null, 2)}\n`) });
  const texts = [jsonFile("manifest.json", english), ...SPANISH_LOCALES.map((locale) => jsonFile(english.localization.resources.replace("${locale}", locale), spanish))];
  mkdirSync(outFolder, { recursive: true });
  const file = join(outFolder, `ultimate-brain-${product.version}.mcpb`);
  writeFileSync(file, zipOf([...texts, ...files]));
  return file;
}

function manifestOf(product, tools, description) {
  return {
    manifest_version: "0.3",
    name: product.name,
    display_name: "Ultimate Brain",
    version: product.version,
    description,
    author: { name: product.author },
    repository: { type: "git", url: product.repository.url.replace(/^git\+/, "") },
    homepage: product.homepage,
    license: product.license,
    localization: { resources: "mcpb-resources/${locale}.json", default_locale: "en-US" },
    server: {
      type: "node",
      entry_point: ENTRY,
      mcp_config: { command: "node", args: [`\${__dirname}/${ENTRY}`, "${user_config.brain}"], env: {} },
    },
    tools: tools.map(({ name, description }) => ({ name, description })),
    compatibility: { platforms: ["darwin", "win32"] },
    user_config: {
      brain: { type: "directory", title: "Your brain folder", description: "The folder your brain is in.", required: true },
    },
  };
}

function modulesFrom(root, entry) {
  const found = new Set([entry]);
  for (const path of found) {
    for (const [, target] of readFileSync(join(root, path), "utf8").matchAll(/\bfrom "(\.{1,2}\/[^"]+)"/g)) found.add(posix.join(posix.dirname(path), target));
  }
  return [...found].sort();
}

function dependenciesOf(root, product) {
  const found = new Set(Object.keys(product.dependencies));
  for (const name of found) {
    const { dependencies = {} } = JSON.parse(readFileSync(join(root, "node_modules", name, "package.json"), "utf8"));
    for (const next of Object.keys(dependencies)) found.add(next);
  }
  return [...found].sort();
}

function filesUnder(root, folder) {
  return readdirSync(join(root, folder), { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .sort();
}

const UTF8_NAMES = 0x0800;
const DEFLATED = 8;
const ZIP_2_0 = 20;
const MADE_ON_UNIX = (3 << 8) | ZIP_2_0;
const READABLE_FILE = (0o100644 << 16) >>> 0;
const FIRST_ZIP_DAY = (1 << 5) | 1;

export function zipOf(entries) {
  const local = [];
  const central = [];
  let offset = 0;
  for (const { path, content } of entries) {
    const name = Buffer.from(path, "utf8");
    const packed = deflateRawSync(content, { level: 9 });
    const shared = Buffer.alloc(26);
    shared.writeUInt16LE(ZIP_2_0, 0);
    shared.writeUInt16LE(UTF8_NAMES, 2);
    shared.writeUInt16LE(DEFLATED, 4);
    shared.writeUInt16LE(FIRST_ZIP_DAY, 8);
    shared.writeUInt32LE(crc32(content), 10);
    shared.writeUInt32LE(packed.length, 14);
    shared.writeUInt32LE(content.length, 18);
    shared.writeUInt16LE(name.length, 22);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(READABLE_FILE, 6);
    tail.writeUInt32LE(offset, 10);
    const header = Buffer.concat([Buffer.from("PK\u0003\u0004"), shared, name]);
    const madeBy = Buffer.alloc(2);
    madeBy.writeUInt16LE(MADE_ON_UNIX);
    central.push(Buffer.concat([Buffer.from("PK\u0001\u0002"), madeBy, shared, tail, name]));
    local.push(header, packed);
    offset += header.length + packed.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(18);
  end.writeUInt16LE(entries.length, 4);
  end.writeUInt16LE(entries.length, 6);
  end.writeUInt32LE(directory.length, 8);
  end.writeUInt32LE(offset, 12);
  return Buffer.concat([...local, directory, Buffer.from("PK\u0005\u0006"), end]);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const { values } = parseArgs({ options: { out: { type: "string" } } });
    process.stdout.write(`${await buildExtension(resolve(values.out ?? "."))}\n`);
  } catch (error) {
    process.stderr.write(`${error.message}\n${USAGE}\n`);
    process.exitCode = 1;
  }
}
