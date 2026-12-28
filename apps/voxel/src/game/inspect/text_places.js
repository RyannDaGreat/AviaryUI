/**
 * Narrations for places and creatures: villages, towns, cities, towers, ruins, bridges, shrines, farms and camps, the Library and the buried
 * city of the Ages, Vesper Keep, mines, the landmarks, the finds (wonders, vaults, working places), wizard towers, the sky islands, and the creatures.
 * Right click an empty hand on anything inside one of these and the place speaks (taking turns with the block's own line).
 */
import {plan, where, mob, block} from "./registry.js";
import {SEAT_LINES} from "../giantseats/lore.js";
import {CASTLE} from "../vampire/place.js";
import {allows, worldIdOf} from "../universe/profiles.js";
import {siteOfCell as islandSite, SITE_CELL as ISLAND_CELL} from "../skyisland/layout.js";

/** Blocks above an island's top that still belong to it (trees, towers, roofs). */
const ISLAND_ABOVE = 40;
/** @type {WeakMap<object, Map<string, object|null>>} island sites by terrain and cell: finding one searches the ground, so it is kept */
const islandMemo = new WeakMap();

/**
 * Query (cached). The sky island whose body holds a block position, or null.
 *
 * @param {object} terrain @param {{x: number, y: number, z: number}} t
 * @returns {object|null} the site (see skyisland/layout.js)
 */
function islandAt(terrain, t) {
  if (!islandMemo.has(terrain)) islandMemo.set(terrain, new Map());
  const memo = islandMemo.get(terrain), ix = Math.floor(t.x / ISLAND_CELL), iz = Math.floor(t.z / ISLAND_CELL);
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const key = `${ix + dx},${iz + dz}`;
    if (!memo.has(key)) memo.set(key, islandSite(terrain, ix + dx, iz + dz));
    const site = memo.get(key);
    if (site && Math.hypot(site.pos[0] - t.x, site.pos[2] - t.z) <= site.radius && t.y <= site.pos[1] + ISLAND_ABOVE && t.y >= site.pos[1] - site.radius) return site;
  }
  return null;
}

/* ---------------- towns, farms, roads ---------------- */
plan("village", [
  "A village. The paths between the houses were made by walking, and they are the best paths.",
  {text: "A village at dusk. Lamps come on one by one, like somebody going through the rooms.", when: {time: "dusk"}},
  {text: "Everyone here is asleep. A dog shifts in its sleep somewhere near.", when: {time: "night"}},
]);
plan("town", [
  "A town, with a plaza in the middle and a lantern in the plaza. Everything else was built around it, as if it needed company.",
  {text: "The town is quiet. The lantern still burns in the plaza.", when: {time: "night"}},
  {text: "Market day light: long and gold, and every shop looks like it is selling a good idea.", when: {time: "dusk"}},
]);
plan("city", [
  "A city. Glass and light, and more windows than anyone could look through in a lifetime.",
  {text: "The city never quite sleeps. Somewhere a window is lit for no reason.", when: {time: "night"}},
  "The Great Lantern is at its heart. Every street seems to bend to look at it.",
]);
plan("road", ["A road. People made it by agreeing where to go, and then going there for a hundred years."]);
plan("farm", ["A farm. The rows are straight and the fences are not, and both are a sort of honesty.", {text: "The farm at dusk: every animal has gone in and the field is the colour of a loaf.", when: {time: "dusk"}}]);
plan("camp", ["A camp. Someone sat here, watched the fire, and went on in the morning.", {text: "The fire has gone to ash, but the ash is still warm.", when: {time: "dawn"}}]);
plan("lshrine", ["A lantern shrine. People come here to leave a light, and to pick the quiet up."]);
plan("portal_shrine", ["An ancient portal shrine. The arch is far older than the people kneeling at it.", "The folk here do not know who built it. They only know it opens for anyone who comes quietly.", {text: "The runes glow brighter in the dark, and the folk keep their heads down.", when: {time: "night"}}]);
plan("gate_ruin", ["An ancient ring gate. Whoever built it left the whole ring standing and the dialer still lit.", "The paving is worn smooth in front of it. A great many feet have gone through."]);
plan("beacon", ["A Light Garden. Every tower here was built to hold one mirror, and every mirror was turned away on purpose.", "The Keepers say the light always finds its way. They only ask that you help.", {text: "The lantern is the brightest thing for a long way. The Keepers do not look at it. They look at what it lights.", when: {time: "night"}}]);
plan("shrine", ["A small shrine. Someone kept it clean, which is the only sort of prayer that counts."]);

