Part of the [CLI contract](../cli.md), which holds the general rules (§1 to §4, §6) and the index of every section (§5).

### 5.57 `brain notion token`: your Notion token, in the secure store (0.22.0, CC-647)

```text
brain notion token set
brain notion token remove [--json]
```

**Decisions:** [0169](../../decisions/0169-the-brain-s-program-reads-and-writes-notion-properties-with-your-own-token.md) (the program reads Notion and writes its properties with your own token, kept in the secure store; the workspace's owner sets it up, anyone else keeps today's path); [0137](../../decisions/0137-scheduled-runs-sign-in-from-the-secure-store-and-nothing-wakes-the-computer.md) §1 as amended by 0169 (the store, its second secret); [0160](../../decisions/0160-the-command-that-saves-the-scheduled-sign-in-checks-it-first.md) (a token is checked before it replaces the one in use); [0015](../../decisions/0015-notion-access-via-mcp.md) as amended (page bodies and every judgement stay with the agent); [0104](../../decisions/0104-product-design-principles.md) §4 and §7.

The token of one **internal integration** in Notion, which the workspace's owner makes and shares with the brain's **top page** (Brain Data's topmost parent page, "Ultimate Brain" in a fresh duplicate, [setup.md](../setup.md) §6.4). The brain's program uses it for its own reads and property writes (CC-645, CC-646); the agent keeps its own connection for page bodies, templates and every question. It is the product's second secret, and §3.10's rules hold for it word for word: one item per brain on each computer, never in a file, in the brain, in `brain.json`, in a log, in `_runs/`, on a command line or in any output; the brain holds its name only; the agent sees a name and a state.

A brain with no token keeps **today's path** (0015 as amended, 0169 option 3): the agent reads and writes Notion through its own connection, as before 0.22.0. Nothing in this section changes that path, and a brain on it is never told it is missing something.

#### 5.57.1 The item, and its name in the brain

The store, the commands that write, read and delete, and the locked and missing cases are §5.21.8's table, with this item:

| | macOS | Windows |
|---|---|---|
| In use | service `eu.ultimate-brain.notion-token`, account `<folder>-<hash>`, label `Ultimate Brain: your Notion token` | target `eu.ultimate-brain/notion-token/<folder>-<hash>`, comment `Ultimate Brain: your Notion token` |
| Being checked | service `eu.ultimate-brain.notion-token.new`, label `Ultimate Brain: your Notion token (being checked)` | target `eu.ultimate-brain/notion-token.new/<folder>-<hash>` |

**Its name in the brain** is `notion.token`, the constant `"notion-token"` (schema §12), written by `set` once the token is saved and removed by `remove`. It says every computer that the brain expects a token, so a computer without one is told (§5.57.5); it is never the token.

#### 5.57.2 `token set`

In a terminal of the user's own, never through an agent: setup and the guides tell the user to run `brain notion token set --brain <brain folder>` and paste the integration's token when asked ([setup.md](../setup.md) §17).

1. **Before anything is asked:** `UB_TEST_NOTION_API` must be unset (`NOTION_TEST_API_SET`, exit 2: `brain notion token set doesn't run while UB_TEST_NOTION_API is set: a token is checked only with Notion itself, never sent to a test address. Unset it and run the command again.`; 0.22.0, from #777's review); `notion.databases` must hold at least one id (`USAGE`: `Connect the brain to Notion first: say "connect the brain to Notion".`); the system must have a store (`SECRET_STORE_UNAVAILABLE`, as §5.21.8); standard input and output must be a terminal (`NOT_A_TERMINAL`: `Run brain notion token set in a terminal of your own, not through an agent: you paste the token there, and it never passes through the session`). Nothing is written.
2. **What to paste**, on standard error before the system's own prompt. On macOS:

   ```text
   Paste your Notion integration's token: the Internal Integration Secret of the integration you shared your brain's top page with. It starts with ntn_. It is not your computer's password.
   macOS asks for it twice and calls it a password: first "password data for new item", then "retype password for new item".
   Nothing shows while you paste. Paste it and press Enter, then paste it again and press Enter.
   ```

   and on Windows:

   ```text
   Paste your Notion integration's token: the Internal Integration Secret of the integration you shared your brain's top page with. It starts with ntn_. It is not your computer's password.
   Windows asks for it once: "Paste your Notion integration's token".
   Only asterisks show while you paste. Paste it and press Enter.
   ```

3. **The prompt writes the item being checked,** never the one in use, on both systems: on macOS `security add-generic-password -U … -w` as §5.21.8; on Windows the prompt's script (`Read-Host -AsSecureString`) checks the shape (step 4) before `CredWriteW` writes the target being checked, and ends with an exit code that names the reason.
4. **The shape.** The value, without the spaces around it, is refused for the first of these reasons that holds, the same list on both systems:

   | `reason` | Refused |
   |---|---|
   | `empty` | nothing was pasted |
   | `characters` | a character other than a letter, a digit or `_`, a space included; or hexadecimal digits only, which is how `security` prints a value that isn't plain text |
   | `not-notion` | not a Notion token: neither `ntn_` and at least 40 letters or digits, nor `secret_` and exactly 43 letters or digits (the secret scan's `notion-token` rule, §5.45.1) |

5. **Notion is asked, once** (the only network calls the command makes). The CLI reads the item being checked into memory (`find-generic-password -w` on macOS, `CredReadW` on Windows), and reads each database id in `notion.databases`, each id once, in the keys' order, with `GET /v1/databases/<id>` (§5.57.4), stopping at a `401` or at the first that can't be answered (the last row below). The value is never an argument of a process and never printed, logged or put in an error.

   | Notion answers | Then |
   |---|---|
   | `200` for every database | the token reaches the brain's top page: step 6 |
   | `401` | `refused-by-notion`: Notion doesn't accept this token |
   | `403`, `404` or another `4xx` for a database | `top-page-not-shared`, `details.unreached` the keys of every database not reached, since every one is read |
   | `429`, `5xx`, no answer within 10 seconds, or no network | `NOTION_UNREACHABLE` (exit 3): `Notion couldn't be reached to check the token, so it wasn't saved, and a token you saved before is still the one in use. Run brain notion token set again in a moment.` |

6. **Saved.** The checked value is written to the item in use (macOS: `add-generic-password -U` through `security -i`, the command on its standard input, as §5.21.8; Windows: `CredWriteW` from a script that reads the value on its standard input), read back, and the item being checked is deleted, also after a refusal or a failure. "Saved" needs the read-back to equal the value. Then `notion.token` is written `"notion-token"`, and a refusal record (§5.57.5) is deleted. `data` = `{ "name": "notion-token", "state": "saved", "databases": <n read> }`, never the value. Human: `Saved. The brain reads and writes Notion's properties with it on this computer; your agent keeps its own connection for page bodies.`
7. **Refused** (steps 4 and 5) → `INPUT_INVALID`, exit 4, `details` `{ "reason" }` (with `unreached` for `top-page-not-shared`), never the value, its length or a part of it. The item in use and `notion.token` stay as they were, so a token saved before keeps working, and the message says so. `top-page-not-shared` names the page: `That token can't open your brain's top page in Notion, the page Brain Data is in ("Ultimate Brain" in a fresh duplicate): it couldn't read <n> of your brain's databases. In Notion, open that page, choose ••• › Connections, and add your integration. Then run brain notion token set again. Nothing was saved, and a token you saved before is still the one in use.`
8. **Failures of the store** are §5.21.8's: `SECRET_STORE_UNAVAILABLE`, exit 3, nothing in use changed; a read-back that doesn't hold the value says it isn't known which token is in use and to run the command again; a copy being checked that can't be deleted is the warning `SIGN_IN_COPY_LEFT`, which names the item, and the next `set` or `remove` deletes it.

Running `set` again **replaces** the token, only once the new one passed: that is how a token that stopped working, or one moved from the agent's own connection, is put in.

#### 5.57.3 `token remove`

Deletes this computer's item (and a copy being checked that a stopped `set` left), removes `notion.token` and the refusal record. `data` = `{ "name": "notion-token", "removed": true | false }`, `false` when this computer had none. The brain is then on today's path on every computer: removing the token never stops the brain reading or writing Notion through the agent. A store that refuses the delete → `SECRET_STORE_UNAVAILABLE`, nothing changes. `brain schedule remove --here` (§5.21) leaves this item: it isn't the schedule's.

#### 5.57.4 How another command reads the token

**One function**, `notionAccess(root, config, store)` in `src/lib/notion-access.ts` (re-exported by `src/lib/notion-token.ts`; its own module imports no network module, so `brain run-due` can ask it which path a Codex job would take, §5.21.3 step 6, CC-552), is the only reader of the item besides `set`'s check. Every command that calls Notion takes its token from it, at the moment of use, and from nowhere else (no environment variable, no file, no argument):

```ts
type NotionAccess =
  | { path: "program"; token: string; base: string }
  | { path: "agent"; reason: "not-set" | "no-store" | "missing" | "unreadable" | "refused"; says: string };
```

- `program` when `notion.token` is set, the store holds the item and it can be read, and no refusal record stands. `base` is `https://api.notion.com/v1`. (With the test API, below, always `program`.)
- `agent` otherwise, with the reason and one sentence for the run to say: `not-set` (no `notion.token`: today's path, and `says` is empty, since nothing is wrong), `no-store` (a system with no store), `missing` (this computer has no item), `unreadable` (the store failed the read, a locked keychain included), `refused` (a refusal record stands). A command on `agent` makes no Notion call; the skill takes today's path and, unless the reason is `not-set`, says `says`: `Notion is read and written through your agent this time: <the reason in words>.`
- **The calls** go through `notionCall(root, access, method, path, body?)`, with `Authorization: Bearer <token>` (none with the test API) and `Notion-Version: 2026-03-11` (the guard's, eval/guard). A `401` answer writes the refusal record (§5.57.5) and stops the command with `NOTION_TOKEN_REFUSED` (exit 3) before any other call, so a refused token writes nothing; the run then takes today's path and says so. No other answer touches the record. It returns `{ status, headers, body }` for every other answer, `2xx` or not (`body` the parsed JSON, or `null`), and throws only when no answer came (no network, none within 10 seconds, or a redirect, which is never followed, so the token is sent only to `base`): `NOTION_UNREACHABLE`, `details` `{ method, path }`, since it isn't known whether the call reached Notion. It **never retries** and never waits: pacing, a `429`'s `retry-after` and every retry are the caller's, so a write is never sent twice without the caller deciding it (CC-592).
- **The test API.** `UB_TEST_NOTION_API`, when set, must be an `http://127.0.0.1:<port>/v1` address, as `eval/reference-brain/reset.mjs` takes it; any other value is refused, by `notionAccess`, `notion token set` and `status` alike, with `USAGE` (`UB_TEST_NOTION_API must be http://127.0.0.1:<port>/v1`), and nothing is called. Set to such an address, it is the end-to-end run's guard or a test's stand-in, which authenticates every call itself: `notionAccess` gives `{ path: "program", token: "", base: <that address> }` without reading the store or `notion.token`, `notionCall` sends no `Authorization` header, and `status`'s `notion_token.path` is `program`. So the CLI never holds the test space's real token in the end-to-end run (0118, 0137). `notion token set` refuses to run while it is set (§5.57.2 step 1), so a pasted token is never sent to a test address; its own tests reach their stand-in through the run environment's `notionApi`, which only code passes and no variable sets. Only `notionAccess` and `notionCall` take the test path, with no token. Unset, the store is the only source, and no token in it gives `agent`.
- The token is held only in the memory of the command that reads it, for the calls it makes, and never passed to another process.
- **The one module that opens a connection.** `src/lib/notion-token.ts` is the only file of `src/` that opens a network connection (0169 amends 0015's "the brain's program calls no service"): every Notion call goes through `notionCall`, or `set`'s check, in that module, and no other file imports a network module or calls `fetch`. The local server for Claude Desktop (§5.54: it "opens no network connection") and `brain run-due` (§5.21: it "makes no network call itself") still make none: neither imports this module, directly or through what it imports. `run-due` reads the token's path through `src/lib/notion-access.ts` only, which reads the secure store and the refusal record and opens no connection. A test holds all three.

#### 5.57.5 A token that stopped working, and `brain status`

**The refusal record** is `_runs/notion-token.json`, this computer's (gitignored, `_runs/` added to `.gitignore` as §5.15 step 1c): `{ "refused": "<UTC>", "status": 401 }`. It holds no token, no part of one and no Notion id. It is written by `notionCall` on a `401`, and deleted by a `set` that passes and by `remove`. While it stands, `notionAccess` gives `agent` with `refused`, so each run takes today's path until the user fixes the token, and none sends the refused token again.

**`brain status`** gains `notion_token` (always present), offline and without reading the value:

```json
"notion_token": { "name": "notion-token", "state": "saved", "path": "program", "refused": null }
```

- `name` `"notion-token"` when `notion.token` is set, else `null`.
- `state`: the item's presence on this computer, as §5.21.8's presence check (`saved`, `missing`, or `unavailable` with no store); `null` when `name` is `null`.
- `path`: `program` when `state` is `saved` and `refused` is `null`, or with the test API (§5.57.4), else `agent`. It is what `notionAccess` would give, short of the read itself.
- `refused`: the record's `refused`, or `null`.

**The warning `notion-token`** (§5.2's closed list) stands while `name` is set and `refused` is set, or `state` is `missing`:
- refused: `Notion stopped accepting the brain's token, so the brain reads and writes Notion through your agent until it is fixed: in Notion, make a new secret for your integration, then in a terminal run brain notion token set.`
- missing: `Your Notion token isn't saved on this computer, so the brain reads and writes Notion through your agent here: in a terminal, run brain notion token set.`

It is acknowledgeable (today's path still works), about this computer: its fingerprint is of the key, the message's facts (`refused` or `missing`, and the record's time) and the host name. It is withdrawn by a `set` that passes or by `remove`. A brain with no `notion.token` never has it: the person who isn't the workspace's owner is never told about a token.

**Language** (0.24.0, [language.md](../language.md)). What to paste, the refusals, the warnings, `says` and the results are in the brain's language. So is the item's label (or comment) in the store: the item is found by its service and account, or its target, so an item saved in one language is read, replaced and removed in the other. On macOS what `security` itself prints (`password data for new item`) is quoted as it prints it. `reason`, `name`, `state` and every command are the same in both. A Spanish label holds only ASCII characters, since it is an argument of the system's own command.

#### 5.57.6 Tests

On a stand-in Notion (a local HTTP server through `UB_TEST_NOTION_API`) and a stand-in store, never the real Notion and never a new token or connection (0118): a token is checked before it replaces the one in use, and a refused one leaves the earlier token and `brain.json` as they were; one that can't reach a database is refused with `top-page-not-shared`, the page named and the databases counted; `remove` leaves today's path (`notionAccess` gives `agent`, `not-set`); a `401` in a command gives one record, one `notion-token` warning however many times it happens, and no write sent; a brain without `notion.token` shows no warning and no setup step; a redirect is never followed and no request reaches where it points; `notion token set` refuses while `UB_TEST_NOTION_API` is set, asks nothing and calls nothing; `UB_TEST_NOTION_API` set to an address other than `127.0.0.1` is refused, and with it unset no token in the store gives `agent`; the token is in no output, file, record or log, and the secret scan finds one planted in a note; the macOS and Windows stores give the same outcome, with the Windows CI job.
