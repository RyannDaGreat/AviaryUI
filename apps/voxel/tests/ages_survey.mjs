// Survey, not a pass/fail test: links to each Age in AGES (comma list, default all ten) and lists every interactive block (Age uses, shrines,
// chests, books, journals) with whether a walker standing where the machines have not run yet can get within reach of it. Blocks that are
// unreachable are either behind a machine (expected) or a defect. Output: one JSON line per Age.
import {runAgeTest} from "./ages/harness.mjs";

const IDS = (process.env.AGES ?? "kettle,bough,noonwatch,gloam,moor,kilnglass,hushbell,ropeway,mirrormere,saltcellar").split(",");
/** Scan half-size around the arrival (blocks) and the eye-to-block distance that counts as within reach. */
const SCAN = 110, REACH = 4.5;

await runAgeTest("survey", async ({step}) => {
  for (const id of IDS) {
    await step(`survey ${id}`, async (id, SCAN, REACH) => {
      await A.link(id);
      await A.sim(3);
      const g = __voxel.game, defs = __voxel.modules.blocks.blocks, b = g.player.body, cx = Math.floor(b.x), cz = Math.floor(b.z);
      const interesting = d => d && (d.ageUse || d.shrine || /chest|journal|link_book|lectern/.test(d.key));
      const found = [];
      for (let y = 1; y < 127; y++) for (let z = cz - SCAN; z <= cz + SCAN; z++) for (let x = cx - SCAN; x <= cx + SCAN; x++) {
        const bid = g.world.getBlock(x, y, z);
        if (bid > 0 && interesting(defs[bid])) found.push([defs[bid].key, x, y, z]);
      }
      const nodes = await A.floodReach();
      const near = ([, x, y, z]) => nodes.some(([nx, l, nz]) => Math.hypot(nx + 0.5 - (x + 0.5), l + 1.6 - (y + 0.5), nz + 0.5 - (z + 0.5)) <= REACH);
      const rows = found.map(f => ({key: f[0], at: f.slice(1).join(","), reach: near(f)}));
      const bad = rows.filter(r => !r.reach);
      return {age: id, nodes: nodes.length, blocks: rows.length, unreachable: bad.length, bad: bad.map(r => `${r.key}@${r.at}`), ok: rows.filter(r => r.reach).map(r => `${r.key}@${r.at}`)};
    }, id, SCAN, REACH);
  }
});
