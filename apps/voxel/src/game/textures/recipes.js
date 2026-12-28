/**
 * The recipe table: which painter draws which tile name. Family files export plain painters (tile, colour, rng, name); this
 * file only wires names to them, so adding a tile is one line here and one colour in palette.js.
 */
import * as built from "./built.js";
import * as gems from "./gems.js";
import * as ground from "./ground.js";
import * as plants from "./plants.js";
import * as wood from "./wood.js";
import {mix} from "./color.js";
import {baseColor} from "./palette.js";
import {lightTileRecipes} from "../light/tiles.js";
import {elevatorTileRecipes} from "../elevator/tiles.js";
import {gateTileRecipes} from "../gates/tiles.js";
import {natureTileRecipes} from "../nature/tiles.js";
import {biomes2TileRecipes} from "../biomes2/tiles.js";
import {lowTideTileRecipes} from "../worlds/lowtide/tiles.js";
import {cinderTileRecipes} from "../worlds/cinder/tiles.js";
import {amateriaTileRecipes} from "../worlds/amateria/tiles.js";
import {meteorTileRecipes} from "../meteors/tiles.js";
import {blightTileRecipes} from "../plague/blockdefs.js";
import {benchTileRecipes} from "../weapons/bench.js";
import {fossilTileRecipes} from "../dinosaurs/fossils.js";
import {ageTileRecipes} from "../ages/tiles.js";
import {undermereTileRecipes} from "../vast/undermere/tiles.js";
import {railTileRecipes} from "../rails/tiles.js";
import {furnitureTileRecipes} from "../furniture/tiles.js";
import {doorTileRecipes} from "../doors/tiles.js";
import {materialTileRecipes} from "../doors/materials.js";
import {shapeTileRecipes} from "../shapes/tiles.js";
import {militaryTileRecipes} from "../military/tiles.js";
import {produceTileRecipes} from "../produce/tiles.js";
import {sundryTileRecipes} from "../sundries/tiles.js";
import {keepTileRecipes} from "../gaps/keeps/tiles.js";
import {townBoardTileRecipes} from "../shops/boardblock.js";
import {bowlTileRecipes} from "../leisure/bowlblocks.js";
import {poolTileRecipes} from "../leisure/poolblocks.js";
import {realismTileRecipes} from "../realism/tiles.js";
import {labTileRecipes} from "../testlab/tiles.js";
import {signalTileRecipes} from "../signals/tiles.js";
import {deepTileRecipes} from "../deep/tiles.js";
import {fossilSiteTileRecipes} from "../deep/biomes/fossil_tiles.js";
import {liminalTileRecipes} from "../liminal/tiles.js";
import {spaceTileRecipes} from "../space/tiles.js";
import {radiationTileRecipes} from "../space/radblocks.js";
import {siteTileRecipes} from "../space/moonsiteblocks.js";
import {dungeonTileRecipes} from "../dungeons/tiles.js";
import {larderTileRecipes} from "../gaps/larder/tiles.js";
import {giantTileRecipes} from "../giants/tiles.js";
import {gardenTileRecipes} from "../garden/tiles.js";
import {cabinetTileRecipes} from "../arcade/tiles.js";

const WOODS = ["oak", "pine", "cloud", "bog"];
/** Material ([metal, smooth], Pixmap.material) of the flecks in a metal ore and in a gem ore: the fleck glints, the rock around it stays matt. */
const METAL_FLECK = [1, 0.7], GEM_FLECK = [0, 0.9];
const COLORS = ["white", "gray", "black", "red", "orange", "yellow", "green", "teal", "blue", "purple", "pink"];
/** Torch sticks are dark on purpose: a lit tile glows where its texels are bright (shaders/chunk.js EMIT_MASK_FROM..TO), so a light brown stick glowed orange and hid the flame. */
const IRON_TORCH_STICK = [58, 74, 90];

/**
 * Command (allocates). Builds the recipe table.
 *
 * @returns {Record<string, Function>} tile name to painter (tile, colour, rng, name)
 */
