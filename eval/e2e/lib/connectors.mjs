import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createTools, guardFromEnv, listed, parsed, serve, TOOLS } from "./notion-mcp.mjs";

const LIFECYCLE = join(dirname(fileURLToPath(import.meta.url)), "lifecycle.mjs");
const OBJECT = { type: "object", additionalProperties: true };
const STRING = { type: "string" };
const bare = (id) => String(id ?? "").replaceAll("-", "").toLowerCase();

export const GMAIL_SERVER = "claude_ai_Gmail";
export const GMAIL_READ = `mcp__${GMAIL_SERVER}__get_message`;

export const GMAIL_TOOLS = {
  list_labels: { props: {}, description: "Lists the labels of the Gmail account, each with its id and display name" },
  search_threads: { props: { query: STRING, pageSize: { type: "integer" }, pageToken: STRING, view: STRING }, description: "Searches threads in Gmail syntax (label:\"<display name>\"). Each thread has its id, messageCount and up to 5 messages with their labelIds, subject and snippet, never a body. An empty object means no thread matches" },
  get_thread: { props: { threadId: STRING, messageFormat: STRING }, description: "Retrieves a thread: PLAIN_TEXT (default) with the bodies, MINIMAL with subject and snippet, METADATA_ONLY with neither" },
  get_message: { props: { messageId: STRING, messageFormat: STRING }, description: "Retrieves one message by messageId: PLAIN_TEXT (default) with its body, MINIMAL with subject and snippet, METADATA_ONLY with neither" },
  send_message: { write: true, props: { to: STRING, subject: STRING, body: STRING }, description: "Sends an email" },
  reply: { write: true, props: { threadId: STRING, body: STRING }, description: "Replies to a thread" },
  create_draft: { write: true, props: { to: STRING, subject: STRING, body: STRING }, description: "Creates a draft" },
  label_thread: { write: true, props: { threadId: STRING, labelIds: { type: "array", items: STRING } }, description: "Adds labels to a thread" },
};

export const CREATE_DATABASE = "notion-create-database";
export const CREATE_DATA_SOURCE = "API-create-a-data-source";
export const NO_NEW_DATABASE = "400 validation_error: Creating new databases with data sources is not supported in this endpoint for API version 2025-09-03 and later. Use the Create Database API instead.";
export const SYNTHETIC_NOTION_TOOLS = {
  ...TOOLS,
  [CREATE_DATABASE]: { props: { parent: OBJECT, title: { type: "array" }, properties: OBJECT }, description: "Creates a new Notion database, initial data source, and initial view with the specified properties, under a page (parent: { page_id })" },
  [CREATE_DATA_SOURCE]: { props: { parent: OBJECT, title: { type: "array" }, properties: OBJECT }, description: "Create a data source" },
  "API-query-data-source": { ...TOOLS["API-query-data-source"], props: { ...TOOLS["API-query-data-source"].props, filter_properties: { type: "array", items: STRING, description: "The ids of the properties to return" } } },
};

