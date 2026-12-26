# The area reads (step 9a, and "refresh this area's brief")

Each Area's brief in Notion opens with the brain's **read** of the area (decision 0121): as of when, up to three Highlights, one Recommendation or none, and the lines the CLI computes (Waiting on you, Gone quiet, Next deadline, Goals, Clean-up). The weekly run writes it for every Area once a week; a session writes one on request. A catch-up never writes it.

`brain area read <area>` gathers what the read rests on and writes nothing; `brain area brief <area> --input <file> --by weekly|session` writes it to `areas/briefs/<slug>.read.md`, replacing it whole. Neither calls Notion or the model: the Highlights and the Recommendation are yours, the lines are the CLI's.

## What you write for an Area

From `area read`'s `changes` (the area's notes created or updated since the last read) and `projects` only, write `{ "highlights": [ … ], "recommendation": "…" | null }`:
- **Highlights:** one to three, each one line of at most 160 characters: what moved in the area and what matters now. With `changes` empty, the one highlight `Nothing new.`
- **Recommendation:** at most one sentence of at most 240 characters, on how the area is organised (two projects that are one, a project that belongs to another Area, an Area that could be archived), or `null` when nothing stands out.
- Read nothing else for it: no `brain query --read`, no search, no other agent. `area read` gives only what the area's views may show, so a note it leaves out is never named.

## In the weekly run (step 9a)

After `brain weekly record` and before `brain index`:
1. **Which Areas:** the `area` notes of `brain index --json` (ids and titles only), in title order. For each, `brain area read <area id> --snapshot <weekly_snapshot> --week <the path of this week's report>`. An archived Area answers `UNKNOWN_ID`: skip it without a word. `changed: false`: the Area keeps its read and its date; nothing more for it.
2. **The limits.** At most **12** Areas get a new read in one run: the oldest `since` first, then the most `changes`, then by title. `weekly.max_judged` doesn't count them. Read them all up to 12, and stop before that only when `weekly.minutes` have passed since the plan, or, in a scheduled Claude Code run, when three quarters of `weekly.max_usd` are spent ([judging.md](judging.md), "When to stop"). An Area not reached keeps last week's read (its date says how old it is) and comes first next week; it is no failure and doesn't make the run partial.
3. **Write each read:** your Highlights and Recommendation to `<base>.area.json` beside `weekly_snapshot` (the Write tool), then `brain area brief <area id> --input <base>.area.json --snapshot <weekly_snapshot> --week <the report> --by weekly`. `unchanged: true` wrote nothing. A failure goes in the run record's `failures` (`area read: <title>: <reason>`), and the run goes on with the next Area.
4. **Commit** the `path` of every read written in step 9's commit, with the other paths.

A recommendation is words only. The weekly run decides nothing: it writes no proposal for it and applies nothing.

**Publishing** (SKILL.md, "Publishing"): the Areas whose read was written go out with the week's row, under `settings.publish`: `brain sync render --ids <their ids> --plan <plan.json>` with the same pull's plan ([pull.md](pull.md)), written with the row by the calls in [publish-calls.md](publish-calls.md) (the read, then the facts, into the area page's **Area brain brief** toggle), then `sync record`. Unattended with `publish: ask`, none is published: the next attended publish sends them.

## "Refresh this area's brief" (in a session)

"Refresh the brief of Clients", "refresh this area's brief" (the Area the conversation is about; ask when it isn't clear which).
1. **Read Notion live** into the assistant snapshot as step 2 does (ultimate-assistant references/snapshot.md, with `meetings_to_review`), written to `<base>.area-snapshot.json` beside `weekly_snapshot`.
2. `brain area read <the Area's title or id> --snapshot <that file>` (no `--week`: this week's report is used, when there is one). `INPUT_INVALID` naming two ids: two Areas share the title; ask which. `changed: false`: say `The brief of <Area> is up to date (as of <D Mon>).` and write nothing.
3. Write the Highlights and the Recommendation as above, then `brain area brief <area id> --input <base>.area.json --snapshot <that file> --by session`.
4. **Commit** only the read's `path` and the month's log file `log/<YYYY-MM>.md`: `area: read <area title>`. **Publish** that Area behind a current pull (brain-sync references/publishing.md; `brain sync render --ids <area id> --plan <plan.json>`, brain-sync's Push, `sync record`, commit `publish: <area title> brief`): the request covers it. Push per `settings.push`.
5. **Say** two lines: `Refreshed the brief of <Area> (as of <D Mon>); <published | not published: Notion couldn't be read>.`, then `Recommendation: <its sentence>` when there is one. Then the backup line (brain-setup references/backup.md, "The report's last line").

## A recommendation, after a yes

Nothing a read recommends changes until the user says yes to it in a session, naming the change ("yes, merge them", "move Pilot to Training"). Carry it out through an action that exists, as Ultimate Assistant carries out a yes (ultimate-assistant references/answers.md, its table: a `move_project`, a `merge_projects`, an `archive_area`, …), with its preview and its own confirmation line; a recommendation no action matches is the user's to do in Notion. Later, the user asks for it in their own words, and it is carried out the same way. The read itself is never read back: what someone types in the toggle in Notion is lost at the next write.
