/**
 * What the Lantern City towers are for. Each upper floor of a tower has one purpose picked from the tower's seed (a bank, a market, offices, flats, a restaurant, or
 * to let), the roof is a garden with a viewpoint, and the lobby has a directory that lists them all. The floor plan is a pure function of the seed, so the lobby
 * directory and the furniture always agree.
 *
 * Every floor is drawn into the frame of the tower (structures/kit.js) on the plate at y: the floor surface is y + 1, the interior is u, v from -inner to inner, and the
 * lift (elevator/shaft.js) takes the back middle (`keepsFree`).
 */
import {ID, FACING_NAMES} from "../blocks.js";
import {hash3} from "../noise.js";
import {put} from "../furniture/place.js";
import {setOf} from "../furniture/sets.js";
import {SHOP_KEYS} from "../trades.js";
import {SHOP_LOOK} from "./townparts.js";
import {pick} from "./kit.js";
import {drawFlagpole, flagRow} from "../flags/blocks.js";
import {SIDE} from "../elevator/shaft.js";

/** Salt of the floor plan hash. */
const SALT = 9100;
/** Flowers of the roof beds. */
const FLOWERS = [ID.flower_sunpoppy, ID.flower_bluebell, ID.flower_pinkwhorl];
/** What each kind of floor is called on the directory, and the share (percent) of its window cells that are lit amber windows. */
export const FLOOR_KINDS = {
  lobby: {label: "LOBBY", lit: 25},
  bank: {label: "BANK", lit: 35},
  shops: {label: "MARKET", lit: 35},
  office: {label: "OFFICES", lit: 30},
  flats: {label: "FLATS", lit: 40},
  restaurant: {label: "RESTAURANT", lit: 45},
  vacant: {label: "TO LET", lit: 3},
  roof: {label: "ROOF GARDEN", lit: 0},
};
/** Upper floors other than the first and the top one are picked from this list (a share of each kind is its count here). */
const UPPER_POOL = ["office", "office", "office", "flats", "flats"];
/** A tower with this many floors or more has one floor to let (never the first or the one under the restaurant), so a tall tower is not all busy. */
const VACANT_FLOORS = 8;
/** A tower this tall (floors) gets a restaurant on its top floor; one with this many floors or more also gets a bank or a market on floor 1. */
const RESTAURANT_FLOORS = 5, GROUND_SHOP_FLOORS = 3;
/** One roof garden in this many has a visitor (every gnome costs draw calls in a city view, so not every roof gets one). */
const VISITOR_ONE_IN = 3;
/** Rows of the lift apron in front of the lift's front wall that stay free of furniture, and the half width of the free strip. */
const APRON_ROWS = 3;

/**
 * Pure function. The floors of a tower, lowest first: index 0 is the lobby, `floors` is the roof, the ones between have a purpose.
 *
 * @param {number} seed - uint32 of the tower
 * @param {number} floors - storeys above the lobby (2 or more)
 * @returns {Array<{kind: string, staffed: boolean}>} `staffed` is true on the first floor of its kind that has a resident (the bank teller, the market trader, the cook)
 *
 * @example planFloors(1, 2).map(f => f.kind) // ["lobby", "office", "roof"]
 * @example planFloors(1, 6).map(f => f.kind)[5] // "restaurant" (the floor under the roof)
 * @example planFloors(7, 4).length // 5
 * @example planFloors(7, 9).filter(f => f.kind === "vacant").length // 1 (a tall tower has one floor to let)
 */
export function planFloors(seed, floors) {
  const plan = [{kind: "lobby"}];
  for (let k = 1; k < floors; k++) {
    const h = hash3(seed, k, 3, SALT);
    let kind = UPPER_POOL[h % UPPER_POOL.length];
    if (k === 1 && floors >= GROUND_SHOP_FLOORS) kind = (h >>> 8) & 1 ? "bank" : "shops";
    if (k === floors - 1 && floors >= RESTAURANT_FLOORS) kind = "restaurant";
    if (k === floors - 1 && floors < GROUND_SHOP_FLOORS) kind = "office";
    plan.push({kind});
  }
  if (floors >= VACANT_FLOORS) plan[2 + hash3(seed, floors, 5, SALT) % (floors - 4)] = {kind: "vacant"};
  plan.push({kind: "roof"});
  const seen = new Set();
  return plan.map(({kind}) => { const staffed = !seen.has(kind) && ["bank", "shops", "restaurant"].includes(kind); seen.add(kind); return {kind, staffed}; });
}

