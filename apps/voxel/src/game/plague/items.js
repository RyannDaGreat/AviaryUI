/**
 * The Antidote: the cure of the plague. Right click it on a sick gnome or animal, or on a gnome or animal the plague already turned, and it is healed
 * (plague/infection.js `plagueUse`). Registered last in items.js, so no saved item id moves.
 */

/** The recipe (also read by the Field Guide page of the plague): item, how many one batch makes, ingredients and the station. */
export const ANTIDOTE = {out: "antidote", n: 2, ins: [["glow_dust", 2], ["jelly", 1], ["toadcap", 1], ["glass", 1]], station: "bench"};
/** The vial's colour: a pale healing green. */
const VIAL = "#9be86a";

/**
 * Command. Registers the Antidote and its recipe: glow dust, jelly, a toadcap and a glass pane, at the bench.
 *
 * @param {Function} item - items.js `item(key, name, kind, options)`
 * @param {Function} R - items.js recipe function `R(out, n, ins, station)`
 */
export function registerPlagueItems(item, R) {
  item("antidote", "Plague Cure", "material", {stack: 8, icon: {kind: "dye", c1: VIAL}, aliases: ["cure", "plague antidote"], // not "Antidote": the Potion Shop's drink of that name (shops/items.js) cures a different thing
    desc: "Right click on a sick or turned creature to cure it."});
  R(ANTIDOTE.out, ANTIDOTE.n, ANTIDOTE.ins, ANTIDOTE.station);
}