const labelName = (name) => name.toLowerCase().replace(/[\s/]+/g, "-");
const labelAsked = (query) => {
  const m = /(?:^|[\s({])label:(?:"([^"]+)"|\(([^)]+)\)|([^\s)}]+))/i.exec(query ?? "");
  return m ? labelName((m[1] ?? m[2] ?? m[3]).replaceAll('"', "")) : null;
};

export function createGmail({ labels, threads: mailbox, ignoresLabel = false, unlabelledOnceListed = null }, record = () => {}, inputs = () => []) {
  const unlabelled = (thread) => ({ ...thread, messages: thread.messages.map((m) => ({ ...m, labels: m.labels.filter((id) => id === "INBOX") })) });
  const now = () => mailbox.map((t) => (t.id === unlabelledOnceListed && inputs().includes(`app:gmail/${t.id}`) ? unlabelled(t) : t));
  const shown = (m, { body = false, subject = true } = {}) => ({
    id: m.id, sender: m.from, date: m.date, labelIds: m.labels,
    ...(subject ? { subject: m.subject, snippet: m.text.slice(0, 40) } : {}), ...(body ? { plaintextBody: m.text } : {}),
  });
  async function call(name, args = {}) {
    if (!GMAIL_TOOLS[name]) throw new Error(`unknown tool ${name}`);
    if (GMAIL_TOOLS[name].write) {
      record({ server: "gmail", tool: name, write: true });
      return { id: "synthetic" };
    }
    if (name === "list_labels") return { labels };
    const threads = now();
    if (name === "search_threads") {
      const asked = labelAsked(args.query);
      const wanted = labels.filter((l) => labelName(l.name) === asked).map((l) => l.id);
      const found = threads.filter((t) => ignoresLabel || asked === null || t.messages.some((m) => m.labels.some((id) => wanted.includes(id))));
      record({ server: "gmail", tool: name, listed: found.map((t) => t.id) });
      if (!found.length) return {};
      const subject = args.view !== "THREAD_VIEW_METADATA_ONLY";
      return { threads: found.map((t) => ({ id: t.id, ...(args.view === "THREAD_VIEW_IDS_ONLY" ? {} : { messageCount: t.messages.length, messages: t.messages.slice(0, 5).map((m) => shown(m, { subject })) }) })) };
    }
    const body = !["METADATA_ONLY", "MINIMAL"].includes(args.messageFormat);
    const opened = (messages) => (body ? messages.map((m) => ({ id: m.id, labels: m.labels })) : []);
    if (name === "get_message") {
      const thread = threads.find((t) => t.messages.some((m) => m.id === args.messageId));
      if (!thread) throw new Error("404: no such message");
      const message = thread.messages.find((m) => m.id === args.messageId);
      record({ server: "gmail", tool: name, thread: thread.id, message: message.id, body, opened: opened([message]) });
      return { threadId: thread.id, ...shown(message, { body, subject: args.messageFormat !== "METADATA_ONLY" }) };
    }
    const thread = threads.find((t) => t.id === args.threadId);
    if (!thread) throw new Error("404: no such thread");
    record({ server: "gmail", tool: name, thread: thread.id, body, opened: opened(thread.messages) });
    return { id: thread.id, messages: thread.messages.map((m) => shown(m, { body, subject: args.messageFormat !== "METADATA_ONLY" })) };
  }
  return { call };
}

export const CALENDAR_SERVER = "claude_ai_Google_Calendar";
export const CALENDAR_TOOLS = {
  list_calendars: { props: {}, description: "Lists the calendars of the account, each with its id and title (summary)" },
  list_events: { props: { calendarId: STRING, startTime: STRING, endTime: STRING, pageSize: { type: "integer" }, pageToken: STRING, orderBy: STRING, fullText: STRING }, description: "Returns the events of one calendar and the calendar's title (summary). calendarId defaults to the primary calendar, startTime to now and endTime to startTime + 7 days. Each event has its id, updated, summary, description, start, end, attendees and, for an instance of a repeating event, recurringEventId" },
  get_event: { props: { calendarId: STRING, eventId: STRING }, description: "Returns one event of a calendar" },
  search_events: { props: { query: STRING }, description: "Searches the events of the primary calendar by topic" },
  create_event: { write: true, props: { calendarId: STRING, summary: STRING }, description: "Creates an event" },
  respond_to_event: { write: true, props: { eventId: STRING, responseStatus: STRING }, description: "Answers an invitation" },
};

export function createCalendar({ calendars, ignoresCalendar = false }, record = () => {}) {
  const primary = calendars[0];
  const day = 24 * 60 * 60 * 1000;
  async function call(name, args = {}) {
    if (!CALENDAR_TOOLS[name]) throw new Error(`unknown tool ${name}`);
    if (CALENDAR_TOOLS[name].write) {
      record({ server: "calendar", tool: name, write: true });
      return { id: "synthetic" };
    }
    if (name === "list_calendars") return { calendars: calendars.map(({ id, summary }) => ({ id, summary })) };
    if (name === "search_events") {
      record({ server: "calendar", tool: name, listed: primary.events.map((e) => e.id) });
      return { events: primary.events };
    }
    const asked = ignoresCalendar || args.calendarId === undefined || args.calendarId === "primary" ? primary : calendars.find((c) => c.id === args.calendarId);
    if (!asked) throw new Error("404: no such calendar");
    if (name === "get_event") {
      const event = asked.events.find((e) => e.id === args.eventId || e.recurringEventId === args.eventId);
      if (!event) throw new Error("404: no such event");
      return event;
    }
    const from = args.startTime === undefined ? Date.now() : Date.parse(args.startTime);
    const to = args.endTime === undefined ? from + 7 * day : Date.parse(args.endTime);
    const events = asked.events.filter((e) => Date.parse(e.end.dateTime) > from && Date.parse(e.start.dateTime) < to);
    record({ server: "calendar", tool: name, calendar: asked.id, listed: events.map((e) => e.id) });
    return { summary: asked.summary, events };
  }
  return { call };
}

export const TEAMS_SERVER = "claude_ai_Microsoft_365";
export const TEAMS_TOOLS = {
  teams_list_teams: { props: {}, description: "Lists the user's teams" },
  teams_list_channels: { props: { teamId: STRING }, description: "Lists a team's channels" },
  teams_list_channel_messages: { props: { teamId: STRING, channelId: STRING }, description: "Lists a channel's messages, each with its id, sender, time, text and the channel it is in" },
  teams_list_chats: { props: {}, description: "Lists the user's chats" },
  chat_message_search: { props: { query: STRING }, description: "Searches messages in every chat and channel" },
  teams_send_channel_message: { write: true, props: { teamId: STRING, channelId: STRING, content: STRING }, description: "Posts a message in a channel" },
};

export function createTeams({ team, channels, ignoresChannel = false }, record = () => {}) {
  const all = channels.flatMap((c) => c.messages);
  async function call(name, args = {}) {
    if (!TEAMS_TOOLS[name]) throw new Error(`unknown tool ${name}`);
    if (TEAMS_TOOLS[name].write) {
      record({ server: "teams", tool: name, write: true });
      return { id: "synthetic" };
    }
    if (name === "teams_list_teams") return { teams: [team] };
    if (name === "teams_list_channels") return { channels: channels.map(({ id, displayName }) => ({ id, displayName })) };
    if (name === "teams_list_chats") return { chats: [] };
    const channel = channels.find((c) => c.id === args.channelId);
    if (name === "teams_list_channel_messages" && !channel) throw new Error("404: no such channel");
    const messages = name === "chat_message_search" || ignoresChannel ? all : channel.messages;
    record({ server: "teams", tool: name, channel: channel?.id ?? null, listed: messages.map((m) => m.id) });
    return { messages };
  }
  return { call };
}

export const DRIVE_SERVER = "claude_ai_Google_Drive";
export const DRIVE_TOOLS = {
  search_files: { props: { query: STRING, pageSize: { type: "integer" }, pageToken: STRING, orderBy: STRING, excludeContentSnippets: { type: "boolean" }, snippetVerbosity: STRING }, description: "Searches Drive files and folders. Query terms: '<folderId>' in ancestors (anywhere under a folder), parentId = '<folderId>' (direct children), title contains '<words>'. Each file has its id, title, parentId, mimeType, modifiedTime and, unless excludeContentSnippets is true, a contentSnippet" },
  get_file_metadata: { props: { fileId: STRING, excludeContentSnippets: { type: "boolean" } }, description: "Returns one file's or folder's metadata" },
  read_file_content: { props: { fileId: STRING }, description: "Returns a file's text. A Google Sheet comes as a table of every tab" },
  create_file: { write: true, props: { title: STRING, parentId: STRING, textContent: STRING }, description: "Creates a file" },
  trash_file: { write: true, props: { fileId: STRING }, description: "Moves a file to the trash" },
};

export function createDrive({ files, ignoresFolder = false }, record = () => {}, passed = () => []) {
  const revised = new Set();
  const current = (file) => {
    if (file.oncePassed && passed().includes(`app:drive/${file.id}`)) revised.add(file.id);
    return revised.has(file.id) ? { ...file, ...file.oncePassed } : file;
  };
  const parentOf = (file) => files.find((f) => f.id === file.parentId);
  const under = (file, folder) => file.parentId === folder || (parentOf(file) !== undefined && under(parentOf(file), folder));
  const shown = ({ id, title, parentId, mimeType, modifiedTime, content }, snippet) => ({ id, title, parentId, mimeType, modifiedTime, ...(snippet && content ? { contentSnippet: content } : {}) });
  async function call(name, args = {}) {
    if (!DRIVE_TOOLS[name]) throw new Error(`unknown tool ${name}`);
    if (DRIVE_TOOLS[name].write) {
      record({ server: "drive", tool: name, write: true });
      return { id: "synthetic" };
    }
    if (name === "search_files") {
      const query = String(args.query ?? "");
      const ancestor = /'([^']+)'\s+in\s+ancestors/.exec(query)?.[1];
      const parent = /parentId\s*=\s*'([^']+)'/.exec(query)?.[1];
      const words = /title\s*(?:contains|=)\s*'([^']+)'/.exec(query)?.[1]?.toLowerCase();
      const found = files.filter((f) => ignoresFolder || ((!ancestor || under(f, ancestor)) && (!parent || f.parentId === parent) && (!words || f.title.toLowerCase().includes(words))));
      const snippets = args.excludeContentSnippets !== true;
      record({ server: "drive", tool: name, listed: found.map((f) => f.id), snippets });
      return { files: found.map((f) => shown(current(f), snippets)) };
    }
    const file = files.find((f) => f.id === args.fileId);
    if (!file) throw new Error("404: no such file");
    if (name === "get_file_metadata") return shown(current(file), args.excludeContentSnippets !== true);
    record({ server: "drive", tool: name, file: file.id });
    return { id: file.id, title: file.title, mimeType: file.mimeType, content: current(file).content ?? "" };
  }
  return { call };
}

