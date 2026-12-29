/**
 * The Ages: plain data for every linked world. Imported by the block registry, the generators (in the world workers), the book
 * screen and the manager, so it holds no code that needs the DOM or three.js.
 *
 * Colours are written as screen values [r, g, b] in 0..1 (what a painter sees); the sky code turns them into linear light.
 * An Age's `look` describes its sky: `time` fixes the time of day (null lets the day run), `rate` scales the speed of the day,
 * `zenith` and `horizon` are the sky colours blended in with weight `mix`, `fog` scales the fog distance, `mist` is low mist
 * (0..1.4), `sunTilt` bends the sun's path sideways (the Noonwatch shadows depend on it), `light` multiplies the sun's colour.
 */
import {KETTLE_ARRIVAL, BOUGH_ARRIVAL, NOON_ARRIVAL} from "./layouts.js";
import {LIMINAL_AGES} from "../liminal/catalog.js";
import {TARDIS_AGE} from "../tardis/catalog.js";
import {LOWTIDE_AGE} from "../worlds/lowtide/age.js";
import {CINDER_AGE} from "../worlds/cinder/age.js";
import {FRONT_AGE} from "../front/age.js";
import {FRONTIER_AGE} from "../frontier/world/age.js";
import {AMATERIA_AGE} from "../worlds/amateria/age.js";
import {GLOAM_ARRIVAL, GLOAM_HUT, GLOAM_NOTE_LEDGE, MOOR_ARRIVAL, MOOR_BOTHY, MOOR_CHANDLERY, KILN_ARRIVAL, KILN_LEDGER, KILN_VAULT,
  HUSH_ARRIVAL, HUSH_RINGER, HUSH_HALL, ROPE_ARRIVAL, ROPE_LEDGE_THINGS,
  MERE_ARRIVAL, MERE_SUN_NOTE, MERE_VAULT, SALT_ARRIVAL, SALT_SLATE, SALT_GALLERY} from "./placeLayouts.js";
import {BELT_AGES} from "../space/ages.js";

/** The main world, as a destination of a home book. It has no generator here: `seed` comes from the player's world. */
export const HOME = {id: "home", name: "The Lantern Lands (main world)", cover: "#7a5a3a", trim: "#e8c870", blurb: "Your own world: hills, roads, towns and a lamp on every post you have lit.",
  pages: ["The cover is worn smooth. Inside, a country you know: a road over a hill, a lamp on a post, smoke from a chimney.", "Touch the picture and you stand on the last ground you left."]};

/** Plain sky looks, reused by the stubs. */
const LOOK = {
  kettle: {time: 0.465, rate: 0, zenith: [0.1, 0.27, 0.4], horizon: [0.95, 0.66, 0.42], mix: 0.85, fog: 0.8, mist: 0.5, sunTilt: 0.5, light: [1.1, 0.82, 0.62], water: [0.1, 0.32, 0.38]},
  bough: {time: 0.34, rate: 0.35, zenith: [0.3, 0.52, 0.5], horizon: [0.86, 0.88, 0.62], mix: 0.7, fog: 0.62, mist: 0.9, sunTilt: 0.5, light: [1.08, 0.95, 0.72]},
  noon: {time: null, rate: 0, zenith: [0.06, 0.24, 0.82], horizon: [0.97, 0.9, 0.7], mix: 0.9, fog: 1.7, mist: 0, sunTilt: 0.3, light: [1.2, 1.05, 0.85]},
  gloam: {time: 0.76, rate: 0, zenith: [0.08, 0.05, 0.2], horizon: [0.16, 0.38, 0.42], mix: 0.95, fog: 0.45, mist: 0.6, sunTilt: 0.5, light: [0.6, 0.7, 1]},
  moor: {time: 0.05, rate: 0.1, zenith: [0.45, 0.5, 0.56], horizon: [0.72, 0.72, 0.7], mix: 0.9, fog: 0.3, mist: 1.4, sunTilt: 0.5, light: [0.95, 0.92, 0.9]},
  kiln: {time: 0.26, rate: 0, zenith: [0.28, 0.5, 0.9], horizon: [1, 0.86, 0.6], mix: 0.85, fog: 1.4, mist: 0, sunTilt: 0.5, light: [1.3, 1.05, 0.8]},
  hush: {time: 0.52, rate: 0, zenith: [0.14, 0.22, 0.5], horizon: [0.62, 0.7, 0.9], mix: 0.9, fog: 0.7, mist: 0.4, sunTilt: 0.5, light: [0.85, 0.9, 1.1]},
  rope: {time: 0.37, rate: 0.2, zenith: [0.36, 0.5, 0.78], horizon: [0.98, 0.68, 0.46], mix: 0.8, fog: 1, mist: 0.1, sunTilt: 0.5, light: [1.25, 0.95, 0.7]},
  mere: {time: 0.02, rate: 0, zenith: [0.3, 0.22, 0.52], horizon: [0.9, 0.62, 0.72], mix: 0.9, fog: 0.9, mist: 0.7, sunTilt: 0.5, light: [1, 0.8, 0.9]},
  salt: {time: 0.76, rate: 0, zenith: [0.1, 0.08, 0.1], horizon: [0.4, 0.3, 0.26], mix: 0.95, fog: 0.4, mist: 0.3, sunTilt: 0.5, light: [0.9, 0.7, 0.6]},
};

