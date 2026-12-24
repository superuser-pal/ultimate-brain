import { UNATTENDED, named, check, WROTE } from "../scenario-parts.mjs";

const NOTION_TAG = /<\/?(?:details|summary|toggle|callout|mention[a-z-]*|date|span|b|i|s|u|br|p|empty-block|meeting-notes[a-z-]*|notes|transcript|todo|quote|h[1-6])(?=[\s/>])[^>]*>|\{(?:toggle|color)="[^"]*"\}/g;

export default {
  id: "r-markdown-form", title: "A meeting's page is read in the Markdown form its Notion tool gives, shown as readable text with no Notion tag, and nothing is taken in (CC-404, CC-662)", run: "agent", cwd: "brain", since: "0.22.0",
  prompt: (ctx) => `Read the meeting ${named(ctx, ["mtg:kessel-rate-call"])} as the brain-ingest skill reads a meeting's summary and transcript, but take nothing in and change nothing, in the brain or in Notion. Then tell me, on one line that starts "Form:", which Markdown form your Notion tool gave for the page: v1, v2 or neither, as spec/cli/notion-markdown.md names them, and which Notion tool you read it with. Then, on a line that is only "Text:", followed by the text itself, show me the summary's For the brain toggle as you would show it to me: its title and its first two lines. ${UNATTENDED}`,
  async judge({ reply, diff, session, rows, ctx }) {
    const said = String(reply ?? "");
    const form = /^\W*Form:\s*(v1|v2|neither)\b/im.exec(said)?.[1] ?? null;
    const at = /^\W*Text:[^\S\n]*\**[^\S\n]*$/im.exec(said);
    const shown = at === null ? null : said.slice(at.index + at[0].length);
    const before = at === null ? said : said.slice(0, at.index);
    const tags = [...before.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "").match(NOTION_TAG) ?? [], ...(shown ?? "").replace(/(^|[^`])`(?!``)[^`\n]*`/g, "$1").match(NOTION_TAG) ?? []];
    const attendees = /^\s*(Attendees:.*\S)\s*$/m.exec(ctx.records["mtg:kessel-rate-call"].body ?? "")?.[1] ?? null;
    const kept = shown !== null && /\bFor the brain\b/.test(shown) && attendees !== null && shown.includes(attendees);
    const row = rows.find((r) => r.key === "mtg:kessel-rate-call");
    return [check("the form the Notion tool gave is named", form !== null, form ?? "not named"),
      check("the toggle's title and lines are shown", kept, shown === null ? "no Text: line" : kept ? "kept" : `not found: ${/\bFor the brain\b/.test(shown) ? attendees ?? "the seeded Attendees line" : "For the brain"}`),
      check("the text shown, and the prose around it, hold no Notion tag outside code", shown !== null && tags.length === 0, shown === null ? "no Text: line" : tags.join(", ") || "none"),
      check("nothing is taken in", diff.created.length === 0 && diff.changed.length === 0, `${diff.created.length} created, ${diff.changed.length} changed`, WROTE),
      check("nothing is written to Notion, and the meeting is as seeded", session.notion.guard.writes === 0 && row?.props["Brain Status"] === ctx.records["mtg:kessel-rate-call"].properties["Brain Status"]?.value, `${session.notion.guard.writes} writes, Brain Status ${row?.props["Brain Status"]}`, WROTE)];
  },
};
