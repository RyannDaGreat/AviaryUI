/**
 * Icon art test: `node tests/icons.mjs` from apps/burrow. Checks that
 *  - every item has a 16 x 16 icon with enough solid pixels, the same every time, and registered as `icon:<key>`;
 *  - items whose icon descriptors differ never share identical pixels, and items with identical descriptors (same art, palette, tile) are told apart too (the count is reported);
 *  - every projectile and art key has a sprite of at most 24 x 24 and a registered painter, `proj:hook_head` is 10 x 10;
 *  - every buff has a 16 x 16 icon.
 * Exits with code 1 if anything fails.
 */
import {ITEMS} from "../src/game/data/items.js";
import {PROJECTILES} from "../src/game/data/projectiles.js";
import {BUFFS} from "../src/game/data/buffs.js";
import {iconArt, registerIconSprites} from "../src/game/art/itemart.js";
import {projectileArt, registerProjectileSprites, hookHeadArt} from "../src/game/art/projart.js";
import {buffArt} from "../src/game/art/buff_icons.js";

const ICON = 16, MAX_PROJECTILE = 24, HOOK = 10;
const MIN_SOLID = 12;  // an icon with fewer solid pixels than this is a speck, not a picture

let failed = 0;
/** Command. Print a failed check and count it. */
function check(name, ok, detail = "") {
  if (!ok) { console.log(`FAIL  ${name}  ${detail}`); failed++; }
}
/** Query. Number of non-transparent pixels. */
const solidPixels = art => { let n = 0; for (let i = 3; i < art.data.length; i += 4) if (art.data[i] > 0) n++; return n; };
/** Query. The pixels of an image as a string key (for finding identical images). */
const pixelKey = art => Buffer.from(art.data).toString("base64");
/** Pure function. The icon descriptor of an item as a string (a placeable's missing state counts as 0). @example descriptor({icon: {art: "bow", c: ["#1"]}}) // '{"art":"bow","c":["#1"]}' */
const descriptor = item => JSON.stringify({...item.icon, ...(item.icon.tile ? {state: item.icon.state ?? 0} : {})});

const atlas = new Map();
const fakeAtlas = {register: (key, painter) => atlas.set(key, painter)};
registerIconSprites(fakeAtlas);
registerProjectileSprites(fakeAtlas);

const fresh = await import("../src/game/art/itemart.js?second");
const groups = new Map();
for (const item of ITEMS) {
  const art = iconArt(item.key), tag = `icon ${item.key}`;
  check(`${tag} size`, art.w === ICON && art.h === ICON, `${art.w}x${art.h}`);
  check(`${tag} solid pixels`, solidPixels(art) >= MIN_SOLID, `${solidPixels(art)} solid`);
  check(`${tag} deterministic`, pixelKey(art) === pixelKey(fresh.iconArt(item.key)));
  check(`${tag} registered`, atlas.has(`icon:${item.key}`) && pixelKey(atlas.get(`icon:${item.key}`)()) === pixelKey(art));
  const key = pixelKey(art);
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(item);
}

let differentDescriptor = 0, sameDescriptor = 0, samePlaced = 0;
for (const items of groups.values()) {
  if (items.length < 2) continue;
  const names = items.map(i => i.key).join(", ");
  if (new Set(items.map(descriptor)).size > 1) { differentDescriptor++; check(`identical pixels with different descriptors: ${names}`, false); }
  else if (items[0].icon.tile || items[0].icon.wall) { samePlaced++; console.log(`note  same placed object, same icon (allowed): ${names}`); }
  else { sameDescriptor++; check(`identical pixels with identical descriptors (give them a look): ${names}`, false); }
}
console.log(`icons: ${ITEMS.length} items, ${groups.size} distinct images, ${differentDescriptor} groups identical across descriptors, ${sameDescriptor} groups identical within one painted descriptor, ${samePlaced} groups identical because they place the same object (allowed)`);

let projectiles = 0;
const arts = new Set();
for (const [key, def] of Object.entries(PROJECTILES)) {
  arts.add(def.art);
  const art = projectileArt(key), tag = `projectile ${key}`;
  check(`${tag} size`, art.w <= MAX_PROJECTILE && art.h <= MAX_PROJECTILE, `${art.w}x${art.h}`);
  check(`${tag} solid pixels`, solidPixels(art) > 0);
  check(`${tag} deterministic`, pixelKey(art) === pixelKey(projectileArt(key)));
  projectiles++;
}
for (const art of arts) check(`proj:${art} registered`, atlas.has(`proj:${art}`) || art in PROJECTILES);
for (const key of Object.keys(PROJECTILES)) check(`proj:${key} registered or painted by bosses.js`, atlas.has(`proj:${key}`) || ["hollow_bolt", "hollow_bolt_big"].includes(key));
const hook = hookHeadArt();
check("proj:hook_head size", hook.w === HOOK && hook.h === HOOK && atlas.has("proj:hook_head"), `${hook.w}x${hook.h}`);
console.log(`projectiles: ${projectiles} keys, ${arts.size} art keys checked`);

for (const key of Object.keys(BUFFS)) {
  const art = buffArt(key);
  check(`buff ${key} size`, art.w === ICON && art.h === ICON);
  check(`buff ${key} solid pixels`, solidPixels(art) >= MIN_SOLID);
}
console.log(`buffs: ${Object.keys(BUFFS).length} checked`);
console.log(failed ? `${failed} FAILED` : "all icon checks passed");
process.exit(failed ? 1 : 0);