/**
 * Every Age. Each has its own generator (gen/<id>.js) and machine (mech/<id>.js), registered in terrainAge.js and manager.js.
 * `spawn` is where a book puts you; `view` is the camera of the linking panel (position, look-at point, orbit sway in blocks).
 * `music` and `fauna` feed the biome row the game adds for the Age (see biomes.js); `onward` is the Age whose book is hidden here.
 */
export const AGES = [
  {
    id: "kettle", name: "Kettle Isles", cover: "#2f8a86", trim: "#d29a46", look: LOOK.kettle, music: "swamp", fauna: [["finch", 3]], onward: "gloam",
    blurb: "Steam turns a sea into roads.",
    pages: [
      "A sea the colour of old brass at the end of a day that does not end. Islands wear pipes like bandages. White steam leans out of a tall chimney, and a drawbridge stands on its end like a door.",
      "Somebody heated this water on purpose. Find the Pressure Hall, learn which pipe feeds which place, and the roads will lower themselves.",
    ],
    spawn: KETTLE_ARRIVAL.spawn, yaw: KETTLE_ARRIVAL.yaw, view: {pos: [-3, 40, 4], at: [46, 42, -4], sway: 3},
    notes: [
      {at: KETTLE_ARRIVAL.note, title: "Landing note", text: "Whoever lands here: the boiler is on the island with the chimney. Its pressure fills slowly, one unit every dozen breaths, and it keeps three. The Pressure Hall has a dial and a wheel. The dial picks a pipe. The wheel lets one unit of steam into it. Nothing else on these islands moves without that."},
      {at: [43, 36, 12], title: "On the Pressure Hall wall", text: "Four pipes leave this room, each with a plaque. One plaque shows a single dot: the bridge. Two dots: the turning room. Three: the tram. Four: the sea gate. The bridge latches once it is down, so spend a unit on it only once. The turning room needs two units to face the far catwalk."},
      {at: [104, 36, -52], title: "Tram station", text: "The car only leaves when the lamp by the lever is lit. A lit lamp means steam is in the tank. The far end has a hand pump so nobody is stranded. Mind the arch: the rail rises over the open sea."},
      {at: [170, 13, 11], title: "Under the glass", text: "The lamp under the dome never went out. It is the oldest part of the place. Light it for good and the boiler will never again run cold. There is a ladder up to the little rock if the sub does not suit you."},
    ],
  },
  {
    id: "bough", name: "Greatbough", cover: "#6a8a3a", trim: "#e8b94a", look: LOOK.bough, music: "forest", fauna: [["finch", 4], ["butterfly", 2], ["firefly", 2]], onward: "moor",
    blurb: "One tree is a whole village.",
    pages: [
      "A single tree, wider than a town, in a green mist. Windows climb its bark in rows. Ropes run from limb to limb, and a stair winds up the outside like a ribbon on a post.",
      "The tree's sap carries light. Four wheels steer it. Send it the right way and the lift will carry you into the crown.",
    ],
    spawn: BOUGH_ARRIVAL.spawn, yaw: BOUGH_ARRIVAL.yaw, view: {pos: [24, 38, 26], at: [0, 60, 0], sway: 2},
    notes: [
      {at: BOUGH_ARRIVAL.note, title: "Notice on the root", text: "Welcome to the roots. Walk the stair round the trunk, as slow or as quick as you like. The lift in the middle of the root hall is for the heavy things and for the tired. It does not run on its own. It runs on sap, and sap goes where the wheels send it. Each wheel has two ways. Touch one and it turns to the other."},
      {at: [-6, 31, 5], title: "Orla, root hall", text: "Four wheels stand in the channels, one on each landing. Sap comes in at the roots. When it reaches the end of the third wheel's first channel, the lift lamp lights, and it stays lit after. The first wheel is here. I keep it on its first way; the root lamp is happy that way."},
      {at: [7, 64, -6], title: "Hobb, third landing", text: "The stair has a gap above here. That was Perrin's idea: a stair you cannot walk makes you ride the lift. Up in the crown the last wheel waits, and sap only reaches it by the third wheel's second way. Light the lift first, ride up, then send the sap on."},
    ],
  },
  {
    id: "noonwatch", name: "Noonwatch", cover: "#c9a24a", trim: "#f2e6c0", look: LOOK.noon, music: "sky", fauna: [["finch", 3]], onward: "hushbell",
    blurb: "You steer the sun. Shadows tell time.",
    pages: [
      "A white island in a gold sky, with a sea of cloud far below. Three marble needles stand on a great round dial. A brass crank waits at the edge.",
      "The sun here follows your hand. Turn it until the shadows lie where the stone has been notched.",
    ],
    spawn: NOON_ARRIVAL.spawn, yaw: NOON_ARRIVAL.yaw, view: {pos: [0, 66, 60], at: [0, 66, 0], sway: 4},
    notes: [
      {at: NOON_ARRIVAL.note, title: "Plate by the arch", text: "Cross the arch to the dial. Turn the crank at the south edge one notch at a time. It stops at dawn and at dusk, because the sun does."},
      {at: [-54, 67, -20], title: "Observatory ledger", text: "Three needles, three notches. A notch glows by itself when its own needle's shadow touches it. When all three glow together, the dial opens. The tall needle moves fastest, so watch the tall one first and fit the short ones after."},
      {at: [52, 57, -26], title: "Garden bench", text: "I tried every hour. The shadow of a tall needle runs long in the morning and short at noon, and it always points away from the sun. If you stand where a notch is and look toward the sun, the needle should be behind you."},
    ],
  },
  {
    id: "gloam", name: "Gloam Orchard", cover: "#4b3a8a", trim: "#52d8c0", look: LOOK.gloam, music: "fungus", fauna: [["sporeling", 3]], onward: "kilnglass",
    blurb: "Light grows things. Dark waits.",
    pages: [
      "A deep crater under a night sky. Its rim leans in like the edge of a skylight, and roots hang from it. Below, rows of pale trees stand with their caps shut, as if someone planted an orchard and left.",
      "Four lanterns on posts, three great buds. Too dim and a bud stays shut, too bright and it scorches. Get the light right and the orchard wakes.",
    ],
    spawn: GLOAM_ARRIVAL.spawn, yaw: GLOAM_ARRIVAL.yaw, view: {pos: [0, 58, 40], at: [0, 46, -4], sway: 3},
    notes: [
      {at: GLOAM_ARRIVAL.note, title: "Gardener's board", text: "The orchard sleeps until the light is right. The four lanterns on posts are the only light the big buds trust. Too little and a bud stays shut. Too much and it burns. My notes on the light are in the hut, west of the path."},
      {at: GLOAM_HUT.note, title: "Pruning notes", text: "A lantern carries about fourteen steps across the floor. A big bud swells when two lanterns reach it. A third burns it black, but it comes back when one goes dark. The three big buds wake the orchard only if they swell together. Pace out which lanterns reach which bud before you light anything."},
      {at: GLOAM_NOTE_LEDGE, title: "On the ledge", text: "If you can read this, the orchard is lit again and the stalk held you. The lamp in the back wants lighting. Take the next book with you. Kilnglass is warm after this place."},
    ],
  },
  {
    id: "moor", name: "Tallow Moor", cover: "#7a7a72", trim: "#e0a050", look: LOOK.moor, music: "meadow", fauna: [["sheep", 2], ["deer", 1]], onward: "mirrormere",
    blurb: "Fog hides everything but lamps.",
    pages: [
      "A grey dawn on a heather moor. Stone cairns stand a long way apart, each with a tallow lamp in a niche. The fog is thick enough to lean on, and somewhere in it lies a bog with an island.",
      "Light the cairns in their right order and the fog pulls back. Light one wrong and every flame goes out.",
    ],
    spawn: MOOR_ARRIVAL.spawn, yaw: MOOR_ARRIVAL.yaw, view: {pos: [0, 50, 62], at: [0, 41, 18], sway: 3},
    notes: [
      {at: MOOR_ARRIVAL.note, title: "Landing stone", text: "Mind the bog. The island in it is the chandlery, and nobody has crossed to it since the causeway went down. The causeway answers the cairn lamps. Light them in their right order and it comes back up, a stretch at a time. Light one wrong and every flame goes out. The lamplighter kept a log in the bothy to the west."},
      {at: MOOR_BOTHY.note, title: "Lamplighter's log", text: "Each cairn wears pale bands of chalk, one to four. That is the order: one band first, four bands last. The trail does not go round in that order, so do not trust your feet. Count the bands. In this fog you see a lamp long before you see the stones, so walk right up to each one."},
      {at: MOOR_CHANDLERY.note, title: "Chandlery bench", text: "Every candle on the moor was poured in this room. If the door let you in, the four lamps are lit and the fog is thin. The lamp in the corner wants lighting too, and the next book is on the bench."},
    ],
  },
  {
    id: "kilnglass", name: "Kilnglass", cover: "#d8943a", trim: "#8fe0c0", look: LOOK.kiln, music: "desert", fauna: [["goat", 1]], onward: "saltcellar",
    blurb: "Light melts sand into windows.",
    pages: [
      "White dunes under a hard sun, and ridges of green glass where something once melted the sand. A furnace temple stands by a deep gorge, with a lens on its roof and a cold kiln beside it.",
      "The lens throws the sun wherever you point it. Put it in the kiln, feed the fires, and the kiln will pour you a bridge.",
    ],
    spawn: KILN_ARRIVAL.spawn, yaw: KILN_ARRIVAL.yaw, view: {pos: [-30, 56, 14], at: [10, 48, -6], sway: 3},
    notes: [
      {at: KILN_ARRIVAL.note, title: "Sign by the awning", text: "The temple is east. Its lens follows the crank inside, an eighth of a turn at a time, and burns the sand wherever it points. The kiln beside it is cold. The bridge over the gorge was never built. It was meant to be poured."},
      {at: KILN_LEDGER, title: "Lensmaker's ledger", text: "To fire the kiln, put the sun in its crucible: turn the lens until the bright spot falls inside the kiln. The old scar on this floor points the way. While the crucible has the sun, stoke the three grates round the kiln. They burn for less than a minute, so be quick. When all three roar, pull the lever by the kiln and stand back."},
      {at: KILN_VAULT.note, title: "Cooling house", text: "Glass cools slowly in here, out of the wind. If you crossed on green glass, the kiln did its work. The lamp wants lighting, and the next book goes down into the salt."},
    ],
  },
  {
    id: "hushbell", name: "Hushbell", cover: "#5a74b8", trim: "#e8eef8", look: LOOK.hush, music: "snow", fauna: [["goat", 2]], onward: "ropeway",
    blurb: "Four bells and a door of ice.",
    pages: [
      "A snow valley at blue dusk between steep mountains. Four bell towers stand on rises along a frozen stream, and a wall of pale brick closes the head of the valley. Its doorway is full of ice.",
      "Every bell has a shutter that sets its note. Set all four right, sound the horn, and the ice will listen.",
    ],
    spawn: HUSH_ARRIVAL.spawn, yaw: HUSH_ARRIVAL.yaw, view: {pos: [0, 62, 70], at: [0, 50, -30], sway: 3},
    notes: [
      {at: HUSH_ARRIVAL.note, title: "Bell-ringer's post", text: "Each tower has a shutter beside its door. Every turn opens one more slat, and the more slats are open, the higher the bell rings. The horn under the wall at the head of the valley rings all four bells, from the top of the valley down."},
      {at: HUSH_RINGER, title: "Ringer's slate", text: "The gate does not open to a key. It opens to its own tune. The masons carved the tune into the wall beside the doorway as a map of the valley: each tower's shutter is shown where the tower stands. Count the open slats. Play it wrong and the ice hums the right tune back, low."},
      {at: HUSH_HALL.note, title: "Bell hall", text: "The bells in this hall were cast to match the four outside. If you are standing among them, the ice heard its tune. The lamp wants lighting, and the next book goes up to the ropes."},
    ],
  },
  {
    id: "ropeway", name: "Ropeway", cover: "#b8553a", trim: "#f0d890", look: LOOK.rope, music: "desert", fauna: [["goat", 3]], onward: "home",
    blurb: "The canyon town moves on wires.",
    pages: [
      "A red canyon in the late afternoon. A wire runs from a station on the west wall across to three ledges on the east wall, each with a painted house. A little wooden car hangs from it, waiting.",
      "Weights decide where the car stops. The ride is the map.",
    ],
    spawn: ROPE_ARRIVAL.spawn, yaw: ROPE_ARRIVAL.yaw, view: {pos: [-8, 66, 22], at: [18, 56, -18], sway: 3},
    notes: [
      {at: ROPE_ARRIVAL.note, title: "Station board", text: "Open the sluice by the spring first: the winch runs on water. The car stops at the ledge its weights choose. One weight takes it to the low ledge, two to the middle, three to the top. Hang the weights, then pull the lever by the wire. Every ledge has a lever to call the car or ride it home."},
      {at: ROPE_LEDGE_THINGS[1].note, title: "Baker's slate", text: "Bread up at dawn, flour down at noon. The weighhouse on the middle ledge borrowed the station's third weight to check its scales, and still has it. They have a chute for sending weights back down. Ask them nicely."},
      {at: ROPE_LEDGE_THINGS[2].note, title: "Weighhouse ledger", text: "Third station weight: here, checked, true. To send it back, pull the lever by the chute and it drops to the station's third hook. The car only climbs as high as its weights, so ride down and hang it yourself."},
      {at: ROPE_LEDGE_THINGS[3].note, title: "Top house", text: "Nobody comes up here but the wind and whoever reads the weights right. The lamp wants lighting, and the book by the back wall goes home."},
    ],
  },
  {
    id: "mirrormere", name: "Mirrormere", cover: "#8a64a8", trim: "#f0c8e0", look: LOOK.mere, music: "swamp", fauna: [["butterfly", 1]], onward: "home",
    blurb: "The lake hides a drowned island.",
    pages: [
      "A violet dawn over a round mere ringed with willows. In the middle the top of a tower stands out of the water, with a dark stone on it. The rest of its island is under your feet, somewhere.",
      "A stone on the shore holds the sunrise. Mirrors on posts in the water can carry its light anywhere.",
    ],
    spawn: MERE_ARRIVAL.spawn, yaw: MERE_ARRIVAL.yaw, view: {pos: [10, 56, 40], at: [-6, 42, -6], sway: 3},
    notes: [
      {at: MERE_ARRIVAL.note, title: "Warden's post", text: "The mere was let in over the old island when the village left, and the sluice was locked from the tower. The lock opens to sunlight and nothing else. The stone on the west shore keeps the sunrise all day."},
      {at: MERE_SUN_NOTE, title: "Sun stone", text: "The standing rock is in the way, so the light has to go round. Each mirror on the water turns when you push it: one way it sends the beam left, the other way right. Walk the boardwalks and watch where the beam goes."},
      {at: MERE_VAULT.note, title: "Tower room", text: "Dry at last. Everything the village kept is in this room. The lamp wants lighting, and the book by the wall goes home."},
    ],
  },
  {
    id: "saltcellar", name: "Saltcellar", cover: "#c88a88", trim: "#f2e8e0", look: LOOK.salt, music: "cave", fauna: [["puddlehop", 1]], onward: "home",
    blurb: "Brine writes in crystal.",
    pages: [
      "A salt mine far under a white salt flat, warm and quiet. Rose crystal grows by the walls of a great domed hall, and a rope shaft lets one column of daylight down from the flat.",
      "Brine grows crystal, if you give it something to grow on. A gallery hangs high on the north wall with no way up.",
    ],
    spawn: SALT_ARRIVAL.spawn, yaw: SALT_ARRIVAL.yaw, view: {pos: [12, 44, 18], at: [-2, 38, -10], sway: 3},
    notes: [
      {at: SALT_ARRIVAL.note, title: "Shift board", text: "Stair to the gallery is down again. Grow it back before the inspector comes. Three valves, three runs of steps. Follow each channel to see which steps it feeds."},
      {at: SALT_SLATE, title: "Foreman's slate", text: "Do not open two valves at once: the cistern cannot feed two channels and both go dead. Crystal only takes on crystal, so start the bottom run from the old stub and work up, one valve at a time."},
      {at: SALT_GALLERY.note, title: "Gallery", text: "The salt office, out of reach of the brine. The lamp wants lighting, and the book on the shelf goes home."},
    ],
  },
];

