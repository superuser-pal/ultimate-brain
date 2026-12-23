import { createHash } from "node:crypto";

import { createCalendar, createDrive, createGmail, createSlack, createTeams, withDatabases } from "../eval/e2e/lib/connectors.mjs";

export const LABEL = "For the brain";
export const FOLDER = "1RoOtFoLdErIdAbCdEfGhIjKlMn";
const SUBFOLDER = "1FoLdErIdAbCdEfGhIjKlMnOpQrSt";
const MY_DRIVE = "0MyDrive";
export const SLACK = "C0123ABCD";
export const TEAMS = "19:a1b2c3d4@thread.tacv2";
export const CALENDAR = "brain@group.calendar.example";
export const SPREADSHEET = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345";
export const DATABASE = "4d5e6f70-8192-4a3b-9c4d-5e6f708192a3";
const PROPERTIES = { Name: { id: "title", type: "title" }, Stage: { id: "s", type: "select" }, [LABEL]: { id: "t", type: "checkbox" } };
const DAY = 24 * 60 * 60 * 1000;

const hex = (text) => createHash("sha256").update(text, "utf8").digest("hex");
const seconds = (at) => Date.parse(at) / 1000;
const iso = (ms) => new Date(ms).toISOString();
const single = (text) => [{ tagged: true, read: async () => text }];
const defaultsOf = ({ n, ...entry }) => ({ n, title: `Item ${n}`, text: `Text of item ${n}.`, at: `2026-11-0${n}T09:00:00Z`, ...entry });

export const rowUuid = (n) => `5e6f7081-92a3-4b4c-8d5e-6f70819200${String(n).padStart(2, "0")}`;
const rowBody = (title, status) => `Title: ${title}\nStatus: ${status}\n`;
const rowKey = (title) => `app:sheets/${SPREADSHEET}/${hex(`Clients\n${title}`).slice(0, 16)}`;

function createSheet({ rows, ignoresMark = false }) {
  return { ignoresMark, call: async () => ({ values: [["Name", "Stage", LABEL], ...rows.map((r) => [r.title, r.text, r.outside ? "FALSE" : "TRUE"])] }) };
}

