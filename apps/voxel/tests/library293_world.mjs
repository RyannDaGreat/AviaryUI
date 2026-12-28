// The Sunken Library in the sample world (deep/biomes/sunken_library.js): it is generated, its Librarian stands at the Circulation Desk with two guards and sells books at the
// price the owner's trade window must explain, its pit holds the Archivist's chest, and its shelves hold Tome Shelves.
// Run: node tests/library293_world.mjs     Exit code 1 when a check fails.
import {BIOMES} from "../src/game/deep/biomes/index.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {ID, blocks} from "../src/game/blocks.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {CS} from "../src/game/constants.js";
import {SHOPS, tradesFor} from "../src/game/trades.js";
import {shortText} from "../src/game/tradetext.js";
import {CIRCULATION} from "../src/game/deep/biomes/library_props.js";
import {G0, floorY} from "../src/game/deep/biomes/library_layout.js";
import {warpFor, warpedOrigin} from "../src/game/deep/biomes/field.js";
import {blobsOfBiome} from "../src/game/deep/biomes/index.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const gen = createTerrain("penguin"), world = new GenWorld(gen), biome = BIOMES.find(b => b.id === "sunken_library"), code = BIOMES.indexOf(biome) + 1;
const spot = findBiomeSpot(gen, 0, 0, biome);
check("the library has a Places spot", !!spot);
const blob = blobsOfBiome(gen.seed, code, spot.x, spot.z, 1)[0], [fx, fz] = warpedOrigin(warpFor(gen.seed), blob.x, blob.z), ox = Math.floor(fx), oz = Math.floor(fz), mid = Math.round(blob.y);
const cell = (dx, ry, dz) => blocks[world.getBlock(ox + dx, mid + ry, oz + dz)].key;

check("the Circulation Desk stands on the first floor", CIRCULATION.desks.every(([dx, dz]) => cell(dx, floorY(CIRCULATION.floor), dz) === "desk_oak"));
check("the Archivist's chest lies in the pit", cell(0, G0 - 6, 0) === "hoard_chest");
check("the pit is under water", cell(0, G0, 0).startsWith("water"), cell(0, G0, 0));
check("the first floor is dry", cell(-21, floorY(1), -9) === "air");

const [lx, lz] = CIRCULATION.librarian, wx = ox + lx, wz = oz + lz, y = mid + floorY(CIRCULATION.floor), spawns = gen.generateDeep(Math.floor(wx / CS), Math.floor(wz / CS), Math.floor((y - 8) / CS) * CS, Math.floor((y + 8) / CS) * CS + CS).spawns;
const staff = spawns.filter(s => s.folk?.nook === "sunken_library");
check("a librarian stands at the desk", staff.some(s => s.shop === "folk_librarian" && s.x === wx && s.y === y && s.z === wz), JSON.stringify(staff));
check("two guards stand by it", staff.filter(s => s.guard).length === 2);

const offers = tradesFor(1, "folk_librarian"), book = offers.find(o => o.get[0] === "tome_recipes_hand");
check("the librarian sells a recipe book for twelve coins", book && book.give[0] === "gnome_coin" && book.give[1] === 12, JSON.stringify(book));
check("with no coins the trade window says the price and what is missing", shortText("gnome_coin", 12, 0).includes("Costs 12") && shortText("gnome_coin", 12, 0).includes("need 12 more"));
check("the librarian buys paper and ink", offers.some(o => o.give[0] === "paper") && offers.some(o => o.give[0] === "ink"));
check("the shop is a folk shop with a tunic", SHOPS.folk_librarian?.special && SHOPS.folk_librarian.tunic);

let tome = 0, plain = 0;
for (let dz = -30; dz <= 30; dz++) for (let dx = -30; dx <= 30; dx++) for (let ry = floorY(1); ry <= floorY(1) + 4; ry++) { const k = cell(dx, ry, dz); if (k === "tome_shelf") tome++; else if (k === "bookshelf") plain++; }
check("the shelves hold Tome Shelves among the books", tome > 20 && plain > 100, `${tome} tome shelves, ${plain} plain`);

console.log(failed ? `${failed} checks FAILED` : "all library world checks passed");
process.exit(failed ? 1 : 0);
