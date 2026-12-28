/**
 * Finds: everything the world holds for someone who wanders. This class is the one hook the game owns (`game.finds`): it keeps the
 * world clock, the moving props and the people with schedules, the points of interest the generator reports, the explored map and the
 * map in hand, discoveries, worn floors that crumble, rumour boards, and the creatures-free parts of trading with people on the road.
 * The generator knows nothing of it: structures drop records (`b.prop`) that arrive with a column's spawns and are sorted here.
 */
import {putBlob, solidTopOf} from "../shaders/blob.js";
import {blocks, ID} from "../blocks.js";
import {ITEM} from "../items.js";
import {skyState} from "../render.js";
import {CS} from "../constants.js";
import {columnKey} from "../world.js";
import {Props} from "./props.js";
import {SkyShips} from "./skyships.js";
import {Fireworks} from "./festive/fireworks.js";
import {LanternFest} from "./festive/lanterns.js";
import {FESTIVAL_EVE_TIME, festivalNight, nextFestivalDay} from "./festive/show.js";
import {People} from "./people.js";
import {Shrines} from "./shrines.js";
import {Beacons} from "../beacon/runtime.js"; // Light Gardens: mirror towers, cranks, rewards (beacon/)
import {MapData, tileOfColumn} from "./mapdata.js";
import {MapHold, MAP_PIXELS, MAP_SCALE, REDRAW_PERIOD, glyphOf} from "./mapitem.js";
import {restoreTownHues, townHuesJson, townKeyOf} from "./hue.js";
import {chairAt} from "../giantseats/trail.js";
import {viewFrom} from "../giantseats/view.js";
import {viewLine} from "../giantseats/lore.js";
import {rumourFor, scrapTarget, unpackTarget, WONDER_FOUND_RADIUS} from "./registry.js";
import {Treasure} from "./treasure.js"; // Treasure Maps: an X on far land, a chest buried there (treasure.js)
import {SHOPS} from "../trades.js";
import {JOB_TRADES} from "../shops/jobtrades.js";
import {slotsOf} from "../shops/satchel.js";
import {allows, worldIdOf} from "../universe/profiles.js"; // the World Profile: which props a world holds (universe/profiles.js)
import {FIGURES, tagOf, lineOf} from "../occupations/table.js";
import {gnomeName} from "../alive/villages.js";
import {FarmWork} from "../fields/work.js";

/** Seconds between exploration passes, the most columns inked in one pass (keeps a frame short), and the base reveal radius in blocks. */
const EXPLORE_PERIOD = 0.4, EXPLORE_PER_PASS = 14, REVEAL_BASE = 72;
/** Reveal radius grows by this many blocks per block the player stands above this height (a summit shows far; see the plan's "survey"). */
const REVEAL_PER_HEIGHT = 2.5, REVEAL_FROM_Y = 56;
/** Seconds between discovery checks, and the distance in blocks at which a lamplighter or trader can be talked to. */
const DISCOVER_PERIOD = 1, TALK_REACH = 5;
/** A lamp taking its flame: ember colour and burst [count, speed, size, life, gravity (negative rises)]; going out: smoke colour and burst; and the sound's volume. */
const LAMP_SPARK_RGB = [1, 0.65, 0.2], LAMP_SPARKS = [16, 1.3, 0.07, 0.9, -0.5];
const LAMP_SMOKE_RGB = [0.62, 0.62, 0.64], LAMP_SMOKE = [8, 0.35, 0.1, 1.5, -1.4], LAMP_FX_VOLUME = 0.5;
/** Lines a lamplighter says, by the hour: dusk and night (time of day above 0.5) or day. */
const LAMPLIGHTER_DAY = ["The lamps are all trimmed. Walk safe.", "I light this road every dusk. Somebody has to.", "Follow the lamps and you will not get lost."];
const LAMPLIGHTER_NIGHT = ["Stay on the lit road after dark.", "Mind the dark between the lamps.", "Long night ahead. The lamps will hold."];

/** Lines a worshipper says when talked to. */
const WORSHIPPER_LINES = ["Shh. It is listening.", "My grandmother knelt here. Her grandmother too.", "It opens for anyone who comes quietly.", "Where does it go? Somewhere with a sky of its own."];

/** Pure function. A short text line by a number. @example pickLine(["a", "b"], 3) // "b" */
const pickLine = (list, n) => list[Math.abs(Math.floor(n)) % list.length];

