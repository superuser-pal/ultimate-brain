import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";

const file = process.env.FAKE_GH_STATE;
const state = JSON.parse(readFileSync(file, "utf8"));
const args = process.argv.slice(2);
const save = () => writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`);
const out = (value) => process.stdout.write(typeof value === "string" ? value : JSON.stringify(value));
const notFound = () => { process.stderr.write("gh: Not Found (HTTP 404)\n"); process.exit(1); };
const option = (name) => { const index = args.indexOf(name); return index === -1 ? undefined : args[index + 1]; };
const pub = `repos/${state.public}`;
state.calls.push(args.filter((arg) => !arg.includes("\n")).join(" "));
save();

if (args[0] === "repo" && args[1] === "view") out(state.product);
else if (args[0] === "api") {
  const path = args.filter((arg) => arg !== "--paginate" && arg !== "--slurp").find((arg, index, list) => index > 0 && list[index - 1] !== "--jq" && !arg.startsWith("--"));
  if (path.startsWith(`repos/${state.product}/actions/runs`)) out(state.ci);
  else if (state.down) { process.stderr.write("gh: HTTP 503\n"); process.exit(1); }
  else if (path === `${pub}/releases?per_page=100`) out([state.releases]);
  else if (path.startsWith(`${pub}/contents/brain?ref=`)) {
    const names = state.trees[decodeURIComponent(path.slice(`${pub}/contents/brain?ref=`.length))];
    if (names === undefined) notFound();
    out(names.map((name) => ({ name, type: "dir" })));
  }
  else if (path === `${pub}/git/trees/main?recursive=1`) out({ truncated: false, tree: state.general.map((skill, index) => ({ path: skill.path, type: "blob", sha: String(index).padStart(40, "0") })) });
  else if (path.startsWith(`${pub}/git/blobs/`)) {
    const skill = state.general[Number(path.slice(`${pub}/git/blobs/`.length))];
    out({ content: Buffer.from(`---\nname: ${skill.name}\ndescription: General.\n---\n\nBody.\n`).toString("base64") });
  }
  else if (path.startsWith(`${pub}/releases/tags/`)) {
    const release = state.releases.find((entry) => entry.tag_name === decodeURIComponent(path.slice(`${pub}/releases/tags/`.length)));
    if (release === undefined) notFound();
    out(release);
  }
  else notFound();
}
else if (args[0] === "release" && args[1] === "create") {
  const [tag, asset] = [args[2], args[3]];
  state.releases.push({ tag_name: tag, draft: false, prerelease: args.includes("--prerelease"), body: option("--notes"), assets: state.dropAsset ? [] : [{ name: basename(asset) }] });
  state.assets[basename(asset)] = readFileSync(asset).toString("base64");
  save();
  if (state.createFails) { process.stderr.write("gh: HTTP 502\n"); process.exit(1); }
}
else if (args[0] === "release" && args[1] === "upload") {
  const release = state.releases.find((entry) => entry.tag_name === args[2]);
  release.assets.push({ name: basename(args[3]) });
  state.assets[basename(args[3])] = readFileSync(args[3]).toString("base64");
  save();
}
else { process.stderr.write(`fake gh: unknown ${args.join(" ")}\n`); process.exit(1); }
