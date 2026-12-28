/**
 * The vehicles that are shared online (things.js has the rules): boats, sleds and toboggans, and every assembly a player made or flies
 * (hot-air balloons, airships, submarines, planes, contraptions). Each is a small ADAPTER. To share another kind of thing, write one
 * the same way and register it in `registerVehicleAdapters`; no other file needs to know.
 *
 * A thing a player rides or flies is drawn by the others as a puppet (it follows the records); the managers skip stepping a puppet
 * (`thing.puppet`). A rowboat with a rider is not drawn as a puppet: the rider's avatar draws the boat (avatar.js), so the puppet is hidden
 * while the record says so (THING.hide).
 */
import {THING} from "./things.js";
import {Assembly} from "../assembly/assembly.js";
import {VoxelGrid} from "../assembly/grid.js";
import {quatNormalize} from "../assembly/math.js";

/** Speed (blocks per second) under which a boat or sled counts as standing still (nothing is sent for it). */
const STILL_SPEED = 0.05;
/** No oar is pulled on a puppet boat. */
const NO_OARS = {left: 0, right: 0};
/** Numbers per block edit of an assembly: x, y, z (local cell) and the block id. */
const EDIT_STRIDE = 4;
/** Owner name of an assembly made here from a message: it is not saved (the others' change log is what persists), and it can be shared on when this player flies it. */
export const NET_OWNER = "net";

/** Pure function. Whether an assembly is shared: made by a player (no owner), made from a message, or one with a `netKey` (a plane on the carrier's deck exists on every machine), or a `netShared` one (a traffic car: owned here, but shown to the others as a copy). @example sharedAssembly({owner: "traffic"}) // false */
export const sharedAssembly = asm => (!asm.owner || asm.owner === NET_OWNER || !!asm.netKey || !!asm.netShared) && !asm.disposed;

/**
 * Pure function. The `netKey` inside a network id (things.js `idOf` makes `kind/key` for a thing with a key), or undefined for a thing without one.
 *
 * @param {string} kind - the adapter's kind
 * @param {string} netId
 * @returns {string|undefined}
 *
 * @example keyOfNetId("boat", "boat/-232,-115#0") // "-232,-115#0": a rowboat found at a shore
 * @example keyOfNetId("boat", "j9cm14peyq:boat1") // undefined: a boat a player put on the water
 */
export const keyOfNetId = (kind, netId) => netId?.startsWith(`${kind}/`) ? netId.slice(kind.length + 1) : undefined;

/** Command. Wraps a manager's `remove` so the others hear when a thing goes. @returns {() => void} undoes it */
function announceRemoval(things, adapter, manager) {
  const had = Object.hasOwn(manager, "remove"), original = manager.remove;
  const remove = original.bind(manager);
  manager.remove = t => { things.removed(adapter, t); return remove(t); };
  return () => { if (had) manager.remove = original; else delete manager.remove; };
}

/** Command. Registers the boats, sleds and assemblies of a game. @returns {Array<() => void>} the functions that undo the changes made to the managers */
export function registerVehicleAdapters(things, g) {
  const boats = {
    kind: "boat", poseLength: 6, angles: [3, 4, 5],
    list: game => game.boats?.list ?? [],
    netKey: b => b.key ?? undefined,
    active: b => b.rider || b.speed > STILL_SPEED,
    flags: b => b.rider ? THING.hide : 0,
    info: () => 1, // a boat has nothing to tell but that it exists
    driven: b => g.boats?.riding === b,
    pose: b => [b.state.x, b.y, b.state.z, b.state.yaw, b.pitch, b.roll],
    make(game, info, pose, netId) {
      // a found boat (a netKey) made from a message keeps its key and is marked as put on the water, so this machine's own scan of the shore scene does not make a second boat there
      const key = keyOfNetId("boat", netId);
      if (key !== undefined) game.boats.keys.add(key);
      return game.boats.spawn({x: pose[0], y: pose[1], z: pose[2], yaw: pose[3], key});
    },
    place(b, pose, dt) {
      [b.state.x, b.y, b.state.z, b.state.yaw, b.pitch, b.roll] = pose;
      b.state.vx = b.state.vz = 0;
      b.placeModel(dt, NO_OARS, g.boats.light.sky, g.boats.light.block);
      b.part.group.visible = !b.netHide;
    },
    drop: (game, b) => game.boats.remove(b),
  };
  const sleds = {
    kind: "sled", poseLength: 6, angles: [3, 4, 5],
    list: game => game.sleds?.list ?? [],
    active: s => s.rider || s.airborne || s.speed > STILL_SPEED,
    driven: s => g.sleds?.riding === s,
    pose: s => [s.state.x, s.y, s.state.z, s.state.yaw, s.pitch, s.roll],
    info: s => s.kind,
    make: (game, kind, pose) => game.sleds.spawn({kind, x: pose[0], y: pose[1], z: pose[2], yaw: pose[3]}),
    place(s, pose) {
      [s.state.x, s.y, s.state.z, s.state.yaw, s.pitch, s.roll] = pose;
      s.state.vx = s.state.vz = 0;
      s.placeModel(g.sleds.light.sky, g.sleds.light.block);
    },
    drop: (game, s) => game.sleds.remove(s),
  };
  const assemblies = {
    kind: "asm", poseLength: 7, // position, then the rotation quaternion (x, y, z, w)
    list: game => game.assemblies.list.filter(sharedAssembly),
    netKey: asm => asm.netKey,
    live: asm => !asm.netQuiet || g.assemblies.helm === asm, // a ride that every machine builds (a bumper car) is shared only while a player drives it
    silentRemoval: asm => !!asm.netQuiet, // a park unloading is not a car being destroyed
    handed: asm => asm.controller?.netHanded?.(asm),
    active: asm => !asm.still || g.assemblies.helm === asm,
    driven: asm => g.assemblies.helm === asm,
    pose: asm => [...asm.pos, ...asm.quat],
    info: asm => asm.netLight ? {light: true} : asm.toJSON(), // an island that exists on every machine is not described
    cannotMake: info => info?.light === true,
    make(game, json) {
      const am = game.assemblies, restore = am.kinds.get(json.kind);
      const asm = restore ? restore(json, am) : am.add(new Assembly({grid: VoxelGrid.fromJSON(json.grid), pos: json.pos, quat: quatNormalize(json.quat), kind: json.kind, name: json.name}));
      asm.owner = NET_OWNER;
      return asm;
    },
    place(asm, pose) {
      asm.netPose = pose;
      if (asm.puppet) return; // Assembly.step follows `netPose` (assembly.js)
      asm.vel = [0, 0, 0]; asm.angVel = [0, 0, 0];
      asm.setPose(pose.slice(0, 3), pose.slice(3));
    },
    drop: (game, asm) => game.assemblies.remove(asm),
    /** Block edits on an assembly (mined, placed, blown up) are shared: [x, y, z, block id] per edit. */
    track(asm, report) {
      const before = asm.onEdit;
      asm.onEdit = (lx, ly, lz, id, old) => { before?.(lx, ly, lz, id, old); if (!asm.netApplying) report(lx, ly, lz, id); };
    },
    edit(asm, v) { for (let i = 0; i < v.length; i += EDIT_STRIDE) asm.setBlock(v[i], v[i + 1], v[i + 2], v[i + 3]); },
  };
  const undo = [];
  for (const [adapter, manager] of [[boats, g.boats], [sleds, g.sleds], [assemblies, g.assemblies]]) {
    things.register(adapter);
    if (manager) undo.push(announceRemoval(things, adapter, manager));
  }
  return undo;
}
