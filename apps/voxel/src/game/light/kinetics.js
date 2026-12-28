/**
 * Kinetic networks: rotating shafts, cogs and gearboxes that carry turning power from beam-driven rotors to working machines.
 * A part's `kin` descriptor says how it takes part:
 *   {role: "source", capacity(part, power), speed?(part)} drives its network while it has capacity. A rotor has no `speed`: it runs at
 *                                                        SOURCE_SPEED either way round. A source with `speed` (a water wheel, sails) wants that
 *                                                        signed speed (its own turn, about its facing axis) and fixes the network's direction
 *   `port(part, face)` on any descriptor overrides which faces carry an axle (see hasPort)
 *   {role: "conductor", ports(part)}                    a shaft: passes turning along its axis ends
 *   {role: "cog", radius}                               also meshes with neighbouring cogs in the plane around its axis (speed by the radius ratio, direction flips)
 *   {role: "gearbox"}                                   passes turning between all six faces (a turn between sides flips direction)
 *   {role: "clutch"}                                    a shaft that passes turning only while beams reach it
 *   {role: "consumer", load}                            a machine: takes turning from any face and uses `load` of the network's capacity
 * Speeds are signed integers in "rpm" (a rotor runs at SOURCE_SPEED). A network whose parts disagree (two meshing cogs forced to turn
 * against each other, or two signed sources that want opposite directions) jams: speed 0 everywhere in it. Several sources on one network:
 * the one that would turn it fastest drives it (the others are carried along). When the load is more than the capacity, every part slows by
 * the same share.
 * Everything is integer math on whole ticks, like the beams.
 */
import {DIR_DX, DIR_DY, DIR_DZ, DOWN, UP} from "./constants.js";

/** Speed of a powered source in rpm. A cog pair at 1:2 gives 32 or 128. */
export const SOURCE_SPEED = 64;
/** Radians per second a part turns per rpm of speed (views.js turns the models at this rate; water wheels and sails take their speed from it). */
export const RPM_TO_RAD = Math.PI * 2 / 60;
/** Milli-lumens of beam light that carry one unit of load. A 9 lm beam into a rotor carries 36 units. */
export const POWER_PER_LOAD = 250;
/** The six axis directions as direction indices (see constants.js): east, west, up, down, south, north. */
const SIX = [2, 6, UP, DOWN, 4, 0];
/** Pure function. Index of the opposite of an axis direction. @example opposite(2) // 6 */
export const opposite = d => (d === UP ? DOWN : d === DOWN ? UP : (d + 4) & 7);

/**
 * Pure function. Axis (0 x, 1 y, 2 z) a facing turns about.
 *
 * @example axisOf(2) // 0 (east/west run along x)
 * @example axisOf(8) // 1
 * @example axisOf(4) // 2
 */
export const axisOf = facing => (facing === UP || facing === DOWN ? 1 : facing === 2 || facing === 6 ? 0 : 2);

/** Pure function. The two directions along an axis. @example axisDirs(1) // [8, 9] */
export const axisDirs = axis => (axis === 0 ? [2, 6] : axis === 1 ? [UP, DOWN] : [4, 0]);

/**
 * Pure function. Whether a part has an axle port on a face (the face is a direction index pointing out of the part).
 *
 * @param {object} kin - the part kind's `kin` descriptor
 * @param {object} part
 * @param {number} face
 *
 * @example hasPort({role: "conductor"}, {facing: 2}, 2) // true
 * @example hasPort({role: "conductor"}, {facing: 2}, 0) // false
 * @example hasPort({role: "gearbox"}, {facing: 0}, UP) // true
 * @example hasPort({role: "source"}, {facing: 0}, UP) // false (the top carries the mount)
 * @example hasPort({role: "source", port: (p, f) => f === 6}, {facing: 2}, 6) // true (a kind's own ports)
 */
export function hasPort(kin, part, face) {
  if (kin.port) return kin.port(part, face);
  switch (kin.role) {
    case "gearbox": case "consumer": return true;
    case "source": return face !== UP;
    default: return axisOf(part.facing) === axisOf(face);
  }
}

/**
 * Pure function. Whether a part passes turning on to its neighbours (sinks do not).
 *
 * @example conducts({role: "consumer"}, null) // false
 * @example conducts({role: "clutch"}, {engaged: false}) // false
 */
export const conducts = (kin, part) => kin.role !== "consumer" && (kin.role !== "clutch" || !!part.engaged);

