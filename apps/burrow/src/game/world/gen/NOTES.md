# World generator notes

Entry: `generateWorld({seed, size = "standard", width, height, onProgress}) -> World` in `index.js`. Pure JS, deterministic (rng.js and noise.js only;
no Math.random, Date, sin, cos, exp, pow). Each stage gets its own sub-seed `hashString(stageName) ^ seed`, so tuning one stage does not shift the others.
Standard (4200 x 1200) takes about 1 s in Node, Large about 2 s, Tiny about 0.3 s.
`onProgress(stageIndex, stageCount, label, fraction)` fires about 270 times in Standard.

## Stages (DESIGN order)

| # | Label | File | Does |
|---|-------|------|------|
| 1 | Shaping terrain | terrain.js | biome layout, height map (hills, bumps, dunes, mountains, valleys), shores and ocean, pond sites, slope limiter (step <= 3) |
| 2 | Filling layers | fill.js | soil per biome, stone, deepstone, blobs of dirt/clay/ice, soil mixing at borders, walls, wandering soil/cavern line (STRATA_AMP) |
| 3 | Carving caves | caves.js | worm tunnels (3 depth bands, branching), CA pockets and grand halls, vertical shafts, surface entrances and ravines, stalactites |
| 4 | Filling lakes and pools | lakes.js, basin.js | ocean, surface ponds, `pool` structures, underground water lakes, lava lakes below the Glimmerdeep line (flood fill at one level) |
| 5 | Growing ore veins | ores.js | copper, ferrite, silvane, aurel, coal, six gems, by depth |
| 6 | Building underground biomes | biomes_underground.js, amberhive.js | glowcap hollows, frost caverns (rimesteel), sand caverns (traps, ruins), Amberhive (hivesteel, queen chamber) |
| 7 | Carving Cinderdeep | cinderdeep.js | ash/cinder/ember rock band, open caverns, lava sea, ash islands, Warden's hall, ember ruins, emberite |
| 8 | Floating sky islands | sky.js | cloud/grass lens islands, lakes, skywood aeries with chest, cloud steps |
| 9 | Building structures | structures.js, vault.js, cabin.js, mineshaft.js, shrine.js | vaults (with Sovereign hall), cabins, mineshafts, shrines |
| 10 | Settling liquids | liquids.js | removes liquid in solids, mix reactions (lava+water basalt, sunsap+water amberstone, sunsap+lava cinder), drains anything that could flow |
| 11 | Growing trees and plants | flora.js | trees (`growTree`), grass, flowers, herbs, shells and kelp, cave vines and moss, glowcaps, heart and star crystals |
| 12 | Stocking chests | chests.js | scatter chests in caves by depth/biome, fill every chest through `rollLoot(table, rng)` |
| 13 | Choosing spawn and polishing | polish.js, walk.js | walkway repair, spawn, slopes and half blocks, `meta.surface`, `meta.spawn` |

Shared helpers: context.js (ctx, layers, progress ticker), grid.js (tile LUTs, `placeChest`, `carveDisk`, reserved rectangles), rooms.js (`putObject`, `boxRoom`, `paint`),
tunnels.js, zones.js (organic zone shapes), walk.js (`nextStep`, `naturalGround`, `repairWalkway`).
Other files: `../trees.js` (`growTree`, `canGrowTree`, `treeKindForSoil`), `../biomes.js` (`biomeAt`, `BIOME_TAGS`).

## world.meta

`name`, `seed`, `spawn {x, y}` (air cell the player stands in; solid ground below, 3 free cells above), `surface[x]` (top solid y per column below the sky band),
`surfaceBiomes [{key, x0, x1}]` (shore, meadow, then dunes/frost/bog in seeded order, shore),
`zones [{key, x0, y0, x1, y1}]` (glowcap, frost_caverns, sand_caverns, amberhive, vault),
`structures [{kind, x, y, w, h}]` (vault, cabin, mineshaft, shrine, aerie, pool, hall, sovereign_altar),
`bossSites {warden_hall, sovereign_altar, amberhive_queen: {x, y}}`, `skyIslands [{x, y, w, h}]`,
`layers {sky0, sky1, surface, dirt, cavern, deep, cinder}` (rows, scaled by world height),
`flags {reshaped, walkwayRaised}` (counts, for the test and curiosity).
Ember-brick and sandstone ruins and shrine chests are not in `structures`; their chests are in `world.chests`.

## Tuning knobs (named constants at the top of each file)

- terrain.js: `HILL_AMP`, `BUMP_AMP`, `DUNE_AMP`, `MOUNTAIN_SPACING`, `MOUNTAIN_HEIGHT_MAX`, `VALLEY_*`, `MAX_STEP`, `SHORE_FRACTION`, `OCEAN_DEPTH`, `POND_SPECS`.
- fill.js: `STRATA_AMP` (wobble of the dirt/stone line), blob frequencies and thresholds.
- caves.js: `ANGULAR_LIMIT`, turn rates, `MAX_GENERATION`, `RAVINE_*`.
- ores.js: ORES table (`density` per million cells, `size`, depth range). Zone ores: `RIMESTEEL_DENSITY`, `HIVESTEEL_DENSITY`, `EMBERITE_DENSITY`.
- amberhive.js: `LATTICE_*`, `CHAMBER_*`, `QUEEN_*`. cinderdeep.js: lava sea depth, `HALL_*`, shaft count. sky.js: `ISLAND_SPACING`, `WIDTH`.
- flora.js: heart crystals area/120000 (42 in Standard), star crystals area/250000.
- walk.js: `MAX_WALK_STEP`, `MAX_JUMP_GAP` (also read by the test).

## Test

`node tests/worldgen.mjs [seed]` from `apps/burrow` (`npm run test:worldgen`). Writes PNGs to `agents/.scratchpad/burrow/worldgen/` (overview plus spawn, vault, amberhive, cinderdeep, skyisland, mineshaft windows).

## Needs

- Loot: `data/loot.js` must define tables `chest_wood chest_cave chest_bog chest_buried chest_mine chest_sand chest_frozen chest_hive chest_sky chest_vault chest_cinder`; `rollLoot` must return at most 40 stacks `{id, n}`.
- No new tiles or walls are needed. Workarounds: no wells (no tile for them), spindle cactus has no canopy, sandstone/ember ruins are plain boxes.
- Open question for the game: the Amberhive reads as a lattice of chambers joined by tunnels; if a different look is wanted, change `LATTICE_*` and `CHAMBER_*`.
