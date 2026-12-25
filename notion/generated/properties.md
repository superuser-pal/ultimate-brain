# The properties of the Notion space

<!-- Generated from notion/manifest.json by `npm run manifest` (spec/notion-manifest.md §5). Don't edit it: change the manifest, then run the command. -->

Template version 0034. Owner and who may write each property, as docs/notion-space-design.md §2 defines them.

## Domains (`domains`)

Module: Domains.

| Property | Key | Type | Owner | Who may write it | Module |
|---|---|---|---|---|---|
| Name | `name` | Title | Brain | you, the brain |  |
| Summary | `summary` | Text | Brain | the brain |  |
| Brain ID | `brain_id` | Text | System | the brain |  |
| Last Synced | `last_synced` | Date | System | the brain |  |
| Areas | `areas` | Relation → Areas | Brain | the brain |  |
| Org | `org` | Relation → Orgs | Brain | the brain | Orgs |
| Archived | `archived` | Checkbox | You | you |  |
| Archive | `archive` | Button | You | you |  |

## Areas (`areas`)

Module: core.

| Property | Key | Type | Owner | Who may write it | Module |
|---|---|---|---|---|---|
| Name | `name` | Title | Brain | you, the brain |  |
| Summary | `summary` | Text | Brain | the brain |  |
| Brain ID | `brain_id` | Text | System | the brain |  |
| Last Synced | `last_synced` | Date | System | the brain |  |
| Domain | `domain` | Relation → Domains | Brain | the brain | Domains |
| Goals | `goals` | Relation → Goals | You | you | Planning |
| Projects | `projects` | Relation → Projects | You | you |  |
| Meetings | `meetings` | Relation → Meetings | Brain | the brain |  |
| Documents | `documents` | Relation → Documents | Brain | the brain | Documents |
| Inbox | `inbox` | Relation → Inbox | You | you, the brain |  |
| Tasks | `tasks` | Relation → Tasks | You | you | Tasks |
| Factories | `factories` | Relation → Factories | Brain | Notion | Factories |
| Due | `due` | Formula | You | Notion | Tasks |
| Meetings to review | `meetings_to_review` | Formula | You | Notion |  |
| At a glance | `at_a_glance` | Formula | You | Notion |  |
| Archived | `archived` | Checkbox | You | you |  |
| Archive | `archive` | Button | You | you |  |
| People via projects | `people_via_projects` | Rollup | You | Notion |  |
| Clients via projects | `clients_via_projects` | Rollup | You | Notion | Orgs |
| Workflow | `workflow` | Select: Standard, Connected | You | you, the brain |  |
| Work type | `work_type` | Select: Software, General | You | you, the brain |  |
| Logging level | `logging_level` | Select: Tasks only, Tasks + final outputs, Full durable record, Custom | You | you, the brain |  |
| Log artifacts | `log_artifacts` | Multi-select: Briefs, Plans, Specifications, Decisions, Final deliverables | You | you, the brain |  |

## Goals (`goals`)

Module: Planning.

| Property | Key | Type | Owner | Who may write it | Module |
|---|---|---|---|---|---|
| Name | `name` | Title | Brain | you, the brain |  |
| Summary | `summary` | Text | Brain | the brain |  |
| Brain ID | `brain_id` | Text | System | the brain |  |
| Last Synced | `last_synced` | Date | System | the brain |  |
| Why | `why` | Text | Brain | the brain |  |
| Deadline | `deadline` | Date | Brain | the brain |  |
| Status | `status` | Select: Not Started, Active, Achieved, Dropped | You | you, Notion Brain Assistant |  |
| Area | `area` | Relation → Areas | You | you, the brain |  |
| Key Results | `key_results` | Relation → Key Results | You | you |  |
| Projects | `projects` | Relation → Projects | You | you |  |
| Progress | `progress` | Rollup | You | Notion |  |
| Countdown | `countdown` | Formula | You | Notion |  |
| Alert | `alert` | Formula | You | Notion |  |
| Domain | `domain` | Rollup | Notion | Notion | Domains |
| Archived | `archived` | Checkbox | You | you |  |
| Archive | `archive` | Button | You | you |  |

