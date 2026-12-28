// Look test: links into Amateria and takes screenshots from fixed spots (arrival, tower, cupola, machines, Far Light) through the game's own renderer.
import {runAgeTest} from "./ages/harness.mjs";

/** Spots: [label, x, y, z, yaw, pitch]. Yaw 0 looks north; -PI/2 east; PI/2 west. */
const SPOTS = [
  ["arrival", 0.5, 46, 80.5, 0, 0.05],
  ["tower_door", 0.5, 46, 20.5, 0, 0.35],
  ["weighbridge", 0.5, 46, -97.5, 0, 0.15],
  ["chime", 98.5, 46, 0.5, -Math.PI / 2, 0.15],
  ["tumble", -97.5, 46, 0.5, Math.PI / 2, 0.15],
  ["cupola", -1.5, 91, 0.5, Math.PI, 0.2],
  ["farlight", -149.5, 46, -80.5, 0, 0.2],
];

await runAgeTest("amateria_look", async ({page, shot, step}) => {
  await step("link", () => A.link("amateria"));
  await shot("link");
  for (const [label, x, y, z, yaw, pitch] of SPOTS) {
    await step(`go ${label}`, (x, y, z, yaw, pitch) => { const g = __voxel.game; g.player.teleport(x, y, z); g.player.yaw = yaw; g.player.pitch = pitch; return A.settle(7000); }, x, y, z, yaw, pitch);
    await shot(label);
  }
});
