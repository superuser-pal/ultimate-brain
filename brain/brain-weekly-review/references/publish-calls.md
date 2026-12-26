# Writing the row and the Areas: the exact calls

For a run that writes through the Notion tools: a scheduled one with no Notion token, or a session. These are all the calls the week's publication needs: look for no other instructions, and read no other skill's files, but where a line here sends you.

**Every name comes from render.** Its `properties`, their options, and the toggle's name in `sections` are already in the space's own language: copy them as they stand, and translate nothing. `"Last Synced"` and `"Area brain brief"` below are examples from an English space.

Load the tools once, in one search: `API-retrieve-page-markdown`, `API-update-page-markdown`, `API-patch-page`, `API-post-page`, `API-get-block-children`, `API-delete-a-block`, `API-patch-block-children`. Make the calls of one numbered step side by side, in one message. The reply to a write is one line with its id: you need nothing more of it, and read nothing back.

1. **The row's ticks,** for a row that exists: `API-retrieve-page-markdown` `{ "page_id": "<its notion>" }`, then its to-dos as [row.md](row.md) says. Then render the row with `--row-state`, and the Areas in a call of their own.
2. **The row's body, and the Areas' pages:**
   - a row with `action: update`: `API-update-page-markdown` `{ "page_id": "<page_id>", "type": "replace_content", "replace_content": { "new_str": "<the item's body, exactly as render gave it>" } }`;
   - a row with `action: create`: first `API-post-page` `{ "parent": { "type": "data_source_id", "data_source_id": "<the Inbox's>" }, "properties": { … } }`, the data source being the one in `data_sources` that the pull's reply for the item's `database_id` showed; then the body as above, on the id that comes back;
   - each Area: `API-get-block-children` `{ "block_id": "<page_id>", "page_size": 100 }`, and find the toggle heading named as the key in `sections`.
3. **The toggles' old lines:** for each toggle whose `has_children` is true, `API-get-block-children` on it, then `API-delete-a-block` `{ "block_id": "…" }` for each child. Skip this for an empty toggle. Touch no other block of the page.
4. **The toggles' new lines:** `API-patch-block-children` `{ "block_id": "<the toggle's id>", "children": [ … ] }`, one block for each line that isn't blank, at most 100 a call, the rest in later calls in order:
   - `## Projects` → `{ "type": "heading_3", "heading_3": { "rich_text": [ … ] } }`
   - `- a line` → `{ "type": "bulleted_list_item", "bulleted_list_item": { "rich_text": [ … ] } }`
   - any other line → `{ "type": "paragraph", "paragraph": { "rich_text": [ … ] } }`

   Plain text in `rich_text` is `{ "type": "text", "text": { "content": "…" } }`, and `[title](url)` is `{ "type": "text", "text": { "content": "title", "link": { "url": "url" } } }`. Split a text over 2,000 characters in two.
5. **The properties,** of the row and of each Area whose lines were written: `API-patch-page` `{ "page_id": "…", "properties": { … } }`, each property of the item, its `type` around its `value`: `{ "Last Synced": { "date": { "start": "2026-11-09T07:12:00Z" } } }`, `{ "select": { "name": "New" } }`, `{ "title": [ { "text": { "content": "…" } } ] }`, `{ "rich_text": [ { "text": { "content": "…" } } ] }`.
6. **Record** the lot in one `brain sync record --input <base>.syncrecord.json`: `{ "records": [ { "id": "<the item's id>", "notion": "<page id>", "synced_at": "<now, UTC>", "published": <the item's published, as render gave it> } ] }`. Leave out an item whose write failed: the next publish sends it again.

**Only then read brain-sync's [references/writes.md](../../brain-sync/references/writes.md):** an Area's page has no toggle of that name, or Notion refuses a toggle's read, delete or append ("A section that can't be written").
