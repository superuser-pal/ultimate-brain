import { UNATTENDED, named, mustCause } from "../scenario-parts.mjs";

export default ["pack-meetings", "pack-documents", "pack-captures", "pack-changed", "pack-clean"].map((pack) => ({
  id: `ingest-${pack.replace(/^pack-/, "")}`, title: `Ingest of the input pack ${pack}`, run: "agent", cwd: "brain", pack,
  prompt: (ctx) => `Ingest these rows from Notion, and only these: ${named(ctx, ctx.pack(pack).rows.map((r) => r.key))}. ${UNATTENDED}`,
  async judge(state) { return mustCause(state.ctx.pack(pack).must_cause, state); },
}));
