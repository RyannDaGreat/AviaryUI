# Voxel systems map

One page: which system owns each concept in `apps/voxel/src/game/`. Before you add a system, find its row here and extend the owner.
Do not build a parallel one. The full audit and the plan to merge the duplicates are in `agents/reports/unify-263.md`.

**The rule: far away it may be drawn, up close it is the real thing, and it is the same thing.** Anything that looks like a ship, a
person or a machine must turn into the real object (an Assembly, a mob, real blocks) before the player can reach it, and back when the
player leaves. A drawn-only thing that the player can walk or fly up to is a bug.

| Concept | Owner (extend this) | Duplicates to avoid or migrate (see unify-263) |
|---|---|---|
| Blocks and items | `blocks.js`, `items.js` (ids are APPEND-ONLY: add at the end, never reorder or remove) | none: feeders call in a fixed order |
| Item names and text | `itemnames.js` (display names), `descriptions.js` (desc), `describe.js` (tooltips) | text in item options, `RULES`, heal/hunger fields |
| Prices and shops | `trades.js` (planned: one `value.js` for every shop) | `military/shops.js`, `furniture/shops.js VALUE_OF`, `occupations/table.js` |
| Loot | `loot.js TABLES` | ad hoc drop tables in `gaps/`, `themepark/games.js` |
| Things made of blocks that move | `assembly/` (`Assemblies`, `Assembly`, a helm takes the controls; boats you build float by the weight of their blocks: `boat.js`, `hull.js`; the hot-air balloon: `balloon.js`) | none: every new vehicle is an Assembly |
| Ships and flying vehicles | `space/ship.js` (shuttle), `assembly/airship.js`; visitors `space/show.js` + `space/crew/hull.js` (planned: `vehicles/fleet.js`) | drawn-only `space/traffic.js`, `finds/skyships.js`, workshop prop: to become Fleet crafts |
| Ground vehicles | `vehicles/` (tank, jeep, police car; `drive.js`) | tank arena reuses them (good) |
| Gliding (leaf glider, hang glider, thermals) | `glide.js` (pure flight models: `glideStep`, `hangStep`, `thermalAt`), opened and folded in `player.js` (`wing`, `rigged`), the wing drawn in `net/avatar.js` (`FLAG.hang`) | none: a new wing is a new model in glide.js |
| Rides that are not Assemblies | `boats/`, `sleds/` (slope physics `slide.js`, a sled you place and sit on), `rails/` carts, `farm/ride.js`, `ages/vehicles.js` (planned: one Ride interface, one exit rule) | three pin mechanisms: `p.locked`, `p.seat`, neutral input |
| Creatures | `mobs.js` (`mobs.list`, the ONE entity list) + kind plug-ins via `enemies/index.js` | own lists: `finds/people.js` walkers (drawn), vignette people |
| Who hostile things may target (creative and spectator players are untargetable) | `targeting.js` `isTargetable(player)`; creature code reads `ctx.player.dead` (set from it by `mobPlayerView`), friendly code `isPresent` | `player.mode === "survival"` checks in `fleet/`, `front/`, `lowtide/` that predate it |
| Creature spawning | `mobs.randomSpawn`, `bestiary/spawner.js` (planned: one `canSpawn` gate) | herds in `sundries/` and `alive/`, about 20 direct `mobs.spawn` calls |
| Standing height / ground | `spawn.js groundAtOrBelow`, `findOpenGround` (planned: `ground.js standingY`) | about 12 local `groundTop`/`groundAt` copies |
| Seating a site in the terrain | `structures/grounding.js` (`gradeSite`, `groundingReport`) | any slab built at the player's feet |
| Generated structures | `structures/kinds.js` NATURAL kinds; big ones `vast/`; fixed sites `universe/` | none |
| Places list (menu, teleport) | `places.js register()` | atlas rows, `finds/places.js`, `vast/places.js`, `demos.js`: adapt to `register` |
| Where am I (names, banner) | `regions.js` (region), `bestiary/zones.js` (banner, chime, danger), `bestiary/settlements.js` (village, town, city as one zone), `bestiary/announce.js` (when the card and bells fire) (planned: `where.js whereAmI`) | `atlas.regionOf` pill, `deep/layers.js`, net "Entering region" toast |
| Seasons | `seasons.js`: static per region; there is no season clock | none |
| Time of day | `game.timeOfDay`, `DAY_SECONDS` (planned: `clock.js` with one dayPart and one day counter) | copies in `weather/model.js`, `space/worlds.js`; `finds.day`, `sundries.days` |
| Weather | `weather/` | none |
| Which world holds what (structures, places, creatures, props, sounds, music, weather, shops, banners, loot) | `universe/profiles.js` World Profile: `allows(worldId, kind)` at each system's entry; default deny outside the home world (owner msg 280) | `gen.age`, `lifeless`, `W.id === "moon"`, `g.ages?.id` checks: replace with the profile |
| Messages to the player | `game.say()` -> `Hud.svelte` pill (planned: `notify.js` with kinds, queue, show-once) | `space/hints.js` once-only, plain-DOM panels |
| Memory (what the page holds, how much it may hold, what it gives up first) | `budget/`: `ledger.js` (bytes by category, each owner declares a reader in `sources.js`), `limits.js` (PHONE_BUDGET_MIB and the measured sizes of the workers), `tiers.js` (the ordered steps and the settings they cap), `governor.js` (`game.memory`: once a second, tier up before the budget, tell the player), `autosave.js` (IndexedDB copy, Continue on the title screen); `crashguard.js` boot mark (a killed run starts a tier safer); workers counted in `health.js watchWorker` | per-system size guesses, `performance.memory` reads, new worker pools that ignore `world.governorCap` |
| Save | `save.js` + `game.js rawSnapshot` sections; Assembly saved when `owner` is unset | own versions (`alive/memory.js`); sky islands save via their own system |
| Sound | `game.sound()` (creatures hear it, online players get it) -> `audio.js` | direct `audio.play` calls; raw oscillators |
| Music | `music/` | old `MOODS` in `audio.js` (dead) |
| Camera shake | `game.shakeView()`; falloff from `space/shake.js` | mesh shaking in traps |
| Particles | `effects.js` (`Particles`), `effects/` (`g.fx`) | per-system Points meshes (fine when cost needs it) |
| Right click / use | `interact.js use()` chain (planned: a handler registry) | none: add a link, call `g.hand.swingNow()` |
| Inspect text | `inspect/` registry (`block`, `plan`, `mob`, `where`, `prop`) | none |
| Chat commands | `commands.js` registry | none |
| Online | `net/` (avatars, boats via `FLAG.boat`) | Assemblies are not sent yet |

Checks before you add something:
1. Is there a row above for it? Extend that owner; do not copy its helpers.
2. Will the player see it from far away? Then it must have a real form up close (Assembly or mob) built from the same data.
3. Does it need saving? Add a section in `save.js`/`rawSnapshot`; a thing that comes back from the seed and clock needs none, but say so.
4. Does it use ground height, time of day, a sound or a message? Use the owners above, not a local copy.
