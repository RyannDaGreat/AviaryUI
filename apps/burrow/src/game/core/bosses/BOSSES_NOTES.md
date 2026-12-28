# Bosses and events: how they work

Read this before changing a boss, adding one, or wiring the UI. Code: `core/bosses/` (one file per boss, `index.js` the manager, `zones.js` the telegraph system,
`helpers.js` shared pieces), `core/events.js` (world events), `data/bosses.js` (numbers), `art/bosses.js` (sprites), `tests/bosses.mjs` + `tests/bossbot.mjs` (the proof).

## The rule of every fight

Every attack has a **telegraph** of at least 0.5 s (`MIN_TELEGRAPH` in zones.js; shorter throws). A telegraph is a coloured shape on the ground or in the air: a ring (blast),
a line (dash or beam), a cone (fan or arc), a column (slam). It fills while it warns and turns bright when it hurts. Standing outside the shape is always enough to be safe.
Hits push the player at most `KNOCKBACK_CAP` (1.3): a boss never throws you into the air, so fall damage never comes from a boss.

The fight arena is a soft ellipse. No world block changes. Outside the left and right walls the player is pushed back; the walls are drawn as glowing columns.
Natural health regeneration stops during a fight (potions, regeneration gear and life steal still work). Running far away for a long time makes the boss angry (enrage).
Dying or leaving makes the boss leave and heal; the summon item is not used up on a loss. Beating a boss sets `game.flags.beat_<key>`, drops its table and its bag, and emits
`game.emit("boss", {state: "end", boss, won})`.

Phase changes happen at 66% and 33% of the whole health pool. Each one stops the fight for a moment: the boss roars, the screen shakes, the colours change, and the boss
cannot be hurt for that second.

## The seven fights, as the player sees them

| # | Boss | Where / how it starts | What to learn |
|---|------|-----------------------|---------------|
| 1 | **Vigil**, the Wakeful Eye (1500) | Surface, night. Use the Lantern Lure. | Read the telegraph language. Phase 1: red lines before the triple dash, three eyelets. Phase 2: motes orbit and shoot (a ring shows first), a searchlight cone sweeps, the lights dim. Phase 3: spark bursts, a five-dash chain. |
| 2 | **Tunnelmaw**, the Burrowing Wyrm (2600) | Underground. Rumbling Lure. | A 24-piece worm. Only the head matters (body pieces take 60%). It cannot be hurt while buried. A dust column marks every eruption. Phase 2: acid spit (cone, then puddles), a coil with a safe middle that closes. Phase 3: tremor, jump the shock waves. |
| 3 | **Queen Amberwing** (3400) | Amberhive chamber. Royal Jelly Lure. | Phase 2: two guards orbit; she is armored while a guard lives. Kill the guards, then hit her. Sunsap puddles slow you. Phase 3: bee nova (rings with turning gaps), bee spiral, rage dash. |
| 4 | **Rimeheart**, the Frozen Colossus (5200) | Frost surface. Frostheart Idol. | Slow, so the fight is about the ground: icicle shadows, a stomp ring and a wave to jump. After every stomp the chest window opens for 2.2 s: double damage. Phase 2: blizzard (gusts push you; the direction flips with a warning flurry), orbiting ice shards, shard volley. Phase 3: ice walls (stand in the gaps), cold ring with a gap. |
| 5 | **Gearwright**, the Clockwork Foreman (4200 + two arms of 1800) | Any surface, night. Cogwork Signal. | The core is armored until both arms fall. Saw arm: swing and throw. Cannon arm: a reticle follows you, locks, three rockets. Core: laser sweep, steam vents (stay off the puffing ones). Arms gone: overclock, spin burst, steam storm at 33%. |
| 6 | **Pyrrhos**, Warden of the Cinderdeep (7600) | Warden's hall, throw the Warden's Brand into the lava. | A knight on the dais between two lava channels. Geysers (glowing cracks first), leap slam (ring, then a wave to jump). Phase 2: lava surges (bubbling patches), fire wall (double jump), judgement swords. Phase 3: ember rain, two-hit combo, and a flame shield (900) that makes him armored until it breaks. |
| 7 | **The Hollow Sovereign** (9000 + two hands of 3500) | Vault altar. Sovereign Idol. | A crown and two hands. The crown takes a quarter damage while a hand lives. Hands: slap (stuck in the floor after: hit it), sweep, grasp (stun). Crown: void beams, star rain, wisps. At 66% the vault goes dark. Hands gone: unmasked, bullet patterns (spiral, aimed fans, eclipse). |

