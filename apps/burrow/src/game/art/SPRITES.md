# Sprite contract

All art is drawn in code with `PixelArt` (art/pixel.js). The sprite atlas (render/sprites.js) takes painters: `atlas.register(key, () => PixelArt)`; nothing is painted until used.
Entry point the renderer calls: `registerSprites(atlas)` in `art/sprites.js` (registers every key below). Item icons and tile art are also needed by the DOM UI, see "Icons for the UI".

Style: original penguin-and-burrow look. Chunky readable pixel art, 1 px dark outline on creatures and items (outline colour = a darker shade of the main colour, not pure black), 3 to 4 tones per material, light from the top left.

## Player (the digger is a penguin)

Frame size 24 x 30 px, feet at the bottom centre, drawn facing RIGHT (the scene mirrors for left). The hit box is 13 x 27 px at the bottom centre; the extra top rows are for the head tuft and hats.
Palette: black-blue back and flippers, white belly, orange beak and feet, an eye with a glint, a black and yellow head tuft. Files: penguin.js (registration), penguin_body.js (poses), penguin_armor.js, penguin_wings.js.

| key | frames |
|---|---|
| `pg_idle_0`, `pg_idle_1` | breathing (frame 1 sinks one pixel) |
| `pg_run_0` .. `pg_run_5` | waddle cycle: feet swing against each other, flippers pump, head sways |
| `pg_jump`, `pg_fall` | flippers up and body stretched, flippers out and wide eyes |
| `pg_climb_0`, `pg_climb_1` | front view, flippers and feet alternate |
| `pg_swim_0` .. `pg_swim_3` | belly-down paddle, drawn upright 24 x 30 canvas, body horizontal |
| `pg_dead` | lying on its back, feet up |
| `armor:<armorItemKey>` | one overlay per armour item (39 items, 13 sets), full 24 x 30 canvas, transparent except the piece, aligned to the idle pose. Head pieces leave eye and beak free; body pieces cover the front of the chest only (the near flipper stays visible behind); leg pieces are a band around the hips (the feet stay visible so run frames still read). Each set has a look in `SET_LOOKS` (penguin_armor.js) |
| `wings:<wingsItemKey>_0`, `_1` | frame 0 raised, frame 1 lowered, 32 x 30 canvas with the BODY CENTRE AT COLUMN 12 (the scene pivots every player sprite at x = 12, y = 30, so a wide wings canvas only has 12 px behind the body). One fan of feathers (or insect membrane, or brass plates) on the back shoulder, reaching up and back or hanging down and back |

No `fx_*` sprites are made: scene.js does not use them (art/bosses.js registers the boss ones).

## Items

`icon:<itemKey>`: 16 x 16 for EVERY item in data/items.js (generate from `item.icon`: `{art, c: [main, dark, light]}`, or `{tile: key}` / `{wall: key}` for placeables, which reuse the tile art of art/tiles.js scaled to fit).
Swords, spears, spinners, boomerangs, picks, axes and hammers point UP-RIGHT with the grip in the bottom-left corner; the scene rotates them. Icon art keys are listed in data/SCHEMA.md ("Icon art keys").
Deviation: bow, gun, staff, tome and summon icons are drawn HORIZONTAL, pointing RIGHT, not up-right. render/scene.js draws these kinds (AIMED_KINDS) centred and rotated by the aim angle with no tip offset, so a diagonal icon would sit 45 degrees off.
Rarity colour is NOT painted into the icon.
Files: itemart.js (`iconArt(key)`, `registerIconSprites(atlas)`, dispatch by art key), icon_kit.js (palette, diagonal frame, shared helpers), icon_tools.js, icon_melee.js, icon_aimed.js, icon_throw.js, icon_charm.js, icon_gear.js, icon_goods.js, icon_stuff.js (painters by group), icon_symbols.js (5 x 5 emblems), icon_tiles.js (`tileIcon`), buff_icons.js.
`{tile}` / `{wall}` icons (icon_tiles.js): blocks crop to 14 x 14 with the tile art; platforms are a thin ledge; objects are cropped to their opaque box and shrunk with a box average; walls get a recess shading. All get a 1 px outline. Items that place the same object in the same state (trophy and trophy_vigil, trophy_b and trophy_gearwright) have identical icons on purpose; tests/icons.mjs allows only that case.

## Projectiles

`proj:<art>` for every `art` value in data/projectiles.js, any size up to 24 x 24, pointing RIGHT (rotated by velocity). Plus `proj:hook_head` (the grappling hook head; 10 x 10, pointing right).
Also registered: `proj:<projectileKey>` for every projectile (own colours and shape; keys that `bosses.js` paints through BOSS_SPRITES are skipped). render/scene.js draws `proj:${def.art}`, so the per-key sprites are used only after it draws `proj:${p.key}` instead. Sprites are capped at 24 px, so tall hit boxes (fire_wall, judgement_sword) are drawn smaller than the hit box. File: projart.js.

## Objects, trees and plants (tile painters)

`drawObjectCells(def, state)` in art/objects.js. Returns ONE `PixelArt` of size (def.w * 16) x (def.h * 16) for one state of a multi-cell object; for tiles with `styles` it returns ONE `PixelArt` that is `styles.length` cells wide and 1 cell tall (one 16 x 16 cell per style, `state` ignored). It throws for an art key without a painter. Every object, tree and plant tile in data/tiles.js is covered for states 0..3 (tests/art.mjs checks size, not blank and determinism).
Files: objects.js (dispatch by `def.art`), obj_kit.js (palettes, boards, flames, gems, cogs, leaf clumps), obj_lights.js, obj_stations.js, obj_furniture.js, obj_decor.js, obj_altars.js, obj_trees.js (trunks, cactus, canopies, glow mushroom), obj_plants.js.
Notes where the art differs from the plain contract:
- State meaning by tile: door 0 closed / 1 open; banner, painting, statue, vase 0..3 = the four looks of data/items/furniture.js; trophy 0..3 and trophy_b 0..2 pick the boss emblem (trophy_b 3 is a plain cup); bed, table, bookcase, chest draw the wood style by state (0 hazel, 1 rimefir, 2 mire, 3 skywood). Chair: bit 0 is facing (0 right, 1 left); bit 1 picks the wood (rimefir and up).
- Known data gap: the furniture items place wood styles with `state` 1..3, but the tile table gives chair `states: 2` and table, bed, bookcase `states: 1`. The atlas only holds `def.states` states, so a wood-style chair, table, bed or bookcase would read another tile's cells. The painters already draw all four states; raising `states` to 4 on those tiles (and a chair facing that does not use the state) fixes it without art changes.
- Trunk cells keep the body in columns 4 to 11 so stacked cells join; branch cells carry a leaf tuft in the leaf colours of the matching canopy tile. The canopy keeps leaves at the bottom centre so it meets the top trunk cell. Objects are alpha cut-outs in the shader (alpha under 0.5 is transparent), so nothing is translucent.

## Icons for the UI

`art/icons.js`: `itemIconCanvas(itemKey, scale = 2)` returns a cached HTMLCanvasElement (nearest-neighbour upscaled) and `itemIconURL(itemKey, scale)` a data URL; `buffIconURL(buffKey)` for data/buffs.js icons. The Svelte UI uses these. All three throw on an unknown key. Buff icons (buff_icons.js) are a 16 x 16 rounded badge in the buff colour with a 5 x 5 emblem at 2x; debuffs have a notched frame.

## Effects

`fx_*` extras: `fx_slash_0..3` (sword smear arcs), `fx_ring`, `fx_star`. Optional; add when used.
