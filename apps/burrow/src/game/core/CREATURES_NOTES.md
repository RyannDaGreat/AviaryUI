# Creatures, spawner, NPCs: notes for the UI, boss and event code

Files (all under `src/game/`):

| file | what |
|---|---|
| `data/creatures.js` | `CREATURES` (67 rows: 55 monsters and critters, 12 minions), `creatureDef`, `tierScale`, `DEFAULT_ANIM` |
| `core/ai.js`, `core/ai/*.js` | archetype library (`ARCHETYPES`); `common.js` has the shared walking, telegraph and shot helpers |
| `core/creatures.js` | `spawnCreature`, `spawnMinion`, `updateCreatures`, `drawCreature`, `frameKey` |
| `core/spawner.js` | `Spawner`, `eligibleCreatures`, `pickWeighted` |
| `data/npcs.js`, `core/npcs.js`, `core/housing.js` | NPC rows, `NpcManager`, flood-fill house finder (`HouseTracker`) |
| `core/shop.js` | `shopStock`, `buy`, `sell`, `heal`, `healCost`, `lockReason` |
| `art/creatures.js`, `art/shapes.js`, `art/plans_ground.js`, `art/plans_air.js`, `art/people.js` | all creature and NPC sprites |
| `tests/creatures.mjs` | the test for all of the above |

## Adding a creature

1. Add a `row(...)` to `BASE` in `data/creatures.js`: name, tier, hit box `[w, h]`, `[hp, defense, contact damage]`, speed, archetype key, params, spawn rule, extras.
   `hp`, `damage` and coins scale with the world tier: `x (1 + 0.2 * max(0, worldTier - creatureTier))` (`tierScale`).
2. Add its drops to `data/drops.js` (`DROPS[key]`) and coins to `COINS[key]`.
3. Add a look to `LOOKS` in `art/creatures.js`: body plan, feature, three colours. Frames come from the archetype's `anim` table (`DEFAULT_ANIM`) unless the row sets `anim`.
4. `node tests/creatures.mjs` checks spawn, contact damage, kill and drops for every row.

## Archetypes and their params (`row(..., params)`)

Every archetype also reads `sight` (tiles, default 14) where it chases, and ground ones `jump` (tiles it hops up, default 1), `gap` (gap width it leaps, 2) and `drop` (ledge it walks off, 3).

| archetype | behaviour | params |
|---|---|---|
| `walker` | patrols, chases by sight, hops steps, turns at ledges | `jump gap drop sight` |
| `hopper` | rests, crouches (telegraph), hops toward the player | `crouch rest hopVy hopVx` |
| `charger` | walks near, winds up (shake and flash), rushes in a straight line, hits a wall and is dazed (takes 1.5x damage) | `windup rushTime rushSpeed recover daze` |
| `mimic` | looks like a lump until the player is close, reveals itself, then acts as a charger | `reveal revealWindup` plus charger params |
| `flier` | hovers over the player, winds up (wings flare), swoops; optional `shoot` shows an aimed line before it fires | `hoverH altitude windup bob accel flee shoot` |
| `swooper` | hangs above, winds up, dives to where the player was, climbs back | `altitude windup diveSpeed recover` |
| `ghost` | passes through walls, drifts, winds up (fades in), lunges | `windup lunge` |
| `crawler` | follows floors, walls and ceilings; drops from the ceiling after a wind-up | `drop windup` |
| `burrower` | stays inside rock (never removes a tile); rumbles with dust and shake, erupts, is exposed, sinks. Invulnerable while buried | `rumble eruptV exposed` |
| `caster` | keeps its distance, winds up (orb grows), fires `shot` | `shot near far range cooldown windup fly` |
| `turret` | fixed, aimed shot after a wind-up | `shoot range cooldown` |
| `swimmer` | swims in liquid, flops on land | `accel` |
| `flutter` | harmless critter, flees from the player | `accel flee` |
| `splitter` | wraps another archetype (`base`); on death spawns smaller children (`generation`) | `base` plus the base's params |
| `minion_ground`, `minion_fly`, `minion_orbit`, `minion_turret` | friendly: follow the player, hit the nearest enemy by touch or shot (`projectile`, `range`), teleport to the player when 24 tiles away | `range projectile jump gap drop` |

All timing comes from `game.rng` and fixed steps, so a run is repeatable. Every dangerous attack starts with `telegraph(game, e, seconds, sound, colour)`: the creature pulses white (`e.warn`),
shakes, and plays a sound; the damage only starts after it ends.

## Entity fields added by this milestone