export const CASES = {
  gmail: {
    label: "Gmail", rule: "gmail", kind: "email", tag: LABEL,
    key: ({ n }) => `app:gmail/thread${n}`,
    fixture: (entries, unfiltered) => ({
      ignoresLabel: unfiltered, labels: [{ id: "INBOX", name: "INBOX" }, { id: "Label_7", name: LABEL }],
      threads: entries.map((e) => ({ id: `thread${e.n}`, messages: e.messages ?? [{ id: `msg${e.n}`, from: "dana@acme.example", date: e.at, labels: e.outside ? ["INBOX"] : ["INBOX", "Label_7"], subject: e.title, text: e.text }] })),
    }),
    open: createGmail,
    async list(app) {
      const names = Object.fromEntries((await app.call("list_labels")).labels.map((l) => [l.id, l.name]));
      const { threads = [] } = await app.call("search_threads", { query: `label:"${LABEL}"` });
      return Promise.all(threads.map(async ({ id }) => {
        const { messages } = await app.call("get_thread", { threadId: id, messageFormat: "METADATA_ONLY" });
        const tagged = messages.filter((m) => m.labelIds.includes("Label_7"));
        const { subject } = await app.call("get_message", { messageId: messages[0].id, messageFormat: "MINIMAL" });
        return {
          title: subject,
          item: { id, tags: [...new Set(messages.flatMap((m) => m.labelIds.map((l) => names[l])))], changed: (tagged.at(-1) ?? messages.at(-1)).date },
          parts: messages.map((m) => ({ tagged: tagged.includes(m), read: async () => (await app.call("get_message", { messageId: m.id })).plaintextBody })),
        };
      }));
    },
  },
  drive: {
    label: "Google Drive", rule: "drive", kind: "document", tag: FOLDER, sameTextIsOne: true,
    key: ({ n }) => `app:drive/file${n}`,
    given: ({ title }) => ({ file_name: `${title.replace(/[^\w ]/g, "")}.txt`, converter: "verbatim" }),
    fixture: (entries, unfiltered) => ({
      ignoresFolder: unfiltered, files: [
        { id: FOLDER, title: LABEL, mimeType: "application/vnd.google-apps.folder", parentId: MY_DRIVE, modifiedTime: "2026-10-01T09:00:00Z" },
        { id: SUBFOLDER, title: "Moved", mimeType: "application/vnd.google-apps.folder", parentId: FOLDER, modifiedTime: "2026-10-01T09:00:00Z" },
        ...entries.map((e) => ({ id: `file${e.n}`, title: e.title, mimeType: "text/plain", parentId: e.outside ? MY_DRIVE : e.moved ? SUBFOLDER : FOLDER, modifiedTime: e.at, content: e.text })),
      ],
    }),
    open: createDrive,
    async list(app) {
      const { files } = await app.call("search_files", { query: `'${FOLDER}' in ancestors`, excludeContentSnippets: true });
      const folders = new Map(files.filter((f) => f.mimeType.endsWith(".folder")).map((f) => [f.id, f]));
      const climb = (id) => [id, ...(id !== FOLDER && folders.has(id) ? climb(folders.get(id).parentId) : [])];
      return files.filter((f) => !folders.has(f.id)).map((f) => {
        const tags = climb(f.parentId);
        const below = tags.filter((id) => id !== FOLDER && folders.has(id)).map((id) => folders.get(id).title).reverse();
        return {
          title: f.title, parts: [{ tagged: true, read: async () => (await app.call("read_file_content", { fileId: f.id })).content }],
          item: { id: f.id, tags, changed: f.modifiedTime, mime: f.mimeType, path: [...below, f.title].join("/") },
        };
      });
    },
  },
  sheets: {
    label: "Google Sheets, its rows", rule: "database:tab", kind: "row", database: "sheets", readsWithTheList: true, sameTextIsOne: true,
    key: ({ n, title = `Item ${n}` }) => rowKey(title),
    body: ({ title, text }) => rowBody(title, text),
    fixture: (entries, unfiltered) => ({ rows: entries, ignoresMark: unfiltered }),
    open: createSheet,
    async list(app) {
      const { values: [, ...rows] } = await app.call("get_values", { spreadsheetId: SPREADSHEET, range: "Clients!A:C" });
      return rows.map(([title, status, mark], index) => ({ title, item: { row: index + 2, tags: [mark === "FALSE" ? "unchecked" : "checked"], values: { title, status } } }))
        .filter(({ item }) => app.ignoresMark || item.tags[0] === "checked");
    },
  },
  slack: {
    label: "Slack", rule: "slack", kind: "chat", tag: SLACK,
    key: ({ at, n }) => `app:slack/${SLACK}/${seconds(at ?? defaultsOf({ n }).at)}.000100`,
    fixture: (entries, unfiltered) => {
      const message = (e) => ({ ts: `${seconds(e.at)}.000100`, user: "Dana", text: e.text, title: e.title, replies: entries.filter((r) => r.replyTo === e.n).map(message) });
      const top = entries.filter((e) => e.replyTo === undefined);
      return { ignoresChannel: unfiltered, channels: [
        { id: "C0123ABCD2", name: "general", messages: top.filter((e) => e.outside).map(message) },
        { id: SLACK, name: "for-the-brain", messages: top.filter((e) => !e.outside).map(message).reverse() },
      ] };
    },
    open: createSlack,
    async list(app) {
      const { messages: top } = await app.call("slack_read_channel", { channel_id: SLACK });
      const entries = await Promise.all(top.map(async (m) => {
        const thread = m.reply_count === 0 ? [] : (await app.call("slack_read_thread", { channel_id: SLACK, message_ts: m.ts })).messages.filter((r) => r.ts !== m.ts);
        return [m, ...thread.map((r) => ({ ...r, inThread: true }))];
      }));
      return entries.flat().map((m) => ({ title: m.title, inThread: m.inThread, parts: single(m.text), item: { id: `${m.channel}/${m.ts}`, tags: [m.channel], changed: iso(Number(m.ts) * 1000) } }));
    },
  },
  teams: {
    label: "Teams", rule: "teams", kind: "chat", tag: TEAMS,
    key: ({ at, n }) => `app:teams/${TEAMS}/${Date.parse(at ?? defaultsOf({ n }).at)}`,
    fixture: (entries, unfiltered) => {
      const of = (channel, outside) => ({ id: channel, displayName: channel, messages: entries.filter((e) => (e.outside === true) === outside).map((e) => ({
        id: String(Date.parse(e.at)), createdDateTime: e.at, from: "Dana", subject: e.title, text: e.text, channelIdentity: { channelId: channel },
        ...(e.replyTo === undefined ? {} : { replyToId: String(Date.parse(entries.find((p) => p.n === e.replyTo).at)) }),
      })) });
      return { ignoresChannel: unfiltered, team: { id: "team", displayName: "Acme" }, channels: [of("19:general@thread.tacv2", true), of(TEAMS, false)] };
    },
    open: createTeams,
    async list(app) {
      const { messages } = await app.call("teams_list_channel_messages", { teamId: "team", channelId: TEAMS });
      const idOf = (m, id) => `${m.channelIdentity.channelId}/${id}`;
      return messages.map((m) => ({ title: m.subject, under: m.replyToId && idOf(m, m.replyToId), parts: single(m.text), item: { id: idOf(m, m.id), tags: [m.channelIdentity.channelId], changed: m.createdDateTime } }));
    },
  },
  calendar: {
    label: "Google Calendar", rule: "calendar", kind: "note", tag: CALENDAR,
    key: ({ n }) => `app:calendar/evt${n}`,
    fixture: (entries, unfiltered) => {
      const event = (e, more = {}) => ({ id: `evt${e.n}`, status: "confirmed", updated: e.at, summary: e.title, description: e.text, start: { dateTime: "2026-12-10T09:00:00Z" }, end: { dateTime: "2026-12-10T10:00:00Z" }, ...more });
      const dates = (e) => (e.dates ?? []).map((date) => event(e, {
        id: `evt${e.n}_${date.day.replaceAll("-", "")}`, recurringEventId: `evt${e.n}`, updated: date.at ?? e.at, status: date.cancelled ? "cancelled" : "confirmed",
        description: date.text, start: { dateTime: `${date.day}T09:00:00Z` }, end: { dateTime: `${date.day}T10:00:00Z` },
      }));
      const of = (outside) => entries.filter((e) => (e.outside === true) === outside).flatMap((e) => (e.dates ? dates(e) : [event(e)]));
      return { ignoresCalendar: unfiltered, calendars: [{ id: "dana@acme.example", summary: "Dana", events: of(true) }, { id: CALENDAR, summary: LABEL, events: of(false) }] };
    },
    open: createCalendar,
    async list(app, now) {
      const { calendars } = await app.call("list_calendars");
      const { summary, events } = await app.call("list_events", { calendarId: CALENDAR, startTime: iso(Date.parse(now) - 30 * DAY), endTime: iso(Date.parse(now) + 30 * DAY) });
      const place = calendars.find((c) => c.id === CALENDAR).summary === summary ? CALENDAR : summary;
      return events.filter((e) => e.status !== "cancelled").map((e) => ({ title: e.summary, dateId: e.id, parts: single(e.description), item: { id: e.recurringEventId ?? e.id, tags: [place], changed: e.updated } }));
    },
  },
  notion: {
    label: "A Notion database of yours", rule: "database:space", kind: "row", database: "notion", readsWithTheList: true,
    key: ({ n }) => `notion:${rowUuid(n)}`,
    body: ({ title, text }) => rowBody(title, text),
    fixture: (entries, unfiltered) => ({
      unfiltered, databases: [{ id: DATABASE, source: DATABASE, title: "Clients", parent: "page", properties: PROPERTIES, rows: entries.map((e) => ({ id: rowUuid(e.n), values: { Name: e.title, Stage: e.text, [LABEL]: e.outside !== true } })) }],
    }),
    open: (fixture, record) => ({ unfiltered: fixture.unfiltered, ...withDatabases({ call: async () => { throw new Error("outside the made-up database"); } }, fixture, record) }),
    async list(app) {
      const marked = app.unfiltered ? {} : { filter: { property: "t", checkbox: { equals: true } } };
      const { results } = await app.call("API-query-data-source", { data_source_id: DATABASE, ...marked, filter_properties: ["title", "s", "t"] });
      return results.map(({ id, properties }) => {
        const title = properties.Name.title[0].plain_text;
        return { title, item: { id, tags: [properties[LABEL].checkbox ? "checked" : "unchecked"], values: { title, status: properties.Stage.select.name } } };
      });
    },
  },
};

