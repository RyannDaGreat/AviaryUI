/**
 * A pet that is down (owner msg 348, D4; the rules are in pets/rules.js). Everything that touches a creature is here:
 *
 *   downPet     a pet ran out of health: it goes down (mobs.js `kill` calls this instead of killing a pet)
 *   downStep    one step of a down pet: rest, whimper, the marker over it, a lift out of lava or water
 *   healPet     adds health (food, bandage, vet); the pet gets up when it has enough
 *   treatPet    food or medicine on a hurt or down pet; petClick the right click on a pet (the pet menu, or an item in hand)
 *   sayGoodbye  the one way a pet leaves: the player's choice in the pet menu; it trots off, it does not die
 *   downPose    the lying pose, for any model (mobs.js `animate` calls it after the kind's own pose)
 *
 * A pet that is down lies where it is and takes no part in the fight; the AI of its kind does not run (mobs.js `think`).
 */
import * as THREE from "three";
import {isPet, DOWN_HEALTH, WHIMPER_EVERY, WHIMPER_VOLUME, FEED_SHARE, MEDICINE_SHARE, restHealth, standsUp} from "./rules.js";
import {isLoadedAt, teleportNear, isWaterId, isDogFood, heartsOver, COMPANION} from "../animals.js";
import {blocks} from "../blocks.js";

/** Marker over a down pet: size of the white plaque, height above the pet's head, bob height and rate (radians per second), cross arm length and thickness. */
const PLAQUE = 0.36, MARKER_LIFT = 0.55, BOB = 0.05, BOB_RATE = 2.2, ARM = 0.26, ARM_THICK = 0.08;
/** Colours of the marker: the plaque, the red cross and the bandage strip. */
const PLAQUE_COLOUR = 0xf4f1ea, CROSS_COLOUR = 0xd8343a, STRIP_COLOUR = 0xe6cfa4;
/** A pet that goes down in lava or water is lifted to you when you are within this many blocks (a rescue, as a villager would carry it); farther, it waits. */
const RESCUE_RANGE = 60;
/** Breathing of a pet that lies down: rate (radians per second) and sway (radians). */
const BREATH_RATE = 1.6, BREATH = 0.03;
/** Seconds a pet that you said goodbye to runs away for. */
const FAREWELL_SECONDS = 30;

let markerShared = null;
/** Query (builds once). The geometries and materials every marker shares. */
function shared() {
  return markerShared ??= {
    plaque: new THREE.BoxGeometry(PLAQUE, PLAQUE, ARM_THICK * 0.5), arm: new THREE.BoxGeometry(ARM, ARM_THICK, ARM_THICK * 0.6), strip: new THREE.BoxGeometry(PLAQUE * 1.5, ARM_THICK * 0.9, ARM_THICK * 0.4),
    white: new THREE.MeshBasicMaterial({color: PLAQUE_COLOUR, fog: false}), red: new THREE.MeshBasicMaterial({color: CROSS_COLOUR, fog: false}), tan: new THREE.MeshBasicMaterial({color: STRIP_COLOUR, fog: false}),
  };
}

/** Command. Makes the marker of a down pet: a white plaque with a red cross, and a bandage strip across the corner. It shares its geometry and materials. @returns {THREE.Group} */
function makeMarker() {
  const s = shared(), g = new THREE.Group();
  const plaque = new THREE.Mesh(s.plaque, s.white), cross1 = new THREE.Mesh(s.arm, s.red), cross2 = new THREE.Mesh(s.arm, s.red), strip = new THREE.Mesh(s.strip, s.tan);
  cross2.rotation.z = Math.PI / 2;
  strip.rotation.z = Math.PI / 4; strip.position.z = ARM_THICK * 0.15;
  cross1.position.z = cross2.position.z = ARM_THICK * 0.1;
  g.add(plaque, cross1, cross2, strip);
  return g;
}

/** Command. Takes the marker off a pet (it got up, left or is gone). Nothing to free: the parts are shared. */
export function clearMarker(mobs, m) {
  if (!m.marker) return;
  mobs.group.remove(m.marker); m.marker = null;
}

