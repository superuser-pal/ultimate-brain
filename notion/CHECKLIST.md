# Notion space build checklist

**New users duplicate the template.** A new user doesn't build anything here: duplicate the published Notion template from [TEMPLATE.md](TEMPLATE.md), install Ultimate Brain, and tell your agent "set up my brain" in your brain folder (decision 0078 §1). The setup walks you through the few steps a duplicate still needs.

This checklist stays for three cases: **upgrading** a space you already have (the numbered [migrations/](migrations/), run in order, bring it up to the current design), **rebuilding** a space from scratch or building it yourself if you prefer, and building the template itself ([TEMPLATE.md](TEMPLATE.md), "Building and updating the template").

## Build it yourself

Build the space by pasting each prompt into Notion AI, one per message, in order (decision 0019). After each prompt, tick its **Verify** list before moving on: a mistake caught early is one fix, a mistake caught at the end is a rebuild.

The prompts are generated from [docs/notion-space-design.md](../docs/notion-space-design.md). To change the space, change the design first (decision 0022). A space built here has no Template version line, so the brain treats its version as unknown (spec/setup.md §9).

### Choose your modules (decision 0048)

The space is a core (Inbox, Meetings, Projects, Areas, People) plus the modules you choose. There is no Review, Decisions or Questions database since 0.16.0: you decide what the brain proposes in your agent session (the weekly row's actions and clean-up you tick in that Inbox row, since 0.17.0), and a project's decisions and open questions are in its Brief and Decision log (decisions 0096, 0099). You can change this any time by asking your agent ("turn on documents"); each module's steps for later are in [modules/](modules/).

- [ ] **Domains:** group Areas by the work or life context they belong to, see each row's Domain, and get a home page per Domain, with a shortcut to each in Home's Domains callout (decisions 0113, 0136). The Domains database and the Domain rollups on Projects, Meetings, Documents, Tasks, Inbox and Goals are built either way (decisions 0065, 0105, 0114); this choice is whether the brain uses them and your pages show them. A Domain has no Type: its name and summary say what kind of context it is
- [x] **Orgs:** client and partner organizations
- [ ] **Documents:** keep a document, or part of one, as a page, checked first when only part is kept; with Tasks, keep a task's page as one too
- [ ] **Reports:** ask the brain in the Inbox, get a report you can refresh
- [ ] **Tasks:** action items as Notion tasks, the questions and risks you follow up, and the Keep as document button on a task (leave it off if you'll map your own tasks database: [modules/tasks.md](modules/tasks.md))
- [ ] **Planning:** Goals and Key Results
- [ ] **Factories:** one row per folder where agents build, with the tasks you want done there (with Tasks) and an overview of what is being built. You can leave it off: it is offered when you link your first repo or connect your first folder

**How the prompts follow your choice.** A line that starts with a module in brackets, such as `[Planning]`, belongs to that module. Before pasting a prompt, **delete every line tagged with a module you didn't choose**. Leave the tags on the other lines: each prompt tells Notion AI to ignore them. A line with two tags needs both modules. A line tagged `[Domains off]` (Prompt 7a) is the opposite: delete it when you chose Domains. Untagged lines are Core: keep them all.

### Build

- [ ] [1 · Pages](prompts/01-pages.md)
- [ ] [2 · Databases](prompts/02-databases.md)
- [ ] [3 · Relations](prompts/03-relations.md)
- [ ] [4 · Formulas and rollups](prompts/04-formula-rollup.md)
- [ ] [5 · Ownership descriptions](prompts/05-ownership.md)
- [ ] [6 · Templates](prompts/06-templates.md)
- [ ] [7 · Spaces and views](prompts/07-spaces-views.md): one prompt per page (Home on the top page, Meetings, Tasks, Projects, Plan, Knowledge, Sort, Archive)
- [ ] (optional) [8 · Navigation](prompts/08-navigation.md)
- [ ] [9 · Notion Brain Assistant's skills and the guide](prompts/09-assistant-and-guide.md): the Skills database (Notion Brain Assistant's skills) on System, and How it works
- [ ] **Buttons and page layouts, by hand** (the API and Notion AI can't create buttons or set page layouts): for each module you chose, do the "By hand" steps of its file in [modules/](modules/), then set each database's page layout as in [views-guide.md](views-guide.md) §9, and the Domains page template, each Domain's home, as in §9a. With Factories, check its template and set the limits too ([modules/factories.md](modules/factories.md), steps 3 to 6).

Prefer to build Spaces and views by hand? [views-guide.md](views-guide.md) spells out every view (filters, sorts, grouping, visible properties, use case), the database page layouts and the navigation. It replaces steps 7 and 8.

### After building

- [ ] Tell your agent "connect the brain to Notion". The connect-notion skill records your modules (`brain modules`), finds the databases by name through the Notion MCP and writes their IDs into `brain.json` (decision 0015).
- [ ] Using your own Tasks database? Tell the agent which one. It maps its property names into `brain.json` `notion.tasks` (decision 0018). The title property is required; a relation to Meetings is preferred for the backlink.
- [ ] Ask the agent to verify the live space against the design. It reports any property, option or relation that differs (decision 0022).
- [ ] Set up your own Notion Brain Assistant, ticking **First things first** as you go (Prompt 1): "Setup" in [brain-assistant.md](brain-assistant.md) (its skills are already in the Skills database; it and its buttons need Notion's Business or Enterprise plan with Notion credits), including selecting it in **Send message to** of the Tidy capture, Write up and Refresh report buttons; then paste the minutes prompt ([pasting-the-minutes-prompt.md](pasting-the-minutes-prompt.md)).

## Changes for spaces built with the earlier prompts

If you built the space from the prompts that used to live in docs/notion-space-design.md (before `notion/prompts/` existed), make these two fixes by hand:

- [ ] **Projects template (decision 0026):** open the Projects default template, and turn the "Brief" and "Decision log" headings into toggle headings (block menu → **Turn into** → **Toggle heading 2**). Without this, the brain can't publish the brief and decision log.
- [ ] **Ownership descriptions:** re-run [Prompt 5](prompts/05-ownership.md). It now marks Meetings Name, Date, Attendees, Project and Area, plus Areas Goals/Projects and Goals Key Results/Projects, as yours, and Name/Area/Goal as "you when creating, then brain".
