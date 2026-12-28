/* Level 3, "Curtain Walk" (aurora, night): slippery ice, flutter puffins, falling icicles, a spike bed crossed on one-way
   ledges, and a deep-water pit crossed on moving platforms. Optional: a wing charm up a spring, and the high road it opens. */

import {buildLevel} from "./builder.js";

export const curtainWalk = buildLevel({
  name: "Curtain Walk", theme: "aurora", music: "theme", timeLimit: 300, height: 18,
  legend: {
    1: {type: "sign", text: "Ice is slippery. Start slowing down early!"},
    2: {type: "sign", text: "Optional: spring up to the high road. A wing charm waits."},
    3: {type: "sign", text: "Last stretch. Stairs lead up to the igloo."},
    p: {type: "platform", width: 3, axis: "x", range: 9, speed: 1},
    q: {type: "platform", width: 3, axis: "x", range: 9, speed: 0.8},
    n: {type: "platform", width: 3, axis: "x", range: 5, speed: 1},
    h: {type: "platform", width: 3, axis: "x", range: 5, speed: 1},
  },
  decor: {seed: 33, surface: [["c", 0.09], ["t", 0.06], ["l", 0.03], ["g", 0.1]], ceiling: [["i", 0.3]]},
  segments: {
    rink: [
      ".*10ooo.*25",
      "..@..1.*13P.*18",
      "#*6I*32",
      "#*6I*32",
    ],
    hall: [
      ".*4#*32.*4",
      ".*4#*32.*4",
      ".*9D.*5D.*5DD.*5D.*4D.*6",
      ".*40", ".*40",
      ".*8ooo.*29",
      ".*38C.",
      "#*40",
      "#*40",
    ],
    crossing: [
      ".*5A.*11m.*21m.*10",
      ".*3====.*9===.*8===.*8===.*9",
      ".*50", ".*50", ".*50", ".*50", ".*50",
      "2.Q.p.*15q.*15n.*13",
      "#*4~*12I*4~*12I*4~*8#*6",
      "#*4~*12I*4~*12I*4~*8#*6",
    ],
    spikeBed: [
      ".*16m.*23",
      ".*40", ".*40",
      ".*15ooo.*22",
      ".*15===.Y.*20",
      ".*7Y.===.*9===.*16",
      ".*3===.*21===.*3===.*4",
      ".*40",
      ".*3^*34.*3",
      "#*40",
      "#*40",
    ],
    rest: [
      "..3....C......",
      "#*14",
      "#*14",
    ],
    summit: [
      ".*55G.*2",
      ".*54I*4",
      ".*54I*4",
      ".*50===.*5",
      ".*46===.*9",
      ".*58",
      ".*42===.*13",
      ".*36P.*21",
      ".*12^^.*10h.*33",
      "I*24~*8I*26",
      "I*24~*8I*26",
    ],
  },
});