/** Pure function. Age by id (or HOME); the cube worlds of the belt (space/ages.js) are Ages too. @example ageById("kettle").name // "Kettle Isles" */
export const ageById = id => id === "home" ? HOME : AGES.find(a => a.id === id) ?? BELT_AGES.find(a => a.id === id) ?? (id === LOWTIDE_AGE.id ? LOWTIDE_AGE : undefined) ?? (id === CINDER_AGE.id ? CINDER_AGE : undefined) ?? (id === FRONT_AGE.id ? FRONT_AGE : undefined) ?? (id === FRONTIER_AGE.id ? FRONTIER_AGE : undefined) ?? (id === AMATERIA_AGE.id ? AMATERIA_AGE : undefined) ?? LIMINAL_AGES.find(a => a.id === id) ?? (id === TARDIS_AGE.id ? TARDIS_AGE : undefined); // Low Tide (worlds/lowtide/age.js), the Cinderlands (worlds/cinder/age.js), the Frontier demo (frontier/world/age.js), Amateria (worlds/amateria/age.js), the Yellow Rooms (liminal/catalog.js)
/** Query. Index of an Age in AGES (-1 for home). */
export const ageIndex = id => AGES.findIndex(a => a.id === id);
/** Pure function. The seed string of an Age world for a main world seed. @example ageSeed("kettle", "penguin") // "age:kettle:penguin" */
export const ageSeed = (id, seed) => `age:${id}:${seed}`;
/** Pure function. Splits an Age seed string into [id, base seed], or null for an ordinary seed. @example parseAgeSeed("age:kettle:penguin") // ["kettle", "penguin"] */
export const parseAgeSeed = seed => {
  if (typeof seed !== "string" || !seed.startsWith("age:")) return null;
  const [, id, ...rest] = seed.split(":");
  return [id, rest.join(":")];
};

/** The books of the Library of Ages shelf, in order: the three built Ages. */
export const LIBRARY_BOOKS = ["kettle", "bough", "noonwatch"];