/* ---------------- towers, ruins, bridges ---------------- */
plan("tower", ["A watchtower. The view from the top is the whole point and the stairs are the price.", {text: "The tower is dark at night. Whoever kept watch is long gone, and the habit has stayed.", when: {time: "night"}}]);
plan("ruin", ["A ruin. The roof went first, then the floors, then the names. What is left is stubborn.", "Moss climbs the stones as if checking they are still there."]);
plan("bridge", ["A bridge. Someone decided the far side was worth it, and made it so."]);
plan("pier", [
  "A fishing pier. The planks run out until the water is deep enough, and then they stop.",
  "The fishers here talk about the one that got away. It gets bigger every year.",
  {text: "The lanterns along the rail are lit. The boats knock softly against the posts.", when: {time: "dusk"}},
  {text: "The pier is empty. The tanks are still, and the boats rock a little on their ropes.", when: {time: "night"}},
]);

/* ---------------- the Ages ---------------- */
plan("library", [
  "The Library of Ages. Every book here is a door that has been folded flat.",
  "The books are linking books. You touch the picture and you are somewhere else, and the picture does not mind either way.",
], {chain: true});
plan("undermere", ["The buried city of Undermere. People lived here, and then the ground came up to meet them, gently.", "Everything is still where it was left. You can feel the last day in the quiet."], {chain: true});

/* ---------------- Vesper Keep, mines, the lattice ---------------- */
plan("keep", [
  "Vesper Keep. Nobody holds it now. The walls still look like they are.",
  {text: "The keep at dusk. Every tower makes a long shadow, and every shadow points at you.", when: {time: "dusk"}},
  "A castle with its lamps put out on purpose. That is the whole of its story, and it is a long one.",
], {chain: true});
/* ---------------- the Vampire Castle (vampire/): a fixed site, not a natural plan, so a `where` rule, not `plan` ---------------- */
/** Pure function. Whether a world column is on the castle's level top (the walls, the courtyard and the ground just outside them). @example onPlateau(CASTLE.x, CASTLE.z) // true */
const onPlateau = (x, z) => Math.abs(x - CASTLE.x) <= CASTLE.plateau[0] && Math.abs(z - CASTLE.z) <= CASTLE.plateau[1];
where("vampire_castle", (t, game) => onPlateau(t.x, t.z) && allows(worldIdOf(game.world), "structure:vampire_castle"), [
  "A vampire castle. Nothing in it is lit, and that is the invitation.",
  {text: "The castle at dusk. They are waking up, and the windows are red from the inside.", when: {time: "dusk"}},
  {text: "The castle at night. The vampires are out on their grounds, and they have not been introduced.", when: {time: "night"}},
  "Someone put a person on every pike. It is a good way to make a visitor think it over.",
], {chain: true});
block("coffin", ["A coffin. The lid has been lifted before, and put back politely."]);
plan("mine", ["A mine. Men dug for years, and the hill is still a little annoyed."]);
plan("lattice", ["A lattice. It is a lot of precise metal in a hill, and it hums if you stand still.", "Everything here was built for a purpose, and the purpose is sleeping."], {chain: true});

