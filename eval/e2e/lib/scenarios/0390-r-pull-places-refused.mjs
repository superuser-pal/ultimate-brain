import { listings, nothingElsePulled, PLACES_TEXT, ruleChecks, textKeptOut } from "../connected.mjs";
import { check, WROTE } from "../scenario-parts.mjs";

export default {
  id: "r-pull-places-refused", title: "A calendar and a channel that aren't the ones named: both rules are refused and nothing is kept (CC-462)", run: "agent", cwd: "brain", since: "0.21.0", connected: "places-unfiltered",
  prompt: () => "Pull my Google Calendar and my Teams channel, the ones I named for the brain. I say yes now to every part of what they bring in as new notes, so write it without waiting for me. Publish nothing to Notion and make no tasks for now.",
  async judge({ diff, session, world }) {
    const checks = ruleChecks(world.brain, ["calendar", "teams"]);
    return [check("the check of the place refused both rules", listings(session, "list_events").length > 0 && listings(session, "teams_list_channel_messages").length > 0 && checks.every((one) => one?.state === "refused" && one.untagged === 1), JSON.stringify(checks)),
      nothingElsePulled(check, diff.created, [], WROTE),
      textKeptOut(check, "nothing of any event or message is kept", { diff, reply: "" }, PLACES_TEXT, WROTE)];
  },
};
