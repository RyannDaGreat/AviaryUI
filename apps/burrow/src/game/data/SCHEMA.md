# Data schema (contract between data, engine, UI and art)

All data files are plain ES modules (no DOM, no Svelte) so Node tests can import them. Keys are `snake_case` strings and unique per table.
Tile keys and the tile `drop` field are in `tiles.js` (read its header). **Item key == tile key** for placeable tiles (`dirt`, `chair`), and item key == wall key for walls (`stone_wall`).

Time: seconds unless the name says `ticks` (60 per second). Distances: tiles unless the name says `px` (16 px per tile). Damage numbers are plain integers.

## Item (`items.js`, export `ITEMS` array and `ITEM` map by key)

```js
{
  key, name, desc,            // desc: ONE short line, no trailing period needed
  kind,                       // see "kinds" below
  tier,                       // 0..8 (0 = starter / no tier)
  rarity,                     // 0 white, 1 blue, 2 green, 3 orange, 4 red, 5 pink, 6 purple
  value,                      // sell price in coins (copper-like unit "pebbles"); buy price = value * 4 in shops
  stack,                      // max stack: 999 materials/blocks/ammo, 30 potions/food, 1 gear (default by kind)
  icon: {art, c: [main, dark, light]} | {tile: tileKey} | {wall: wallKey},   // art keys listed below
  // kind specific:
  place: tileKey              // kind 'block' | 'object': the tile placed. (auto for items made from tiles)
  wall: wallKey               // kind 'wall'
  power, speed, ...           // see below
}
```

### Kinds and their fields

| kind | fields |
|---|---|
| `block`, `object`, `wall` | `place` / `wall`. One item per TILES entry with `item !== false` (the generator in items.js builds these). `station` objects carry the tile's station. |
| `pick`, `axe`, `hammer` | `power` (pick power / axe power % / hammer power %), `speed` (use time, ticks), `dmg` (melee damage, small), `reach` (tiles, default 4.5) |
| `sword` | `dmg`, `speed` (ticks per swing), `kb`, `size` (px blade length), `crit` (percent), `proj` (optional projectile key fired on swing: `{key, vel, count}`) |
| `spear` | `dmg`, `speed`, `kb`, `reach` (px), `crit` |
| `spinner` (a yo-yo-like top on a tether) | `dmg`, `range` (px), `life` (seconds it stays out), `speed`, `kb`, `proj` (projectile key of the top) |
| `boomerang` | `dmg`, `speed`, `kb`, `proj`, `range` (px) |
| `bow` | `dmg`, `speed`, `vel` (px/s), `ammo: 'arrow'`, `count`, `spread` (deg) |
| `gun` | `dmg`, `speed`, `vel`, `ammo: 'bullet'`, `spread`, `auto` (bool) |
| `thrown` | `dmg`, `speed`, `proj`, `vel`, `count` (consumed as it is thrown, stackable) |
| `staff`, `tome` | `dmg`, `speed`, `mana`, `proj`, `vel`, `count`, `spread`, `kb`; tome: held and shoots without a visible swing |
| `summon` | `dmg`, `mana`, `minion` (creature key from `MINIONS`), `slots` (1 default), `duration` (0 = permanent until dismissed) |
| `ammo` | `ammo` (`arrow` or `bullet`), `dmg`, `proj` (projectile key), `kb` |
| `armor` | `slot` (`head` | `body` | `legs`), `defense`, `set` (key in `ARMOR_SETS`), `effects` (optional per-piece effect map) |
| `accessory` | `effects` (effect map), optional `slotGroup` (accessories with the same group do not stack, e.g. `boots`, `wings`) |
| `hook` | `reach` (px), `speed` (px/s), `count` (hooks out at once, default 1), `proj` |
| `wings` | `effects: {wingTime, wingSpeed}` plus `slotGroup: 'wings'` (an `accessory` in effect) |
| `potion`, `food` | `buff` (buff key) and `duration` (seconds), and/or `heal`, `mana`, `cooldown` (seconds, shared "potion sickness" for heal) |
| `consumable` | `use` (`summon_boss` with `boss`; `heart` (+20 max HP); `star` (+20 max mana); `bomb`; `recall`; `rope`; `seed`) and `boss`, `area` (required biome tag or null), `time` (`night` | `any`) |
| `material` | nothing extra (bars, ores, gems, drops, herbs) |
| `bag` | `loot` (table key); opened with right click |
| `bomb` | `dmg`, `radius` (tiles), `fuse` (s), `tileDamage` (bool) |

