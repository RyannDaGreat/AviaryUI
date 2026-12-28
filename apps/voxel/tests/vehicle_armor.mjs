// Vehicle armour, ramming and crews (vehicles/armor.js, vehicles/crew.js, vehicles/drive.js rammingHarm, owner msg 295: a tank must hurt what it runs over, stop bullets, be heavy).
// Usage: node apps/voxel/tests/vehicle_armor.mjs   (exit code 1 when a check fails)
import {through, paneBreaks, isWindow, BAIL_SHARE} from "../src/game/vehicles/armor.js";
import {bearing, angleTo, steerKey, throttle, gunElevation} from "../src/game/vehicles/crew.js";
import {rammingHarm} from "../src/game/vehicles/drive.js";
import {VEHICLES, vehicleBlocks} from "../src/game/vehicles/models.js";
import {ID} from "../src/game/blocks.js";
import {isBarrier, breaks, keptSpeed} from "../src/game/vehicles/smash.js";
import {blocks} from "../src/game/blocks.js";
import {MECH_ROWS, mechSpec, mechKind} from "../src/game/vehicles/mechs.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };

check("a rifle bullet does next to nothing to a tank, a shell does a lot", through(VEHICLES.tank, 5, "bullet") < 0.5 && through(VEHICLES.tank, 120, "blast") > 100);
check("a bullet hurts a jeep more than a tank", through(VEHICLES.jeep, 5, "bullet") > through(VEHICLES.tank, 5, "bullet") * 10);
check("a tank at full speed kills a person (health 20)", rammingHarm(VEHICLES.tank.mass, VEHICLES.tank.top).harm > 20);
check("a tank hits harder than a jeep at equal speed", rammingHarm(60, 5).harm > rammingHarm(8, 5).harm);
check("glass breaks after its hits", paneBreaks(2, VEHICLES.jeep) && !paneBreaks(1, VEHICLES.jeep) && !paneBreaks(10, VEHICLES.tank));
check("windows are windows", isWindow({key: "glass_red"}) && isWindow({key: "window_lit"}) && !isWindow({key: "tread"}));
check("every vehicle has the armour fields", Object.entries(VEHICLES).every(([, s]) => s.mass > 0 && s.health > 0 && s.armor > 0 && s.blastArmor > 0 && s.glassHits > 0 && s.cover > 0 && s.cover <= 1));
check("bail share is a share", BAIL_SHARE > 0 && BAIL_SHARE < 1);

check("bearing north is 0", bearing(0, -5) === 0);
check("angleTo takes the short way", Math.abs(angleTo(3, -3) - (2 * Math.PI - 6)) < 1e-9);
check("steerKey is full lock far off and eases near", steerKey(0, 1) === 1 && steerKey(0, -2) === -1 && Math.abs(steerKey(0, 0.1) - 0.4) < 1e-9);
check("throttle keeps the range", throttle(60, [22, 45]) === 1 && throttle(30, [22, 45]) === 0 && throttle(10, [22, 45]) === -1);
check("gunElevation looks up for a target above", gunElevation(5, 10) > 0 && gunElevation(-5, 10) < 0);

const tank = vehicleBlocks("tank", "forest"), at = new Map(tank.map(([x, y, z, id]) => [`${x},${y},${z}`, id]));
check("tank cab: glass band at eye level all round", [[-1, 3, 1], [1, 3, 2], [-1, 3, 3], [0, 3, 3], [0, 3, 1]].every(k => at.get(k.join(",")) === ID.glass));
check("tank cab: roof over the driver, driver cell free", at.has("0,4,2") && !at.has("0,2,2") && !at.has("0,3,2"));
check("tank cab: armour to the chest on both sides", [-1, 1].every(x => [1, 2, 3].every(z => at.has(`${x},2,${z}`) && at.get(`${x},2,${z}`) !== ID.glass)));

// walkers: each size twice the last, so about eight times the mass and four times the health
for (let t = 1; t <= MECH_ROWS.length; t++) {
  const row = MECH_ROWS[t - 1], spec = VEHICLES[mechKind(t)], list = vehicleBlocks(mechKind(t), "forest"), cells = new Map(list.map(([x, y, z, id]) => [`${x},${y},${z}`, id]));
  const [sx, sy, sz] = spec.stand, eyeRow = row.legLen + 2;
  check(`mech${t}: console in the cab, free standing cell above a floor block`, cells.get(spec.console.join(",")) === ID.driver_console && !cells.has(`${sx},${sy},${sz}`) && cells.has(`${sx},${sy - 1},${sz}`), `${list.length} blocks`);
  check(`mech${t}: a roof over the cab and a glass band at the driver's eye all round`, cells.has(`0,${row.legLen + row.tall - 1},0`) && [[row.hw, 0], [-row.hw, 0], [0, row.hl], [0, -row.hl]].every(([x, z]) => cells.get(`${x},${eyeRow},${z}`) === ID.glass));
  if (t > 1) { const prev = VEHICLES[mechKind(t - 1)]; check(`mech${t}: heavier, tougher, harder hitting than mech${t - 1}`, spec.mass / prev.mass > 6 && spec.health / prev.health >= 4 && spec.turret.shell.damage / prev.turret.shell.damage >= 3 && spec.turret.shell.blast > prev.turret.shell.blast); }
}
check("a bigger walker strides higher ledges", mechSpec(3).step > mechSpec(2).step && mechSpec(2).step > mechSpec(1).step);

/* smashing barriers (vehicles/smash.js) */
const blockOf = key => blocks[ID[key]];
check("fences, doors and glass are barriers; stone and terrain are not", ["fence", "door_n", "glass"].every(k => isBarrier(blockOf(k))) && !["stone", "dirt", "iron_gate"].some(k => isBarrier(blockOf(k))));
check("a jeep at speed breaks a plank fence, not a stone wall", breaks(VEHICLES.jeep.mass, VEHICLES.jeep.top, blockOf("fence").hardness) && !breaks(VEHICLES.jeep.mass, VEHICLES.jeep.top, blockOf("stone_wall").hardness));
check("a tank breaks a stone wall, even slowly (4 or more blocks per second), not at a crawl", breaks(VEHICLES.tank.mass, 4, blockOf("stone_wall").hardness) && !breaks(VEHICLES.tank.mass, 2, blockOf("fence").hardness));
check("a barrier costs speed, a heavier hull keeps more of it", keptSpeed(60, 5, [1]) > keptSpeed(8, 12, [1]) && keptSpeed(60, 5, [1]) < 1);

process.exit(failed ? 1 : 0);