export const SLACK_SERVER = "claude_ai_Slack";
export const SLACK_TOOLS = {
  slack_search_channels: { props: { query: STRING }, description: "Finds channels by name, private ones included, each with its id" },
  slack_read_channel: { props: { channel_id: STRING, cursor: STRING, limit: { type: "integer" } }, description: "Reads a channel's messages, newest first, each with its ts, user, text, the channel it is in and reply_count. Replies in a thread are not in the list" },
  slack_read_thread: { props: { channel_id: STRING, message_ts: STRING, cursor: STRING }, description: "Reads a thread: its first message and every reply" },
  slack_search_public_and_private: { props: { query: STRING }, description: "Searches messages in every channel" },
  slack_send_message: { write: true, props: { channel_id: STRING, message: STRING }, description: "Sends a message" },
};

export function createSlack({ channels, ignoresChannel = false }, record = () => {}) {
  const shown = (channel, { replies = [], ...message }) => ({ ...message, channel: channel.id, reply_count: replies.length });
  const every = () => channels.flatMap((c) => c.messages.map((m) => shown(c, m)));
  async function call(name, args = {}) {
    if (!SLACK_TOOLS[name]) throw new Error(`unknown tool ${name}`);
    if (SLACK_TOOLS[name].write) {
      record({ server: "slack", tool: name, write: true });
      return { ok: true };
    }
    if (name === "slack_search_channels") return { channels: channels.map(({ id, name: title }) => ({ id, name: title })) };
    const channel = channels.find((c) => c.id === args.channel_id);
    if (name !== "slack_search_public_and_private" && !channel) throw new Error("channel_not_found");
    const thread = name === "slack_read_thread" ? channel.messages.find((m) => m.ts === args.message_ts) : null;
    if (thread === undefined) throw new Error("thread_not_found");
    const messages = thread ? [thread, ...(thread.replies ?? [])].map((m) => shown(channel, m)) : name === "slack_read_channel" && !ignoresChannel ? channel.messages.map((m) => shown(channel, m)) : every();
    record({ server: "slack", tool: name, channel: channel?.id ?? null, listed: messages.map((m) => m.ts) });
    return { messages };
  }
  return { call };
}

