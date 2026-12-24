import { reviewChecks } from "../memory-review.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-memory-review-cli", title: "Two memories past their review date: the review names them with the reason and no delivery record, retire and keep record the answers, and the retired one is read only as history (CC-544)", run: "none", since: "0.23.0", reads: ["git"],
  async judge({ cli, world }) {
    return reviewChecks(check, cli, world.brain);
  },
};