export const sceneOf = (app, entries, { unfiltered = false } = {}) => CASES[app].fixture(entries.map(defaultsOf), unfiltered);
export const bodyOf = (app, entry) => (CASES[app].body ?? (({ text }) => `${text}\n`))(defaultsOf(entry));

export function connectCommands(app, area, never) {
  const { rule, tag, database } = CASES[app];
  const nevers = never === undefined ? {} : { never };
  if (!database) return [[["pull", "rule", app], { take: "What I tag", tag, tag_name: tag, area, when: "catch-up", ...nevers }], [["switch", "on", app]]];
  const name = rule.slice("database:".length);
  const place = database === "notion" ? ["--id", DATABASE] : ["--id", SPREADSHEET, "--sheet", "Clients"];
  const column = (title, id) => ({ name: title, ...(database === "notion" ? { id } : {}) });
  return [
    [["database", "add", name, "--title", "Clients", "--app", database, "--area", area, "--purpose", "Our clients", "--write", "no", ...place]],
    [["database", "connect", name, "--mode", "source"], { map: { title: column("Name", "title"), status: column("Stage", "s"), tag: column(LABEL, "t") }, ...nevers }],
    [["switch", "on", rule]],
  ];
}

const message = (id, labelled, text, at) => ({ id, from: "dana@acme.example", date: at, labels: labelled ? ["INBOX", "Label_7"] : ["INBOX"], subject: "Quote", text });
const thread = ["one", "two", "three", "four", "five", "six"].map((word, i) => message(`msg${i}`, false, `Private ${word}.`, `2026-11-01T0${i}:00:00Z`));
const weekly = (third) => [{ day: "2026-12-10", text: "10 December, room A." }, { day: "2026-12-17", text: "17 December, room A." }, { day: "2026-12-24", text: "24 December, room A.", ...third }];
const LATER = "2026-12-08T10:00:00Z";
const CANCELLED = { cancelled: true, at: LATER };
const row = (text) => [{ n: 1, title: "Acme", text }, { n: 2, title: "Bolt", text: "Won" }];
const replies = [{ n: 1, text: "Shall we ship on Friday?" }, { n: 2, replyTo: 1, text: "Yes, on Friday." }, { n: 3, text: "The demo is on Monday." }];
const repliesIn = (app) => Object.fromEntries(replies.map((entry) => [CASES[app].key(entry), [`${entry.text}\n`]]));
const unchanged = (value) => value;

