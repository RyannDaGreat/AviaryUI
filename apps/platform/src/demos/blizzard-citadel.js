/* Level 6, "Blizzard Citadel" (glacier, castle music): the finale, one wing per family of mechanics.
   1 Courtyard: slippery ice, a ground cannon, a gold key up a ledge stair, the gold door.
   2 Frost hall: falling icicles, a puffin, spikes, a deep moat crossed on a platform.
   3 Tower: spring shaft up to the battlements.
   4 Battlements: crumble bridge, cannon, hare, ice walkway, platform over the moat, a charger and the teal key.
   5 Keep: a drop into the teal door, crumble and one-way stairs over spikes to the igloo; a super-spring secret.
   Every key is in the same checkpoint stretch as its door. Optional: three star gems. */

import {buildLevel} from "./builder.js";

/** Pure function. `rows` rows of solid rock, `width` wide. */
const rock = (width, rows) => Array(rows).fill(`#*${width}`);

export const blizzardCitadel = buildLevel({
  name: "Blizzard Citadel", theme: "glacier", music: "castle", timeLimit: 400, height: 20,
  legend: {
    1: {type: "sign", text: "Keys open matching doors. Mind the cannon!"},
    p: {type: "platform", width: 3, axis: "x", range: 8, speed: 1},
    q: {type: "platform", width: 3, axis: "x", range: 9, speed: 1},
  },
  decor: {seed: 66, surface: [["t", 0.05], ["r", 0.06], ["c", 0.04], ["g", 0.1]], ceiling: [["i", 0.2]]},
  segments: {
    courtyard: [
      ".*42#*4",
      ".*42#*4",
      ".*24y.*17#*4",
      ".*22=*6.*14#*4",
      ".*42#*4",
      ".*42#*4",
      ".*15=====.*22#*4",
      ".*42#*4",
      ".*42#*4",
      ".*8=====.*29#*4",
      ".*16oooo.*26",
      "..@..1.*8Z.*13^^.*4N.*7x.*3",
      "#*6I*40",
      "#*6I*40",
    ],
    hall: [
      ...rock(52, 5),
      "#*4.*4D.*3D.*3D.*3D.*31",
      ...Array(7).fill("#*4.*48"),
      "#*4.*27m.*20",
      "#*4.*26====.*18",
      "#*4.*10P.*37",
      ".*52",
      ".*5C.*12^^^.*2L.*2p.*25",
      "#*4I*22~*11I*15",
      "#*4I*22~*11I*15",
    ],
    tower: [
      ...rock(30, 2),
      ".*10vvvvvvv.*13",
      ".*30", ".*30",
      ".*21ooooooo.*2",
      ".*20#*10",
      ".*20#*10", ".*20#*10",
      ".*13Y.*6#*10",
      ".*20#*10",
      ".*8Q.*11#*10",
      ".*6=====.*9#*10",
      ...Array(4).fill(".*20#*10"),
      ".*1C.Q.*9Z.*6#*10",
      "#*30",
      "#*30",
    ],
    battlements: [
      ".*28m.*35",
      ".*64",
      ".*6H.*18N.*10^^.*4q.*11C.*3K.*3u.",
      "#*10X*6#*10.*6I*10.*12#*10",
      ...Array(11).fill("#*10.*6#*10.*6#*10.*12#*10"),
      "#*10~*6#*10~*6#*10~*12#*10",
      "#*10~*6#*10~*6#*10~*12#*10",
    ],
    keep: [
      ".*10#*42",
      ".*10#*14.*2#*26",
      ".*10#*14.*8#*20",
      ".*10#*14.*8#*20",
      ".*10#*14.*5m.*2#*20",
      ".*10#*14.*2#*26",
      "#*4.*6#*14.*2#*26",
      "#*4.*6#*14.*2#*26",
      "#*4.*6#*14.*2#*26",
      "#*4.*6.*3vvv.*3D.*2#*2.*28",
      "#*4.*6.*12#*2.*22G.*5",
      "#*4.*6.*12#*2.*20#*8",
      "#*4.*6.*12#*2.*13X*4.*3#*8",
      "#*4.*6.*12#*2.*7====.*9#*8",
      "#*4.*6.*12#*2.*20#*8",
      "#*4.*6.*12#*2.*2X*3.*15#*8",
      "#*4.*6.*34#*8",
      "#*4.*6.*2L.*3Z.*5d.T.^*18#*8",
      "#*52",
      "#*52",
    ],
  },
});
