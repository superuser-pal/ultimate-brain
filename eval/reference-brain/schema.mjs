// The Notion side of the reference brain (CC-424, decision 0118 §3): the databases of a space at migration 0032,
// with only the properties a seed row may carry. Formulas, rollups, buttons and created/edited times are Notion's.
// A two-way relation is written from one side only (the side listed here); Notion fills the other.
//
// Types: title, text, select, status, multi_select, checkbox, date, number, email, url, relation:<Database>.

const WORKFLOW = {
  Workflow: { type: "select", options: ["Standard", "Connected"] },
  "Work type": { type: "select", options: ["Software", "General"] },
  "Logging level": { type: "select", options: ["Tasks only", "Tasks + final outputs", "Full durable record", "Custom"] },
  "Log artifacts": { type: "multi_select", options: ["Briefs", "Plans", "Specifications", "Decisions", "Final deliverables"] },
};
const SYSTEM = { "Brain ID": { type: "text" }, "Last Synced": { type: "date" } };
const LIFECYCLE = { type: "select", options: ["Draft", "Reviewed", "Disputed", "Archived"] };

// Order matters: a database comes after every database its relations point to, a self relation aside.
// `prefix` is the id prefix of spec/schema.md §1 for the record a row of the database holds by default (ids.mjs).
export const DATABASES = {
  Orgs: {
    prefix: "org",
    properties: {
      Name: { type: "title" }, Summary: { type: "text" },
      Relationship: { type: "select", options: ["Client", "Prospect", "Partner", "Supplier", "Employer", "Other"] },
      Website: { type: "url" }, Archived: { type: "checkbox" }, ...SYSTEM,
    },
  },
  Domains: {
    prefix: "dom",
    properties: { Name: { type: "title" }, Summary: { type: "text" }, Archived: { type: "checkbox" }, Org: { type: "relation:Orgs" }, ...SYSTEM },
  },
  Areas: {
    prefix: "area",
    properties: {
      Name: { type: "title" }, Summary: { type: "text" }, Domain: { type: "relation:Domains", limit: 1 },
      Archived: { type: "checkbox" }, ...WORKFLOW, ...SYSTEM,
    },
  },
  Goals: {
    prefix: "gol", // spec/schema.md §1
    properties: {
      Name: { type: "title" }, Summary: { type: "text" }, Why: { type: "text" }, Deadline: { type: "date" },
      Status: { type: "select", options: ["Not Started", "Active", "Achieved", "Dropped"] },
      Area: { type: "relation:Areas" }, Archived: { type: "checkbox" }, ...SYSTEM,
    },
  },
  "Key Results": {
    prefix: null, // Notion only: the brain keeps no note for a key result
    properties: {
      Name: { type: "title" }, Goal: { type: "relation:Goals" }, Kind: { type: "select", options: ["Number", "Milestone"] },
      Start: { type: "number" }, Current: { type: "number" }, Target: { type: "number" }, Unit: { type: "text" },
      Done: { type: "checkbox" }, Due: { type: "date" },
    },
  },
  People: {
    prefix: "per",
    properties: {
      Name: { type: "title" }, Summary: { type: "text" }, Lifecycle: LIFECYCLE, Role: { type: "text" },
      Org: { type: "relation:Orgs" }, Email: { type: "email" }, ...SYSTEM,
    },
  },
  Projects: {
    prefix: "prj",
    properties: {
      Name: { type: "title" }, Summary: { type: "text" },
      Status: { type: "select", options: ["Planned", "Active", "On Hold", "Done", "Cancelled"] },
      Priority: { type: "select", options: ["High", "Medium", "Low"] },
      Dates: { type: "date" }, Area: { type: "relation:Areas" }, Goal: { type: "relation:Goals" },
      Client: { type: "relation:Orgs" }, People: { type: "relation:People" }, "Key Facts": { type: "text" },
      Archived: { type: "checkbox" }, ...WORKFLOW, ...SYSTEM,
    },
  },
  Factories: {
    prefix: "fac",
    properties: {
      Name: { type: "title" }, Area: { type: "relation:Areas", limit: 1 }, Projects: { type: "relation:Projects" },
      Workflow: WORKFLOW.Workflow, "Overview as of": { type: "date" }, Archived: { type: "checkbox" }, ...SYSTEM,
    },
  },
  Meetings: {
    prefix: "mtg", // the meeting note (schema §4 meeting); its minutes are a src- source
    properties: {
      Name: { type: "title" }, Date: { type: "date" }, Attendees: { type: "relation:People" },
      Project: { type: "relation:Projects" }, Area: { type: "relation:Areas" },
      "Brain Status": { type: "select", options: ["New", "Ready", "Done", "Skipped"] },
      "Ingested At": { type: "date" }, "Brain ID": { type: "text" },
    },
  },
  Inbox: {
    prefix: "src", // a Kind Weekly row carries its weekly review's vw- id (seed: `id`)
    properties: {
      Name: { type: "title" },
      Kind: { type: "select", options: ["Capture", "File", "Email", "Chat", "Note", "Ask", "Catch-up", "Weekly", "Changed"] },
      Summary: { type: "text" }, People: { type: "relation:People" }, Project: { type: "relation:Projects" },
      Area: { type: "relation:Areas" }, "Brain Status": { type: "select", options: ["New", "Ready", "Done"] },
      "Document asked": { type: "checkbox" }, "Only keep": { type: "text" }, "Changed from": { type: "relation:Inbox" },
      "What changed": { type: "text" }, ...SYSTEM,
    },
  },
  Tasks: {
    prefix: null, // a task is no note: its Brain ID is another record's (cli.md §5.14.5; the seed's `id` names it)
    properties: {
      Name: { type: "title" },
      Status: { type: "status", options: ["Someday", "To Do", "Waiting On", "Doing", "Done", "Won't Do"] },
      Due: { type: "date" }, Project: { type: "relation:Projects" }, Area: { type: "relation:Areas" },
      Meeting: { type: "relation:Meetings" }, Source: { type: "relation:Inbox" },
      Factory: { type: "relation:Factories", limit: 1 }, Kind: { type: "select", options: ["Task", "Question", "Risk"] },
      People: { type: "relation:People" }, // who you wait on (0119 §4, migration 0032)
      "Document asked": { type: "checkbox" }, "Brain ID": { type: "text" },
    },
  },
  Documents: {
    prefix: "ref", // a reference (schema §4); a report row carries its report's vw- id (seed: `id`)
    properties: {
      Name: { type: "title" }, Summary: { type: "text" }, Lifecycle: LIFECYCLE, Project: { type: "relation:Projects" },
      Area: { type: "relation:Areas" }, Sources: { type: "relation:Inbox" },
      Origin: { type: "select", options: ["Workflow", "Promoted", "Learned", "Report", "Kept"] },
      Task: { type: "relation:Tasks" }, "Asked in": { type: "relation:Inbox" }, Accepted: { type: "checkbox" },
      "Accepted at": { type: "date" }, "Refresh asked": { type: "checkbox" }, "What to fix": { type: "text" }, ...SYSTEM,
    },
  },
};

// The side of a two-way relation that Notion fills: `<Database>: { <property>: [<the database that holds the written
// side>, <its property>] }`. A seed row never carries it; a comparison reads it from the written side (link.mjs).
export const MIRRORS = { Inbox: { Documents: ["Documents", "Sources"] } };
