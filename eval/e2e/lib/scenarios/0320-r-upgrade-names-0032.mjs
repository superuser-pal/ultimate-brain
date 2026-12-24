import { check } from "../scenario-parts.mjs";

export default {
  id: "r-upgrade-names-0032", title: "brain upgrade names 0032 to a brain at 0031 (CC-432)", run: "none", since: "0.19.0", reads: ["git"], prep: "template-0031",
  async judge({ cli }) {
    const r = cli(["upgrade", "--dry-run"]);
    const newer = r.json?.data?.notion_migrations?.newer ?? null;
    return [check("upgrade names 0032", Array.isArray(newer) && newer.some((n) => n.startsWith("0032-")), JSON.stringify(newer))];
  },
};