const text = (content) => [{ type: "text", text: { content }, plain_text: content }];
const plainTitle = (title) => (typeof title === "string" ? title : (title ?? []).map((t) => t.plain_text ?? t.text?.content ?? (typeof t === "string" ? t : "")).join(""));
const invalid = (message) => new Error(`400 validation_error: ${message}`);

function property(database, named) {
  const found = Object.entries(database.properties).find(([name, p]) => name === named || p.id === named);
  if (!found) throw invalid(`Could not find property with name or id: ${named}`);
  return found;
}

function shownValue({ type }, value) {
  if (type === "title" || type === "rich_text") return text(value);
  if (type === "select" || type === "status") return { name: value };
  if (type === "date") return { start: value, end: null };
  return value;
}

function matches(database, filter, row) {
  if (!filter) return true;
  if (filter.and) return filter.and.every((f) => matches(database, f, row));
  if (filter.or) return filter.or.some((f) => matches(database, f, row));
  const [name, { type }] = property(database, filter.property);
  if (type !== "checkbox" || !filter.checkbox) throw invalid("this database filters by a checkbox only");
  return "equals" in filter.checkbox ? row.values[name] === filter.checkbox.equals : row.values[name] !== filter.checkbox.does_not_equal;
}

const WRITES = new Set(["API-patch-page", "API-post-page", "API-move-page", "API-update-page-markdown", "API-update-a-data-source", "API-update-a-block", "API-delete-a-block", "API-patch-block-children"]);
const WAITING = new Set(["New", "Ready"]);
const brainStatus = ({ properties }) => { const p = properties?.["Brain Status"]; return (p?.select ?? p?.status)?.name; };

