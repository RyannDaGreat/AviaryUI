/**
 * The route of the Front: the missions in order, their steps and rewards, and the shape of the corridor they run along. Plain data and pure functions (the generator and
 * the runtime both read it), no DOM, no three.js.
 *
 * Act IV adds `rescue`, `capture` and `destroy` of the dumps (steps4.js).
 *
 * Step kinds: `gate` (a shut plate gate across the road: open it with its switch or a blast, zones.js), `reach` (get to x), `clear` (every soldier who holds a post between x0 and x1 is down), `board` (get into a vehicle of that kind, or `plane`: runtime.js asks the vehicle
 * manager or the fleet), `drive` (reach x while driving). A step is done when its test passes; the mission is done when its last step is. Rewards: `reward` is the fixed list [item key, count];
 * loot.js `rewardPool` adds one more pick.
 */
import {FR_BIOME, END_X, SEA_X, ACT_ONE_END} from "./age.js";
import {A3, CONVOY, STEEL, SHORE_BAY, CARRIER, IRONHOLD} from "./act3.js";
import {A4, LIFELINE, DUMPS} from "./act4.js";
import {smoothstep} from "../noise.js";
import {bendOffset, bendWeight, halfAt} from "./bends.js";

export {halfAt};

/** The road runs dead straight from the airbase on (a runway cannot bend): the bend fades out between these two x. */
const STRAIGHT = {from: 3190, to: 3270};

/** The corridor bends this far (blocks) either side of z = 0 over one CURVE_PERIOD of x: gentle enough that the cliffs never close the road. */
const CURVE = {amplitude: 14, period: 380};

/**
 * Pure function. The z of the corridor's middle at x: the gentle sine, plus the swings of the bends (bends.js: the winding passes where a driver must slow down). The sea is straight (the beach is a wall of surf along x = 0).
 * @example centreZ(0) // 0
 * @example Math.abs(centreZ(95)) <= 14 // true
 * @example Math.abs(centreZ(350)) > 1 // true (inside a bend)
 */
export const centreZ = x => (x < 0 ? 0 : CURVE.amplitude * Math.sin(x / CURVE.period * Math.PI * 2) * Math.min(1, x / 200) * (1 - smoothstep(STRAIGHT.from, STRAIGHT.to, x)) + bendOffset(x));

/** How far along x (blocks) roadDistance looks for the road's nearest point where it bends. */
const ROAD_SCAN = 12;

/**
 * Pure function. How far (blocks) a point is from the road's middle line. Where the road is straight enough this is just the distance across it (|z - centreZ|); inside a bend, where the road runs
 * at a steep angle, it is the distance to the nearest point of the line, so a tree or a piece does not end up in the road's side.
 * @example roadDistance(100, centreZ(100) + 9) // 9
 * @example roadDistance(350, centreZ(350) + 30) < 30 // true (the road is steep there)
 */
export function roadDistance(x, z) {
  const across = Math.abs(z - centreZ(x));
  if (bendWeight(x - ROAD_SCAN) + bendWeight(x) + bendWeight(x + ROAD_SCAN) === 0) return across;
  let best = across;
  for (let xx = x - ROAD_SCAN; xx <= x + ROAD_SCAN; xx++) best = Math.min(best, Math.hypot(xx - x, centreZ(xx) - z));
  return best;
}

