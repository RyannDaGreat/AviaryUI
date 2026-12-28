/**
 * The Tardis crew: the Doctor, the Schoolteacher and K9 (the robot dog). The kinds themselves are in crewkinds.js (the two people) and k9.js; this file is what the console room
 * (and anything else) calls:
 *
 *   spawnCrew(game, at)      puts the Doctor and the Schoolteacher near a point (and K9 when the player has none with them); returns their handles
 *   dismissCrew(game)        takes away the ones who do not follow the player (a friend, K9 or a person who was asked, stays)
 *   followPlayer(mob)        makes a crew member follow the player like a pet (K9, or a person who was asked)
 *   inviteCrew(game, who, follow)   the "Come with me" and "Stay here" answers of the talk
 *
 * A crew member that follows is a pet in the sense of pets/rules.js (`m.friend`): it is saved with the other friends, comes along wherever the player's pets come, and goes down
 * instead of dying. `spawnCrew` brings a person who has not been invited back to the console room; one who follows the player is left with the player (the inside is in the same world, so they come through the door).
 */

/** The creature kind of each crew key used in dialogue spell names. */
const KIND_OF = {doctor: "doctor", teacher: "schoolteacher"};
/** The UI names of the crew, as friends. */
const NAME_OF = {doctor: "Doctor", schoolteacher: "Schoolteacher", k9: "K9"};
/** Where each crew member stands, in blocks from the console point `at` (x, z): the Doctor beside the console, the Schoolteacher across from him, K9 at their feet. */
const STAND = {doctor: [1.4, 0], schoolteacher: [-1.4, 0.6], k9: [0, 1.6]};

/**
 * Command. Takes the crew who follow the player along when a link starts another world: moves the crew's friend rows out of the snapshot of the world being left (`raw.friends`, mutated, so
 * they are not also restored there when the player comes back) into the new world's spec. A crew member who does not follow stays in his or her world.
 *
 * @param {{friends?: object[]}} spec - the world being started @param {{friends?: object[]}} raw - the snapshot of the world being left
 * @returns {object} spec with the crew added to `friends`
 */
export function carryCrew(spec, raw) {
  const crew = f => !!NAME_OF[f.kind], going = (raw.friends ?? []).filter(crew), kinds = new Set(going.map(f => f.kind));
  raw.friends = (raw.friends ?? []).filter(f => !crew(f));
  return {...spec, friends: [...(spec.friends ?? []).filter(f => !kinds.has(f.kind)), ...going]};
}

/** Query. The live creature of a kind in the game, or undefined. @param {object} game @param {string} kind */
const find = (game, kind) => game.mobs.list.find(m => m.kind === kind && !m.removed);

/**
 * Command. Sets a crew member on the ground at a spot, still, and not following (it stays near the spot from now on). Mutates the creature.
 *
 * @param {object} m - the creature
 * @param {number} x @param {number} y @param {number} z - feet position
 */
function standAt(m, x, y, z) {
  const b = m.body;
  b.x = x; b.y = y; b.z = z; b.vx = b.vy = b.vz = 0; m.fall = 0;
  m.home = [x, z]; m.friend = false; m.sit = false; m.name = null; m.task = null;
}

/**
 * Command. Makes a crew member follow the player like a pet: it becomes a named friend (a pet menu for K9, a talk for the people).
 *
 * @param {object} m - a doctor, schoolteacher or k9 creature
 * @returns {object} m
 * @throws {Error} when the creature is not a member of the crew
 */
export function followPlayer(m) {
  if (!NAME_OF[m.kind]) throw new Error(`crew: ${m.kind} is not a member of the Tardis crew`);
  m.friend = true; m.sit = false; m.name = NAME_OF[m.kind]; m.task = null;
  return m;
}

/**
 * Command. The answer to "Come with me" or "Stay here": the nearest Doctor or Schoolteacher follows the player, or stays where he or she stands.
 *
 * @param {object} game - needs `mobs` and `player`
 * @param {"doctor"|"teacher"} who
 * @param {boolean} follow
 * @returns {object} the creature
 * @throws {Error} when there is no such person in the world
 */
export function inviteCrew(game, who, follow) {
  const kind = KIND_OF[who], p = game.player.body;
  const near = game.mobs.list.filter(m => m.kind === kind && !m.removed).sort((a, b) => Math.hypot(a.body.x - p.x, a.body.z - p.z) - Math.hypot(b.body.x - p.x, b.body.z - p.z))[0];
  if (!near) throw new Error(`crew: there is no ${kind} to ${follow ? "come along" : "stay"}`);
  if (follow) return followPlayer(near);
  near.friend = false; near.name = null; near.home = [near.body.x, near.body.z];
  return near;
}

/**
 * Command. Puts the crew in a room. The Doctor and the Schoolteacher are made near `at` (or, when they are already in the world, brought back and told to stay: the console room is
 * their home). K9 is made too, unless the player already has one (a K9 that follows is the player's pet and is not moved); a K9 made here waits until you right click him.
 *
 * @param {object} game - needs `mobs`
 * @param {{x: number, y: number, z: number}} at - the console point; `y` is the floor (feet)
 * @returns {{doctor: object, companion: object, k9: object}} the creatures
 */
export function spawnCrew(game, at) {
  const place = kind => {
    const [dx, dz] = STAND[kind], x = at.x + dx, z = at.z + dz, have = find(game, kind);
    if (!have) return game.mobs.spawn(kind, x, at.y, z, {home: [x, z]});
    if (!have.friend) standAt(have, x, at.y, z); // a crew member who follows the player (asked to come, or K9 on his lead) stays with the player
    return have;
  };
  return {doctor: place("doctor"), companion: place("schoolteacher"), k9: place("k9")};
}

/**
 * Command. Takes the crew away: the Doctor, the Schoolteacher, and K9 unless he is the player's pet (a K9 that follows is never taken from the player).
 *
 * @param {object} game - needs `mobs`
 * @returns {number} how many creatures were removed
 */
export function dismissCrew(game) {
  const gone = game.mobs.list.filter(m => ["doctor", "schoolteacher", "k9"].includes(m.kind) && !m.friend);
  for (const m of gone) game.mobs.remove(m);
  return gone.length;
}