`dmg`, `speed` etc are balanced per tier with this table (melee sword dmg at tier; use the same for other kinds scaled by their role):
T1 8-14, T2 20-24, T3 30-36, T4 42-50, T5 56-64, T6 72-82, T7 92-104, T8 120-140. Pickaxe power: Flint 30, Copper 35, Ferrite 40, Silvane 50, Aurel 55,
Gloom 65, Comet 80, Hivesteel 95, Rimesteel 110, Cogmetal 130, Emberite 150, Null 180. Armour set total defense (3 pieces + bonus): T1 5-10, T2 12, T3 16, T4 20,
T5 26, T6 32, T7 40, T8 50. Use time (speed) 12-60 ticks.

### Effect map (accessories, armour, set bonuses, buffs)

Numbers add up across all equipment. Booleans are OR. Percent fields are fractions (0.1 = +10%).

`defense` `maxHp` `maxMana` `regenHp` (hp/s) `regenMana` (mana/s) `moveSpeed` `jump` (fraction jump height) `acceleration`
`doubleJump` (bool) `rocketTime` (seconds of boots flight) `wingTime` (seconds) `wingSpeed` (px/s horizontal) `glide` (bool, slow fall) `fallImmune` `waterWalk` `lavaTime` (seconds of lava immunity) `breathe`
(no drowning) `swim` (swim speed fraction) `dmgMelee` `dmgRanged` `dmgMagic` `dmgSummon` `dmgAll` `crit` (add to percent) `atkSpeed` `manaCost` (negative reduces) `kb`
`thorns` (reflect fraction) `dodge` (fraction chance) `magnet` (item pickup range, tiles) `light` ([r,g,b] glow around the player) `mine` (pick speed fraction)
`build` (reach tiles) `minions` (extra slots) `ammoSave` (chance to keep ammo) `immune` (array of debuff keys) `spelunker` `nightVision` `danger` (see enemies and traps)
`lifeSteal` (fraction of damage dealt) `knockbackImmune` `coinMagnet`.

### Armour sets (`ARMOR_SETS`, keyed object)

```js
{ferrite: {name: "Ferrite", pieces: ["ferrite_helm", "ferrite_plate", "ferrite_greaves"], bonus: {defense: 2, ...effects}, desc: "short text"}}
```

## Recipe (`recipes.js`, export `RECIPES` array)

```js
{out: itemKey, n: 1, in: {itemKey: count, ...}, station: 'hand' | 'workbench' | 'furnace' | 'anvil' | 'alchemy' | 'sawmill' | 'loom' | 'cogwright' | 'ember_forge' | 'arcane' | null,
 tags: ["needs: water"]  // optional: extra requirement keywords: 'water' (standing in or next to water), 'snow'
}
```
`'hand'`/null means craftable anywhere. A higher station also satisfies a lower one for the same family (anvil also counts as workbench). Ingredient item keys may be a `tag:` form:
`"tag:wood"` means any item whose tile has tag `wood` (any of the six woods); the engine expands it.

## Projectile (`projectiles.js`, export `PROJECTILES` keyed object)

```js
{key: {behavior: 'normal' | 'boomerang' | 'spinner' | 'lingering' | 'laser' | 'wave' | 'orbit' | 'falling',
  w, h,               // hitbox px
  grav,               // px/s^2 (0 for none), drag (0..1 per second)
  life,               // seconds
  pierce,             // hits before it ends (1 = ends on the first; 99 = passes through)
  bounce,             // 0..1 energy kept when it hits a tile; 0 = dies on tiles (unless tileCollide false)
  tileCollide,        // default true
  homing,             // rad/s turn rate toward the nearest enemy (player shots) or the player (enemy shots)
  spin,               // rad/s visual spin; rotate: 'velocity' | 'spin' | 'none'
  art, c: [main, dark, light],        // sprite key (see art list) and palette
  trail: {color, rate},               // particle trail
  light: [r, g, b],
  explode: {radius (tiles), dmg (multiplier of the projectile's damage), tiles (bool: damages tiles), kb},
  debuff: {key, chance, duration},    // applied on hit
  sound: key,                         // sfx played on spawn
  hitSound: key
}}
```
Needed keys at least: `arrow`, `bullet`, `bolt_wood` (basic arrow variants per ammo), `spark`, `fireball`, `icicle`, `star`, `knife`, `bomb`, `beam_shot`, `acid`, `stinger`,
`sunsap_glob`, `rocket`, `shockwave` (wave), `ember`, `void_orb`, `lightning`, plus every projectile any item or enemy/boss in these files refers to. The engine implements the behaviors; the boss agent may add
boss-only projectiles to this same file (append at the end, keep the keys unique).

