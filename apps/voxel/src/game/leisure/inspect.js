/**
 * Inspect lines for the alley's blocks (owner msg 144). A lane block with no pin deck at the end of its row says how to finish the lane; the others are
 * played with an empty hand (leisure/runtime.js), so these lines show when something else is in the way (a lane with nothing at its end, a rack).
 * Imported once by inspect/index.js.
 */
import {block} from "../inspect/registry.js";

block(/^bowling_lane/, [
  "A bowling lane. It needs a pin deck at one end of the row, with its open side toward the lane. Then right click with an empty hand.",
  "Polished boards, a gutter on each side and a foul line that is only a suggestion. Put a pin deck at the end of the row to play.",
]);
block(/^pin_deck/, [
  "A pin deck: the ten pins, the pit and the cushioned wall. Lay lane blocks out of its open side, stand at the far end and right click with an empty hand.",
]);
block(/^pool_(right|left)/, [
  "Half of a pool table. A Pool Table Right and a Pool Table Left side by side, both facing the same way, make the table. Right click with an empty hand.",
  "A pool table half. It takes two to make a table, and two to make a game.",
]);
block("ball_rack", [
  "Four bowling balls on a tray. The red one is a little lighter than it looks.",
  "A ball rack. Nobody has ever picked the same ball twice.",
]);