`e.def` (the row), `e.ai` (archetype state), `e.pose` (`idle walk crawl fly swim crouch windup jump rush dive fire dazed disguise reveal`), `e.sprite` (current frame key, set every step), `e.draw(batch, game, time)`
(closure over `drawCreature`; handles flash, warning pulse, shake, alpha, squash, rotation), `e.warn`/`e.warnMax` (telegraph progress), `e.debuffs` (Map key -> `{t}`), `e.struck` (hurt the player recently),
`e.noContactDamage` (set it on a boss part that must not bite by touch), `e.immune` (debuff keys it ignores), `e.kbResist`.
Contact damage goes through `game.hurtPlayerSource({dmg, fromX, kb, source, debuff, attacker})`; it also hurts NPCs and minions (with their own invulnerability time), never other creatures.

## Spawn rules (`def.spawn`)

`{biomes: [...], where: "ground" | "air" | "earth" | "water", time: "day" | "night" | "any", weight, minTier, depth?: [min, max] (fraction of world height), rare?}`.
`NO_SPAWN` rows (`biomes: []`) never spawn by themselves: gloamling, moon_howler, veil_witch, gremlin_scrapper, gremlin_sapper, gremlin_warlock, eyelet. Events and bosses place them with `game.spawnEnemy(key, x, bottomY)`.

The spawner (`Spawner.update`) does nothing while `game.bosses.active`, keeps monsters out of valid houses (`game.npcManager.insideHouse`), and asks `game.events.spawnRules?.()` every step for
`{weights?: {key: multiplier}, extra?: [key | {key, weight}], rateMultiplier?: number}`: `weights` rescale or (at 0) remove creatures, `extra` adds creatures to the pool at any spot that allows their `where`,
`rateMultiplier` speeds the spawn clock. Hard cap `PERF_CAP` = 60 live creatures (frame time): the chance of a spawn falls as the count rises. Creatures far from the player (90 tiles) and off screen, or in the wrong time of day, despawn.

## Minions

`spawnMinion(game, key, x, y, dmg, slots = 1, duration = 0)` (also `game.spawnMinion`): `slots` is what it uses of the summon limit, `duration` 0 means no timeout. Returns `null` when the slots are full (the summon item should
refuse and keep the mana). `game.spawnEnemy(minionKey, ...)` also works and ignores the slot limit.

## What the UI must call

* Houses panel: `game.npcManager.housing()` returns every house `{id, x, y, cells, bbox, valid, reason, problems, door, stand, npc}`; `reason` is the first problem as a sentence (`null` when valid), `npc` the key of its resident.
  Use `has(tx, ty)` to test a tile. The list is recomputed at most once a second after a world change.
* Why an NPC has not come: `game.npcManager.arrivalHints(npcKey)` returns sentences ("Reach tier 1", "Carry 50 coins"). An NPC arrives only while a valid, free house exists.
* Talking: `game.talkTo(npc)` emits `talk`; the dialogue line comes from `game.npcManager.talk(npc, mood?)` returning `{mood, text}` (mood is chosen from state; pass `"bought"` or `"broke"` after a shop action). `npc.name`, `npc.title` are the display strings.
* Shop window: `shopStock(game, npc)` rows `{item, name, price, locked}` (`locked` is the reason or null); `buy(game, npc, item, n)`, `sell(game, item, slotIndex)` (any NPC with a shop buys; the slot must hold the item),
  `heal(game, npc)` for the Nurse (`npc.npcDef.service === "heal"`; show `healCost(missing)` first). All return `{ok, message, line?}`; bad arguments throw.
* NPC events: `message {text, color}` is emitted on arrival and on death.
* Saving: `npcManager.toJSON()` / `load(data)` already match `core/save.js`.

## What boss and event code must know

* Set `game.bosses.active` (truthy) during a fight and `game.events.active` during an event: NPCs go home and stay in, the spawner pauses for bosses.
* Flag `night_seen` is set by the NPC manager the first time it is night (nothing else sets it). `beat_<boss>` flags and `game.tier()` gate NPC arrival and shop rows; `npc_count_N` rows count living townspeople.
* A creature that should not bite by touch (a boss part, a decoration) sets `noContactDamage = true`.
* Telegraph helper for new attacks: `telegraph` in `core/ai/common.js`. Sound keys used by the AI: `tele_charge tele_dive tele_rumble tele_wail tele_pop thud burst_out poof crawl_drop` (plus the creature's `snd` set for hit sounds).

## Known gaps

* NPCs use one walking speed; they do not climb ladders or ropes and they open doors only (no trapdoors).
* The art is code-drawn at a small size; `art/people.js` and the plans are the place to improve silhouettes.
* `tests/game.mjs` runs with the real spawner now; a monster can reach the player during the test and knock the build check off (disable the spawner there with `game.spawner.update = () => {}`).