export class Finds {
  /**
   * @param {object} game - the Game
   * @param {number} daySeconds - length of a game day in seconds
   */
  constructor(game, daySeconds) {
    this.g = game; this.daySeconds = daySeconds;
    this.world = null;
    this.mapHold = new MapHold(game.renderer.handScene);
    this.reset();
  }

  /** Command. Clears every per-world store. */
  reset() {
    this.props?.clear(); this.people?.clear(); this.shrines?.clear(); this.beacons?.dispose(); this.sky?.dispose(); this.fireworks?.stop(); this.lanterns?.stop();
    this.props = null; this.people = null; this.shrines = null; this.beacons = null; this.sky = null; this.fireworks = null; this.lanterns = null;
    this.clock = 0; this.day = 0; this.lastTod = 0;
    this.map = new MapData();
    this.pois = new Map();
    this.seen = new Map();
    this.found = new Set();
    this.exploreT = 0; this.discoverT = 0; this.mapT = 0; this.boardReads = 0; this.talks = 0; this.scraps = [];
    this.crumbling = new Map();
    this.treasure = null;
    this.lastDrawn = {key: "", x: 0, z: 0, version: -1};
  }

  /**
   * Command. Starts for a new world: builds the prop and people managers on the world's scene, restores saved state.
   * @param {object|null} saved - what `snapshot()` returned for this world (or null)
   */
  start(saved) {
    this.reset();
    this.world = this.g.world;
    this.props = new Props(this.g.renderer.scene, this.world);
    this.people = new People(this.g.renderer.scene, this.world);
    const blobTop = solidTopOf(this.world);
    this.people.blob = (owner, feet, size, sky) => putBlob(owner, feet, size, blobTop, sky); // the blob shadow under a figure (shaders/blob.js)
    this.people.unblob = owner => this.g.renderer.blobs.drop(owner);
    this.shrines = new Shrines(this.g);
    this.beacons = new Beacons(this.g, saved?.beacons);
    this.people.farm = new FarmWork({world: this.world, sim: this.g.sim, shops: this.g.shops ?? null, day: () => this.g.sundries?.days ?? 0});
    this.people.fx = (kind, x, y, z) => this.lampFx(kind, x, y, z);
    this.sky = new SkyShips(this.g.renderer.scene, this.world.terrain, this.g.renderer.camera);
    this.fireworks = new Fireworks(this.g);
    this.fireworks.start();
    this.lanterns = new LanternFest(this.g);
    this.lanterns.start();
    const tod = this.g.timeOfDay;
    this.day = saved?.day ?? 0; this.lastTod = tod;
    this.map.load(saved?.map);
    for (const [type, name, x, z] of saved?.pois ?? []) this.addPoi({type, name, x, z});
    for (const [x, z, glyph, name] of saved?.seen ?? []) this.seen.set(`${x},${z}`, {x, z, glyph, name});
    for (const key of saved?.found ?? []) this.found.add(key);
    this.scraps = (saved?.scraps ?? []).map(([x, z, name]) => ({x, z, name}));
    this.treasure = new Treasure(this.g, saved?.treasure);
    restoreTownHues(saved?.hues);
    this.clock = (this.day + tod) * this.daySeconds;
  }

  /**
   * Command. Moves the calendar to the evening before the next festival night: sets the day and the game's time of day, so the town shows
   * (finds/festive/show.js) start a few minutes later. Used by the Festival Night place.
   */
  goToFestival() {
    const eve = FESTIVAL_EVE_TIME;
    this.day = festivalNight(this.day) && this.g.timeOfDay < eve ? this.day : nextFestivalDay(this.day);
    this.g.timeOfDay = eve; this.lastTod = eve;
    this.clock = (this.day + eve) * this.daySeconds;
  }

  /** Command. Stops: frees the managers (leaving a world). */
  stop() { this.props?.clear(); this.people?.clear(); this.shrines?.clear(); this.beacons?.dispose(); this.sky?.dispose(); this.fireworks?.stop(); this.lanterns?.stop(); this.props = null; this.people = null; this.shrines = null; this.beacons = null; this.sky = null; this.fireworks = null; this.lanterns = null; this.treasure = null; this.world = null; }