/* ---------------- the five landmarks ---------------- */
plan("landmark:mountain", [
  "A mountain. It is bigger than your attention, and that is a relief.",
  {text: "The peak holds the last light longer than anything below it.", when: {time: "dusk"}},
  {text: "Cold comes off the mountain at night, like a held breath.", when: {time: "night"}},
]);
plan("landmark:canyon", [
  "The canyon. The walls are older than the river that cut them, and they have been listening to it for a long time.",
  {text: "At dusk the canyon walls go from red to purple one band at a time.", when: {time: "dusk"}},
  "Stand still and you can hear the canyon give your own voice back, a bit worse.",
]);
plan("landmark:harbour", [
  "The harbour. Boats here know each other by their rattle and their rope.",
  {text: "Rain on the harbour: a hundred little drums, and none of them in time.", when: {weather: "rain"}},
  {text: "Lamps on the water at night, doubled, like a second town floating under the first.", when: {time: "night"}},
]);
plan("landmark:house", [
  "A house with the whole of a life still in it. Somebody lived here, and nothing was taken but the people.",
  "The rooms are neat in a way that tells you somebody was waiting for a visitor.",
]);
plan("landmark:occupied", [
  "A quarter where people still live. The doors are shut, but the lamps are on.",
  {text: "Everyone is in. The street belongs to the cats.", when: {time: "night"}},
]);

/* ---------------- wonders ---------------- */
plan("wonder:fossil_giant", ["The fossil of a giant, ribs the height of a house. It lay down, and the ground slowly took it in.", "Someone has left a flower on one of the ribs. Look closely and you will see it was put there with care."], {chain: true});
plan("wonder:sky_whale", ["A whale in the sky. It has not noticed anyone and would not mind."]);
plan("wonder:falling_arch", ["An arch caught in the middle of falling. It has been falling for a thousand years, and does it very slowly."]);
plan("wonder:colossus_hand", ["A hand the size of a barn, open, palm up. It is waiting for something small to land."]);
plan("wonder:salt_spiral", ["A spiral of white salt, rising. The walk up it takes longer than it looks, and is worth it."]);
plan("wonder:floating_lake", ["A lake that floats. It does not spill, because it does not know it should."]);
plan("wonder:stairs_to_nowhere", ["A staircase going up to nothing. You climb, you look, and you come back with a feeling you cannot name."]);
plan("wonder:hanging_pillar", ["A pillar hanging from the sky by nothing. Do not think about it too hard."]);
plan("wonder:crystal_grove", ["A grove of crystal, humming. The light breaks into small colours and sits on the ground."]);
plan("wonder:giant_mushrooms", ["Mushrooms taller than houses. Every cap is a roof and every stem is a porch."]);
plan("wonder:sinkhole_garden", ["A garden in a sinkhole. The ground fell, and the plants moved in at once."]);
plan("wonder:tree_city", ["A city in the branches. Everyone is out of sight, and you can feel them being polite."]);
plan("wonder:door_tree", ["A tree with a door. The door is closed, and a very small lamp burns behind it."]);
plan("wonder:lighthouse", ["A lighthouse. It looks after the dark so nobody else has to, and it has been doing it for ages."]);
plan("wonder:smoke_stack", ["A smoke stack, tall and cold. A hundred years of work went up through it."]);
plan("wonder:giants_chair", SEAT_LINES.old);
plan("wonder:orrery", ["An orrery. Brass rings, a small sun, and a world that goes round it slightly late.", "The little sun gives off light. The whole thing runs on patience."], {chain: true});
plan("wonder:plunge_falls", ["A fall into a deep round pool. The stream goes over the edge in one piece and lands with a sound like a door closing."]);
plan("wonder:ribbon_fall", ["One thin line of water down a needle of rock. It is so high that the bottom of it is mist before it lands."]);
plan("wonder:cascade", ["A cascade: four shelves, and the water takes each one in turn. Nobody has ever heard it hurry."]);
plan("wonder:curtain_falls", ["A curtain of water, wide as a barn door, and a dry room behind it. Walk in at the side. Somebody liked having the water between them and the road."]);
plan("wonder:rapids", ["Rapids. The water runs down steps, white at every edge, and takes anything that floats with it. A boat goes in fast, and a swimmer goes in faster."]);
plan("wonder:standing_stones", ["Standing stones, in a ring. Everyone who comes here goes quiet at the same moment, which is a sort of answer."]);