/**
 * Pure function. The lines of the lobby directory: its title, then every floor from the roof down.
 *
 * @example directoryLines([{kind: "lobby"}, {kind: "bank"}, {kind: "roof"}]) // ["DIRECTORY", "R ROOF GARDEN", "1 BANK", "G LOBBY"]
 */
export function directoryLines(plan) {
  const name = k => k === 0 ? "G" : k === plan.length - 1 ? "R" : String(k);
  return ["DIRECTORY", ...plan.map((f, k) => `${name(k)} ${FLOOR_KINDS[f.kind].label}`).reverse()];
}

/**
 * Pure function. Whether a floor cell must stay empty: the lift shaft and the strip of floor in front of its doors.
 *
 * @param {number} inner - half width of the open floor
 * @example keepsFree(0, 5, 5) // true (the shaft)
 * @example keepsFree(0, 0, 5) // false
 */
export const keepsFree = (u, v, inner) => Math.abs(u) <= SIDE && v >= inner - APRON_ROWS;

/** Command. Puts a furniture piece unless the cell belongs to the lift. */
const piece = (f, inner, y, u, v, key, facing = 0) => { if (!keepsFree(u, v, inner)) put(f, u, y, v, key, facing); };

/** Command. A person: a gnome standing at (u, v) on the floor surface at y, with a shop theme when it trades. */
const person = (f, y, u, v, shop) => f.spawn("gnome", u, y, v, shop ? {shop} : {});

/**
 * Command. Fills one upper floor of a tower with what it is for.
 *
 * @param {object} f - frame
 * @param {{kind: string, staffed: boolean}} floor
 * @param {number} plateY - y of the floor plate (the floor surface is one above)
 * @param {{inner: number, seed: number}} g - half width of the open floor, uint32 of the tower
 */
