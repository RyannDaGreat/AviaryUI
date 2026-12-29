/**
 * Click card of a building: its title, a few plain lines about who it is for, and the reason for each way it is built (palette.js paletteOf: the materials of a house, the
 * function features of a workshop or venue). Pure: reads the plan town and lot only. The UI (ui/FrontierDock.svelte) draws `reasons` one line each as "Roof: thatch, because ...";
 * a right click on a wall of the building with an empty hand brings it up (storydesk.js pickBuilding).
 */
import {paletteOf} from "./palette.js";

/**
 * Pure function. The card of a lot.
 *
 * @param {{name: string, biome: string, stock?: object, lots: Array<object>, cx: number, cz: number}} town - plan town
 * @param {{kind: string, x0: number, z0: number, x1: number, z1: number, home?: {people: object[], tier: number}}} lot
 * @returns {{title: string, lines: string[], reasons: Array<{choice: string, why: string}>}}
 * @example houseCard({name: "Coldfield", biome: "plains", lots: [], cx: 0, cz: 0}, {kind: "house", x0: 20, z0: 0, x1: 28, z1: 8, home: {people: [{age: 30}, {age: 4}], tier: 1}}).title // "House of 2 people"
 * @example houseCard({name: "Coldfield", biome: "plains", lots: [], cx: 0, cz: 0}, {kind: "workplace:smith", x0: 20, z0: 0, x1: 26, z1: 6}).reasons[0].choice // "Stone walls"
 */
export function houseCard(town, lot) {
  const distance = Math.hypot((lot.x0 + lot.x1) / 2 - town.cx, (lot.z0 + lot.z1) / 2 - town.cz), tier = lot.home?.tier ?? 1, residents = lot.home?.people.length;
  const pal = paletteOf(town, {tier, distance, kind: lot.kind, residents});
  if (lot.kind === "house") return {title: `House of ${residents} ${residents === 1 ? "person" : "people"}`, lines: [["A poor household", "An average household", "A well-off household"][tier] + "."], reasons: pal.reasons};
  const title = lot.kind.startsWith("workplace") ? `${lot.kind.split(":")[1]}'s workshop` : lot.kind.startsWith("venue") ? lot.kind.split(":")[1] : lot.kind;
  return {title: title[0].toUpperCase() + title.slice(1), lines: [], reasons: pal.reasons.filter(r => r.function || /^(Walls|Roof)/.test(r.choice))};
}