Defense of each boss is a balance lever: the design gives hit points only, so `defense` in `data/bosses.js` was tuned to make the test bot's fights last a human length
(vigil 2, tunnelmaw 6, amberwing 8, rimeheart 80, gearwright 85, pyrrhos 130, sovereign 100; the player's damage is much higher at higher tiers, so the numbers look large).

## The events (core/events.js)

One major event at a time, plus weather beside it. The calendar is a pure hash of the world seed and the day number, so playing differently never moves an event.

| Event | When | What happens |
|-------|------|--------------|
| **Gloam Moon** | 15% of nights from night 2, or the Gloam Charm (queues the next night) | Violet sky tint, double spawn rate, gloamlings / moon howlers / veil witches on the surface. Lasts until dawn. |
| **Gremlin Raid** | Gremlin Banner item (any time on the surface), or 10% of days from tier 3 | Banner appears 48 tiles away, four waves (4, 6, 8, 10 gremlins; sappers from wave 2, warlocks from wave 3), a new wave every 40 s or 10 s after the field is clear. Win by clearing all waves or cutting the banner down (the gremlins scatter). Winning pays scrap gears, fuses, ferrite and coins at the banner. Dying or 7 minutes ends it as lost. |
| **Starfall** | 20% of nights | Stars fall within 36 tiles of the player (never on their head). Most only flash; 2% land as Star Crystals (+20 max mana, rare) and 35% as glow dust. A message says which way a crystal landed. From tier 3: comets that leave cometite ore. |
| **Rain** | 30% of days | Light darkening. In the frost biome it snows instead. |
| **Blizzard** | Same days, half of them after Rimeheart is beaten | Heavy darkening; in the frost biome it also pushes the player (50 px/s, run speed is 190). Away from frost it is only rain. |

`game.events.start("starfall" | "gloam_moon" | "gremlin_raid" | "rain" | "blizzard", {duration?, dir?})` starts one now (tests, debug, a future console).

## UI and renderer calls

| Call | Returns | Read by |
|------|---------|---------|
| `game.bosses.hud()` | `{name, title, hp, maxHp, phase, key, enraged, music}` or null | boss bar (`ui/app.svelte.js` already does) |
| `game.bosses.darkness()` | 0..1, the dark vault in Sovereign's phase 2 and eclipse | folded into `game.events.stormLevel()` |
| `game.bosses.storm()` | 0..1, Rimeheart's blizzard view cut | folded into `game.events.stormLevel()` |
| `game.bosses.wind()` | px/s push on the player (already applied by the manager) | for snow particle direction if wanted |
| `game.bosses.hazards()` | live danger zones | the bot test; the renderer draws zones itself through each boss's `draw` |
| `game.events.hud()` | `{name, progress 0..1}` or null (major events only) | event bar (`ui/app.svelte.js` already does) |
| `game.events.stormLevel()` | 0..1 | renderer darkness (`render/camera.js` already does) |
| `game.events.skyTint()` | `[r, g, b, mix]` or null | **the renderer must mix the sky colour toward this (not wired yet)** |
| `game.events.wind()` | px/s push | already applied by the manager |
| `game.events.spawnRules()` | `{weights, extra, rateMultiplier}` | the spawner (already does) |
| `game.events.active` | the major event or null | NPCs treat it as danger |
| events emitted | `boss {state}`, `event {state: "start" \| "end", key, name, outcome?}`, `message`, `shake`, `sfx` | UI toasts and audio |

Save: the event manager keeps its state in `game.flags.events` (plain JSON; save.js already saves flags) and reloads it when `game.flags` is replaced. A loaded raid has its
banner back (same health, same wave); gremlins alive at save time are gone, because enemies are not saved.

## How to add a boss

1. **Data**: add an entry to `data/bosses.js` (`boss(...)`): key, name, tier, hp, defense, size, arena, summon item, lines, drops table key, bag key, parts. Add the summon item row to the items
   data (`use: "summon_boss"`, `boss`, `area`, `time`), the drops to `data/drops.js` (guaranteed items, `bag`) and the bag to `data/loot.js` (`bag_<key>`). `node tests/content.mjs` checks the links.
2. **Module**: `core/bosses/<key>.js` exporting `spawn(game, x, y, def)`. Build the main entity with `makeEntity` (and parts with `sharePool` or their own hp), give it
   `update(game, dt)` (phase from `b.phase`, which the manager sets at 66% / 33%) and `draw(batch, game, time)` (call `game.bosses.drawFx(batch, time)` once). Attacks are generator scripts:
   `function* attack(b, game) { game.bosses.zones.add({shape: "circle", warn: 0.8, ...}); yield 0.8; ... }`, started with `stepScript` and picked with `pickWeighted`.
   Use the shared helpers (`lineDash`, `coneFan`, `markAndLob`, `ring`, `fan`, `groundWave`, `dropFrom`, `steerFlying`, `stepGround`, `pushPlayerX`).
   Boss modules must use `game.rng` only, never `Math.random` (particles excepted).
3. **Register** it in `MODULES` in `core/bosses/index.js` and add the area check in `areaProblem` if it has a new area.
4. **Sprites**: paint the keys in `art/bosses.js` (`ENTRIES`). The draw-key test fails when a key the draw code asks for is missing.
5. **Test**: add a row to `FIGHTS` in `tests/bosses.mjs` (tier of the loadout, item, arena). The bot must beat it with 20% to 70% health left in 45 s to 5 minutes, the tier 1 kit must lose
   (bosses 3 and later), every phase must be reached, drops must land, and one boss update must average under 2 ms.
6. **Balance** with `defense` first (it is a free lever; hit points are fixed by the design table), then attack timings.

## Known gaps

- The Awakening (ore veins after a boss falls) is not implemented anywhere.
- `useitem.js` has no `case "event"`: the Gremlin Banner and Gloam Charm do nothing when used until it calls `game.events.tryTrigger(def)` and consumes the item on `true`.
- The engine does not implement the `falling` spawn height or the `leaves` pool field of projectiles; the boss code works around both (`dropFrom`, `BossManager.watch`).
- `skyTint()` is not read by the renderer yet.