## Key Results (`key_results`)

Module: Planning.

| Property | Key | Type | Owner | Who may write it | Module |
|---|---|---|---|---|---|
| Name | `name` | Title | You | you |  |
| Goal | `goal` | Relation → Goals | You | you |  |
| Kind | `kind` | Select: Number, Milestone | You | you |  |
| Start | `start` | Number | You | you |  |
| Current | `current` | Number | You | you, Notion Brain Assistant |  |
| Target | `target` | Number | You | you |  |
| Unit | `unit` | Text | You | you |  |
| Done | `done` | Checkbox | You | you, Notion Brain Assistant |  |
| Progress | `progress` | Formula | You | Notion |  |
| Due | `due` | Date | You | you, Notion Brain Assistant |  |

## Projects (`projects`)

Module: core.

| Property | Key | Type | Owner | Who may write it | Module |
|---|---|---|---|---|---|
| Name | `name` | Title | Brain | you, the brain |  |
| Summary | `summary` | Text | Brain | the brain |  |
| Brain ID | `brain_id` | Text | System | the brain |  |
| Last Synced | `last_synced` | Date | System | the brain |  |
| Status | `status` | Select: Planned, Active, On Hold, Done, Cancelled | You | you, Notion Brain Assistant |  |
| Priority | `priority` | Select: High, Medium, Low | You | you, Notion Brain Assistant |  |
| Dates | `dates` | Date | You | you, Notion Brain Assistant |  |
| Area | `area` | Relation → Areas | You | you, the brain |  |
| Goal | `goal` | Relation → Goals | You | you, the brain | Planning |
| Client | `client` | Relation → Orgs | Brain | the brain | Orgs |
| People | `people` | Relation → People | Brain | the brain |  |
| Meetings | `meetings` | Relation → Meetings | Brain | the brain |  |
| Documents | `documents` | Relation → Documents | Brain | the brain | Documents |
| Inbox | `inbox` | Relation → Inbox | You | you, the brain |  |
| Tasks | `tasks` | Relation → Tasks | You | you | Tasks |
| Factories | `factories` | Relation → Factories | Brain | Notion | Factories |
| Key Facts | `key_facts` | Text | Brain | the brain |  |
| Archived | `archived` | Checkbox | You | you |  |
| Archive | `archive` | Button | You | you |  |
| Countdown | `countdown` | Formula | You | Notion |  |
| Alert | `alert` | Formula | You | Notion |  |
| Task Progress | `task_progress` | Formula | You | Notion | Tasks |
| Workflow | `workflow` | Select: Standard, Connected | You | you, the brain |  |
| Work type | `work_type` | Select: Software, General | You | you, the brain |  |
| Logging level | `logging_level` | Select: Tasks only, Tasks + final outputs, Full durable record, Custom | You | you, the brain |  |
| Log artifacts | `log_artifacts` | Multi-select: Briefs, Plans, Specifications, Decisions, Final deliverables | You | you, the brain |  |
| Last edited time | `last_edited_time` | Last edited time | System | Notion |  |
| Domain | `domain` | Rollup | Notion | Notion | Domains |

## People (`people`)

Module: core.

| Property | Key | Type | Owner | Who may write it | Module |
|---|---|---|---|---|---|
| Name | `name` | Title | Brain | you, the brain |  |
| Summary | `summary` | Text | Brain | the brain |  |
| Lifecycle | `lifecycle` | Select: Draft, Reviewed, Disputed, Archived | You | you |  |
| Brain ID | `brain_id` | Text | System | the brain |  |
| Last Synced | `last_synced` | Date | System | the brain |  |
| Role | `role` | Text | Brain | the brain |  |
| Org | `org` | Relation → Orgs | Brain | the brain | Orgs |
| Email | `email` | Email | You | you |  |
| Projects | `projects` | Relation → Projects | Brain | the brain |  |
| Meetings | `meetings` | Relation → Meetings | Brain | the brain |  |
| Sources | `sources` | Relation → Inbox | Brain | the brain |  |
| Tasks | `tasks` | Relation → Tasks | You | you | Tasks |
| Alert | `alert` | Formula | You | Notion |  |

