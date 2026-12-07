# Prompt 8 — Navigation

Optional. Paste into Notion AI. Before: [Prompt 7](07-spaces-views.md). Next: [Prompt 9](09-assistant-and-guide.md).

Two tiers of synced navigation, edited once on "System" and shown on every Space (docs/notion-space-design.md §5).

```text
On the page "System", create:
1. A synced block "Tier 1 nav" containing one line of links: Home · Tasks · Meetings · Projects · Plan · Knowledge · Sort · Archive · How it works, Home linking the top page "Ultimate Brain", leaving out Tasks if there is no "Tasks" page and Plan if there is no "Plan" page. No colors or icons.
2. One synced block per Space named "Tier 2 nav – <Space>", each listing that Space's view names as links, with its own icon and background color.

Then on each Space page, "Sort" included, and on "Archive", place in a narrow left column: first a button "Home" with Notion's home icon, whose one action is Open page → the top page "Ultimate Brain"; then the "Tier 1 nav" synced block, a divider, then that Space's "Tier 2 nav" synced block. On the top page "Ultimate Brain", which is Home, place only "Tier 1 nav", in its left column below the "Domains" callout. Add a small plain-text label above each page's title with the page name.
```

## Verify
- [ ] Edit "Tier 1 nav" on System: the change appears on Home (the top page) and every Space, Sort included; Sort comes right after Knowledge.
- [ ] Each Space and Archive start their left column with the Home button (Notion's home icon); clicking it opens the top page. If Notion AI couldn't make it, make it by hand ([../views-guide.md](../views-guide.md) §10).
- [ ] Each Space shows Tier 1, a divider, then its own Tier 2 block; Home shows only Tier 1.
- [ ] Each Tier 2 link opens the matching view.
