/**
 * The garden: the filler of a bay that no ride of the theme fits (a small fountain plaza with benches, trees and flower beds). It fits every bay (15 by 15).
 */
import {ID} from "../../blocks.js";
import {disc} from "../frame.js";
import {basin} from "./kit.js";
import {plaster} from "./kit.js";

/** Command. A tree: a trunk and a ball of leaves. */
function tree(F, u, v, trunk = 4) {
  F.fill(u, 1, v, u, trunk, v, ID.oak_log);
  disc(F, u, v, 2.2, trunk, trunk + 1, ID.oak_leaves, id => id === 0); disc(F, u, v, 1.2, trunk + 2, trunk + 2, ID.oak_leaves, id => id === 0);
}

const garden = {
  /** Command. A round fountain with a pillar, four benches, four trees and flower beds in the corners. */
  draw(F, look) {
    const {main, trim, accent} = look.colours;
    basin(F, (u, v) => Math.hypot(u, v) <= 2.5 ? 1 : 0, [-3, -3, 3, 3], {lining: () => plaster(main), rim: (u, v) => (u + v) & 1 ? ID.chalk_brick : plaster(trim), maxDepth: 1});
    F.fill(0, 0, 0, 0, 3, 0, ID.plaster_white); F.set(0, 4, 0, ID.water_8);
    for (const [u, v] of [[0, -5], [0, 5], [-5, 0], [5, 0]]) F.set(u, 1, v, ID.bench_oak);
    for (const [u, v] of [[-6, -6], [6, 6]]) tree(F, u, v);
    for (const [u, v, key] of [[6, -6, accent], [-6, 6, main]]) { F.fill(u - 1, 0, v - 1, u + 1, 0, v + 1, ID.tilled); F.fill(u - 1, 1, v - 1, u + 1, 1, v + 1, key === accent ? ID.flower_marigold : ID.flower_tulip); }
    F.fill(-7, 1, 0, -7, 3, 0, ID.fence); F.set(-7, 4, 0, ID[look.lamp]); F.fill(7, 1, 0, 7, 3, 0, ID.fence); F.set(7, 4, 0, ID[look.lamp]);
  },
};

export const GARDEN_SCENES = {garden};
