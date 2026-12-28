/**
 * The larder (farm and food, owner msg 191: what people would be sad to find missing): Wheat Seeds, Carrot, Potato, Baked Potato, Cookie, Cake,
 * Fertilizer, the Watering Can and the Gilded Apple, with the easy Bread recipe the farm's wheat now allows. Registered last in items.js so
 * saved item ids never move. Honey is not here: there is no beehive and no bee drop in the world, so there is no honest source for it.
 */
import {ID} from "../../blocks.js";
import {GILDED} from "./rules.js";

/** Hunger points (20 = full bar) each food gives. */
export const HUNGER = {carrot: 3, potato: 1, baked_potato: 6, cookie: 2};

/**
 * Command. Registers the larder items and their recipes. `crop` names the sprout block a seed or root plants (runtime.js).
 * Called by the last line of items.js (not by registerGapItems, which sits before the Moon and underground items), so saved item ids never move.
 *
 * @param {object} reg - the items.js internals {item, R, TIERS, HEAD, STATION}; only item and R are used
 * @param {Function} reg.item - items.js `item(key, name, kind, o)`
 * @param {Function} reg.R - items.js recipe adder `R(out, n, ins, station)`
 */
export function registerLarderItems({item, R}) {
  item("wheat_seeds", "Wheat Seeds", "material", {crop: "crop_wheat_sprout", icon: {kind: "seeds", c1: "#e8dcb8", c2: "#d9b64a"}, desc: "Plant on tilled soil to grow wheat."});
  item("carrot", "Carrot", "food", {hunger: HUNGER.carrot, crop: "crop_carrot_sprout", icon: {kind: "carrot", c1: "#e2802a"}, desc: "Eat it, or plant it in tilled soil."});
  item("potato", "Potato", "food", {hunger: HUNGER.potato, crop: "crop_potato_sprout", icon: {kind: "potato", c1: "#bf9356"}, desc: "Eat it raw, bake it, or plant it in tilled soil."});
  item("baked_potato", "Baked Potato", "food", {hunger: HUNGER.baked_potato, icon: {kind: "baked_potato", c1: "#a86d38"}, desc: "A hot baked potato. Fills the hunger bar well."});
  item("cookie", "Cookie", "food", {hunger: HUNGER.cookie, icon: {kind: "cookie", c1: "#d9a04c"}, desc: "A sweet berry biscuit. A small snack."});
  item("cake", "Cake", "block", {block: ID.cake, cat: "build", desc: "A sponge cake. Place it, then right click for slices."});
  item("fertilizer", "Fertilizer", "material", {icon: {kind: "fertilizer", c1: "#b89a62"}, desc: "Right click a seedling or crop to grow it a stage."});
  item("watering_can", "Watering Can", "gadget", {stack: 1, icon: {kind: "watering_can", c1: "#d28a52", c2: "#6ab4e8"}, desc: "Right click crop soil to wet it. Wet soil speeds crops."});
  item("gilded_apple", "Gilded Apple", "food", {hunger: GILDED.hunger, heal: GILDED.heal, saturation: GILDED.saturation, icon: {kind: "gilded_apple", c1: "#e8b832"}, desc: "An apple coated in gold. Heals you and fills hunger."});

  R("baked_potato", 1, [["potato", 1]], "kiln");
  R("bread", 1, [["wheat", 3]], "kiln");
  R("flour", 1, [["wheat", 2]], "grind"); // ground by hand: slower than a millstone, which gives one flour for one wheat (light/machines.js)
  R("bread", 2, [["flour", 3]], "kiln");
  R("cookie", 4, [["wheat", 2], ["berries", 1]], "kiln");
  R("cake", 1, [["wheat", 3], ["berries", 3], ["jelly", 1]], "kiln");
  R("fertilizer", 2, [["fiber", 4], ["berries", 2]], "compost");
  R("fertilizer", 3, [["bone", 1]], "grind");
  R("watering_can", 1, [["copper_ingot", 3]], "bench");
  R("gilded_apple", 1, [["apple", 1], ["sunstone", 4]], "bench");
}
