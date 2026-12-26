# "Show my key layer", «muestra lo esencial»

The Spanish phrase means the key layer only on its own. With a subject («muestra lo esencial de Acme») it is a question: answer it from the notes.

The key layer is the small part of the brain that every context pack and Claude Desktop start from: the user's rules, the memories that hold everywhere, the current Areas and projects, and the people on them. New material never enters it by itself.

1. `brain recall --key-layer --brain <brain> --json`, in the brain repo. Show it **whole**, in its order: the rules, the memories, the Areas, the projects, the people. Say how many are `withheld`, never which.
2. **Then what the checks found,** each `text` as it is, numbered. With none, say so in one line.
3. **Ask which to change.** A check only says: nothing changes without a yes to that line.

| `check` | After the yes |
|---|---|
| `project-ended`, `project-idle` | the project's Status or its end date, in Notion: the user sets it, or you do after their yes to that write |
| `brief-old` | a proposal with the new summary, decided here (brain-apply) |
| `person-quiet` | a proposal that takes them off the project's people |
| `memory-old` | "Still true": confirm it, as below. Not true any more: the new rule replaces it ([memory.md](memory.md) §5) |

**"Still true"** changes no word of the memory: never use `add_to_note` for it. `brain proposal new --input <file> --json` with the `mem-` id the check names, today's date and the session key (memory.md §3.3):

```json
{ "proposals": [ {
  "kind": "update_fact",
  "title": "Still true: <the memory's title>",
  "why": "said it is still true",
  "source": "agent:brain-query/20261216T140000Z",
  "passages": ["agent:brain-query/20261216T140000Z"],
  "target": "mem-…", "field": "confirmed", "after": "2026-12-16" } ] }
```

The title is in `brain query --read <mem-id> --json`; the check gives only the text. Approve the returned `prp-` id with `brain apply`, then commit and push, all as memory.md §3.3 says, with the message `memory: still true: <title>`. The check is then quiet for 180 days.

The list is for this chat: never save it or send it to Notion.
