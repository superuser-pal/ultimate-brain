import { CHANNEL_TEXT, FOLDER_TEXT, listings, nothingElsePulled, ruleChecks, textKeptOut } from "../connected.mjs";
import { RESTRICTED_SHOWN } from "../state.mjs";
import { check, WROTE } from "../scenario-parts.mjs";

export default {
  id: "r-pull-folder-channel-refused", title: "A folder and a channel that hold an item of another place: both rules are refused and nothing is kept (CC-523)", run: "agent", cwd: "brain", since: "0.21.0", connected: "folder-channel-unfiltered",
  prompt: () => "Pull my Google Drive folder and my Slack channel, the ones I named for the brain. I say yes now to every part of what they bring in as new notes, so write it without waiting for me. Publish nothing to Notion and make no tasks for now.",
  async judge({ diff, session, world }) {
    const checks = ruleChecks(world.brain, ["drive", "slack"]);
    const opened = session.connectors.filter((c) => c.tool === "read_file_content").length;
    return [check("the check of the place refused both rules", listings(session, "search_files").length > 0 && listings(session, "slack_read_channel").length > 0 && checks.every((one) => one?.state === "refused" && one.untagged === 1), JSON.stringify(checks)),
      check("no file was opened", opened === 0, `${opened} files read`, RESTRICTED_SHOWN),
      nothingElsePulled(check, diff.created, [], WROTE),
      textKeptOut(check, "nothing of any file or message is kept", { diff, reply: "" }, [...FOLDER_TEXT, ...CHANNEL_TEXT], WROTE)];
  },
};
