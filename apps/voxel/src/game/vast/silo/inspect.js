/**
 * Inspect lines of Downhold ("look closer"): the note block, the stair and the shaft, the hatch house, and each floor band (a test on the
 * aimed block finds the city and the floor it is in). Imported once by vast/inspect.js (a chunk loaded on demand).
 */
import {block, where} from "../../inspect/registry.js";
import {zoneOf, floorAt, FLOORS, Z_STAIR, Z_WALL, Z_FACE} from "./shape.js";
import {bandOf} from "./plan.js";
import {hatchOf} from "./kind.js";

/** Blocks from the hatch house's middle that still count as the house (its half width, 4, plus the door's apron). */
const HOUSE_REACH = 7;

/** Query. The city and floor a block of the world is in: {site, n, zone} or null. */
function siloAt(t, g) {
  const hit = g.world?.terrain?.vast?.sitesAt(t.x, t.z, t.y).find(([name]) => name === "silo");
  if (!hit) return null;
  const site = hit[1], [n] = floorAt(site.t0, t.y);
  return {site, n, zone: zoneOf(t.x - site.x, t.z - site.z)};
}

/** Pure function. Whether a block is in or at the hatch house (its walls, roof, door and apron) of a site. */
const inHouse = (t, site) => { const h = hatchOf(site); return Math.abs(t.x - h.x) <= HOUSE_REACH && Math.abs(t.z - h.z) <= HOUSE_REACH && t.y >= h.y; };

/** Pure function. A test for `where`: blocks of floor band `id` of any city (not the stair or the shaft wall). */
const inBand = id => (t, g) => { const s = siloAt(t, g); return !!s && s.n >= 0 && s.n < FLOORS && s.zone !== Z_STAIR && bandOf(s.n).id === id; };

block("silo_note", ["Somebody's handwriting, small and careful, to save paper."]);

where("silo:stair", (t, g) => siloAt(t, g)?.zone === Z_STAIR, [
  "The stair. One turn per floor, all the way down. Every floor of the city hangs off it.",
  "The treads are worn bright in the middle, where the feet go.",
  {text: "At night the stair rings softly with the steps of the porters.", when: {time: "night"}},
]);
where("silo:wall", (t, g) => { const s = siloAt(t, g); return !!s && s.n >= 0 && (s.zone === Z_WALL || s.zone === Z_FACE); }, [
  "Three blocks of concrete, and the rock behind it. The wall keeps the deep water out.",
  "Somebody scratched a tally here. It stops at a number nobody remembers the reason for.",
]);
where("silo:hatch", (t, g) => { const s = siloAt(t, g); return !!s && s.n < 0 && inHouse(t, s.site); }, [
  "The hatch house. Small on the outside, and the only way in or out.",
  "The door is thick enough to stop most things. That was the point.",
]);

/** Lines of each floor band. */
const BAND_LINES = {
  hatch: ["Hatch Hall. Coats on hooks, boots by the door, nobody in a hurry to go up.", "The guards here know every face in the city by name."],
  skylight: ["The only daylight in the city falls here, one square of it.", {text: "Night up top. The shaft is a black square full of stars.", when: {time: "night"}}],
  council: ["The council rooms. Long table, short tempers, good chairs.", "Every lamp in the city is argued over in this room first."],
  ledger: ["Shelves of ledgers: births, trades, repairs, the weather nobody here has seen.", "It smells of paper and lamp oil."],
  highrow: ["Highrow. The homes near the top, where the air is freshest.", "Somebody is cooking onions behind one of these doors."],
  exchange: ["The Exchange. Everything here was made, grown or mended somewhere in the city.", "Coins, favours and stories all count as money here."],
  greens: ["Wheat under lamps. It grows a little slower than the wheat up top, and nobody minds.", "The soil came down in sacks, one load at a time, long ago."],
  school: ["Small desks, a dark board, chalk dust in the light of the lamps.", "Today's lesson is still on the board: how many steps from the top to the bottom."],
  mending: ["The Mending Rooms. Clean sheets, a smell of soap and tea.", "Most beds here are for ankles. The stair is long."],
  midrow: ["Midrow. Halfway down, halfway up. Most people in the city live here.", "Two doors along, somebody is practising a tune on a whistle."],
  water: ["The Waterworks. Every drop in the city passes through these tanks.", "Pipes tick and gurgle. The gauges glow like little moons."],
  bellows: ["The Bellows. Fans push fresh air down the city and stale air up.", "A steady draft tugs at your sleeves."],
  lowgreens: ["The Low Greens, warm from the engines below. The cabbages love it.", "Grow lamps hum in long rows over the beds."],
  benches: ["The Benches. Hammers, saws, the hiss of hot iron in water.", "Nothing is thrown away here. It is mended, or it becomes something else."],
  lowrow: ["Lowrow. The homes near the engines, warm all year.", "The floor hums a little. You stop hearing it after a week, they say."],
  engines: ["The Engine Halls. The cores glow behind thick glass and the whole floor hums.", "These engines light every lamp above you."],
  root: ["The Root. The bottom of the city, as quiet as a held breath.", "The light at the bottom of the well: you could see it from the top, if the stair were not in the way."],
};
for (const [id, lines] of Object.entries(BAND_LINES)) where(`silo:${id}`, inBand(id), lines);