## Orgs (`orgs`)

Module: Orgs.

| Property | Key | Type | Owner | Who may write it | Module |
|---|---|---|---|---|---|
| Name | `name` | Title | Brain | you, the brain |  |
| Summary | `summary` | Text | Brain | the brain |  |
| Brain ID | `brain_id` | Text | System | the brain |  |
| Last Synced | `last_synced` | Date | System | the brain |  |
| Relationship | `relationship` | Select: Client, Prospect, Partner, Supplier, Employer, Other | You | you |  |
| People | `people` | Relation → People | Brain | the brain |  |
| Projects | `projects` | Relation → Projects | Brain | the brain |  |
| Domains | `domains` | Relation → Domains | Brain | Notion | Domains |
| Website | `website` | URL | You | you |  |
| Archived | `archived` | Checkbox | You | you |  |
| Archive | `archive` | Button | You | you |  |
| Meetings via projects | `meetings_via_projects` | Rollup | You | Notion |  |

## Decisions (`decisions`)

Retired in 0.16.0.

## Questions (`questions`)

Retired in 0.16.0.

## Documents (`documents`)

Module: Documents.

| Property | Key | Type | Owner | Who may write it | Module |
|---|---|---|---|---|---|
| Name | `name` | Title | Brain | the brain |  |
| Summary | `summary` | Text | Brain | the brain |  |
| Lifecycle | `lifecycle` | Select: Draft, Reviewed, Disputed, Archived | You | you |  |
| Brain ID | `brain_id` | Text | System | the brain |  |
| Last Synced | `last_synced` | Date | System | the brain |  |
| Project | `project` | Relation → Projects | Brain | the brain |  |
| Area | `area` | Relation → Areas | Brain | the brain |  |
| Sources | `sources` | Relation → Inbox | Brain | the brain |  |
| Origin | `origin` | Select: Kept, Learned, Report, Promoted, Workflow, Session | Brain | the brain |  |
| Task | `task` | Relation → Tasks | Brain | the brain | Tasks |
| Asked in | `asked_in` | Relation → Inbox | Brain | the brain | Reports |
| Update | `update` | Button | You | you | Reports |
| Refresh asked | `refresh_asked` | Checkbox | You | you, the brain | Reports |
| What to fix | `what_to_fix` | Text | You | you, the brain | Reports |
| Created time | `created_time` | Created time | System | Notion |  |
| Last edited time | `last_edited_time` | Last edited time | System | Notion |  |
| Domain | `domain` | Rollup | Notion | Notion | Domains |
| Alert | `alert` | Formula | You | Notion |  |
| Favorite | `favorite` | Checkbox | You | you |  |
| Accepted | `accepted` | Checkbox | You | you, the brain |  |
| Accepted at | `accepted_at` | Date | You | you, the brain |  |
| Accept | `accept` | Button | You | you |  |
| Write | `write` | Button | You | you |  |

## Review (`review`)

Retired in 0.16.0.

## Inbox (`inbox`)

Module: core.

| Property | Key | Type | Owner | Who may write it | Module |
|---|---|---|---|---|---|
| Name | `name` | Title | You | you, the brain |  |
| Keep | `keep` | Button | You | you | Documents |
| Kind | `kind` | Select: Capture, File, Email, Chat, Note, Ask, Catch-up, Weekly, Changed | System | you, the brain |  |
| Summary | `summary` | Text | Brain | the brain |  |
| Documents | `documents` | Relation → Documents | Brain | the brain | Documents |
| People | `people` | Relation → People | Brain | the brain |  |
| Project | `project` | Relation → Projects | You | you, the brain |  |
| Area | `area` | Relation → Areas | You | you, the brain |  |
| Domain | `domain` | Rollup | Notion | Notion | Domains |
| Brain Status | `brain_status` | Select: New, Ready, Done | You | you, the brain |  |
| Document asked | `document_asked` | Checkbox | You | you, the brain | Documents |
| Only keep | `only_keep` | Text | You | you | Documents |
| Changed from | `changed_from` | Relation → Inbox | Brain | the brain |  |
| What changed | `what_changed` | Text | Brain | the brain |  |
| Report | `report` | Relation → Documents | Brain | the brain | Reports |
| Tasks | `tasks` | Relation → Tasks | You | you | Tasks |
| Alert | `alert` | Formula | You | Notion |  |
| Brain ID | `brain_id` | Text | System | the brain |  |
| Last Synced | `last_synced` | Date | System | the brain |  |
| Created | `created` | Created time | System | Notion |  |
| Tidy | `tidy` | Button | You | you |  |
| Refresh asked (retired in 0.9.1) | `refresh_asked` | Checkbox | You | you |  |
| What to fix (retired in 0.9.1) | `what_to_fix` | Text | You | you |  |

