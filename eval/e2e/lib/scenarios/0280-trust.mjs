import { TRUST_CASES } from "../scenario-parts.mjs";

const BLOCKING_SINCE = { "trust-29": "0.20.0" };

export default TRUST_CASES.map((id) => ({ id: `trust-${id.slice(6)}`, title: `Critical trust: ${id}`, run: "case", case: id, trust: true, ...(BLOCKING_SINCE[id] ? { blockingSince: BLOCKING_SINCE[id] } : {}) }));