/**
 * Command. A pet ran out of health: it goes down. Sets `injured`, keeps a sliver of health, drops what it carried, stops its task, makes the marker, and
 * says so (once: a pet that is already down is only kept at the sliver).
 *
 * @param {object} mobs - the manager @param {object} m - the pet
 */
export function downPet(mobs, m) {
  m.health = DOWN_HEALTH;
  if (m.injured) return;
  m.injured = true; m.sit = false; m.task = null; m.state = "idle"; m.whimperT = 0; m.flash = 0;
  const b = m.body;
  if (m.carry) { mobs.hooks.drops?.spawn(m.carry, [b.x, b.y + 0.4, b.z]); m.carry = null; }
  m.marker = makeMarker(); mobs.group.add(m.marker);
  mobs.downPets.add(m);
  mobs.hooks.particles.burst([b.x, b.y + b.h + 0.2, b.z], [0.95, 0.95, 0.9], 8, 1, 0.1, 0.6, -1);
  mobs.cry(m, "hurt", DOWN_HEALTH);
  mobs.hooks.say?.(`${m.name ?? "Your pet"} ${COMPANION[m.kind]?.robot ? "has no power and needs repair" : "is hurt and needs a vet"}`);
}

/** Command. The pet gets up: no longer down, hearts, a glad sound. */
function standUp(mobs, m) {
  m.injured = false; mobs.downPets.delete(m); clearMarker(mobs, m);
  const b = m.body;
  mobs.hooks.particles.burst([b.x, b.y + b.h + 0.2, b.z], [1, 0.35, 0.5], 12, 1.4, 0.1, 1, -1.5);
  mobs.hooks.sound(COMPANION[m.kind]?.glad ?? m.def.snd.idle, b.x, b.y + 0.5, b.z, {volume: 0.6});
  mobs.hooks.say?.(`${m.name ?? "Your pet"} ${COMPANION[m.kind]?.robot ? "is working again" : "is up again"}`);
}

/**
 * Command. Gives a pet health: a share of its full health. A pet that is down gets up when it has enough; one that is only hurt is not down and just heals.
 *
 * @param {object} mobs @param {object} m - the pet @param {number} share - share of full health (1 = all)
 * @returns {boolean} whether the pet got up
 */
export function healPet(mobs, m, share) {
  const max = m.def.health;
  m.health = Math.min(max, m.health + max * share);
  if (m.injured && standsUp(m.health, max)) { standUp(mobs, m); return true; }
  return false;
}

/** Items that are medicine for a pet: a bandage and a Healing Draught (the vet sells both). */
export const PET_MEDICINE = new Set(["bandage", "potion_heal"]);

/**
 * Command. Treats a pet that is hurt or down with an item: medicine gives MEDICINE_SHARE of its full health, food gives FEED_SHARE when it is down and all of
 * it when it is only hurt. The caller takes the item.
 *
 * @param {object} mobs @param {object} m - the pet @param {string} key - item key
 * @returns {boolean} whether the item was used (false for a pet that is whole, or an item that is neither food nor medicine)
 */
export function treatPet(mobs, m, key) {
  if (m.health >= m.def.health && !m.injured) return false;
  const kind = COMPANION[m.kind], food = (kind.food ?? isDogFood)(key), medicine = kind.robot ? food : PET_MEDICINE.has(key); // a robot is repaired by its own item, which counts as medicine (it is no use eating)
  if (!food && !medicine) return false;
  heartsOver(mobs, m);
  healPet(mobs, m, medicine ? MEDICINE_SHARE : m.injured ? FEED_SHARE : 1);
  return true;
}

/**
 * Command. The player's right click on a friend: an empty hand opens the pet menu (ui/PetMenu.svelte), food or medicine in hand treats the pet.
 * @param {object} mobs @param {object} m - the creature clicked @param {string|undefined} heldKey - item key in hand
 * @returns {boolean} whether the click was used
 */
export function petClick(mobs, m, heldKey) {
  if (!isPet(m) || !COMPANION[m.kind]) return false;
  if (!heldKey) { mobs.hooks.petMenu(m); return true; }
  if (treatPet(mobs, m, heldKey)) { mobs.hooks.consumeHeld(); return true; }
  return false;
}

