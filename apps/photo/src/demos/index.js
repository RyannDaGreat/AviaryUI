// The built-in demo documents. Each `build()` makes a fresh, fully layered document (artwork is generated, nothing is bundled).
import {buildPoster} from "./poster.js";
import {buildLake} from "./lake.js";
import {buildGlass} from "./glass.js";
import {buildChart} from "./chart.js";

/** Every demo: id (used in ?demo=<id> and command ids), name, a plain description, and the async builder. */
export const DEMOS = [
  {id: "poster", name: "Night Market poster", icon: "mdi:image-text", description: "Layered poster: shader sky and hills, moon, lanterns, masked fog, type, colour grade, vignette, grain.", build: buildPoster},
  {id: "lake", name: "Lake at Dusk retouch", icon: "mdi:bandage", description: "Photo-style lake scene with dust, a hair, a scratch and a stray boat. Heal and clone them away.", build: buildLake},
  {id: "glass", name: "Glass Orb composite", icon: "mdi:sphere", description: "Orb, reflection, rings, light leak. Layer masks, a hue shift clipped to the orb, curves, a saved selection.", build: buildGlass},
  {id: "chart", name: "Blend mode chart", icon: "mdi:blur-linear", description: "Bars, ramps and discs on separate layers. Change their blend modes and opacity to see each mode.", build: buildChart},
];

/** Query. The demo with an id, or undefined. */
export const demoById = id => DEMOS.find(demo => demo.id === id);