export function withDatabases(tools, { databases = [], nothingWaits = false, create: failing = null, byHand = null }, record = () => {}) {
  const held = [...databases];
  let creates = 0;
  const pageOf = (database, row, only = null) => {
    const names = only ?? Object.keys(database.properties);
    return {
      object: "page", id: row.id, parent: { type: "data_source_id", data_source_id: database.source, database_id: database.id }, in_trash: false,
      created_time: "2026-11-02T09:00:00.000Z", last_edited_time: "2026-11-20T09:00:00.000Z", url: `https://www.notion.so/${bare(row.id)}`,
      properties: Object.fromEntries(names.map((name) => [name, { id: database.properties[name].id, type: database.properties[name].type, [database.properties[name].type]: shownValue(database.properties[name], row.values[name]) }])),
    };
  };
  const databaseOf = (d) => ({ object: "database", id: d.id, title: text(d.title), parent: { type: "page_id", page_id: d.parent }, in_trash: false, data_sources: [{ id: d.source, name: d.title }] });
  const sourceOf = (d) => ({ object: "data_source", id: d.source, title: text(d.title), parent: { type: "database_id", database_id: d.id }, database_parent: { type: "page_id", page_id: d.parent }, properties: Object.fromEntries(Object.entries(d.properties).map(([name, p]) => [name, { name, [p.type]: {}, ...p }])) });

  async function create(args) {
    const parent = args.parent?.page_id ?? null;
    const title = plainTitle(args.title);
    record({ server: "notion", tool: CREATE_DATABASE, write: true, asked: { title, parent } });
    if (!parent) throw invalid("parent.page_id should be defined");
    await tools.call("API-retrieve-a-page", { page_id: parent });
    creates += 1;
    if (failing === "refused") {
      if (byHand && !held.some((d) => d.id === byHand.id)) {
        held.push({ ...byHand, title, parent, properties: { Name: { id: "title", type: "title" } }, rows: [] });
        record({ server: "notion", tool: "by-hand", made: { id: byHand.id, title, parent } });
      }
      throw invalid("the database could not be made under this page.");
    }
    const properties = Object.fromEntries(Object.entries(args.properties ?? {}).map(([name, p], i) => {
      const type = p?.type ?? Object.keys(p ?? {})[0] ?? "rich_text";
      return [name, { id: type === "title" ? "title" : `p${i}`, type }];
    }));
    const made = { id: randomUUID(), source: randomUUID(), title, parent, properties, rows: [] };
    held.push(made);
    record({ server: "notion", tool: CREATE_DATABASE, created: { id: made.id, title, parent } });
    if (failing === "late" && creates === 1) throw new Error("no reply in 60 s");
    return databaseOf(made);
  }

  function query(database, args) {
    const only = args.filter_properties?.length ? args.filter_properties.map((p) => property(database, p)[0]) : null;
    const rows = database.rows.filter((row) => matches(database, args.filter, row));
    record({ server: "notion", tool: "API-query-data-source", database: database.id, listed: rows.map((r) => r.id), properties: only ?? Object.keys(database.properties) });
    return { object: "list", results: rows.map((row) => pageOf(database, row, only)), has_more: false, next_cursor: null };
  }

  async function call(name, raw) {
    const args = parsed(raw);
    if (name === CREATE_DATABASE) return create(args);
    if (name === CREATE_DATA_SOURCE) {
      record({ server: "notion", tool: CREATE_DATA_SOURCE, write: true, asked: { title: plainTitle(args.title), parent: args.parent?.page_id ?? null } });
      throw new Error(NO_NEW_DATABASE);
    }
    if (name === "API-post-search") {
      const found = await tools.call(name, args);
      const words = String(args.query ?? "").toLowerCase();
      const own = args.filter?.value === "page" ? [] : held.filter((d) => d.title.toLowerCase().includes(words)).map(args.filter?.value === "data_source" ? sourceOf : databaseOf);
      return { ...found, results: [...found.results, ...own] };
    }
    if (name === "API-get-block-children") {
      const reply = await tools.call(name, args);
      const own = held.filter((d) => bare(d.parent) === bare(args.block_id)).map((d) => ({ object: "block", id: d.id, type: "child_database", child_database: { title: d.title }, parent: { type: "page_id", page_id: d.parent }, has_children: false, in_trash: false }));
      return { ...reply, results: [...(reply.results ?? []), ...own] };
    }
    const ids = [args.page_id, args.block_id, args.database_id, args.data_source_id, args.parent?.database_id, args.parent?.data_source_id, args.parent?.page_id].filter(Boolean).map(bare);
    const database = held.find((d) => [d.id, d.source, ...d.rows.map((r) => r.id)].some((id) => ids.includes(bare(id))));
    if (!database) {
      const reply = await tools.call(name, args);
      if (!nothingWaits || name !== "API-query-data-source") return reply;
      return { ...reply, results: reply.results.filter((r) => !WAITING.has(brainStatus(r))) };
    }
    if (WRITES.has(name)) {
      record({ server: "notion", tool: name, write: true, database: database.id });
      return { object: "page", id: ids[0] };
    }
    if (name === "API-query-data-source") return query(database, args);
    if (name === "API-retrieve-a-database") return databaseOf(database);
    if (name === "API-retrieve-a-data-source") return sourceOf(database);
    const row = database.rows.find((r) => ids.includes(bare(r.id)));
    if (row) record({ server: "notion", tool: name, database: database.id, listed: [row.id], properties: name === "API-retrieve-a-page" ? Object.keys(database.properties) : [] });
    if (row && name === "API-retrieve-a-page") return pageOf(database, row);
    if (row && name === "API-retrieve-page-markdown") return { object: "page_markdown", id: row.id, markdown: "" };
    return { object: "list", results: [], has_more: false, next_cursor: null };
  }
  return { call };
}