  /** Query. Everything to keep in the save file. */
  snapshot() {
    return {day: this.day, map: this.map.toJSON(), scraps: this.scraps.map(t => [t.x, t.z, t.name]), treasure: this.treasure?.toJSON(), pois: [...this.pois.values()].map(p => [p.type, p.name, p.x, p.z]), seen: [...this.seen.values()].map(s => [s.x, s.z, s.glyph, s.name]), found: [...this.found], hues: townHuesJson(), beacons: this.beacons?.snapshot()};
  }

  /* ---------------- records from the generator ---------------- */

  /**
   * Command. Sorts a column's spawn list: prop records go to the managers, part records to the light engine, the rest (creature spawn points) is returned.
   *
   * @param {object[]} list - spawns from a generated column
   * @param {{cx: number, cz: number}} col
   * @returns {object[]} the creature spawns
   */
  takeProps(list, col) {
    const rest = [], colKey = columnKey(col.cx, col.cz), props = [], worldId = worldIdOf(this.world);
    for (const s of list) {
      if (s.kind !== "@prop") { rest.push(s); continue; }
      if (!allows(worldId, `prop:${s.prop}`)) continue; // a record the world's profile does not hold (universe/profiles.js): nobody kneels at a pedestal on the Moon
      if (s.prop === "poi") this.addPoi(s);
      else if (s.prop === "route") this.people.addRoute({...s, from: townKeyOf(...s.from), to: townKeyOf(...s.to)});
      else if (s.prop === "farmer") this.people.addFarmer(s, colKey);
      else if (s.prop === "worshipper") this.people.addWorshipper(s, colKey); // the kneeling folk of a portal shrine or a pedestal (structures/portalshrine.js, space/terrain.js)
      else if (s.prop === "vehicle") this.g.military.vehicles.adopt(s); // the moon buggy at a lander site (space/moonsites.js)
      else if (s.prop === "portal_shrine") this.shrines.add(s, colKey);
      else if (s.prop === "beacon_site") this.beacons.add(s, colKey); // a Light Garden (beacon/site.js)
      else if (s.prop === "sign_text") this.g.signals.decor.setGenerated(s.x, s.y, s.z, s.lines); // lobby directories, lift plaques (structures/towerlife.js)
      else if (s.prop === "part") this.g.light.adopt(s); // a working machine part of a find (light/worldparts.js)
      else props.push(s);
    }
    if (props.length) this.props.add(props, colKey);
    return rest;
  }

  /** Command. Registers a point of interest (once per place): {type, name, x, z}. */
  addPoi(s) {
    const key = `${s.type}:${Math.round(s.x)},${Math.round(s.z)}`;
    if (!this.pois.has(key)) this.pois.set(key, {key, type: s.type, name: s.name, x: Math.round(s.x), y: Math.round(s.y ?? 0), z: Math.round(s.z)});
  }

  /** Command. A column was unloaded: its props and farmers go with it. */
  columnUnloaded(col) {
    const key = columnKey(col.cx, col.cz);
    this.props?.removeColumn(key); this.people?.removeColumn(key); this.shrines?.removeColumn(key); this.beacons?.removeColumn(key);
  }

  /* ---------------- per frame ---------------- */

  /** Command. A road lamp takes a flame from the lamplighter's pole (ember sparks, a soft crackle) or is snuffed out (a puff of smoke, a hiss). */
  lampFx(kind, x, y, z) {
    const lit = kind === "ignite", [n, speed, size, life, gravity] = lit ? LAMP_SPARKS : LAMP_SMOKE;
    this.g.sound(lit ? "fire_ignite" : "fire_extinguish", x, y, z, {volume: LAMP_FX_VOLUME});
    this.g.particles.burst([x, y, z], lit ? LAMP_SPARK_RGB : LAMP_SMOKE_RGB, n, speed, size, life, gravity);
  }

