/* Level 5, "Cinder Rush" (ember): a race against a 200 s clock over lava. Cannons fire along the path, platforms carry
   you over lava, hopper hares guard the hills, a charger walrus patrols an arena. Optional: a gem above the lava, one
   among the hills and one high above the last cannons. */

import {buildLevel} from "./builder.js";

export const cinderRush = buildLevel({
  name: "Cinder Rush", theme: "ember", music: "theme", timeLimit: 200, height: 17,
  legend: {
    1: {type: "sign", text: "Cannons fire along the ground. Hop the shots!"},
    2: {type: "sign", text: "Climb the ledges. Mind the cannons!"},
    3: {type: "sign", text: "Wait for the lift, then ride it down."},
    4: {type: "sign", text: "A charger walrus! Stomp it twice or dodge."},
    p: {type: "platform", width: 3, axis: "x", range: 8, speed: 1},
    q: {type: "platform", width: 3, axis: "x", range: 8, speed: 1.25},
    b: {type: "platform", width: 3, axis: "y", range: 8, speed: 0.75},
    h: {type: "platform", width: 3, axis: "x", range: 5, speed: 1},
  },
  decor: {seed: 55, surface: [["r", 0.1], ["c", 0.05], ["l", 0.03], ["g", 0.08], ["k", 0.04]]},
  segments: {
    gate: [
      ".*14ooo.*17",
      "..@..1.*8J.*13N.*5",
      "#*34",
      "#*34",
    ],
    river: [
      ".*12m.*23",
      ".*36", ".*36", ".*36",
      ".*7oooo.*7oooo.*14",
      ".*4p.*9q.*15N.*5",
      "#*4~*20#*12",
      "#*4~*20#*12",
    ],
    hills: [
      ".*25m.*14",
      ".*40",
      ".*24J.*15",
      ".*9H.*10#*10.*10",
      ".*6#*8.*6#*10.*10",
      ".*6#*8.*2^^.*2#*10.*3C.*6",
      "#*40",
      "#*40",
    ],
    gallery: [
      ".*38oooooo",
      ".*38#*6",
      ".*33====.*1#*6",
      ".*38#*6",
      ".*37N#*6",
      ".*27=====.*6#*6",
      ".*38#*6",
      ".*37N#*6",
      ".*30=====.*3#*6",
      ".*38#*6",
      "...2.*6L.*26N#*6",
      "#*44",
      "#*44",
    ],
    lift: [
      "....3.*35",
      "#*6.*34",
      ...Array(7).fill("#*6.*34"),
      "#*6.b.*4#*3.h.*23",
      "#*6.*6#*3.*10#*3.*12",
      "#*6~*6#*3~*10#*3~*5#*7",
      "#*6~*6#*3~*10#*3~*5#*7",
    ],
    arena: [
      ".*14ooooo.*21",
      ".*3C.4.*4^^.*10K.*7^^.*8",
      "#*15~*3#*22",
      "#*15~*3#*22",
    ],
    finale: [
      ".*26m.*23",
      ".*25===.*22",
      ".*50",
      ".*24N.*25",
      ".*20====#*2.*5N.*18",
      ".*13====.*7#*2.====#*2.*17",
      ".*6====.*14#*2.*5#*2.====.*12",
      ".*2C.*21#*2.*5#*2.*13G.*3",
      "#*5~*19#*2~*5#*2~*9#*8",
      "#*5~*19#*2~*5#*2~*9#*8",
    ],
  },
});