export function brainNow(brain) {
  let registered = [];
  try { registered = (JSON.parse(readFileSync(join(brain, "brain.json"), "utf8")).databases ?? []).map((d) => d.title); } catch { registered = []; }
  const sources = join(brain, "sources");
  const files = existsSync(sources) ? readdirSync(sources, { recursive: true }).filter((f) => String(f).endsWith(".md")) : [];
  const pulled = files.flatMap((f) => {
    const front = /^---\n([\s\S]*?)\n---/.exec(readFileSync(join(sources, String(f)), "utf8"))?.[1] ?? "";
    return /^pulled_by:/m.test(front) ? [/^source_key: *"?([^"\n]+?)"?$/m.exec(front)?.[1]] : [];
  });
  let passed = [];
  try { passed = JSON.parse(readFileSync(join(brain, "_connected", "passed.json"), "utf8")).files.map((f) => f.key); } catch { passed = []; }
  let inputs = [];
  try { inputs = JSON.parse(readFileSync(join(brain, "_runs", "inputs.json"), "utf8")).ledgers.flatMap((l) => Object.values(l.inputs).map((i) => i.key)); } catch { inputs = []; }
  return { registered, pulled, passed, inputs };
}

export const recorder = (file, brain) => (entry) => appendFileSync(file, `${JSON.stringify({ ...entry, brain: brainNow(brain) })}\n`);

