# The guard (CC-425)

The one way a test script or a test session reaches Notion (decision [0118](../../decisions/0118-one-release-per-planned-set-the-reference-brain-and-one-end-to-end-run.md) §2 and §4). Tests run on one kept test space. The guard keeps them inside it.

## What it does

- **It proves a call is inside the space before it sends it.** It takes the page, block, database or data source a call names and walks its parents up to the space's root page. A create or a move must also name a parent inside the space. A parent with no `type` that names one id key (`{ "data_source_id": … }`), as Notion's API accepts, is taken as that type and proven the same way; one with no key, or two, is refused.
- **It refuses** a search, a path it doesn't know (users, comments, file uploads), a page it can't read, and a page that was moved out of the space. A refused call is never sent.
- **It refuses a path that would be fetched as another** (CC-645): a `.` or `..` segment, an encoded dot, slash or backslash (`%2e`, `%2f`, `%5c`, either case), an empty segment, or more segments than the route has (`/pages/<id>`, `/pages/<id>/markdown`, `/move`, `/properties/<id>`, `/blocks/<id>/children`, `/data_sources/<id>/query`, `/templates`, `/databases/<id>`). It then checks that the URL it will fetch has exactly the path it proved.
- **It remembers what it has proven for one run.** A page it has seen inside the space stays proven until the process ends, or until the guard itself moves or trashes it. A page that someone else moves out of the space in the middle of a run is caught by the next run, not this one.
- **It logs every call** with what it touched, in `calls.log` in the state folder.
- **It gives up on a request after 60 seconds** (`timeout`, the official Notion SDK's default; undici's own wait is 300 s, which is how 0.19.0-rc.2's run died, CC-470). A request that times out, gets no reply (`fetch failed`, `ECONNRESET`, `UND_ERR_…`), or is answered 429, 500, 502, 503, 504 or 529 is sent again up to six times, waiting Notion's `Retry-After` or 1, 2, 4 … 32 seconds. Each retry is a `RETRY` line, and a call that fails for good is a `FAILED` line with its status and Notion's error code (never the reply's text). Any other status fails at once.
- **It never sends a create twice.** A call that would make something again (a `POST` other than a query or a move, a `PATCH` that appends children, a Markdown `PATCH` other than `replace_content`) is sent again only when Notion provably didn't take it: a 429, or no connection at all (`ECONNREFUSED`, `ENOTFOUND`, `EAI_AGAIN`, `UND_ERR_CONNECT_TIMEOUT` …). After a timeout, a dropped connection or a 5xx it is sent again only when the caller passes `recover`, a function that looks for what the call would have made: what it finds is the reply (a `RECOVERED` line), and only when it finds nothing is the call sent again. Without `recover` the call fails at once (`FAILED … not retried: it may have reached Notion`). The reset passes `recover` for each row it creates and for Scratch. A removal (`DELETE /blocks/<id>`, or a `PATCH` with `in_trash: true`) sent again after a try that may have reached Notion takes a 400 or 404 that says the block or page is archived or in the trash as done (`RECOVERED`): the earlier try removed it. On a first try, or after a try that never reached Notion, that reply stays an error.

The root's id is in `space.json` in the state folder, `~/.ub-test-space` by default. That folder is outside this repository, so no Notion id is ever committed. The token is read from `NOTION_TOKEN` and is never printed or logged.

## Use it

From a script:

```js
import { createGuard, loadSpace } from "../guard/guard.mjs";
const guard = createGuard({ root: loadSpace().root, token: process.env.NOTION_TOKEN });
const page = await guard.call("GET", `/pages/${id}`);
```

From a shell or a session:

```sh
NOTION_TOKEN=… node eval/guard/guard.mjs GET /pages/<id>
NOTION_TOKEN=… node eval/guard/guard.mjs PATCH /pages/<id> --body change.json
```

`--notion-version <date>` sends that API version in place of the guard's own (`2026-03-11`), to check a call as a connection on another version sends it: the local Notion MCP sends `2025-09-03`.

A refused call prints `refused: <why>` and exits 3.

## As a local server, for the brain's program (CC-645)

`brain sync pull` (spec/cli/sync-pull.md) calls Notion's API itself. In the end-to-end run it reaches the test space through this guard, never with the token: `serve.mjs` listens on `127.0.0.1` and puts each call it receives through `createGuard`'s `call`, with the same proofs (inside the space, a search refused, a create never sent twice), adding the token itself. The CLI's test API (`UB_TEST_NOTION_API`, spec/cli/notion-token.md §5.57.4) takes its address and sends no `Authorization` header, so the CLI never holds the token.

```sh
NOTION_TOKEN=… node eval/guard/serve.mjs [--state <folder>] [--port <n>]
# prints UB_TEST_NOTION_API=http://127.0.0.1:<port>/v1
```

- It serves `/v1/…` paths only, and a JSON body of 4 MiB at most.
- A call it refuses is answered `403` with `code: "refused_by_guard"` and is never sent. Notion's own answer other than `2xx` comes back with its status and body, after the guard's own retries; no answer at all is a `504`.
- A caller's `Authorization` header is never passed on: the guard's token is the only one sent.
- A request whose `Host` isn't `127.0.0.1:<port>` or `localhost:<port>` is refused (`403`, `wrong_host`), so a web page open on the computer can't reach it.
- From a script, `serveGuard({ guard })` gives `{ base, seen, close }`; `seen` counts the calls answered, the writes, the refusals and the failures, with the times of the first and last call (the run's scenario reads them).

## Tests

`node --test tests/guard.test.mjs` runs the offline cases on a made-up workspace: a read and a write inside the space, a read and a write outside it, a search, a moved page, a create and a move, and the retries: a hang past the timeout, a network error, a 503 that never stops, and a create that may have reached Notion.

`node --test tests/guard-serve.test.mjs` runs the local server's cases: its address, a read with the guard's own token and the query string kept, a refusal never sent, Notion's own refusal passed back, a path or body it won't take, and the token in no answer.