/**
 * Command. Adds one powered source to a network's drive: `drive.scale` is the speed (unsigned, rpm) the network's first part must turn at
 * for the fastest source to get its speed, `drive.sign` the direction signed sources fix (0 while only rotors drive). Returns false when this
 * source wants the opposite direction of an earlier signed one (the network jams).
 *
 * @param {{scale: number, sign: number}} drive - changed in place
 * @param {number|null} want - the source's signed speed in rpm, or null for a rotor (SOURCE_SPEED, either way round)
 * @param {number} relative - the source's speed relative to the network's first part (that part counted as SOURCE_SPEED)
 * @returns {boolean}
 *
 * @example (() => { const d = {scale: 0, sign: 0}; driveBy(d, null, 64); return d; })() // {scale: 64, sign: 0} (a rotor alone: as before)
 * @example (() => { const d = {scale: 0, sign: 0}; driveBy(d, -16, 64); return d; })() // {scale: 16, sign: -1} (a water wheel turning back slowly)
 * @example (() => { const d = {scale: 0, sign: 0}; driveBy(d, 16, -32); return d; })() // {scale: 32, sign: -1} (behind a reversing 1:2 cog pair)
 * @example (() => { const d = {scale: 0, sign: 0}; driveBy(d, 16, 64); return driveBy(d, -16, 64); })() // false (two wheels against each other)
 */
export function driveBy(drive, want, relative) {
  if (want === 0 || relative === 0) return true;
  const ratio = relative / SOURCE_SPEED;
  if (want === null) { drive.scale = Math.max(drive.scale, SOURCE_SPEED / Math.abs(ratio)); return true; }
  const scale = want / ratio, sign = Math.sign(scale);
  if (drive.sign && sign !== drive.sign) return false;
  drive.sign = sign;
  drive.scale = Math.max(drive.scale, Math.abs(scale));
  return true;
}

/**
 * Query. Solves every kinetic network: speed of each part.
 *
 * @param {Iterable<object>} parts - all kinetic parts (those whose kind has `kin`)
 * @param {(x: number, y: number, z: number) => object|undefined} partAt
 * @param {(kind: string) => object} kinOf - kind -> `kin` descriptor
 * @param {(part: object) => number} powerOf - milli-lumens that reached a part
 * @returns {Map<number, {speed: number, jam: boolean, factor: number}>} by part key; parts with no source in their network read speed 0
 */
export function solveKinetics(parts, partAt, kinOf, powerOf) {
  const out = new Map(), seen = new Map();
  for (const start of parts) {
    if (seen.has(start.key) || kinOf(start.kind).role !== "source") continue;
    // walk the network from this source, assigning relative speeds
    const members = [], queue = [[start, SOURCE_SPEED, -1]];
    seen.set(start.key, SOURCE_SPEED);
    let jam = false;
    const visit = (nbr, speed, enteredFace) => {
      if (seen.has(nbr.key)) { if (seen.get(nbr.key) !== speed) jam = true; return; }
      seen.set(nbr.key, speed);
      queue.push([nbr, speed, enteredFace]);
    };
    while (queue.length) {
      const [part, speed, entered] = queue.shift();
      members.push(part);
      const kin = kinOf(part.kind);
      if (!conducts(kin, part)) continue;
      // axle links: out through every port face, into the neighbour's port
      for (const face of SIX) {
        if (face === entered || !hasPort(kin, part, face)) continue; // never back across the edge we came in by
        const nbr = partAt(part.x + DIR_DX[face], part.y + DIR_DY[face], part.z + DIR_DZ[face]);
        if (!nbr) continue;
        const nkin = kinOf(nbr.kind);
        if (!nkin || !hasPort(nkin, nbr, opposite(face))) continue;
        // a gearbox flips the direction between perpendicular faces; straight through it keeps it
        const turned = kin.role === "gearbox" && entered >= 0 && face !== opposite(entered) ? -1 : 1;
        visit(nbr, speed * turned, opposite(face));
      }
      // cog mesh: cogs in the plane around the axis turn the other way, scaled by the radius ratio
      if (kin.role === "cog") {
        const axis = axisOf(part.facing);
        for (const face of SIX) {
          if (face === entered || axisOf(face) === axis) continue;
          const nbr = partAt(part.x + DIR_DX[face], part.y + DIR_DY[face], part.z + DIR_DZ[face]);
          if (!nbr) continue;
          const nkin = kinOf(nbr.kind);
          if (nkin?.role !== "cog" || axisOf(nbr.facing) !== axis) continue;
          visit(nbr, -speed * kin.radius / nkin.radius, opposite(face));
        }
      }
    }
    // capacity of the powered sources against the load of the machines; the fastest powered source sets the network's speed
    let capacity = 0, load = 0;
    const drive = {scale: 0, sign: 0};
    for (const m of members) {
      const k = kinOf(m.kind);
      if (k.role === "consumer") load += k.load;
      if (k.role !== "source") continue;
      const cap = k.capacity(m, powerOf(m));
      capacity += cap;
      if (cap <= 0) continue;
      if (!driveBy(drive, k.speed ? k.speed(m) : null, seen.get(m.key))) jam = true;
    }
    const factor = jam || capacity <= 0 ? 0 : Math.min(1, capacity / Math.max(load, 1));
    const scale = (drive.sign || 1) * drive.scale / SOURCE_SPEED;
    for (const m of members) out.set(m.key, {speed: jam ? 0 : Math.round(seen.get(m.key) * scale * factor), jam, factor});
  }
  return out;
}
