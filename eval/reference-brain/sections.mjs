const KEPT_HEADINGS = { Areas: ["Area brain brief"], Projects: ["Project brief", "Decision log"] };
const isRemovedWhole = (name) => name === "Workflow" || /^(?:Repo tasks|Tareas del repo) · \S/.test(name);

export const hasSections = (database) => Object.hasOwn(KEPT_HEADINGS, database);

export function seedSections(record) {
  const sections = Object.fromEntries(KEPT_HEADINGS[record.database].map((name) => [name, []]));
  for (const part of record.body.split(/^## /m).slice(1)) {
    const [name, ...lines] = part.split("\n");
    if (!Object.hasOwn(sections, name)) throw new Error(`${record.key}: the seed has a section the reset doesn't know: ${name}`);
    sections[name] = lines.filter((line) => line.trim()).map((line) => line.startsWith("- ") ? { type: "bulleted_list_item", markdown: line.slice(2) } : { type: "paragraph", markdown: line });
  }
  return sections;
}

const plainText = (richText) => (richText ?? []).map((t) => t.plain_text ?? t.text?.content ?? "").join("");
const withoutBold = (markdown) => markdown.replace(/\*\*(.+?)\*\*/g, "$1");

const notion = {
  toggleHeadingName: (block) => /^heading_\d$/.test(block.type) && block[block.type].is_toggleable ? plainText(block[block.type].rich_text) : null,
  isBlank: (block) => block.type === "paragraph" && !block.has_children && plainText(block.paragraph.rich_text).trim() === "",
  isLine: (block, line) => block.type === line.type && !block.has_children && plainText(block[block.type].rich_text) === withoutBold(line.markdown),
  block: ({ type, markdown }) => ({
    object: "block", type,
    [type]: { rich_text: markdown.split(/(\*\*.+?\*\*)/).filter(Boolean).map((part) => ({ type: "text", text: { content: withoutBold(part) }, annotations: { bold: part.startsWith("**") } })) },
  }),
  remove: (api, block, note) => api("DELETE", `/blocks/${block.id}`, null, note),
  append: (api, heading, lines, note, recover) => api("PATCH", `/blocks/${heading.id}/children`, { children: lines.map(notion.block) }, note, { recover }),
};

const matches = (blocks, lines) => {
  const written = blocks.filter((b) => !notion.isBlank(b));
  return written.length === lines.length && written.every((b, i) => notion.isLine(b, lines[i]));
};

export async function putSectionsBack({ api, children, page, record, tries = 1, wait = async () => {} }) {
  const seed = seedSections(record);
  const note = `${record.database} ${record.key} section`;
  const read = async () => (await children(page)).map((block) => ({ block, name: notion.toggleHeadingName(block) })).filter((h) => h.name !== null);
  const notFound = (headings) => Object.keys(seed).filter((name) => seed[name].length && !headings.some((h) => h.name === name)).length;
  let headings = await read();
  for (let left = tries - 1; left > 0 && notFound(headings); left--) { await wait(); headings = await read(); }

  const counts = { set_back: 0, removed: 0, matched: 0, not_found: notFound(headings) };
  for (const { block, name } of headings) {
    if (isRemovedWhole(name)) { await notion.remove(api, block, `${note}, removed`); counts.removed++; continue; }
    if (!Object.hasOwn(seed, name)) continue;
    const content = block.has_children ? await children(block.id) : [];
    if (matches(content, seed[name])) { counts.matched++; continue; }
    for (const b of content) await notion.remove(api, b, `${note}, emptied`);
    if (seed[name].length) await notion.append(api, block, seed[name], `${note}, the seed's text`, async () => (matches(await children(block.id), seed[name]) ? { id: block.id } : null));
    counts.set_back++;
  }
  return counts;
}
