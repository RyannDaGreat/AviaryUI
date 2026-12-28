/**
 * The village demo rows, for demos.js to list after its own: one per village style, each the atlas place of the same id (atlas.js), so a demo
 * starts where the place starts. The spec is read late (a getter) because the universe atlas imports this folder's rows.
 */
import {demoSpec} from "../../universe/index.js";
import {VILLAGE_ROWS} from "./atlas.js";

/** What a visitor carries. */
const VISITOR_KIT = [["torch", 16], ["trail_loaf", 6], ["gnome_coin", 8], ["bridge_roll", 1]];

/** Village demos, for demos.js to list after its own. */
export const VILLAGE_DEMOS = VILLAGE_ROWS.map(({id, name, icon, blurb, subject}) => ({
  id, place: id, name, icon, blurb, subject,
  get spec() { return demoSpec(id, {name, mode: "survival", time: 0.3, give: VISITOR_KIT}); },
}));