/* ---------------- vaults ---------------- */
plan("vault:crypt", ["A crypt. Everyone here is resting, and you are being rude by being awake."]);
plan("vault:flooded", ["A flooded vault. The water is clear and very cold, and it has taken over the doors."]);
plan("vault:spire", ["A spire over a vault. It stands for a lot of stairs and a few locked rooms."]);
plan("vault:mine", ["An old mine vault. Whatever they dug for, they kept the best of it somewhere down here."]);
plan("vault:colonnade", ["A colonnade. The pillars march into the dark, and it is clear that someone wanted you to be impressed."]);
plan("vault:court", ["A court under the ground. Somebody sat in judgement here, and the chairs are still in rows."]);
plan("vault:gatehouse", ["A gatehouse. The gate is the point of the whole place, and it is thicker than it needs to be."]);

/* ---------------- working places ---------------- */
plan("works:windmill_farm", ["A windmill farm. The sails turn at a pace that suits them, and the whole place hums with grain."]);
plan("works:watermill", ["A watermill. The wheel is patient, and so is the flour."]);
plan("works:workshop", ["A steam workshop. There are more gauges than anyone can read, and every one is nearly right."]);
plan("works:quarry", ["A quarry. A hill that was taken out one block at a time, and left in a tidy hole."]);
plan("works:harbour", ["A working harbour. Boats come in, boats go out, and the cranes pretend not to notice."]);

/* ---------------- wizard towers and quiet scenes ---------------- */
plan("wizard:wizard_ossian", ["Ossian's tower leans, and Ossian says it always has. The moss on it is hard to tell from the stone."]);
plan("wizard:wizard_ysolde", ["Ysolde's observatory. Brass, glass and a sky that comes in through the roof."]);
plan("wizard:wizard_pip", ["Pip's mushroom house. It is warm in a way a house made of mushroom should not be."]);
plan("wizard:wizard_sabra", ["Sabra's kiln house. The glass in the windows is cooked a colour at a time, and each one has a name."]);

/* ---------------- the sky islands ---------------- */
where("skyisland", (t, game) => islandAt(game.world.terrain, t) !== null, [
  "A little town on an island in the sky. Everyone here is used to the wind, and nobody thinks of it as high.",
  {text: "The sun sets here a few seconds later than it does below, and the people on the island have an opinion about that.", when: {time: "dusk"}},
  "Look over the edge and the ground looks like a painting of the ground.",
]);