export function drawFloor(f, floor, plateY, g) {
  const {inner, seed} = g, y = plateY + 1, set = setOf(seed & 1 ? "white" : "oak"), at = (u, v, key, facing) => piece(f, inner, y, u, v, key, facing);
  const wallLeft = -(inner - 1), wallRight = inner - 1, front = -inner + 1, rear = inner - APRON_ROWS - 1;
  switch (floor.kind) {
    case "office": {
      const chair = `chair_office_${["black", "red", "blue", "teal"][(seed >>> 5) & 3]}`;
      for (let v = front + 1; v <= rear; v += 3) for (const u of [wallLeft, wallRight]) { at(u, v, set.desk, 0); at(u, v - 1, chair, 2); at(u + (u < 0 ? 1 : -1), v, "filing_cabinet"); }
      for (let u = wallLeft; u <= wallRight; u += 2) at(u, front, "plant_ficus");
      at(0, 0, "table_round_white"); at(1, 0, "stool_white"); at(-1, 0, "coffee_machine", 0);
      break;
    }
    case "bank": {
      for (let u = -inner + 1; u <= inner - 1; u++) if (u !== 0) at(u, -1, "counter_black");
      at(wallRight, 0, set.desk, 0); at(wallRight - 1, 0, "chair_office_black", 1);
      at(wallLeft, 0, "filing_cabinet"); at(wallLeft, front + 1, "plant_palm"); at(wallRight, front + 1, "plant_palm");
      for (const v of [0, 1]) f.set(-inner, y, v, ID.vault_chest); // the vault: its chests hold what the bank was given
      f.set(-inner + 1, y, 1, ID.stone_wall); f.set(-inner + 1, y + 1, 1, ID.lantern);
      at(-1, front + 1, "stool_bar_black"); at(1, front + 1, "stool_bar_black"); at(0, front + 3, "rug_gray"); at(0, front + 2, "rug_gray");
      if (floor.staffed) person(f, y, 0, 0, "banker");
      break;
    }
    case "shops": {
      const themes = [pick(SHOP_KEYS, seed >>> 7), pick(SHOP_KEYS, (seed >>> 7) + 3)];
      [-1, 1].forEach((side, i) => {
        const look = SHOP_LOOK[themes[i]], shelfU = side * inner, counterU = side * (inner - 2);
        for (let v = front + 1; v <= rear; v++) { f.set(shelfU, y, v, ID[look.shelf]); f.set(shelfU, y + 1, v, ID[look.shelf]); if (!keepsFree(counterU, v, inner)) f.set(counterU, y, v, ID[look.counter[(v + inner) % look.counter.length]]); }
        if (i === 0 && floor.staffed) person(f, y, side * (inner - 1), 0, themes[i]);
      });
      break;
    }
    case "restaurant": {
      for (let v = front + 1; v <= rear; v += 3) for (const u of [-2, 2]) { at(u, v, set.dining, 0); at(u - 1, v, set.chair, 1); at(u + 1, v, set.chair, 3); }
      for (let v = front; v <= rear; v++) at(wallLeft, v, v & 1 ? "counter_white" : "counter_drawers_white");
      at(wallLeft, front + 1, "stove_lit"); at(wallLeft, front + 2, "fridge"); at(wallLeft, front + 3, "sink_kitchen_white");
      at(wallRight, front, "plant_monstera"); at(wallRight, rear, "plant_ficus_white"); at(0, front, "rug_red");
      if (floor.staffed) person(f, y, wallLeft + 1, front + 2, "bakery");
      break;
    }
    case "flats": {
      const colour = ["blue", "red", "green", "yellow", "pink", "teal"][(seed >>> 11) % 6];
      f.mb(`bed_${colour}`, wallLeft, y, front + 1, 2); // one two-block bed: the foot at front + 1, the head at front
      at(wallLeft + 1, front, set.night, 0); at(wallLeft + 1, front + 1, "lamp_table_white"); at(wallLeft, front + 3, set.wardrobe, 1);
      f.mb("loveseat_gray", wallRight, y, front + 2, 3); at(wallRight - 2, front + 1, set.coffee, 0); at(wallRight, front + 4, "tv_unit_white", 3);
      at(wallLeft, rear, "plant_fern"); at(0, front + 2, "rug_persian"); at(1, front + 2, "rug_persian");
      break;
    }
    case "vacant": {
      at(wallLeft, front, "flatpack_stack"); at(wallRight, rear, "trunk"); at(0, 0, "flatpack_parcel");
      break;
    }
    default: throw new Error(`towerlife: no floor kind ${floor.kind}`);
  }
}

/**
 * Command. The roof garden and viewpoint of a tower: two raised flower beds, a bench, a flag, a signpost and now and then a visitor who came up for the view.
 *
 * @param {object} f - frame
 * @param {number} top - y of the roof plate (the parapet is at top + 1)
 * @param {{inner: number, seed: number}} g
 */
export function drawRoofGarden(f, top, g) {
  const {inner, seed} = g, y = top + 1, rear = inner - APRON_ROWS - 1;
  for (const side of [-1, 1]) for (let v = -inner + 2; v <= -inner + 4; v++) {
    const u = side * (inner - 1);
    f.set(u, y, v, ID.grass);
    f.set(u, y + 1, v, FLOWERS[hash3(seed, u, v, SALT) % FLOWERS.length]);
  }
  put(f, -inner + 1, y, rear, "bench_oak", 0); put(f, inner - 1, y, rear, "bench_oak", 0);
  f.set(0, y, -inner + 1, ID[`sign_post_${FACING_NAMES[f.face(2)]}`]); // faces the middle of the roof
  f.spawn("@prop", 0, y, -inner + 1, {prop: "sign_text", lines: ["VIEWPOINT", "THE WHOLE CITY", "AND THE GREAT LANTERN"]});
  const design = flagRow(seed, 1)[0];
  drawFlagpole((u, py, v, id) => f.set(u, py, v, id), ID, 0, y, rear, 5, design);
  if (hash3(seed, 7, 7, SALT) % VISITOR_ONE_IN === 0) f.spawn("gnome", 2, y, rear - 1);
}