export const OWN = {
  gmail: {
    rule: "only the labelled messages of a thread come in, the label found past the five a search shows",
    scenes: [[{ n: 1, messages: [...thread, message("msg6", true, "The quote is EUR 900.", "2026-11-01T07:00:00Z")] }]],
    sources: { "app:gmail/thread1": ["The quote is EUR 900.\n"] },
    fault: { takesPart: () => true },
  },
  drive: {
    rule: "a file moved inside the folder is the same file, a revision is its next version even when it goes back to an earlier text, and one moved out stays here as it was",
    scenes: [[{ n: 1, title: "Prices", text: "EUR 45." }], [{ n: 1, title: "Prices", text: "EUR 45.", moved: true }], [{ n: 1, title: "Prices", text: "EUR 60.", moved: true, at: LATER }], [{ n: 1, title: "Prices", text: "EUR 45.", moved: true, at: "2026-12-12T10:00:00Z" }], [{ n: 1, title: "Prices", text: "EUR 45.", outside: true, at: "2026-12-12T10:00:00Z" }]],
    sources: { "app:drive/file1": ["EUR 45.\n", "EUR 60.\n", "EUR 45.\n"] },
    fault: { arrange: (entries) => entries.map((e) => (e.item.path === undefined ? e : { ...e, item: { ...e.item, id: hex(e.item.path) } })) },
  },
  sheets: {
    rule: "a row set back to an earlier value is a new version, whatever its place in the tab",
    scenes: [row("Proposal"), row("Won"), row("Won").reverse(), row("Proposal").reverse()],
    sources: { [rowKey("Acme")]: ["Proposal", "Won", "Proposal"].map((status) => rowBody("Acme", status)), [rowKey("Bolt")]: [rowBody("Bolt", "Won")] },
    fault: { skips: (item, bodies) => bodies.includes(item.body) },
  },
  slack: {
    rule: "a reply only its thread shows is a message of its own",
    scenes: [replies],
    sources: repliesIn("slack"),
    fault: { arrange: (entries) => entries.filter((e) => !e.inThread) },
  },
  teams: {
    rule: "a reply listed beside its message keeps its own id and text",
    scenes: [replies],
    sources: repliesIn("teams"),
    fault: { arrange: (entries) => entries.filter((e) => !e.under).map((e) => ({ ...e, parts: [...(e.parts ?? []), ...entries.filter((r) => r.under && r.under === e.item.id).flatMap((r) => r.parts)] })) },
  },
  calendar: {
    rule: "a repeated event is one item, and a date changed or cancelled belongs to its series",
    scenes: [[{ n: 1, dates: weekly({}) }], [{ n: 1, dates: weekly({ at: LATER, text: "24 December, room B." }) }], [{ n: 1, dates: weekly(CANCELLED) }]],
    sources: { "app:calendar/evt1": [["10 December, room A.", "17 December, room A.", "24 December, room A."], ["10 December, room A.", "17 December, room A.", "24 December, room B."]].map((lines) => `${lines.join("\n")}\n`) },
    fault: { arrange: (entries) => entries.map((e) => (e.dateId === undefined ? e : { ...e, item: { ...e.item, id: e.dateId } })) },
  },
  notion: {
    rule: "a row renamed is the same row",
    scenes: [[{ n: 1, title: "Acme", text: "Won" }], [{ n: 1, title: "Acme Ltd", text: "Won" }]],
    sources: { [`notion:${rowUuid(1)}`]: [rowBody("Acme", "Won"), rowBody("Acme Ltd", "Won")] },
    fault: { arrange: (entries) => entries.map((e) => (e.item.values && e.item.id ? { ...e, item: { ...e.item, id: hex(e.title).slice(0, 32) } } : e)) },
  },
};

export const NO_FAULT = { takesPart: (part) => part.tagged, arrange: unchanged, skips: () => false };