  /**
   * Command. Advances the clock and everything that moves; inks the map; checks discoveries and worn floors.
   * @param {number} dt - seconds
   * @param {boolean} [backdrop] - the title screen: the clock runs on its own (the time of day stands still there) and nothing else is checked
   */
  update(dt, backdrop = false) {
    const g = this.g, p = g.player, tod = g.timeOfDay;
    if (backdrop) this.clock += dt;
    else {
      if (tod < this.lastTod - 0.25) this.day++;
      this.lastTod = tod;
      this.clock = (this.day + tod) * this.daySeconds;
    }
    const sky = skyState(tod).day, feet = {x: p.body.x, y: p.body.y, z: p.body.z};
    this.props.setSkyScale(0.15 + 0.85 * sky); this.people.setSkyScale(0.15 + 0.85 * sky);
    this.props.update(dt, this.clock, feet, g.weather?.wind); // strings of lights sway with the weather's wind
    this.people.update(dt, this.clock, feet, 1 - sky, this.daySeconds, !!g.weather?.wet); // farmers go in when it pours; road lamps follow the lamplighter
    this.sky.update(this.clock, p.eye, sky);
    if (backdrop) return;
    this.shrines.update();
    this.beacons.update(dt);
    this.treasure.update(dt);
    this.fireworks.update(this.clock, this.day, this.daySeconds, p.eye, this.pois.values());
    this.lanterns.update(this.clock, this.day, this.daySeconds, p.eye, this.pois.values());
    this.exploreT -= dt; this.discoverT -= dt;
    if (this.exploreT <= 0) { this.exploreT = EXPLORE_PERIOD; this.explore(feet); }
    if (this.discoverT <= 0) { this.discoverT = DISCOVER_PERIOD; this.discover(feet); }
    this.updateCrumble(dt, feet);
  }

  /** Command. Inks the columns around the player that are loaded and not yet on the map. */
  explore(feet) {
    const w = this.world, reveal = REVEAL_BASE + Math.max(0, feet.y - REVEAL_FROM_Y) * REVEAL_PER_HEIGHT, reach = Math.ceil(reveal / CS);
    const ccx = Math.floor(feet.x / CS), ccz = Math.floor(feet.z / CS), terrain = w.terrain;
    const regionByte = (x, z) => terrain.regionAt(x, z).region.id & 255;
    // only loaded columns can be inked: look no farther than the farthest one (high up the reveal reaches thousands of columns,
    // and walking all of them every pass cost the summit about 10 ms a step)
    let loaded = 0;
    for (const col of w.columns.values()) loaded = Math.max(loaded, Math.abs(col.cx - ccx), Math.abs(col.cz - ccz));
    const r = Math.min(reach, loaded);
    let made = 0;
    for (let dz = -r; dz <= r && made < EXPLORE_PER_PASS; dz++) for (let dx = -r; dx <= r && made < EXPLORE_PER_PASS; dx++) {
      if (Math.hypot(dx, dz) * CS > reveal) continue;
      const cx = ccx + dx, cz = ccz + dz, key = columnKey(cx, cz);
      if (this.map.has(key)) continue;
      const col = w.column(cx, cz);
      if (!col || !col.ready) continue;
      this.map.record(key, tileOfColumn(col, cx, cz, regionByte));
      made++;
    }
  }

  /** Command. Marks wonders the player has come close to and says so once. */
  discover(feet) {
    for (const poi of this.pois.values()) {
      if (poi.type !== "wonder" || this.found.has(poi.key)) continue;
      if (Math.hypot(poi.x - feet.x, poi.z - feet.z) > WONDER_FOUND_RADIUS) continue;
      this.found.add(poi.key);
      this.g.say(`Found: ${poi.name}`);
    }
  }

  /** Command. A worn floor tile gives way a moment after something stands on it. */
  updateCrumble(dt, feet) {
    const w = this.world, x = Math.floor(feet.x), y = Math.floor(feet.y - 0.05), z = Math.floor(feet.z), id = w.getBlock(x, y, z);
    const key = `${x},${y},${z}`;
    if (id > 0 && blocks[id].crumble && this.g.player.body.onGround && !this.crumbling.has(key)) {
      this.crumbling.set(key, blocks[id].crumble);
      this.g.sound("dig_stone", x + 0.5, y + 0.5, z + 0.5, {volume: 0.5});
    }
    for (const [k, t] of this.crumbling) {
      const left = t - dt;
      if (left > 0) { this.crumbling.set(k, left); continue; }
      this.crumbling.delete(k);
      const [cx, cy, cz] = k.split(",").map(Number);
      if (w.getBlock(cx, cy, cz) === ID.crumble_tile) { this.g.sim.set(cx, cy, cz, 0); this.g.sound("dig_gravel", cx + 0.5, cy + 0.5, cz + 0.5); }
    }
  }

  /* ---------------- the map in hand ---------------- */

  /** Query. Whether the selected item is a map shown in two hands: the Wayfarer's Map, or a Treasure Map (which shows its own X on the same paper). */
  get mapHeld() { const s = this.g.inventory?.held; return !!s && (s.id === ITEM.wayfarer_map || s.id === ITEM.treasure_map); }

