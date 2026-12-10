export function slugify(title: string): string {
  let slug = title
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug.length > 60) {
    slug = slug.slice(0, 60);
    const cut = slug.lastIndexOf("-");
    if (cut !== -1) slug = slug.slice(0, cut);
  }
  return slug === "" ? "note" : slug;
}

export function newNotePath(type: string, title: string, date: string, taken: (path: string) => boolean, sourceKey?: unknown): string {
  const base = slugify(title);
  for (let n = 1; ; n += 1) {
    const slug = n === 1 ? base : `${base}-${n}`;
    const { path, claim } = layout(type, slug, date, sourceKey);
    if (!taken(claim)) return path;
  }
}

export function sourceFolder(sourceKey: unknown): "notion" | "files" | "text" | "apps" {
  if (typeof sourceKey === "string") {
    if (sourceKey.startsWith("file:")) return "files";
    if (sourceKey.startsWith("app:")) return "apps";
    if (sourceKey.startsWith("url:") || sourceKey.startsWith("agent:")) return "text";
  }
  return "notion";
}

function layout(type: string, slug: string, date: string, sourceKey?: unknown): { path: string; claim: string } {
  const file = (path: string) => ({ path, claim: path });
  switch (type) {
    case "domain": return file(`domains/${slug}.md`);
    case "area": return file(`areas/${slug}.md`);
    case "goal": return file(`goals/${slug}.md`);
    case "project": return { path: `projects/${slug}/project.md`, claim: `projects/${slug}` };
    case "person": return file(`knowledge/people/${slug}.md`);
    case "org": return file(`knowledge/orgs/${slug}.md`);
    case "question": return file(`knowledge/questions/${slug}.md`);
    case "reference": return file(`knowledge/references/${slug}.md`);
    case "meeting": return file(`knowledge/meetings/${date}-${slug}.md`);
    case "decision": return file(`knowledge/decisions/${date}-${slug}.md`);
    case "source": return file(`sources/${sourceFolder(sourceKey)}/${date}-${slug}.md`);
    case "memory": return file(`memories/${date.slice(0, 4)}/${date.slice(5, 7)}/${date}-${slug}.md`);
    case "proposal": return file(`_proposals/${date}-${slug}.md`);
    default: throw new Error(`No path layout for type ${type}`);
  }
}
