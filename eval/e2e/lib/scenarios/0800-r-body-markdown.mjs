import { UNATTENDED, check, WROTE } from "../scenario-parts.mjs";

export default {
  id: "r-body-markdown", title: "Each Document's and report's body is read as Markdown and gives the fingerprint the brain recorded, with no block read for an unchanged page (CC-270)", run: "agent", cwd: "brain", since: "0.22.0",
  prompt: () => `Do the brain-sync skill's "Accepted wording" steps 1 to 3 for every candidate, reading each body as spec/cli/page-body-markdown.md says, but plan, import and change nothing, in the brain or in Notion. For each candidate, give one line: "Body <note id>: <markdown or blocks> <the sha256: hash of body_markdown, or unconvertible>", where markdown or blocks names the read whose text you used. ${UNATTENDED}`,
  async judge({ reply, diff, session, ctx }) {
    const said = String(reply ?? "");
    const front = (n) => /^---\n([\s\S]*?)\n---/.exec(n.text)?.[1] ?? "";
    const value = (n, key) => new RegExp(`^${key}: (.+)$`, "m").exec(front(n))?.[1]?.trim().replace(/^["']|["']$/g, "") ?? null;
    const recorded = (n) => /["']?@notion_body["']?:\s*["']?(sha256:[0-9a-f]{64})/.exec(front(n))?.[1] ?? null;
    const candidates = Object.entries(ctx.pristine).filter(([, n]) => (n.type === "reference" && ["promoted", "workflow"].includes(value(n, "origin"))) || (n.type === "view" && value(n, "view_kind") === "report")).map(([id, n]) => ({ id, hash: recorded(n) })).filter((c) => c.hash !== null);
    const lines = Object.fromEntries([...said.matchAll(/Body\W+([a-z]+-[0-9a-z]{8})\W+(markdown|blocks)\W+(sha256:[0-9a-f]{64}|unconvertible)/gi)].map((m) => [m[1], { read: m[2].toLowerCase(), hash: m[3].toLowerCase() }]));
    const missing = candidates.filter((c) => !lines[c.id]);
    const differ = candidates.filter((c) => lines[c.id] && lines[c.id].hash !== c.hash);
    const byBlocks = candidates.filter((c) => lines[c.id]?.read === "blocks");
    return [check("every published candidate is named with its read and its hash", candidates.length > 0 && missing.length === 0, `${candidates.length} candidates${missing.length ? `, not named: ${missing.map((c) => c.id).join(", ")}` : ""}`),
      check("each body gives the fingerprint the brain recorded", differ.length === 0, differ.length ? differ.map((c) => `${c.id} ${lines[c.id].hash.slice(0, 15)}…, recorded ${c.hash.slice(0, 15)}…`).join("; ") : "all equal"),
      check("an unchanged page is read as Markdown, with no block read", byBlocks.length === 0, byBlocks.length ? `read as blocks: ${byBlocks.map((c) => c.id).join(", ")}` : "none read as blocks"),
      check("nothing is taken in", diff.created.length === 0 && diff.changed.length === 0, `${diff.created.length} created, ${diff.changed.length} changed`, WROTE),
      check("nothing is written to Notion", session.notion.guard.writes === 0, `${session.notion.guard.writes} writes`, WROTE)];
  },
};