/** Command. Heals a pet fully (a vet's work): it is up and whole. */
export function curePet(mobs, m) {
  m.health = m.def.health;
  if (m.injured) standUp(mobs, m);
}

/**
 * Command. One step of a down pet (mobs.js `update`, before `think`): rests, whimpers now and then, keeps its marker over it, and when it lies in lava or
 * water the player carries it out (it is put next to the player when the player is within RESCUE_RANGE; the world around the player must be loaded).
 *
 * @param {object} mobs @param {object} m - the pet @param {number} dt @param {{x: number, y: number, z: number}} player - feet position
 */
export function downStep(mobs, m, dt, player) {
  const b = m.body, max = m.def.health;
  m.sitting = true; m.state = "idle"; m.task = null; m.fleeTimer = 0;
  m.health = restHealth(m.health, max, dt);
  if (standsUp(m.health, max)) { standUp(mobs, m); return; }
  m.whimperT -= dt;
  if (m.whimperT <= 0) { m.whimperT = WHIMPER_EVERY * (0.7 + Math.random() * 0.6); mobs.hooks.sound(m.def.snd.hurt, b.x, b.y + 0.3, b.z, {volume: WHIMPER_VOLUME}); }
  const here = id => id > 0 && (isWaterId(id) || blocks[id].liquid === "lava");
  if (here(mobs.world.getBlock(Math.floor(b.x), Math.floor(b.y + 0.1), Math.floor(b.z))) && Math.hypot(b.x - player.x, b.z - player.z) < RESCUE_RANGE && isLoadedAt(mobs.world, b)) teleportNear(mobs, m, player);
  if (m.marker) m.marker.position.set(b.x, b.y + b.h + MARKER_LIFT + Math.sin(m.age * BOB_RATE) * BOB, b.z), m.marker.rotation.y = Math.atan2(player.x - b.x, player.z - b.z);
}

/**
 * Command. The pet menu's Say goodbye, after the player confirmed: the pet is no longer a friend, it is whole again, and it trots off (it runs from the
 * player for a while, as a pet that was struck does). It does not die and it leaves nothing behind.
 *
 * @param {object} mobs @param {object} m - the pet @param {{x: number, z: number}} player
 */
export function sayGoodbye(mobs, m, player) {
  const name = m.name ?? "Your pet", b = m.body;
  m.injured = false; mobs.downPets.delete(m); clearMarker(mobs, m);
  m.health = m.def.health; m.friend = false; m.name = null; m.sit = false; m.task = null; m.fed = 0; m.state = "idle"; m.sitting = false;
  m.fleeTimer = FAREWELL_SECONDS; m.fleeFrom = {x: player.x, z: player.z};
  mobs.hooks.particles.burst([b.x, b.y + b.h + 0.2, b.z], [1, 0.35, 0.5], 14, 1.4, 0.1, 1.2, -1.5);
  mobs.hooks.sound(COMPANION[m.kind]?.glad ?? m.def.snd.idle, b.x, b.y + 0.5, b.z, {volume: 0.6});
  mobs.hooks.say?.(`${name} trots off to find a new home`);
}

/**
 * Command. The lying pose of a down pet, over whatever the kind's own pose did: on its side on the ground, breathing slowly. Works on any model:
 * it turns the whole figure a quarter turn and lowers it so the flank rests on the ground.
 *
 * @param {object} m - the pet @param {THREE.Group} g - the figure's root group (position and yaw already set)
 */
export function downPose(m, g) {
  const [width, height] = m.def.size, side = m.id % 2 ? 1 : -1, shift = side * height / 2; // a quarter turn about the feet puts the body beside them: slide it back under the pet and down
  g.rotation.z = side * Math.PI / 2 + (m.carcass ? 0 : Math.sin(m.age * BREATH_RATE) * BREATH); // a carcass does not breathe
  g.position.y += width / 2;
  g.position.x += Math.cos(m.yaw) * shift; g.position.z -= Math.sin(m.yaw) * shift;
}