export const MISSIONS = [
  {id: "landing", name: "Beach Landing", x0: 0, x1: 300, biome: FR_BIOME.BEACH,
    icon: "mdi:ferry",
    blurb: "Land in the surf and fight up the beach to the sea wall. Three breaches, pillboxes in front of each.",
    brief: "The landing craft is hit. Get off the beach before the guns on the sea wall finish the job.",
    steps: [
      {kind: "reach", x: 70, text: "Get off the beach"},
      {kind: "clear", x0: 70, x1: 230, text: "Silence the sea wall"},
      {kind: "reach", x: 290, text: "Reach the coast road"}],
    reward: [["medkit", 2], ["bandage", 4], ["rnd_rifle", 30], ["rnd_light", 40]]},
  {id: "harrow", name: "Harrow Town", x0: 300, x1: 640, biome: FR_BIOME.TOWN,
    icon: "mdi:city-variant-outline",
    blurb: "A ruined town with snipers on the roofs and troopers behind every wall.",
    brief: "The Pale Regiment is dug in among the ruins. Snipers on the roofs. Clear the main street.",
    steps: [
      {kind: "reach", x: 350, text: "Enter the town"},
      {kind: "clear", x0: 350, x1: 590, text: "Clear Harrow Town"},
      {kind: "reach", x: 630, text: "Reach the river road"}],
    reward: [["medkit", 3], ["rnd_rifle", 40], ["rnd_heavy", 24], ["ballistic_vest", 1]]},
  {id: "bridge", name: "Greywater Bridge", x0: 640, x1: 900, biome: FR_BIOME.BRIDGE,
    icon: "mdi:bridge",
    blurb: "A gorge, a bridge and the towers that guard it.",
    brief: "The only way over the gorge is the bridge, and they have mined its far end. Cross it under fire.",
    steps: [
      {kind: "reach", x: 700, text: "Reach the bridge"},
      {kind: "clear", x0: 700, x1: 840, text: "Take the bridge and its towers"},
      {kind: "kill", who: "warden", x0: 700, x1: 840, text: "Defeat the Bridge Warden"},
      {kind: "reach", x: 890, text: "Cross to the far bank"}],
    reward: [["medkit", 3], ["rnd_long", 16], ["rnd_shell", 20], ["army_helmet", 1]]},
  {id: "tankrun", name: "The Tank Run", x0: 900, x1: 1280, biome: FR_BIOME.TANKRUN,
    icon: "mdi:tank",
    blurb: "Take the tank and drive through the gun line.",
    brief: "A Vanguard tank is waiting at the ford. Take it and drive through the gun line.",
    steps: [
      {kind: "board", vehicle: "tank", text: "Get into the tank (C key beside it)"},
      {kind: "drive", x: 1270, text: "Drive to the compound road"}],
    reward: [["medkit", 3], ["fuel_can", 2], ["tank_shell", 6], ["combat_boots", 1]]},
  {id: "compound", name: "Ridgeback Compound", x0: 1280, x1: 1600, biome: FR_BIOME.COMPOUND,
    icon: "mdi:warehouse",
    blurb: "The supply base: sandbag yards, pillboxes and a locked armoury.",
    brief: "The Regiment's supply base. Blow the gate, clear the yard and take their armoury.",
    steps: [
      {kind: "gate", gate: "compound", text: "Find the gate switch (a guarded post off the road), or blast the gate"},
      {kind: "reach", x: 1340, text: "Reach the compound wall"},
      {kind: "clear", x0: 1340, x1: 1560, text: "Clear the compound"},
      {kind: "kill", who: "quartermaster", x0: 1340, x1: 1560, text: "Defeat the Quartermaster"},
      {kind: "reach", x: 1590, text: "Leave by the north gate"}],
    reward: [["medkit", 4], ["rnd_rifle", 50], ["rnd_slug", 12], ["ballistic_vest", 1]]},
  {id: "citadel", name: "The Citadel", x0: 1600, x1: ACT_ONE_END, biome: FR_BIOME.CITADEL,
    icon: "mdi:castle",
    blurb: "The last fortress, built up a hill in rings.",
    brief: "The last fortress. Break through the outer wall, fight up the ramps, and end it at the Citadel gate.",
    steps: [
      {kind: "reach", x: 1660, text: "Reach the outer wall"},
      {kind: "clear", x0: 1660, x1: 1860, text: "Storm the Citadel"},
      {kind: "kill", who: "colonel", x0: 1660, x1: 1900, text: "Defeat the Pale Colonel"},
      {kind: "reach", x: 1890, text: "Raise the flag at the gate"}],
    reward: [["medkit", 6], ["rnd_rifle", 60], ["rnd_rocket", 4], ["gnome_coin", 50]]},
  {id: "mossgate", name: "Mossgate Outpost", x0: ACT_ONE_END, x1: 2350, biome: FR_BIOME.JUNGLE,
    icon: "mdi:palm-tree",
    blurb: "Act II. A jungle road with huts, stockades and lookouts in the trees, and Captain Marrow's camp.",
    brief: "Beyond the Citadel the road dives into the jungle. The Regiment's outpost watches it from the trees. Keep off the open road.",
    steps: [
      {kind: "reach", x: 1960, text: "Enter the jungle"},
      {kind: "clear", x0: 1960, x1: 2330, text: "Clear the outpost"},
      {kind: "kill", who: "marrow", x0: 1960, x1: 2340, text: "Defeat Captain Marrow"},
      {kind: "reach", x: 2340, text: "Reach the river camp"}],
    reward: [["medkit", 4], ["rnd_rifle", 60], ["rnd_light", 80], ["bandage", 6]]},
  {id: "brinewatch", name: "Brinewatch Rig", x0: 2350, x1: 2800, biome: FR_BIOME.RIG, icon: "mdi:oil",
    blurb: "Act II. One causeway over open water to the Regiment's oil rig: platforms, derricks, drones and the rig-master.",
    brief: "The Regiment pumps the front's fuel from a rig out in the bay. One causeway runs over the water. Take the platforms, and the rig-master who runs them.",
    steps: [
      {kind: "reach", x: 2410, text: "Reach the causeway"},
      {kind: "clear", x0: 2410, x1: 2780, text: "Take the platforms"},
      {kind: "kill", who: "rigmaster", x0: 2410, x1: 2790, text: "Defeat the rig-master"},
      {kind: "reach", x: 2790, text: "Reach the far shore"}],
    par: 300,
    reward: [["medkit", 4], ["fuel_can", 3], ["rnd_heavy", 40], ["rnd_shell", 30]]},
  {id: "launchfields", name: "Launch Fields", x0: 2800, x1: 3200, biome: FR_BIOME.SILO, icon: "mdi:rocket-launch",
    blurb: "Act II. Three missile silos on bare flats, gantries with snipers on top, and the Launch Director in his control bunker.",
    brief: "The Regiment keeps its long guns in silos on the flats past the bay. Gantries watch the road. Take the fields, and the Launch Director in his bunker at the far end.",
    steps: [
      {kind: "gate", gate: "launch", text: "Find the gate switch (a guarded post off the road), or blast the gate"},
      {kind: "reach", x: 2850, text: "Reach the launch fields"},
      {kind: "clear", x0: 2850, x1: 3200, text: "Take the silos"},
      {kind: "kill", who: "director", x0: 2850, x1: 3200, text: "Defeat the Launch Director"},
      {kind: "reach", x: 3195, text: "Reach the end of the fields"}],
    par: 300,
    reward: [["medkit", 4], ["rnd_rifle", 80], ["rnd_long", 24], ["bandage", 8]]},
  {id: "airbase", name: "Greystrip Airbase", x0: 3200, x1: 3600, biome: FR_BIOME.AIRBASE, icon: "mdi:airplane-takeoff",
    blurb: "Act II. Take the airbase: hangars, a control tower, the Commodore, then fly one of its fighters off the runway.",
    brief: "The Regiment's fighters sleep in hangars on a long runway. Take the airbase and its Commodore, then take one of the fighters yourself and fly it off the strip.",
    steps: [
      {kind: "reach", x: 3250, text: "Reach the airbase"},
      {kind: "clear", x0: 3250, x1: 3590, text: "Take the airbase"},
      {kind: "kill", who: "commodore", x0: 3250, x1: 3600, text: "Defeat the Commodore"},
      {kind: "board", vehicle: "plane", text: "Take a fighter from the runway"},
      {kind: "reach", x: 3595, text: "Fly off the runway"}],
    par: 360,
    reward: [["medkit", 4], ["rnd_rifle", 80], ["rnd_heavy", 40], ["bandage", 8]]},
  {id: "nightraid", name: "The Redoubt", x0: 3600, x1: 3800, biome: FR_BIOME.REDOUBT, icon: "mdi:weather-night",
    blurb: "Act II, the last mission of the night. A night raid on the Regiment's redoubt: braziers, two walls, and the Marshal in the keep. Dark here, so keep to the light.",
    brief: "Night has fallen over the redoubt. Braziers are the only light, and the guards stand in it. Cross two walls and take the Marshal in his keep.",
    steps: [
      {kind: "reach", x: 3640, text: "Reach the redoubt"},
      {kind: "clear", x0: 3640, x1: 3790, text: "Storm the redoubt"},
      {kind: "kill", who: "marshal", x0: 3640, x1: 3800, text: "Defeat the Marshal"},
      {kind: "reach", x: 3795, text: "Reach the east gate"}],
    par: 300,
    reward: [["medkit", 6], ["rnd_rifle", 120], ["rnd_heavy", 60], ["bandage", 10]]},
  {id: "convoy", name: "Dustroad Convoy", x0: A3.convoy, x1: A3.viaduct, biome: FR_BIOME.CONVOY, icon: "mdi:truck-fast",
    blurb: "Act III. Three supply trucks must reach the depot along a road of ambushes. Keep them alive.",
    brief: "Dawn on the Dustroad. Three supply trucks wait at the gate and the depot is two hundred blocks east, past three ambushes. Walk ahead of them, clear the roadblocks, and keep them alive.",
    steps: [
      {kind: "reach", x: CONVOY.start - 4, text: "Join the supply trucks"},
      {kind: "escort", to: CONVOY.depot, text: "Escort the trucks to the depot"},
      {kind: "reach", x: A3.viaduct - 8, text: "Take the road to the canyon"}],
    par: 420, supply: [["rnd_rocket", 4], ["frag_grenade", 4]],
    reward: [["medkit", 5], ["rnd_rifle", 100], ["rnd_rocket", 6], ["frag_grenade", 6]]},
  {id: "viaduct", name: "Ironspan Viaduct", x0: A3.viaduct, x1: A3.steel, biome: FR_BIOME.VIADUCT, icon: "mdi:bridge",
    blurb: "Act III. A railway viaduct over a canyon. Cross it under fire, light four charges on the way and get clear before it falls.",
    brief: "The Regiment's supplies cross the canyon on one iron viaduct. Four Blast Kegs sit on its deck. Clear the west bank, light each keg with the Fuse Lighter (right click it), and run: the span goes when the last one blows.",
    steps: [
      {kind: "reach", x: 4300, text: "Reach the canyon"},
      {kind: "clear", x0: 4300, x1: 4396, text: "Clear the west bank"},
      {kind: "destroy", what: "charges", text: "Light the four charges on the viaduct (Fuse Lighter, right click)"},
      {kind: "reach", x: 4590, text: "Cross to the east bank before the span falls"},
      {kind: "clear", x0: 4564, x1: 4690, text: "Clear the east bank"}],
    par: 420, supply: [["fuse_lighter", 1], ["frag_grenade", 4], ["rnd_rocket", 2]],
    reward: [["medkit", 5], ["rnd_rifle", 100], ["rnd_heavy", 60], ["fuse_lighter", 1]]},
  {id: "steelfield", name: "The Steelfields", x0: A3.steel, x1: A3.shore, biome: FR_BIOME.STEEL, icon: "mdi:tank",
    blurb: "Act III. Take the Vanguard tank and break three lines of guns, hedgehogs and enemy armour.",
    brief: "Three lines of anti-tank guns, hedgehogs and armour stand across the Steelfields. A Vanguard tank waits at the pad. Take it, grind through the lines, and watch for rocket teams in the trenches.",
    steps: [
      {kind: "board", vehicle: "tank", text: "Get into the tank (C key beside it)"},
      {kind: "clear", x0: STEEL.tank + 40, x1: A3.shore - 40, text: "Break the three gun lines"},
      {kind: "kill", who: "tankace", x0: STEEL.tank + 40, x1: A3.shore, text: "Destroy the Steel Hound"},
      {kind: "drive", x: A3.shore - 10, text: "Drive on to the shore road"}],
    par: 420, supply: [["tank_shell", 8], ["rnd_rocket", 4]],
    reward: [["medkit", 5], ["tank_shell", 10], ["rnd_rocket", 6], ["fuel_can", 2]]},
  {id: "longshore", name: "Operation Longshore", x0: A3.shore, x1: A3.strike, biome: FR_BIOME.SHORE, icon: "mdi:ferry",
    blurb: "Act III. Land from a carrier: take a landing boat across a bay under coast guns, then storm the beachhead.",
    brief: "A Vanguard carrier lies in the bay. The far shore is held by coast guns, machine gun nests and a sea wall. Go aboard, take a landing boat (right click) and row for the beach. Keep moving, the guns lead slowly.",
    steps: [
      {kind: "reach", x: CARRIER.x0 + 14, text: "Go aboard the carrier"},
      {kind: "board", vehicle: "boat", text: "Jump in beside a landing boat and right click it"},
      {kind: "reach", x: SHORE_BAY.x1 + 22, text: "Land on the far beach"},
      {kind: "clear", x0: SHORE_BAY.x1 + 22, x1: A3.strike - 20, text: "Take the beachhead"},
      {kind: "reach", x: A3.strike - 8, text: "Reach the plains road"}],
    par: 480, supply: [["rnd_rocket", 4], ["smoke_grenade", 3]],
    reward: [["medkit", 5], ["rnd_rifle", 100], ["rnd_long", 24], ["smoke_grenade", 4]]},
  {id: "skyhammer", name: "Operation Skyhammer", x0: A3.strike, x1: A3.ironhold, biome: FR_BIOME.STRIKE, icon: "mdi:airplane",
    blurb: "Act III. Three fortified hills with flak guns. Throw a smoke grenade at each and a squadron bombs it.",
    brief: "Three hilltop strongholds cover the plains, each with flak guns that keep infantry down. Get close, throw a smoke grenade within 20 blocks of a stronghold, then take cover: the squadron comes in on the smoke.",
    steps: [
      {kind: "reach", x: A3.strike + 40, text: "Move up to the plains"},
      {kind: "strike", text: "Mark each stronghold with smoke and let the squadron bomb it"},
      {kind: "kill", who: "strider", x0: A3.strike + 40, x1: A3.ironhold - 20, text: "Bring down the Pale Strider"},
      {kind: "clear", x0: A3.strike + 40, x1: A3.ironhold - 20, text: "Clear what is left"},
      {kind: "reach", x: A3.ironhold - 8, text: "Reach the fortress road"}],
    par: 480, supply: [["smoke_grenade", 8], ["rnd_rocket", 4]],
    reward: [["medkit", 5], ["rnd_rifle", 120], ["rnd_heavy", 60], ["smoke_grenade", 6]]},
  {id: "ironhold", name: "Ironhold", x0: A3.ironhold, x1: A4.lifeline, biome: FR_BIOME.IRONHOLD, icon: "mdi:castle",
    blurb: "Act III, the last mission. The Regiment's last fortress: two walls, gun towers, gunships and the Iron Colossus.",
    brief: "Ironhold is all that is left. Two walls, flak and gun towers, gunships overhead, and in the courtyard the Iron Colossus, a walking gun platform. Break it and raise the flag.",
    steps: [
      {kind: "reach", x: A3.ironhold + 8, text: "Reach the fortress gate"},
      {kind: "gate", gate: "ironhold", text: "Find the gate switch (a guarded post off the road), or blast the gate"},
      {kind: "reach", x: A3.ironhold + 30, text: "Reach the fortress"},
      {kind: "clear", x0: A3.ironhold + 30, x1: IRONHOLD.keep + 40, text: "Storm Ironhold"},
      {kind: "kill", who: "colossus", x0: A3.ironhold + 30, x1: A4.lifeline, text: "Destroy the Iron Colossus"},
      {kind: "reach", x: IRONHOLD.flag, text: "Raise the flag over Ironhold"}],
    par: 540, supply: [["rnd_rocket", 6], ["frag_grenade", 6]],
    reward: [["medkit", 8], ["rnd_rifle", 160], ["rnd_rocket_heavy", 4], ["gnome_coin", 100]]},
  {id: "lifeline", name: "Operation Lifeline", x0: A4.lifeline, x1: A4.kestrel, biome: FR_BIOME.LIFELINE, icon: "mdi:lock-open-variant",
    blurb: "Act IV. A prison camp in the hills holds four Vanguard soldiers in cages. Free them and bring them to the flag.",
    brief: "The Regiment is beaten but its camp still holds four of ours, each in a cage with a guard beside it. Break in, right click each cage to free the prisoner, and bring them all east to the extraction flag. They follow you, and the guards will shoot them.",
    steps: [
      {kind: "gate", gate: "lifeline", text: "Find the gate switch (a guarded post off the road), or blast the gate"},
      {kind: "reach", x: A4.lifeline + 70, text: "Reach the prison camp"},
      {kind: "rescue", x0: A4.lifeline + 70, x1: LIFELINE.extract, text: "Free the prisoners (right click a cage) and take them to the extraction flag"},
      {kind: "kill", who: "commandant", x0: A4.lifeline + 70, x1: A4.kestrel, text: "Defeat the Camp Commandant"},
      {kind: "reach", x: A4.kestrel - 8, text: "Leave by the east gate"}],
    par: 480, supply: [["medkit", 2], ["frag_grenade", 4]],
    reward: [["medkit", 8], ["rnd_rifle", 160], ["rnd_long", 24], ["gnome_coin", 120]]},
  {id: "kestrel", name: "Kestrel Field", x0: A4.kestrel, x1: A4.blackout, biome: FR_BIOME.KESTREL, icon: "mdi:airport",
    blurb: "Act IV. Capture an enemy airfield from the ground, hold its flag, then fly off in the planes of the Military Airbase.",
    brief: "Kestrel Field is the Regiment's last airfield. Clear its hangars and tower, put down the Wing Commander, then stand at the field's flag until it is ours. Planes of the Military Airbase fly in and park on the runway: take one and fly east.",
    steps: [
      {kind: "reach", x: A4.kestrel + 50, text: "Reach the airfield"},
      {kind: "clear", x0: A4.kestrel + 50, x1: A4.blackout - 20, text: "Clear the defenders"},
      {kind: "kill", who: "wingcmdr", x0: A4.kestrel + 50, x1: A4.blackout, text: "Defeat the Wing Commander"},
      {kind: "capture", x0: A4.kestrel + 50, x1: A4.blackout - 20, text: "Hold the field's flag until it is captured"},
      {kind: "board", vehicle: "plane", text: "Take a plane from the runway"},
      {kind: "reach", x: A4.blackout - 5, text: "Fly east off the runway"}],
    par: 540, supply: [["rnd_rocket", 4], ["frag_grenade", 4]],
    reward: [["medkit", 8], ["rnd_rifle", 160], ["rnd_rocket", 8], ["gnome_coin", 140]]},
  {id: "blackout", name: "Operation Blackout", x0: A4.blackout, x1: END_X, biome: FR_BIOME.BLACKOUT, icon: "mdi:weather-night",
    blurb: "Act IV, the last mission. A night raid on the Regiment's last depot: light three ammunition dumps, put down the General and get out.",
    brief: "The Regiment's last ammunition lies in three dumps inside the depot fence. It is night and the lamps are the only light: the guards stand in it. Light each dump with the Fuse Lighter (right click it), take the General, and leave by the east gate.",
    steps: [
      {kind: "reach", x: A4.blackout + 50, text: "Reach the depot fence"},
      {kind: "destroy", what: "dumps", text: `Light the ${DUMPS.length} ammunition dumps (Fuse Lighter, right click)`},
      {kind: "kill", who: "general", x0: A4.blackout + 50, x1: END_X, text: "Defeat the Pale General"},
      {kind: "reach", x: END_X - 10, text: "Leave by the east gate"}],
    par: 540, supply: [["fuse_lighter", 1], ["frag_grenade", 4], ["flashbang", 3]],
    reward: [["medkit", 10], ["rnd_rifle", 200], ["rnd_rocket_heavy", 4], ["gnome_coin", 200]]},
];

/**
 * Pure function. The index of the mission a world x lies in (the first for a spot before the beach, the last past the end).
 * @example missionIndexAt(-40) // 0
 * @example missionIndexAt(310) // 1
 * @example missionIndexAt(5000) // 5
 */
export function missionIndexAt(x) {
  for (let i = MISSIONS.length - 1; i > 0; i--) if (x >= MISSIONS[i].x0) return i;
  return 0;
}

/**
 * Pure function. Whether a point lies inside the corridor's playable floor (between the cliffs, from the sea to the end).
 * @example inCorridor(100, 0) // true
 * @example inCorridor(100, 200) // false
 */
export const inCorridor = (x, z) => x > SEA_X && x < END_X && Math.abs(z - centreZ(x)) <= halfAt(x);
