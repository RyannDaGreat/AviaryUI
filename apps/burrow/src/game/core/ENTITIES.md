# Entity contract (creatures, bosses, NPCs, minions)

The game core (core/game.js and friends, DOM-free) is finished and calls into your code through the interfaces below. Read first: DESIGN.md (creature table, boss table, NPC list, events),
data/SCHEMA.md (item, drop, shop, projectile contracts), core/game.js (the Game class), core/combat.js, core/physics.js, core/projectiles.js, render/scene.js (how entities are drawn).
Everything is deterministic from `game.rng` (never `Math.random` in game logic; particles may use it). Positions are px, (x, y) is the top-left of the hit box; velocities px/s; the fixed step is `DT` = 1/60.

## Entity shape

Every creature, boss, boss part, NPC and minion is a plain object:

```
{kind: "creature" | "boss" | "part" | "npc" | "minion", id, key, name, x, y, w, h, vx, vy, facing (1 | -1), onGround,
 hp, maxHp, defense, damage (contact damage to the player, 0 = none), dead, flash (seconds, set by combat),
 friendly (true for NPCs and minions: player shots and swings skip them), untouchable, invulnerable, noKnockback, kbResist (0..1), noHealthBar, boss (bool),
 coins: [min, max], bloodColors, hitSound, deathSound,
 armored(game) -> bool, damageTaken(game, hit) -> multiplier, onHurt(game, dealt, hit), onDeath(game, entity),     // all optional, combat.js calls them
 sprite, spriteW, spriteH,   // default drawing: atlas key, bottom-centre pivot, mirrored by facing
 draw(batch, game, time),    // optional: replaces the default drawing (multi-part bosses, rotating things)
 update(game, dt),           // optional: called by updateCreatures every step
 ai: {...}}                  // your own state
```

Lists on the game: `game.enemies` (creatures, bosses and their parts; the player's shots and swings test these), `game.minions` (friendly summons), `game.npcs` (town NPCs). Use `game.nextId++` for ids.
Damage the player with `game.hurtPlayerSource({dmg, fromX, kb, source, debuff, attacker})`. Hurt creatures with `hurtCreature(game, target, hit)` from core/combat.js; kill with `killCreature(game, e)` (it rolls `DROPS[e.key]` and coins).
Spawn projectiles with `spawnProjectile` (core/projectiles.js) and keys from data/projectiles.js (append new ones at the end of that file, unique keys, same `P(...)` helper style). Explosions: `game.explode`. Particles: `game.particles.burst`. Pop-ups: `game.emit("text", {...})`.
Events you may emit (the UI and audio listen): `sfx {key, x, y, vol?}` (use short snake_case keys; list every new key in a comment at the top of the file that emits it), `shake`, `message {text, color}`, `boss {state: "start" | "phase" | "end", boss}`, `kill {entity}`.

## Files you own and the functions the game calls

* `core/creatures.js` (replace the stub): `spawnCreature(game, key, x, y, opt)`, `updateCreatures(game, dt)` (steps every entity in `game.enemies` and `game.minions` once, removes the dead), `spawnMinion(game, key, x, y, dmg, slots, duration)`.
* `core/spawner.js` (class `Spawner`, `update(dt)`), `core/npcs.js` (class `NpcManager`: `update(dt)`, `toJSON()`, `load(data)`), `core/bosses/index.js` (class `BossManager`), `core/events.js` (class `EventManager`).
  Their constructors take `game`. Keep the method names the stubs have.
* Art: each of you paints your own sprites. `art/creatures.js` exports `registerCreatureSprites(atlas)`, `art/bosses.js` exports `registerBossSprites(atlas)` (both are called by ui/engine.js next to `registerSprites`). Use `atlas.register(key, () => PixelArt)` (see art/pixel.js and render/sprites.js); draw animation frames as separate keys. Original look, readable at 2x.

## Spawning rules

Spawn only outside the camera rectangle (about 30 x 17 tiles around the player at the default zoom: use 26 tiles horizontally and 15 vertically as the "never spawn inside" rectangle) and within about 55 x 32 tiles; despawn when far (more than 90 tiles) and not visible.
Use `biomeAt(world, tx, ty)` from world/biomes.js (surface biomes and underground biomes) plus depth bands from `world.meta.layers` and the hour (`game.time.hour`, night = `game.isNight()`).
Any cap on the number of live enemies needs a technical reason (frame time) written in a comment; scale it with how many creatures the update can afford, not a magic number from another game.

## Player-facing text

No words from `agents/ai_words.txt` in names, descriptions or dialogue. Plain, specific, a little dry. Names and lore are original.

## Tests

Node tests in `tests/` (plain `node tests/<name>.mjs`, exit 1 on failure, print PASS/FAIL lines like tests/game.mjs). The game test builds worlds with `generateWorld({seed, size: "tiny"})` and a `Game` from core/game.js.