  /**
   * Query. The marks the map shows: charted shrines, and points of interest on inked land (wonders hollow until you have been there). A Treasure Map held shows the same land
   * with only its own X.
   */
  marks() {
    const held = this.g.inventory?.held;
    if (held?.id === ITEM.treasure_map) return this.treasure?.marksFor(held) ?? [];
    const out = [];
    for (const e of this.g.atlas.entries) out.push({x: e.x, z: e.z, glyph: "shrine"});
    for (const poi of this.pois.values()) {
      if (!this.map.has(columnKey(Math.floor(poi.x / CS), Math.floor(poi.z / CS)))) continue;
      out.push({x: poi.x, z: poi.z, glyph: glyphOf(poi.type), hollow: poi.type === "wonder" && !this.found.has(poi.key)});
    }
    for (const s of this.seen.values()) out.push({x: s.x, z: s.z, glyph: s.glyph, hollow: true}); // seen from a giant's seat, not yet visited
    for (const t of this.scraps) out.push({x: t.x, z: t.z, glyph: "scrap"});
    out.push(...(this.treasure?.marks() ?? []));
    return out;
  }

  /**
   * Command. Places the map in hand (called with the camera, after the ordinary hand). Redraws the picture when the player moved, the ink
   * changed, or a short while passed.
   */
  drawHand(camera, dt, light, speed) {
    const held = this.mapHeld;
    if (held) this.g.hand.setItem(0);
    this.mapHold.update(camera, dt, {held, light, speed, using: this.g.input.isDown("use")});
    if (!held) return;
    const p = this.g.player, b = p.body, last = this.lastDrawn;
    this.mapT -= dt;
    const moved = Math.hypot(b.x - last.x, b.z - last.z) >= MAP_SCALE / 2 || Math.abs(p.yaw - (last.yaw ?? 0)) > 0.05;
    if (!moved && last.version === this.map.version && this.mapT > 0) return;
    this.mapT = REDRAW_PERIOD;
    const charted = new Set(this.g.atlas.entries.map(e => e.id & 255));
    this.mapHold.redraw(this.map, {x: b.x, z: b.z, yaw: p.yaw}, this.marks(), columnKey, charted);
    this.lastDrawn = {x: b.x, z: b.z, yaw: p.yaw, version: this.map.version};
  }

  /* ---------------- using things ---------------- */

  /**
   * Command. The use button (right click) before the game handles creatures and blocks. Returns true when it used the click.
   *
   * @param {object|null} target - block hit {x, y, z, id, t}
   * @param {object|null} held - item definition in hand, or null
   * @param {number[]} eye @param {number[]} dir - the ray
   */
  use(target, held, eye, dir) {
    const g = this.g;
    if (held?.key === "map_scrap") { this.useScrap(); return true; }
    if (held?.key === "treasure_map") { this.treasure.use(g.inventory.held); return true; }
    if (held?.key === "firework_rocket" && (this.boostGlider() || this.launchRocket(target, eye))) return true;
    if (target && this.shrines?.useAt(target)) return true;
    if (target && this.beacons?.useCrank(target, g.player.sneaking)) return true; // the crank at the foot of a Light Garden tower
    const folk = this.people?.worshipperHit(eye, dir, TALK_REACH);
    if (folk && (!target || folk.t < target.t)) { this.talkToWorshipper(folk.worshipper); return true; }
    const hit = this.people?.rayHit(eye, dir, TALK_REACH);
    if (hit && (!target || hit.t < target.t)) { this.talkTo(hit.walker); return true; }
    if (target && blocks[target.id].board) { g.say(rumourFor(g.world.terrain, target.x, target.z, this.found, this.boardReads++)); g.sound("ui_open", target.x, target.y, target.z, {volume: 0.4}); return true; }
    return false;
  }

  /** Command. A rocket used while gliding pushes the glider along the look direction (like an elytra boost) and is used up. Returns false when not gliding. */
  boostGlider() {
    const g = this.g;
    if (!g.player.boostGlide()) return false;
    g.sound("firework_launch", undefined, undefined, undefined, {volume: 0.5});
    if (g.player.mode === "survival") g.inventory.takeOne(g.inventory.selected);
    return true;
  }