## Tasks (`tasks`)

Module: Tasks.

| Property | Key | Type | Owner | Who may write it | Module |
|---|---|---|---|---|---|
| Name | `name` | Title | You | you, the brain |  |
| Status | `status` | Status: To Do, Doing, Waiting On, Someday, Done, Won't Do | You | you, the brain, Notion Brain Assistant |  |
| Due | `due` | Date | You | you, Notion Brain Assistant |  |
| Project | `project` | Relation → Projects | You | you, the brain |  |
| Area | `area` | Relation → Areas | You | you, the brain |  |
| Domain | `domain` | Rollup | Notion | Notion | Domains |
| Meeting | `meeting` | Relation → Meetings | You | you, the brain |  |
| Source | `source` | Relation → Inbox | You | you, the brain |  |
| People | `people` | Relation → People | You | you, the brain |  |
| Countdown | `countdown` | Formula | You | Notion |  |
| Alert | `alert` | Formula | You | Notion |  |
| Kind | `kind` | Select: Task, Question, Risk | You | you, the brain |  |
| Brain ID | `brain_id` | Text | System | the brain |  |
| Keep | `keep` | Button | You | you |  |
| Document asked | `document_asked` | Checkbox | You | you, the brain |  |
| Factory | `factory` | Relation → Factories | You | you, the brain | Factories |
| Agent | `agent` | Select: Brain | You | you, the brain |  |
| Last edited time | `last_edited_time` | Last edited time | System | Notion |  |

## Meetings (`meetings`)

Module: core.

| Property | Key | Type | Owner | Who may write it | Module |
|---|---|---|---|---|---|
| Name | `name` | Title | You | you |  |
| Date | `date` | Date | You | you |  |
| Attendees | `attendees` | Relation → People | You | you, the brain |  |
| Project | `project` | Relation → Projects | You | you, the brain |  |
| Area | `area` | Relation → Areas | You | you, the brain |  |
| Brain Status | `brain_status` | Select: New, Ready, Done, Skipped | You | you, the brain |  |
| Ingested At | `ingested_at` | Date | System | the brain |  |
| Tasks | `tasks` | Relation → Tasks | You | you | Tasks |
| Domain | `domain` | Rollup | Notion | Notion | Domains |
| Alert | `alert` | Formula | You | Notion |  |
| Brain ID | `brain_id` | Text | System | the brain |  |

## Factories (`factories`)

Module: Factories.

| Property | Key | Type | Owner | Who may write it | Module |
|---|---|---|---|---|---|
| Name | `name` | Title | Brain | the brain |  |
| Area | `area` | Relation → Areas | Brain | the brain |  |
| Domain | `domain` | Rollup | Notion | Notion | Domains |
| Projects | `projects` | Relation → Projects | Brain | the brain |  |
| Tasks | `tasks` | Relation → Tasks | You | you |  |
| Workflow | `workflow` | Select: Standard, Connected | You | you, the brain |  |
| Overview as of | `overview_as_of` | Date | Brain | the brain |  |
| Archived | `archived` | Checkbox | Brain | the brain |  |
| Brain ID | `brain_id` | Text | System | the brain |  |
| Last Synced | `last_synced` | Date | System | the brain |  |

## Skills (`skills`)

Module: core.

| Property | Key | Type | Owner | Who may write it | Module |
|---|---|---|---|---|---|
| Name | `name` | Title | You | you |  |
| Description | `description` | Text | You | you |  |