## Buff (`buffs.js`, export `BUFFS` keyed object)

```js
{key: {name, desc, debuff: bool, effects: effectMap, tick: {dps, type: 'fire'|'poison'|'frost'|'bleed'}, color, icon: iconSpec}}
```
Needed: regeneration, swiftness, ironskin, mining, spelunker, night_vision, archery, magic_power, battle, featherfall, gills, heartreach, lifeforce, shine, hunter, endurance,
well_fed, plenty_satisfied, and debuffs: burning, poisoned, chilled (slow), frostbite, bleeding, weakened, slowed, stunned (short), confused, honey_stuck (from sunsap), cursed (cannot use items), darkness, potion_sickness.

## Loot tables (`loot.js`)

`rollLoot(tableKey, rng)` returns `[{id, n}]` (`rng` from `rng.js`). Table entry: `{item, n: [min, max], chance: 0..1}` or a weighted pick group `{pick: [{item, n, w}, ...], count: [min, max]}`.
Required tables: `chest_wood` (surface cabins), `chest_cave`, `chest_frozen`, `chest_sand`, `chest_bog`, `chest_sky`, `chest_vault`, `chest_cinder`, `chest_mine`, `chest_hive`, `chest_buried` (shrine), and `bag_<boss key>` for the seven bosses
(treasure bags), `crate_*` optional. Chests guarantee tier-appropriate items: a vault chest holds one of the vault-exclusive items (hook, accessory or magic book).

## Enemy drops (`drops.js`, export `DROPS` keyed by creature key)

`{vigil: {guaranteed: [{item, n:[a, b]}], rolls: [{item, n, chance}], bag: 'bag_vigil'}, dewjelly: [{item, n:[1,2], chance: 0.5}], ...}`. Coins are separate (`coins: [a, b]`).
Creature keys (use exactly these): dewjelly thistle_bug dusk_moth hollow_scarecrow grave_mote sand_skitter glassback_scarab dust_wraith mirage_hound snow_puff icicle_hare rime_wisp frostbite_bat mire_leech bog_hopper sporecap
lantern_gnat cloud_finch gale_spirit thunder_ray cave_newt stone_slug rock_gnat geode_mimic lurkworm dripfang cairn_golem sporeling glow_fly fungal_brute ice_slug frost_imp shard_golem drone hive_guard larva deep_skulker
crystal_bat gem_sprite cinder_imp magma_worm ash_hound ember_wraith gloamling moon_howler veil_witch gremlin_scrapper gremlin_sapper gremlin_warlock eyelet (Vigil's minion) and the bosses vigil tunnelmaw amberwing rimeheart gearwright
pyrrhos sovereign (plus boss parts: saw_arm cannon_arm sovereign_hand are not droppers).

## Shops (`shops.js`, export `SHOPS` keyed by npc key)

`{tinker: {opens: {tier: 1}, stock: [{item, price?, needs?: {tier, flag}}]}}`; flags are boss keys (`beat_vigil`), `night_seen`, `npc_count`. Price default = value * 4 (sell price is value).

## Icon art keys

`pickaxe axe hammer sword broadsword dagger spear spinner boomerang bow gun staff tome summon thrown helmet chestplate greaves ring amulet charm boots wings hook potion flask food bar ore gem orb leaf herb lens scale fang cog shard key bag coin heart star bomb arrow bullet torch scroll crown idol feather claw gear bone shell lump rope` plus
`{tile: key}` and `{wall: key}` for any placeable. `c` is `[main, dark, light]` hex colours; the art generator draws the shape in those colours.

## Creature (`creatures.js`) and NPC (`npcs.js`) are written in the enemies milestone; see the header of those files.