  /**
   * Command. Launches a firework rocket from the spot the player aims at (the top of the block hit, or a point ahead on the ground below).
   * Returns false when the aimed block is something with its own use (a crate, a door, a bench).
   */
  launchRocket(target, eye) {
    const g = this.g, def = target && blocks[target.id];
    if (def && (def.container || def.station || def.shape === "door" || def.board || def.shrine || def.seat)) return false;
    const base = target ? [target.x + 0.5, target.y + 1, target.z + 0.5] : [Math.floor(eye[0]) + 0.5, g.world.topY(Math.floor(eye[0]), Math.floor(eye[2])) + 1, Math.floor(eye[2]) + 0.5];
    this.fireworks.launch(base, this.clock, base[1], eye);
    g.sound("firework_launch", base[0], base[1], base[2], {volume: 0.5});
    if (g.player.mode === "survival") g.inventory.takeOne(g.inventory.selected);
    return true;
  }

  /** Command. A word with a worshipper of a portal shrine or pedestal: one short line, by the kneeler's own number. */
  talkToWorshipper(w) {
    const g = this.g, {spec} = w;
    if (spec.site !== undefined && this.beacons.talk(w)) return; // a Lightkeeper tells its part of the story (beacon/lore.js)
    g.sound("mob_gnome_hello", spec.x, spec.y + 1, spec.z);
    g.say(`Worshipper: ${pickLine(WORSHIPPER_LINES, spec.phase)}`);
  }

  /** Command. A talk with a road walker: a lamplighter says a line, a caravan opens its stock. */
  talkTo(w) {
    const g = this.g, night = g.timeOfDay > 0.5;
    g.sound("mob_gnome_hello", w.pos.x, w.y + 1, w.pos.z);
    const row = FIGURES[w.kind], speaker = tagOf(gnomeName(w.id, 0), row.title), who = {key: `figure:${w.id}`, holder: w, name: gnomeName(w.id, 0)}; // the bag it carries (shops/satchel.js); a name and a trade for every person on the road and in the fields
    if (JOB_TRADES[w.kind]) { // the farmer, the lamplighter and the courier trade what their work makes (shops/jobtrades.js), and say a line in the card
      const line = w.kind === "lamplighter" ? pickLine(night ? LAMPLIGHTER_NIGHT : LAMPLIGHTER_DAY, w.phase) : lineOf(row, this.talks++);
      g.emit("trade", {mob: null, offers: g.shops.carry(who, g.shops.workOffers(w.kind, w.pos.x, w.pos.z), slotsOf(w.kind)), shop: JOB_TRADES[w.kind].title, card: {title: speaker, lines: [`Now: ${row.doing}.`, `"${line}"`]}});
    } else if (w.kind === "caravan") g.emit("trade", {mob: null, offers: g.shops.carry(who, [...SHOPS.caravan.sells, ...SHOPS.caravan.buys], slotsOf("caravan")), shop: SHOPS.caravan.name, card: {title: speaker, lines: [`Now: ${row.doing}.`]}});
    else throw new Error(`finds: no talk for the figure "${w.kind}"`);
  }

  /** Command. Reads a map scrap: inks the land around the cache it points at and marks it, or says it is blank. */
  useScrap() {
    const g = this.g, from = unpackTarget(g.inventory.held.dur ?? 0), target = from && scrapTarget(g.world.terrain, from.x, from.z);
    if (!target) { g.say("The scrap is too faded to read"); return; }
    if (!this.scraps.some(t => t.x === target.x && t.z === target.z)) this.scraps.push(target);
    g.say(`The scrap points at a ${target.name}, about ${Math.round(Math.hypot(target.x - g.player.body.x, target.z - g.player.body.z))} blocks away: marked on your map`);
  }

  /**
   * Command. The player sat down on a seat block: in a giant's chair this turns the view outward and marks what the seat sees on the map (giantseats/view.js), and says so.
   * Does nothing for any other seat. The marks are kept in the save (`seen`).
   *
   * @param {{x: number, z: number}} t - the seat block
   */
  seated(t) {
    const g = this.g, terrain = g.world.terrain, seat = chairAt(terrain, t.x, t.z);
    if (!seat) return;
    g.player.yaw = seat.yaw;
    const fresh = viewFrom(terrain, seat).filter(m => !this.seen.has(`${m.x},${m.z}`));
    for (const m of fresh) this.seen.set(`${m.x},${m.z}`, m);
    this.map.version++;
    g.say(viewLine(seat.kind, fresh.length));
  }

  /** Command. Frees the map model. */
  dispose() { this.stop(); this.mapHold.dispose(); }
}