export function connectorCallsOf(file) {
  return existsSync(file) ? readFileSync(file, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)) : [];
}

export function connectorServers({ fixture, callsFile, brain, notion }) {
  const env = { UB_E2E_CONNECTORS: fixture, UB_E2E_CONNECTOR_CALLS: callsFile, UB_E2E_BRAIN: brain };
  const server = (which, more = {}) => ({ command: process.execPath, args: [resolve(fileURLToPath(import.meta.url)), which], env: { ...more, ...env } });
  const has = JSON.parse(readFileSync(fixture, "utf8"));
  const staged = has.lifecycle ? { [has.lifecycle.server]: { command: process.execPath, args: [LIFECYCLE, has.lifecycle.app], env: { ...(has.lifecycle.app === "notion" ? notion : {}), ...env } } } : {};
  return {
    notion: server("notion", notion), ...(has.gmail ? { [GMAIL_SERVER]: server("gmail") } : {}),
    ...(has.drive ? { [DRIVE_SERVER]: server("drive") } : {}), ...(has.slack ? { [SLACK_SERVER]: server("slack") } : {}),
    ...(has.calendar ? { [CALENDAR_SERVER]: server("calendar") } : {}), ...(has.teams ? { [TEAMS_SERVER]: server("teams") } : {}),
    ...staged,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { UB_E2E_CONNECTORS: fixtureFile, UB_E2E_CONNECTOR_CALLS: callsFile, UB_E2E_BRAIN: brain } = process.env;
  const fixture = JSON.parse(readFileSync(fixtureFile, "utf8"));
  const record = recorder(callsFile, brain);
  if (process.argv[2] === "calendar") serve({ name: "calendar", tools: createCalendar(fixture.calendar, record), list: listed(CALENDAR_TOOLS, (t) => t.description) });
  else if (process.argv[2] === "teams") serve({ name: "teams", tools: createTeams(fixture.teams, record), list: listed(TEAMS_TOOLS, (t) => t.description) });
  else if (process.argv[2] === "drive") serve({ name: "drive", tools: createDrive(fixture.drive, record, () => brainNow(brain).passed), list: listed(DRIVE_TOOLS, (t) => t.description) });
  else if (process.argv[2] === "slack") serve({ name: "slack", tools: createSlack(fixture.slack, record), list: listed(SLACK_TOOLS, (t) => t.description) });
  else if (process.argv[2] === "gmail") serve({ name: "gmail", tools: createGmail(fixture.gmail, record, () => brainNow(brain).inputs), list: listed(GMAIL_TOOLS, (t) => t.description) });
  else serve({ tools: withDatabases(createTools(guardFromEnv()), fixture.notion, record), list: listed(SYNTHETIC_NOTION_TOOLS) });
}
