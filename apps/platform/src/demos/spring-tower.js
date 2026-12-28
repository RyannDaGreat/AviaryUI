/* Level 7, "Spring Tower" (aurora): a short vertical climb, spring to ledge to spring. A puffin guards the last bounce.
   Optional: two star gems, one on the way, one on a ledge below the top reached by a drop and a spring back. */

import {buildLevel} from "./builder.js";

export const springTower = buildLevel({
  name: "Spring Tower", theme: "aurora", music: "theme", timeLimit: 180, height: 22,
  legend: {1: {type: "sign", text: "Land on a spring and hold jump to fly!"}},
  decor: {seed: 77, surface: [["c", 0.12], ["l", 0.04], ["g", 0.1]]},
  segments: {
    tower: [
      ".*29G.*10",
      ".*26=*8.*6",
      ".*40", ".*40",
      ".*15m.*10Y.*13",
      ".*40",
      ".*20Q.*19",
      ".*18=*6.*10Q.m.*3",
      ".*33=====.*2",
      ".*40",
      ".*18ooo.*19",
      ".*40",
      ".*12Q.*27",
      ".*10=====.*25",
      ".*40", ".*40", ".*40", ".*40",
      "..@.1.*3Q.*31",
      "#*40",
      "#*40",
    ],
  },
});
