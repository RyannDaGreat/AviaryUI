/**
 * Inspect lines for the airport (airport/): right click an empty hand inside it. Imported once by inspect/index.js.
 */
import {plan} from "../inspect/registry.js";

plan("airport", [
  "A civil airport. The runway has a number at each end: the number is the compass heading with the last zero left off, so a runway 09 points east.",
  "The planes at the gates and in the hangars are ready to fly. The biplane is the easy one. The helicopters go straight up.",
  {text: "The runway lights are on. The ones along the edges are white, the ones at the ends are green and red.", when: {time: ["dusk", "night"]}},
  {text: "A glider sits behind a biplane at the head of the runway. Sit in the glider and the biplane tows you up: a scenic flight.", when: {time: "day"}},
  "The windsock shows which way the wind goes. Planes take off and land facing into it.",
  "The tower has a glass cab on top. The controller up there has the best view of the whole place and complains about it anyway.",
]);
