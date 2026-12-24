# Tracking a question or risk as a task (decision 0099; spec/capture-and-review.md §6.4)

A question or risk stays a note in Git and shows in its project's or Area's Brief ("Open questions and risks"). It becomes a task only when the user says so, in one of three ways, and no other:
1. **"track it"** in the session about an open question or risk ("track the go-live question"), or a yes to the to-do tidy's Track ([todo-tidy.md](todo-tidy.md));
2. **the token `Track: Waiting On —`** on a question or risk line of an input (after any selection prefix, references/selection.md), read at the ingest that takes the line in;
3. **a dated expectation** the user says yes to tracking, or asks for with "track that …" ("A dated expectation", below).

You never add the token, never say "track it" for the user, and never make a task from a question on your own. With the Tasks module off (`brain status`), nothing is tracked: say `Tasks is off, so the question stays in the Brief.`, and name a token on a question line under Check.

## "track it"

1. **Find the question.** `brain query --candidates "<the user's words>" --types question`, read the candidates with `brain query --read`, and take the open one they mean (no `answer`, no `dropped`). Two fit: ask which. Already tracked (`brain sync tracked` lists it): say so, with its task, and stop.
2. **To Do or Waiting On.** "Find it out yourself" is a task To Do; "you asked someone" is Waiting On, with their name as owner when the user gives one. When the user's words don't say which (and whom), ask once: `Track "<question>" as: a) a task for you to find out b) waiting on someone (who?)`.
3. **Keep it:** `brain sync tasks --question <que-id> --input <file> --keep` with one item: `{}` for To Do, `{ "status": "waiting_on", "owner": "<name>" }` for Waiting On, plus `owner_person` when the name is exactly one person ([cli-inputs.md](cli-inputs.md) §4, "Who a Waiting On task names"), `"due": "<YYYY-MM-DD>"` only when the user gives a date. The payload carries the question's title, Kind Question or Risk (or, on a mapped database without Kind, the title prefix `Question: ` or `Risk: `), its project and Area, the backlink to its meeting or Inbox row, and Brain ID = the question's id. A target in `pending_relations` is published first (references/notion.md, "Publish").
4. **Make it** once: `brain sync publish --tasks` with a saved token, else `brain sync sends --start`, create each `started` item through the MCP and report it with `brain sync sends --end` (references/notion.md, "Tasks", step 2). The program sets the question's `task`. Rebuild (`brain index`, `brain views`, `brain lint`), commit `track: <question title>`, publish the Brief behind a current pull (brain-sync references/publishing.md: `brain sync render --changed --plan <plan.json>`, MCP, `brain sync record`), commit, push per `settings.push`.
5. **Confirm** in one line: `Tracked: "<question>" is a task <To Do | Waiting On Sam>, in your Tasks with Kind Question.` (Kind Risk for a risk.)

## The token in an input

A line in the "For the brain" toggle (or a subject item) such as `Track: Waiting On — Waiting on Sam: can the site go live by the end of March? [s2.i2]` that reads as a **question or risk** (extraction.md, "Questions or commitments") makes one Waiting On task for the question note the ingest writes for that line. Its owner is the `<name>` of a `Waiting on <name>:` prefix on the line, else none. A line that reads as someone else's commitment keeps the token's other meaning: a Waiting On task for that commitment (selection.md §6).

- **When:** at the read that ingests the input, in its Tasks step, after the question note is written, and only for a selected item of a confirmed input.
- **Attended:** the parts name it once (parts.md: `1 question tracked as a Waiting On task: …`), and the last part's yes creates it. **Unattended:** created the same way, with no question: the token is the user's instruction.
- **How:** steps 3 and 4 above, the keep before the input's commit, with `{ "status": "waiting_on", "owner": "<name>" }`, or `{ "status": "waiting_on" }` with no name.
- **Never twice:** a question that already has a `task` is never tracked again, so a re-read creates no second task (`sync tasks --question` refuses it).

## A dated expectation

Something someone is expected to do by a stated day: "Priya will send the signed contract by 12 December", "the lab promises results by the 20th". Tracked, it is an open question with a task due that day, and in that week the brain asks the user whether it happened. It says what was expected and by whom, never that it happened.

**Offer it,** in the part's questions of an attended ingest, for a statement about **someone else** with a day the input states and an outcome someone could check:
```
Q3. The email says Priya will send the signed contract by 12 December. Track it, and ask you that week if it happened?
    To check: the signed contract is in the shared folder.
    a) yes  b) no
```
- Never offer the user's own forecast or promise: their to-do is a task, by the usual rules. Offer nothing without a day, and never work one out.
- `To check` is how someone could tell, from the input. Ask for it only when the input leaves it unclear.
- At most one offer for the same event. When `brain sync tracked` or an open question already covers it, offer nothing: a re-read reuses what is there.
- **Without the user,** make nothing: name it under Needs you ("*Contract email*: Priya, the signed contract by 12 December: say "track that" to be asked about it").

**"Track that …"** in a session works for any expectation, the user's own forecast too ("track that I think Velmor signs by March"). Ask for the day or the check only when the words leave it unclear.

**After the yes:**
1. **The question note,** with the part's other notes (or its own `note new` from a chat): `kind: question`, titled as the event with who and when ("Does Priya send the signed contract by 12 December?"). Its text attributes the expectation to its source, keeps its mark (a fact, their conclusion, their recommendation), and holds the line `To check: …`.
2. **The task:** steps 3 and 4 of "track it", with `"due"` the stated day; `{ "status": "waiting_on", "owner": "<name>" }` for someone else, `{}` for the user's own. With Tasks off, the question alone is kept: say that no one will ask on the day.
3. **The check goes in the task's page,** where the weekly review reads it: `sync tasks` takes no text, so once the task is made, read the page's body and append one paragraph, `To check: <how to tell, at most 200 characters>`, through the MCP (brain-sync references/writes.md, "Writing a block"), unless it is there already.

Say in one line: `Tracked: I'll ask you in the week of 12 December whether Priya sent the signed contract.` The answer is the user's (brain-apply references/expectation.md).

## When the question is answered

A later input that answers a tracked question proposes the `answer` as for any question, and the session asks it with its task: "Record the answer and set its task Done?" (brain-apply, "An answer to a tracked question"). The brain sets the task Done once, on that yes. A task the user finishes in Notion doesn't answer the question by itself: the next sync reads it, and the session asks whether the question is answered (brain-apply, "A tracked question's finished task").