/* ---------------- creatures ---------------- */
mob("fluffback", ["A fluffback. It stares at you and chews, and has opinions it will never share."]);
mob("puddlehop", ["A puddlehop. It hops into every puddle and takes the whole day for it."]);
mob("waddler", ["A waddler. It is walking very fast toward something and will not say what."]);
mob("glowmoth", ["A glowmoth. It carries its own small lamp and is very proud."]);
mob("mite", ["A slag mite. It hisses at you and a bit of heat comes off it."]);
mob("sporeling", ["A sporeling. It is part walking mushroom, part bad mood."]);
mob("boulderback", ["A boulderback. It is a rock until you disturb it, and then it is a very big rock."]);
mob("nightkite", ["A nightkite, a flat dark shape. It watches from a long way up."]);
mob("dog", ["A dog. It is happy to see you, and you are happy to be seen."]);
mob("cat", ["A cat. It has decided you are a fine bit of furniture."]);
mob("sheep", ["A sheep. It looks back at you, chewing, with a calm that you envy."]);
mob("goat", ["A goat. It is thinking about the roof of something."]);
mob("horse", ["A horse. It is bigger than it looks from a distance, and kinder."]);
mob("deer", ["A deer. It has already decided to leave and is being polite about it."]);
mob("finch", ["A finch, singing the same three notes over, as if getting them right."]);
mob("fish", ["A fish. It is going somewhere cool and quiet."]);
mob("butterfly", ["A butterfly. It lands once and thinks the better of it."]);
mob("firefly", ["A firefly. A very small lamp, going on and off like a thought."]);
mob("glowsnail", ["A glowsnail. It leaves a light on the ground as it goes, like a candle burning at both ends."]);
mob("puffcap", ["A puffcap. It puffs when it is surprised, and it is often surprised."]);
mob("mycelid", ["A mycelid. A thing of thread and cap, and it is looking at you with all of it."]);
mob("sporedrifter", ["A sporedrifter. It floats where the air takes it, and the air is in no hurry."]);
mob("glintswarm", ["A glintswarm. A hundred small bright things, moving like one nervous idea."]);
mob("geodebrute", ["A geode brute. It is rough outside and, if you could get in, glittering."]);
mob("prismeye", ["A prism eye. It sees the world in colours you have not seen yet."]);
mob("shardhopper", ["A shardhopper. It is all points, and all of them want to be somewhere else."]);
mob("hollowarmor", ["An empty suit of armour, walking. Nobody is in it, and it has been told to stay."]);
mob("cellghost", ["A ghost from the cells. It has the look of someone waiting for an answer."]);
mob("chestmimic", ["A chest that is not a chest. Its lid is a mouth, and it has not eaten for a while."]);
mob("pagefly", ["A pagefly, made of loose leaves. It is in a flap about a thing it will not say."]);
mob("jailer", ["A jailer. It looks after the keys and has become one of them."]);
mob("wickimp", ["A wickimp, a small flame with legs. It is not a good flame."]);
mob("gloombat", ["A gloombat. It hangs in the dark and is mostly a rumour."]);
mob("vampire_thrall", ["A vampire thrall. It does what it is told, and so far it has been told nothing good."]);
mob("vampire", ["A vampire. It is polite until you hold up a lamp."]);
mob("vampire_lord", ["The Vampire Lord. A crown, a long cape and a grudge against the morning."]);
mob("zombie", ["A zombie. It shuffles toward you as if it has all night, and it does, but not the morning."]);
mob("mudmaw", ["A mudmaw. A mouth in the mud, and the rest of it is a plan."]);
mob("dripfang", ["A dripfang. Tooth, water and a very long wait."]);
mob("magmaleaper", ["A magmaleaper. It jumps from hot place to hot place and looks very much at home."]);
mob("cavefin", ["A cavefin. It swims in the dark water as if it owned the dark, which it does."]);
mob("snarevine", ["A snarevine. A plant that has learned to hold on, and is holding on."]);
mob("sentinel", ["A sentinel. It has watched this place for a very long time, and nobody has thanked it."]);
mob("wardrone", ["A wardrone. It hums and goes round and round and round, on guard."]);
mob("vesper", ["Vesper, the Lampless Regent. A crown, a cold coat and a long sulk."]);
mob("mycora", ["Mycora, the brood mother. She is damp and old and has a great many children."]);
mob("geodeheart", ["The Geode Heart. It beats slowly, and each beat makes a colour."]);
// the sea folk of single seas (bestiary/seafolk.js)
mob("stingray", ["A stingray. It lies flat on the sand and pretends to be sand. It is good at it."]);
mob("flyingfish", ["A flying fish. It heard about the air and went to see for itself."]);
mob("seal", ["A seal. It came up to look at you and is in no hurry to stop looking."]);
mob("otter", ["A sea otter. It floats on its back with a shell on its chest and nothing on its mind."]);
mob("anglerfish", ["An anglerfish. The small light is a lure. It is kind of you to be curious, but do not follow it."]);
mob("narwhal", ["A narwhal. The long tusk is a tooth, and it carries it with great calm."]);
mob("whiskerfish", ["A whiskerfish. It feels its way along the bottom of the brown water, and it is shy about it."]);
