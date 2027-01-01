/**
 * Click card of a building: its title, a few plain lines about who it is for, and the reason for each way it is built (palette.js paletteOf: the materials of a house, the
 * function features of a workshop or venue). Pure: reads the plan town and lot only. The UI (ui/FrontierDock.svelte) draws `reasons` one line each as "Roof: thatch, because ...";
 * a right click on a wall of the building with an empty hand brings it up (storydesk.js pickBuilding).
 */
import {paletteOf} from "./palette.js";
import {calendar} from "./calendar.js";

/** Pure function. A sim day as "Year 100, day 6". @example dayText(1205, 12) // "Year 100, day 6" */
const dayText = (day, daysPerYear) => { const c = calendar(day, daysPerYear); return `Year ${c.year}, day ${c.dayOfYear}`; };
/** Pure function. A list of names in words. @example namesText(["Ann", "Bo", "Cy"]) // "Ann, Bo and Cy" */
const namesText = names => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0] ?? "someone");

/**
 * Pure function. What the sim holds of one standing building, in plain lines: who lives in it (a house), what damaged it and when (the sim's own words of the damage event), how far its
 * mend is and what holds it up, and who mended it last. Nothing is guessed: a line appears only when the sim has the data.
 *
 * @param {{mendWhy?: string|null, residents: string[], building: {id: number, damage?: number}|null, progress: Array<{kind: string, mend: number|null, daysDone: number, daysTotal: number, stage: string, stalled: string|null}>, events: object[], townId: number, daysPerYear: number, nameOf: function(number): string}} q
 * @returns {string[]}
 * @example lotNotes({residents: ["Ann Fry", "Bo Fry"], building: null, progress: [], events: [], townId: 0, daysPerYear: 12, nameOf: () => "x"}) // ["Lives here: Ann Fry and Bo Fry."]
 * @example lotNotes({residents: ["Ann Fry"], mendWhy: "Ann Fry cannot mend the hole in the house: no crate", building: null, progress: [], events: [], townId: 0, daysPerYear: 12, nameOf: () => "x"}) // ["Lives here: Ann Fry.", "Ann Fry cannot mend the hole in the house: no crate."]
 * @example lotNotes({residents: [], building: {id: 3, damage: 0.25}, progress: [{kind: "repair", mend: 3, daysDone: 1, daysTotal: 4, stage: "building", stalled: "no planks"}], events: [{kind: "hazard", day: 1205, town: 0, text: "A house lost a quarter", data: {hazard: "damage", building: 3}}], townId: 0, daysPerYear: 12, nameOf: () => "x"})
 *   // ["Damaged: 25% of it is gone.", "Year 100, day 6: A house lost a quarter.", "Mend: building, 25% done, held up: no planks."]
 */
export function lotNotes({residents, building, progress, events, townId, daysPerYear, nameOf, mendWhy = null}) {
  const out = [];
  if (residents.length) out.push(`Lives here: ${namesText(residents)}.`);
  if (mendWhy) out.push(`${mendWhy}.`); // a hole in the house its household has not mended, and why (mendrun.js)
  if (!building) return out;
  const mine = events.filter(e => e.town === townId && e.data && (e.data.building === building.id && e.data.hazard === "damage" || e.kind === "building_repaired" && e.data.mend === building.id));
  const damaged = mine.filter(e => e.kind === "hazard").at(-1), repaired = mine.filter(e => e.kind === "building_repaired").at(-1);
  if (building.damage > 0) out.push(`Damaged: ${Math.round(building.damage * 100)}% of it is gone.`);
  if (damaged) out.push(`${dayText(damaged.day, daysPerYear)}: ${damaged.text}.`);
  const p = progress.find(q => q.kind === "repair" && q.mend === building.id);
  if (p) out.push(`Mend: ${p.stage}, ${p.daysTotal ? Math.round(100 * p.daysDone / p.daysTotal) : 0}% done${p.stalled ? `, held up: ${p.stalled}` : ""}.`);
  if (repaired && !(building.damage > 0)) out.push(`Mended ${dayText(repaired.day, daysPerYear)} by ${namesText(repaired.actors.map(nameOf))}.`);
  return out;
}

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
