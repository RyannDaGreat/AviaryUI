/**
 * The windmill farm: a stone windmill whose sails turn, four fenced crop plots behind it, two farmers who walk their rounds, picking the crop and
 * carrying bundles to a hay stack, and a trader's cart of hay. Layout in a frame with the windmill at the middle and its door toward -v.
 */
import {ID} from "../../../blocks.js";
import {drawWindmill, drawPlot, FARMER_CELLS} from "../../farms.js";
import {offsetFrame} from "../../townparts.js";
import {drawLamp} from "../../buildings.js";
import {planFixed, roll} from "../vaults/shared.js";
import {emitFarmer} from "../common.js";

/** Plot origins (local u, v of each plot's gate side) in the order of the farmers' rounds: farmer 0 tends the first two, farmer 1 the last two. */
const PLOTS = [[-9, 3], [-9, 11], [9, 3], [9, 11]];
const CROPS = ["crop_wheat", "crop_cabbage", "crop_sunflower"], FARMER_TUNICS = ["#58783a", "#8a6a3a"];
/** Where each farmer starts and where the bundles go: the haystacks beside the central path. */
const HOMES = [[-3, 6], [3, 6]], STACKS = [[-2, 9], [2, 9]];
const REACH = 24, LEVEL = [-18, -6, 18, 18];

/** Command. The windmill farm's drawing in a frame `f` at ground level L. */
function drawFarm(f, b, {L, seed}) {
  drawWindmill(f, L);
  const crops = PLOTS.map((_, i) => CROPS[Math.floor(roll(seed, i, 0, L, 1) * CROPS.length)]);
  PLOTS.forEach(([du, dv], i) => drawPlot(offsetFrame(f, du, dv), L, crops[i]));
  f.fill(-1, L, -3, 1, L, 17, ID.gravel); f.fill(-5, L, 7, 5, L, 9, ID.gravel);
  HOMES.forEach((home, i) => {
    f.set(STACKS[i][0] + (i ? 1 : -1), L + 1, STACKS[i][1], ID.hay_bale); f.set(STACKS[i][0] + (i ? 1 : -1), L + 2, STACKS[i][1], ID.hay_bale);
    const mine = PLOTS.slice(i * 2, i * 2 + 2);
    emitFarmer(f, L, {home, stack: STACKS[i], tunic: FARMER_TUNICS[i], crops: mine.flatMap(([du, dv], k) => FARMER_CELLS.map(([u, v]) => [du + u, dv + v, L + 1, ID[crops[i * 2 + k]]]))});
  });
  drawLamp(f, -2, L, 0); drawLamp(f, 2, L, 0); drawLamp(f, 0, L, 18);
  f.set(4, L + 1, -1, ID.hay_bale); f.set(5, L + 1, -1, ID.barrel); f.set(5, L + 1, 0, ID.crate);
}

/** The windmill farm type. */
export const WINDMILL_FARM = {
  key: "windmill_farm", name: "Windmill Farm", weight: 3, reach: REACH, poi: "works",
  plan: (gen, spec) => planFixed(spec, REACH, LEVEL, drawFarm),
};
