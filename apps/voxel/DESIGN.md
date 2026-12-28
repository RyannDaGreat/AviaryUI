# Penguin Voxel: design

A sandbox about digging, building and getting somewhere you could not get to yesterday. The world is infinite, seeded and
made of blocks. Everything in it (blocks, creatures, items, names) is original.

## Pillars

1. **The ground is interesting.** Terrain has overhangs, arches, canyons, floating islands, caverns with stalactites, lakes
   under the hills, crystal caves, glowing fungus forests and lava far down. Walking in a straight line shows something new.
2. **Every tool changes how you move.** Grapple hook, glider, zip lines, bridge rolls, a wand that makes a bridge of light,
   spring pads, a hammer that breaks 3x3. Getting across a canyon is a choice, not a wall.
3. **Guns are toys, not a power curve.** Six small guns with different feel: recoil, arc, spread, splash. None of them
   replaces a pickaxe; they make fights and digging funny.
4. **Small creatures with habits.** Gnomes live in villages and trade. Slag mites swarm out of hives near lava. Nothing is
   a plain "enemy"; each one has one trick you learn.
5. **It must feel good at 60 fps.** Greedy meshing in workers, smooth light, soft ambient occlusion, short load times, sound
   on everything you touch.

## Core loop

Look around, pick a goal that you can see (the island, the glowing cave, the gnome village), gather what you need, build or
craft the thing that gets you there, and see what you find. Survival adds hunger, health and dark places that bite.
Creative mode has flight and every block and item, for building.

## Controls

W A S D move, Space jump (double-tap Space in creative to fly), Shift sneak (never falls off an edge), R sprint (or double-tap W and hold it; Ctrl+W would close the browser tab),
mouse look, T or / chat and commands, left button mine or attack, right button place or use, wheel or 1-9 select, Q drop, E pack (inventory, crafting,
creative list), L toggle light of the held lantern, F fullscreen (there is no reload key: guns take ammo straight from the pack), right click on a
gnome to talk and trade, Tab world map readout, F3 debug, Esc menu.

## Biomes (surface)

| Name | Climate | Look | Life |
|---|---|---|---|
| Clover Flats | mild | grass, flowers, oak groves | fluffbacks, gnome villages |
| Brindle Woods | mild, wet | thick oak and cloudbark, ember leaves | fluffbacks, puddlehops |
| Needle Ridge | cool | pines, gravel, moss | gnomes, boulderbacks |
| Frostbite Shelf | cold | snow, ice, packed snow | waddlers |
| Rust Mesa | hot, dry | banded red rock, canyons, spikeposts | boulderbacks, nightkites at dusk |
| Salt Dunes | hot | sand, salt crust, dry brush | glowmoths at dusk |
| Glumbog | warm, wet | mud, bogwood, reeds, glowing bulbs | puddlehops |
| Toadcap Hollow | wet, odd | giant mushrooms, spore turf | sporelings |
| Knuckle Peaks | high | stone, snow caps, thin trees | boulderbacks |
| Gull Bay | low | water, sand, gravel | |
| Skyrafts | anywhere high | floating islands with waterfalls, blossom trees, ruins | nightkites |

Underground: Gloom Caverns (default), Drip Halls (chalk, thick with stalactites), Crystal Hollows (glowing crystals), Glowshroom
Deeps (fungus forest, hanging danglers), Ember Depths (lava lakes, basalt, slagrock, hives), underground lakes. Ores: coal,
copper, iron, sunstone (deep, orange), frostgem (cold and crystal caves).

Structures: gnome villages (round-roof houses, well, lamp posts, farm plots, paths), rope bridges across canyons, stone
towers with a spiral stair, ruins with loot crates, sky-island shrines, lava-side mite hives.

## Creatures

| Name | Behaviour | Drops |
|---|---|---|
| Gnome | wanders near its village, waves, says lines, trades (right-click), runs from fights | coins, a hat |
| Fluffback | grazes, runs when hit | chop, tufts |
| Puddlehop | frog; hops, likes water | jelly |
| Waddler | penguin; slides on snow, follows you if you hold a berry | feathers |
| Glowmoth | cave and dusk flutterer, lights its surroundings, harmless | glow dust |
| Slag mite | comes in swarms from hives, fast, bites, burns out in water | slag chunk |
| Sporeling | walking mushroom; spits spore clouds from range, keeps its distance | spore pods |
| Boulderback | big and slow; charges, stomps, knocks you back; only hurts if it connects | rubble, ore |
| Nightkite | flies at night, dives once, retreats | feathers, hide |

Each has health, a short sound set and a drop table.

## Items

- Pickaxe, hatchet, spade in six materials: wood, rubble, copper, iron, slag, frostgem (speed and what ore each can mine).
  Swords. Mallets (3x3). Armour (hide, copper, iron, slag) and a lamp cap that lights the way.
- Guns: Pebble Pistol, Spore Popper (shotgun, kicks hard), Bolt Slinger (pierces), Cinder Cannon (blows holes, throws you back),
  Frost Spitter (freezes water into ice, slows), Zap Coil (arcs between targets).
- Gadgets: Reel Hook, Leaf Glider, Zip Handle and Zip Posts, Bridge Roll, Glimmer Wand (a bridge of light that fades),
  Hand Lantern, Glow Sticks, Pointer (points home), Fuse Lighter, Pails (carry water and lava), Blast Keg.
- Blocks: about 300, including slabs and stairs in 18 materials, 11 colours of fluff and plaster, tinted glass, lamps,
  torches, ladders, doors, fences, ropes, bridge planks, spring pads, crates, a cot, a workbench, a kiln and a forge.

## Progression

Punch a tree, make planks, a workbench and a wooden pickaxe. Rubble makes the next pickaxe, coal and copper start the kiln,
copper gives light (a lamp cap) and the first gun. Iron opens sunstone and frostgem. Slag chunks from mites make slag
steel at the forge. Each tier mines faster and reaches a deeper thing. Nothing is a number you have to grind: each step
makes a place reachable.

## Engine notes

- Chunk columns 16 x 128 x 16. Terrain is a pure function of (seed, x, y, z), so the world is the same everywhere and the save
  file holds only the seed and the blocks you changed.
- Workers generate columns, light them (sky and block light flood fill) and mesh them with greedy meshing, smooth light and
  ambient occlusion. The main thread keeps blocks for physics, picking and editing.
- Texture array with repeat wrap for merged quads; one shader handles light, fog, day and night, water and lava.
- Liquids flow by level; sand and gravel fall; torches, ladders and plants break when the support goes.