export function buildRecipes() {
  const R = {};
  const add = (names, fn) => { for (const n of names) { if (R[n]) throw new Error(`textures: duplicate recipe ${n}`); R[n] = fn; } };

  add(["stone"], ground.stone); add(["rubble"], ground.rubble); add(["gravel"], ground.gravel); add(["deepstone"], ground.deepstone);
  add(["basalt"], ground.basalt); add(["chalk"], ground.chalk); add(["slate"], ground.slate); add(["rustrock"], ground.rustrock);
  add(["mesa_orange", "mesa_cream", "mesa_brown"], ground.mesa); add(["slagrock"], ground.slagrock); add(["mossstone"], ground.mossstone);
  add(["bedrock"], ground.bedrock); add(["polished"], ground.polished); add(["pillar_side"], ground.pillarSide); add(["pillar_top"], ground.pillarTop);
  add(["stalactite"], ground.stalactite); add(["stalactite_tip"], ground.stalactiteTip); add(["hive"], ground.hive);
  for (const [name, look] of Object.entries(ground.BRICK_LOOKS)) add([name], (t, c, r) => ground.bricks(t, c, r, look));
  add(["mossy_brick"], ground.mossyBrick);
  add(["dirt"], ground.dirt); add(["mud"], ground.mud); add(["clay"], ground.clay); add(["sand", "redsand"], ground.sand); add(["salt"], ground.salt);
  add(["snow"], ground.snow); add(["packedsnow"], ground.packedsnow); add(["peat"], ground.peat);
  add(["grass_top"], ground.grassTop); add(["grass_side"], ground.grassSide); add(["snowdirt_side"], ground.snowdirtSide);
  add(["sporeturf_top"], ground.sporeturfTop); add(["sporeturf_side"], ground.sporeturfSide);
  add(["glowturf_top"], ground.glowturfTop); add(["glowturf_side"], ground.glowturfSide);
  add(["bone_side"], ground.boneSide); add(["bone_top"], (t, c, r) => ground.ringTop(t, r, c, mix(c, [120, 100, 80], 0.35)));

  add(["coal_ore"], (t, c, r) => gems.ore(t, c, r, {blobs: 4, size: 1.7}));
  add(["copper_ore"], (t, c, r) => gems.ore(t, c, r, {blobs: 4, size: 1.6, flecks: METAL_FLECK}));
  add(["iron_ore"], (t, c, r) => gems.ore(t, c, r, {blobs: 4, size: 1.6, flecks: METAL_FLECK}));
  add(["sunstone_ore"], (t, c, r) => gems.ore(t, c, r, {blobs: 4, size: 1.8, halo: 0.25, flecks: GEM_FLECK}));
  add(["frostgem_ore"], (t, c, r) => gems.ore(t, c, r, {blobs: 4, size: 1.8, halo: 0.25, flecks: GEM_FLECK}));
  add(["crystal_amber", "crystal_teal", "crystal_rose"], gems.crystal); add(["spike_amber", "spike_teal", "spike_rose"], gems.spike);
  add(["water"], gems.water); add(["lava"], gems.lava); add(["ice"], gems.ice);
  add(["glass"], (t, c, r) => gems.glass(t, c, r));
  add(["glass_red", "glass_blue", "glass_green", "glass_amber"], gems.tintedGlass); add(["glimmer_plank"], gems.glimmerPlank);

  add(["tallgrass"], plants.tallgrass); add(["fern"], plants.fern); add(["reed"], plants.reed); add(["dry_brush"], plants.dryBrush);
  for (const k of ["sunpoppy", "bluebell", "pinkwhorl", "frostbloom", "emberlily"]) add([`flower_${k}`], (t, c, r) => plants.flower(t, c, r, k));
  add(["toadcap"], (t, c, r) => plants.mushroom(t, c, r, [246, 236, 220])); add(["glowcap"], (t, c, r) => plants.mushroom(t, c, r, [226, 248, 242], [166, 214, 202]));
  add(["berry_bush"], plants.berryBush); add(["bogbulb"], plants.bogbulb); add(["sprout_a"], (t, c, r) => plants.sprout(t, c, r, false));
  add(["sprout_b"], (t, c, r) => plants.sprout(t, c, r, true)); add(["spikepost_side"], plants.spikepostSide); add(["spikepost_top"], plants.spikepostTop);
  add(["dangler"], plants.dangler); add(["hangvine"], plants.hangvine); add(["web"], plants.web);

  for (const w of WOODS) {
    add([`${w}_log_side`], (t, c, r) => wood.bark(t, c, r, w, baseColor("bog_leaves")));
    add([`${w}_log_top`], (t, c, r) => ground.ringTop(t, r, c, baseColor(`${w}_log_side`)));
    add([`${w}_planks`], wood.planks); add([`${w}_leaves`], (t, c, r) => wood.leaves(t, c, r, {style: w === "oak" || w === "cloud" ? "oak" : w}));
  }
  add(["ember_leaves"], (t, c, r) => wood.leaves(t, c, r, {style: "ember"})); add(["blossom_leaves"], (t, c, r) => wood.leaves(t, c, r, {style: "blossom"}));
  add(["cap_red"], (t, c, r) => wood.capBlock(t, c, r, false)); add(["cap_glow"], (t, c, r) => wood.capBlock(t, c, r, true));
  add(["cap_stem_side"], wood.stemSide); add(["cap_stem_top"], (t, c, r) => ground.ringTop(t, r, c, mix(c, [150, 130, 110], 0.4)));
  add(["thatch"], wood.thatch); add(["shingle_red", "shingle_blue", "shingle_green"], wood.shingle);
  for (const k of COLORS) { add([`fluff_${k}`], wood.fluff); add([`plaster_${k}`], wood.plaster); }

  add(["bookshelf"], built.bookshelf); add(["barrel_side"], built.barrelSide); add(["barrel_top"], (t, c, r) => built.barrelTop(t, c, r));
  add(["lumen"], (t, c, r) => built.lamp(t, c, r, [180, 150, 80])); add(["moonlamp"], (t, c, r) => built.lamp(t, c, r, [110, 124, 160]));
  add(["emberlamp"], (t, c, r) => built.lamp(t, c, r, [120, 64, 40]));
  add(["lantern"], built.lantern); add(["campfire_top"], built.campfireTop); add(["campfire_side"], built.campfireSide);
  add(["torch_side"], (t, c, r) => built.torchSide(t, c, r)); add(["torch_top"], built.torchTop);
  add(["torch_blue_side"], (t, c, r) => built.torchSide(t, c, r, IRON_TORCH_STICK)); add(["torch_blue_top"], built.torchTop);
  add(["rope"], built.rope); add(["cage_bars"], built.cageBars); add(["ladder"], built.ladder); add(["door"], built.door);
  add(["workbench_top"], built.workbenchTop); add(["workbench_side"], built.workbenchSide);
  add(["kiln_side"], built.kilnSide); add(["kiln_top"], built.kilnTop); add(["forge_side"], built.forgeSide); add(["forge_top"], built.forgeTop);
  add(["crate_side"], (t, c, r) => built.crate(t, c, r, true)); add(["crate_top"], (t, c, r) => built.crate(t, c, r, false));
  add(["cot_top"], built.cotTop); add(["cot_side"], built.cotSide); add(["spring_top"], built.springTop); add(["spring_side"], built.springSide);
  add(["zip_side"], built.zipSide); add(["zip_top"], built.zipTop); add(["keg_side"], built.kegSide); add(["keg_top"], built.kegTop);
  add(["bridge_plank"], built.bridgePlank);
  for (const [name, paint] of Object.entries(lightTileRecipes())) add([name], paint); // light parts (light/tiles.js)
  for (const [name, paint] of Object.entries(natureTileRecipes(R))) add([name], paint); // nature blocks (nature/tiles.js)
  for (const [name, paint] of Object.entries(biomes2TileRecipes())) add([name], paint); // biomes and enemies (biomes2/tiles.js)
  for (const [name, paint] of Object.entries(ageTileRecipes())) add([name], paint); // the Ages (ages/tiles.js)
  for (const [name, paint] of Object.entries(lowTideTileRecipes())) add([name], paint); // Low Tide (worlds/lowtide/tiles.js)
  for (const [name, paint] of Object.entries(cinderTileRecipes())) add([name], paint); // the Cinderlands (worlds/cinder/tiles.js)
  for (const [name, paint] of Object.entries(amateriaTileRecipes())) add([name], paint); // Amateria (worlds/amateria/tiles.js)
  for (const [name, paint] of Object.entries(meteorTileRecipes())) add([name], paint); // the Asteroid Chunk (meteors/tiles.js)
  for (const [name, paint] of Object.entries(blightTileRecipes())) add([name], paint); // the blight (plague/blockdefs.js)
  for (const [name, paint] of Object.entries(benchTileRecipes())) add([name], paint); // the Gunsmith Bench (weapons/bench.js)
  for (const [name, paint] of Object.entries(fossilTileRecipes())) add([name], paint); // the fossil blocks (dinosaurs/fossils.js)
  for (const [name, paint] of Object.entries(undermereTileRecipes())) add([name], paint); // Undermere: the Wickfolk script, supper, tokens, the Heart (vast/undermere/tiles.js)
  for (const [name, paint] of Object.entries(railTileRecipes())) add([name], paint); // rails (rails/tiles.js)
  for (const [name, paint] of Object.entries(furnitureTileRecipes())) add([name], paint); // furniture (furniture/tiles.js)
  for (const [name, paint] of Object.entries(doorTileRecipes())) add([name], paint); // doors (doors/tiles.js)
  for (const [name, paint] of Object.entries(materialTileRecipes())) add([name], paint); // walls and floors of the palettes (doors/materials.js)
  for (const [name, paint] of Object.entries(shapeTileRecipes(R))) add([name], paint); // block shapes (shapes/tiles.js)
  for (const [name, paint] of Object.entries(militaryTileRecipes())) add([name], paint); // sandbags, crates, razor wire (military/tiles.js)
  for (const [name, paint] of Object.entries(realismTileRecipes())) add([name], paint); // campfire, locker lids (realism/tiles.js)
  for (const [name, paint] of Object.entries(produceTileRecipes())) add([name], paint); // melon, pumpkin, hay, furrows, crops (produce/tiles.js)
  for (const [name, paint] of Object.entries(sundryTileRecipes())) add([name], paint); // workstations, cave growths, copper, trophies, glaze (sundries/tiles.js)
  for (const [name, paint] of Object.entries(labTileRecipes())) add([name], paint); // test facility panels, glass, devices (testlab/tiles.js)
  for (const [name, paint] of Object.entries(signalTileRecipes())) add([name], paint); // signal parts, scaffolding, concrete, pot (signals/tiles.js)
  for (const [name, paint] of Object.entries(fossilSiteTileRecipes())) add([name], paint); // the dig site of the Fossil Gallery (deep/biomes/fossil_tiles.js)
  for (const [name, paint] of Object.entries(deepTileRecipes())) add([name], paint); // cinder glass and ash of the underworld (deep/tiles.js)
  for (const [name, paint] of Object.entries(liminalTileRecipes())) add([name], paint); // the Yellow Rooms and the dead mall (liminal/tiles.js)
  for (const [name, paint] of Object.entries(spaceTileRecipes())) add([name], paint); // the belt: moon dust, finds, ship parts, book tops (space/tiles.js)
  for (const [name, paint] of Object.entries(radiationTileRecipes())) add([name], paint); // the Radiation Shield (space/radblocks.js)
  for (const [name, paint] of Object.entries(siteTileRecipes())) add([name], paint); // the Moon's hardware sites: foil, lander and radiator panels, solar cells, the hatch (space/moonsiteblocks.js)
  for (const [name, paint] of Object.entries(dungeonTileRecipes())) add([name], paint); // temple walls, trap tiles, relic case, chests (dungeons/tiles.js)
  for (const [name, paint] of Object.entries(larderTileRecipes())) add([name], paint); // carrot and potato plants, wet soil, cake (gaps/larder/tiles.js)
  for (const [name, paint] of Object.entries(giantTileRecipes())) add([name], paint); // beanstalk, cloud block, harp (giants/tiles.js)
  for (const [name, paint] of Object.entries(gardenTileRecipes())) add([name], paint); // railings, lattice, hedge, flower beds, birdbath, lamp posts (garden/tiles.js)
  for (const [name, paint] of Object.entries(elevatorTileRecipes())) add([name], paint); // lift rail, car plate, console and doors (elevator/tiles.js)
  for (const [name, paint] of Object.entries(gateTileRecipes())) add([name], paint); // gate ring and dialer (gates/tiles.js)
  for (const [name, paint] of Object.entries(townBoardTileRecipes())) add([name], paint); // the notes of the Town Board (shops/boardblock.js)
  for (const [name, paint] of Object.entries(bowlTileRecipes())) add([name], paint); // lane boards, pit, cushion, balls (leisure/bowlblocks.js)
  for (const [name, paint] of Object.entries(poolTileRecipes())) add([name], paint); // the cloth, rails and pockets of the pool table tops, and its cabinet (leisure/poolblocks.js)
  for (const [name, paint] of Object.entries(keepTileRecipes())) add([name], paint); // trash can, jukebox, mailbox, scarecrow, statue, sundial, piggy bank (gaps/keeps/tiles.js)
  for (const [name, paint] of Object.entries(cabinetTileRecipes())) add([name], paint); // the arcade cabinets: fronts with a lit screen, sides, deck, roof (arcade/tiles.js)
  return R;
}
