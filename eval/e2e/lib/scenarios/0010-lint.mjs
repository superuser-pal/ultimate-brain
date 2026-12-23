import { check } from "../scenario-parts.mjs";

export default {
  id: "lint", title: "brain lint on the generated brain", run: "none", reads: ["git"],
  async judge({ cli }) {
    const r = cli(["lint"]);
    const errors = r.json?.data?.errors ?? null;
    const issues = r.json?.data?.issues ?? [];
    const byRule = issues.filter((i) => i.severity === "error").map((i) => `${i.rule}: ${i.path}: ${i.message}`);
    return [check("lint has 0 errors", r.json?.ok && errors === 0, r.json?.ok ? `${errors} errors, ${r.json.data.warnings} warnings${byRule.length ? `: ${byRule.slice(0, 4).join("; ")}` : ""}` : `lint did not run: ${r.json?.error?.code ?? r.stderr.slice(0, 200)}`)];
  },
};
