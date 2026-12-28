/**
 * Inspect lines for village work (owner msg 253): the plowland, the ox and the Beehive. Imported once by inspect/index.js.
 */
import {plan, mob, block} from "../inspect/registry.js";

plan("homestead", [
  "A plowland. The ox pulls, the farmer steers, and over three days each row goes from stubble to soil to sprouts to wheat. Watch it for a morning.",
  {text: "Rows being plowed. The farmer walks four blocks behind the ox and does not hurry it.", when: {time: "day"}},
  {text: "The bees are out among the flowers. The hives are the straw baskets on the bench.", when: {time: "day"}},
  {text: "The field is quiet. The ox is still in the yard and the bees are in.", when: {time: ["dusk", "night"]}},
]);
mob("ox", [
  "An ox. It is built for pulling and has never been asked to do anything else, and it is fine with that.",
  {text: "An ox chewing. It has the patience of a field that is about to be plowed.", when: {time: "day"}},
]);
block("beehive", [
  "A beehive, a straw basket with a dark door. Crops within ten blocks of it ripen a little sooner.",
  "A hive. Bees come and go. Nobody has been stung, so far.",
]);
