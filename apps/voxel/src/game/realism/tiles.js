/**
 * Tile painters added by the realism review: the campfire flame and ash bed, and lids for the footlocker, officer's locker, gun rack and evidence
 * locker (they used the olive ammo crate lid, which does not match a grey or brown box). `realismTileRecipes()` plugs into textures/recipes.js.
 */
import {N, noise, tones} from "../textures/core.js";
import {fireSide, fireTop, campfireAsh} from "./campfire.js";

/** Lid colours: steel grey for the evidence locker, trunk brown for the lockers, dark wood for the gun rack. */
const STEEL_LID = [150, 156, 166], TRUNK_LID = [112, 88, 58], RACK_LID = [74, 54, 46], BRASS = [214, 170, 78];
/** Tone ramp: darkest, shadow, base, light, highlight. */
const FIVE = [-0.55, -0.25, 0, 0.25, 0.5];
/** Lid rim width (px) and the columns of the two trunk straps. */
const RIM = 2, STRAP_AT = [3, 12];

/** Command. A flat lid: base tone with calm noise, a lighter rim on two edges and a darker one on the other two. */
function lid(base) {
  return (t, c, r) => {
    const sh = tones(base, FIVE), g = noise(r, 8);
    void c;
    t.each((x, y) => {
      const edge = Math.min(x, y, N - 1 - x, N - 1 - y);
      if (edge < RIM) return sh[x < RIM || y < RIM ? 3 : 1];
      return sh[g[y * N + x] > 0.82 ? 1 : g[y * N + x] < 0.1 ? 3 : 2];
    });
  };
}

/** Command. Evidence locker lid: steel plate with four rivets. */
function evidenceTop(t, c, r) {
  lid(STEEL_LID)(t, c, r);
  const sh = tones(STEEL_LID, FIVE);
  for (const [x, y] of [[3, 3], [12, 3], [3, 12], [12, 12]]) t.set(x, y, sh[4]);
}

/** Command. Footlocker lid: planks along x, two straps, a brass hasp at the front edge. */
function footlockerTop(t, c, r) {
  lid(TRUNK_LID)(t, c, r);
  const sh = tones(TRUNK_LID, FIVE), dark = tones([54, 42, 30], FIVE);
  for (let x = RIM; x < N - RIM; x++) { t.set(x, 7, sh[1]); t.set(x, 11, sh[1]); }
  for (const x of STRAP_AT) t.rect(x, 0, 1, N, dark[2]);
  t.rect(7, N - 4, 2, 2, BRASS);
}

/** Command. Gun rack top: dark boards along x. */
function gunRackTop(t, c, r) {
  lid(RACK_LID)(t, c, r);
  const sh = tones(RACK_LID, FIVE);
  for (const y of [5, 10]) for (let x = RIM; x < N - RIM; x++) t.set(x, y, sh[1]);
}

/** Query. Tile name to painter for the realism tiles. */
export function realismTileRecipes() {
  return {fire_side: fireSide, fire_top: fireTop, campfire_ash: campfireAsh, evidence_top: evidenceTop, footlocker_top: footlockerTop, gun_rack_top: gunRackTop};
}
