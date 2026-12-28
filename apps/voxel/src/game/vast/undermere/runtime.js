/**
 * Undermere at run time (agents/plans/undermere2.md "Devices", "Discovery log"): the wick wells that wake their district's lamps; the water
 * gate that empties the Heart's sump; the Heart's dials and lever, which wake every lamp, the core and the ceiling (from the rim toward the
 * Spindle); the Skyglass lever that opens Pell's hatch and lets daylight down the shaft; the winch, the book lock of the Stacks, the letters,
 * the two books that link the city with the Library of Ages; and the discovery log.
 *
 * State lives in flags (saved with the world): um:well:<site>:<district>, um:drained:<site>, um:heart:<site> (with um:awake:<site>),
 * um:sky:<site>, um:seen:<site>, um:found:<find>. Woken blocks are switched in the loaded blocks without recording edits, and again on every
 * slab that loads (applyColumn), so a save stays small and a far district wakes when you get there. Waves switch at a fixed rate from lists
 * built from loaded columns only (O(loaded), never O(city)).
 */
import {ID, blocks} from "../../blocks.js";
import {CS} from "../../constants.js";
import {AGES} from "../../ages/catalog.js";
import {rotateOffset} from "../../structures/kit.js";
import {locateSlowly} from "../../places.js";
import {d8, boxesTouch} from "../kit.js";
import {DISTRICTS, MOOT_SECTOR, CAVERN, NEWEL_AT, FLOOR, SPINDLE, SPINDLE_LAMP_STEP, HEART_CONSOLE, crystalAt, groundTop} from "./plan.js";
import {layoutFor, roofAt, wallAt, scarAt} from "./draw.js";
import {sumpCells, coreCells, islandCell, heartRows, HEART_CODE} from "./island.js";
import {hatchCells, daylightCells} from "./tower.js";
import {LETTERS, DISCOVERIES, findOf, logNote} from "./story.js";
import {zoneOf} from "./zones.js";
import {PAGES} from "./pages.js";

/** Blocks switched per second by a wave: lamps, the ceiling, the draining sump, the daylight coming down the shaft. */
const LAMP_RATE = 60, CEILING_RATE = 1800, DRAIN_RATE = 1500, DAYLIGHT_RATE = 160;
/** Seconds of the fade when a winch or a book carries the player. */
const FADE = 0.6;
/** Books from this many different Ages open the Stacks. */
const BOOKS_FOR_DOOR = 3;
/** Held items that can light a well (keys containing these words). */
const FLAME = /torch|lantern|lamp|flare|lighter|candle/;
/** The balcony counts as "reached" within this many blocks of its middle (the first look at the city). */
const REVEAL_NEAR = 8;
/** Seconds between checks for finds by walking in or coming near (cheap, but no need every frame). */
const FIND_EVERY = 0.5;
/** Places in the balcony's local frame (u, rise over its floor, v): the winch's plate, where the winch sets you down below, and where it brings you up. */
const PLATE = [2, 0, 2], DOWN_AT = [4, 4], UP_AT = [0, 1, 4];
/** Zones that count as walking into a place of the log (zones.js name -> find id). */
const ZONE_FINDS = {moot: "moot", tower: "tower", skyglass: "tower", court: "court", stacks: "stacks", lived: "stacks", memorial: "fallen"};

/** Pure function. The flag key of a site. @example siteKey({x: 3, z: -4}) // "3,-4" */
export const siteKey = site => `${site.x},${site.z}`;

/**
 * Pure function. The ages whose books lie on a site's reading stands, from the flags.
 *
 * @param {Set<string>} flags @param {string} key
 * @returns {string[]}
 * @example restedAges(new Set(["um:rest:1,2:kettle", "um:rest:1,2:bough", "um:rest:9,9:gloam"]), "1,2") // ["kettle", "bough"]
 */
export const restedAges = (flags, key) => [...flags].filter(f => f.startsWith(`um:rest:${key}:`)).map(f => f.slice(`um:rest:${key}:`.length));

/**
 * Pure function. The ids found so far, from the flags.
 *
 * @example foundIds(new Set(["um:found:cairns", "um:well:1,2:0"])) // ["cairns"]
 */
export const foundIds = flags => [...flags].filter(f => f.startsWith("um:found:")).map(f => f.slice("um:found:".length));

/**
 * Pure function. Whether two dial readings (eights on top) match the Heart's code.
 *
 * @example codeMatches([3, 5]) // true
 * @example codeMatches([5, 3]) // false
 */
export const codeMatches = digits => digits.length === HEART_CODE.length && digits.every((d, i) => d === HEART_CODE[i]);

export class UndermereRuntime {
  /** Command. @param {object} host - the Vast runtime */
  constructor(host) { this.host = host; this.g = host.g; this.waves = []; this.site = null; this.onDeep = null; this.findClock = 0; }

  /** Query. The flags set (saved with the world). */
  get flags() { return this.g.vignettes.flags; }

  /** Command. A world starts: wake what the flags say whenever a deep slab (or a surface column) of a city arrives. */
  start() {
    this.waves = []; this.site = null; this.findClock = 0;
    this.onDeep = (col, y0, y1) => this.applyColumn(col.cx, col.cz, y0, y1);
    this.g.world.on("deep", this.onDeep);
    this.g.world.on("ready", col => this.applyColumn(col.cx, col.cz, 0, Infinity)); // the surface band: the top of Pell's shaft, under its cap
  }

  /** Command. The world stops. */
  stop() { this.waves = []; this.site = null; }

  /** Query. The Undermere site whose box holds a point, or null. */
  siteAt(x, z, y) { const hit = this.g.world.terrain.vast?.sitesAt(x, z, y).find(([k]) => k === "undermere"); return hit ? hit[1] : null; }

  /** Query. The world position of a point of the balcony's local frame (u, y, v). */
  balconyPoint(site, u, y, v) { const b = layoutFor(site).balcony, [dx, dz] = rotateOffset(u, v, b.rot); return [b.x + dx, y, b.z + dz]; }

  /** Command. One frame: the waves, and (every FIND_EVERY seconds) the finds made by walking in or coming near. */
  update(dt) {
    const g = this.g, b = g.player.body;
    for (const wv of this.waves) {
      wv.budget += wv.rate * dt;
      while (wv.budget >= 1 && wv.i < wv.list.length) { const [x, y, z, id, only] = wv.list[wv.i++]; if (only === undefined || g.world.getBlock(x, y, z) === only) g.world.setBlock(x, y, z, id, false); wv.budget--; }
    }
    this.waves = this.waves.filter(wv => wv.i < wv.list.length);
    this.findClock -= dt;
    if (this.findClock > 0) return;
    this.findClock = FIND_EVERY;
    this.site = b.y < 0 ? this.siteAt(Math.floor(b.x), Math.floor(b.z), Math.floor(b.y)) : null;
    if (this.site) this.lookAround(this.site, b);
  }

  /** Command. The finds of where the player stands: the first look from the balcony, the place they walked into, a spot they came near. */
  lookAround(site, b) {
    const key = siteKey(site), bal = layoutFor(site).balcony, [mx, , mz] = this.balconyPoint(site, 0, 0, 6);
    if (!this.flags.has(`um:seen:${key}`) && Math.abs(b.y - bal.y) < REVEAL_NEAR && Math.hypot(b.x - mx, b.z - mz) < REVEAL_NEAR) {
      this.flags.add(`um:seen:${key}`);
      this.g.say("Undermere. A whole city under the ground, and every lamp in it out.");
      this.found("balcony");
    }
    const zone = zoneOf(site, {x: Math.floor(b.x), y: Math.floor(b.y), z: Math.floor(b.z)});
    if (zone?.startsWith("district:")) this.found(DISTRICTS[Number(zone.slice(9))].id);
    else if (zone?.startsWith("hall:")) { const s = DISTRICTS.findIndex(d => d.hall === zone.slice(5)); if (s >= 0) this.found(DISTRICTS[s].id); }
    else if (ZONE_FINDS[zone]) this.found(ZONE_FINDS[zone]);
    for (const l of layoutFor(site).looks) if (Math.abs(b.y - l.y) < l.r && Math.hypot(b.x - l.x - 0.5, b.z - l.z - 0.5) < l.r) this.found(l.id);
  }

  /**
   * Command. Records a find (once): says which it is and how many of the log you have, with a stinger for the bigger ones.
   *
   * @param {string} id - story.js DISCOVERIES id
   */
  found(id) {
    const flag = `um:found:${id}`, d = findOf(id);
    if (!d) throw new Error(`undermere: no find "${id}" in story.js`);
    if (this.flags.has(flag)) return;
    this.flags.add(flag);
    const n = DISCOVERIES.indexOf(d) + 1, count = foundIds(this.flags).length;
    this.g.say(`Found ${count} of ${DISCOVERIES.length} (log ${n}): ${d.title}.${count === 1 ? " The command palette keeps the log: Undermere: what you have found." : ""}`);
    if (d.kind === "device" || d.kind === "look") this.g.music.stinger("discover");
  }

  /** Command. Opens the discovery log as a note. */
  log() { this.g.emit("vg-note", logNote(foundIds(this.flags))); }

  /**
   * Command. Switches the woken blocks of a column's rows y0..y1-1 to what the flags say (a slab just loaded).
   *
   * @param {number} cx @param {number} cz @param {number} y0 @param {number} y1
   */
  applyColumn(cx, cz, y0, y1) {
    const site = this.siteAt(cx * CS + CS / 2, cz * CS + CS / 2);
    if (!site) return;
    for (const [x, y, z, id, only] of this.wakeList(site, this.state(site), [cx * CS, cz * CS, cx * CS + CS - 1, cz * CS + CS - 1]))
      if (y >= y0 && y < y1 && (only === undefined || this.g.world.getBlock(x, y, z) === only)) this.g.world.setBlock(x, y, z, id, false);
  }

  /** Query. What a site's flags say: which districts' wells burn, and whether the sump is dry, the Heart runs, the ceiling is awake, the sky open. */
  state(site) {
    const k = siteKey(site), f = this.flags;
    return {wells: DISTRICTS.map((_, s) => f.has(`um:well:${k}:${s}`)), drained: f.has(`um:drained:${k}`), heart: f.has(`um:heart:${k}`), awake: f.has(`um:awake:${k}`), sky: f.has(`um:sky:${k}`)};
  }

  /**
   * Query. The blocks to switch in a rectangle for a state: [x, y, z, id, only?] (`only`: switch only when the block there is still that id).
   *
   * @param {object} site @param {object} st - state(site) or a part of it @param {number[]} rect - [x0, z0, x1, z1]
   * @returns {Array<Array<number>>}
   */
  wakeList(site, st, rect) {
    const L = layoutFor(site), out = [], inside = (x, z) => x >= rect[0] && x <= rect[2] && z >= rect[1] && z <= rect[3];
    const lit = s => st.heart || (s < MOOT_SECTOR && st.wells?.[s]);
    for (const lamp of L.lamps) if (lit(lamp.sector) && inside(lamp.x, lamp.z)) out.push([lamp.x, lamp.y, lamp.z, ID.um_lamp_lit]);
    for (const w of L.wells) if (st.wells?.[w.sector] && inside(w.x, w.z)) out.push([w.x, w.L + 1, w.z, ID.um_well_lit]);
    const island = (cells, id, only) => { for (const [u, y, v] of cells) { const [x, z] = islandCell(site, u, v); if (inside(x, z)) out.push([x, y, z, id, only]); } };
    const nearIsland = boxesTouch(L.moot.rect, rect), nearTower = boxesTouch(L.tower.rect, rect); // the sump's thousands of cells are looked at only near the island
    if (st.drained && nearIsland) island(SUMP(), 0, ID.water_8);
    if (st.heart && nearIsland) island(CORE(), ID.um_heart_lit);
    if (st.sky && nearTower) {
      for (const [x, y, z] of hatchCells(site, L.tower)) if (inside(x, z)) out.push([x, y, z, 0, ID.um_hatch]);
      for (const [x, y, z] of daylightCells(site, L.tower)) if (inside(x, z)) out.push([x, y, z, ID.um_daylight]);
    }
    if (!st.awake) return out;
    for (let z = rect[1]; z <= rect[3]; z++) for (let x = rect[0]; x <= rect[2]; x++) {
      const dx = x - site.x, dz = z - site.z, d = d8(dx, dz);
      if (d > wallAt(site, x, z) || scarAt(site, x, z) > 0) continue;
      const roof = roofAt(site, x, z), c = d > SPINDLE ? crystalAt(site, x, z, () => roof) : null;
      if (c) out.push([x, c.y, z, ID.um_crystal_lit]);
      if (d <= SPINDLE && d > SPINDLE - 1 && (Math.abs(dx) < 1 || Math.abs(dz) < 1 || Math.abs(Math.abs(dx) - Math.abs(dz)) < 1))
        for (let y = FLOOR + SPINDLE_LAMP_STEP; y < roof; y += SPINDLE_LAMP_STEP) out.push([x, y, z, ID.um_crystal_lit]);
    }
    return out;
  }

  /** Query. The rectangles [x0, z0, x1, z1] of the loaded columns that touch a site's box (a wave only works on what is loaded; the rest wakes as it loads). */
  loadedRects(site) {
    const r = NEWEL_AT + CS, out = [];
    for (const col of this.g.world.columns.values()) {
      const x0 = col.cx * CS, z0 = col.cz * CS;
      if (x0 + CS > site.x - r && x0 <= site.x + r && z0 + CS > site.z - r && z0 <= site.z + r) out.push([x0, z0, x0 + CS - 1, z0 + CS - 1]);
    }
    return out;
  }

  /** Command. Starts a wave of a part of the state over the loaded columns, sorted by `order` (smaller first). */
  wave(site, part, order, rate) {
    const list = this.loadedRects(site).flatMap(rect => this.wakeList(site, part, rect));
    this.waves.push({list: list.map(e => [order(e), e]).sort((a, b) => a[0] - b[0]).map(([, e]) => e), i: 0, budget: 0, rate});
  }

  /**
   * Command. Right click on a block of Undermere. Returns true when handled.
   *
   * @param {{x: number, y: number, z: number, id: number}} t @param {object|null} held - the held item (items.js)
   */
  use(t, held) {
    const use = blocks[t.id].umUse;
    if (!use) return false;
    const site = this.siteAt(t.x, t.z, t.y);
    switch (use) {
      case "well": return this.useWell(site, t, held);
      case "winch": return this.useWinch(site, t);
      case "rest": return this.useRest(site, t, held);
      case "letter": return this.readLetter(site, t);
      case "dial": return this.turnDial(site, t);
      case "gate": return this.turnGate(site, t);
      case "lever": return this.pullLever(site, t);
      case "page": case "notice": this.g.emit("book", {note: PAGES[use]}); this.g.sound("page_turn", t.x + 0.5, t.y + 0.5, t.z + 0.5); return true; // blocks of 2.3 left in old saves
      case "book_city": this.travelToCity(); return true;
      case "book_library": this.travelToLibrary(); return true;
      default: return false; // lamps, crystals, the plate and the door have no use of their own (inspect speaks for them)
    }
  }

  /** Command. A well: with a flame it lights and wakes its district's lamps. */
  useWell(site, t, held) {
    const g = this.g;
    if (!site) return false;
    const w = layoutFor(site).wells.find(q => q.x === t.x && q.z === t.z);
    if (!w) return false;
    const name = DISTRICTS[w.sector].name;
    if (this.state(site).wells[w.sector]) { g.say(`${name}: the well burns.`); return true; }
    if (!held || !FLAME.test(held.key)) { g.say("The bowl is cold. It wants a flame: hold a torch or a lantern."); return true; }
    this.flags.add(`um:well:${siteKey(site)}:${w.sector}`);
    g.world.setBlock(t.x, t.y, t.z, ID.um_well_lit, false);
    g.sound("lamp_light", t.x + 0.5, t.y + 0.5, t.z + 0.5);
    this.wave(site, {wells: DISTRICTS.map((_, s) => s === w.sector)}, e => Math.hypot(e[0] - w.x, e[2] - w.z), LAMP_RATE);
    const count = this.state(site).wells.filter(Boolean).length;
    g.say(`${name} is lit. ${count === DISTRICTS.length ? "All eight wells burn, and still the roof stays dark: its light came from somewhere deeper." : `${count} of ${DISTRICTS.length} wells burn.`}`);
    return true;
  }

  /** Command. A letter: opens it as a note (the daylight page reads blank until the Skyglass is open) and counts it as a find. */
  readLetter(site, t) {
    if (!site) return false;
    const spot = layoutFor(site).letters.find(l => l.x === t.x && l.y === t.y && l.z === t.z);
    if (!spot) return false;
    const letter = LETTERS[spot.id], dark = letter.dark && !this.state(site).sky;
    this.g.emit("vg-note", {title: letter.title, text: dark ? letter.dark : letter.text});
    this.g.sound("page_turn", t.x + 0.5, t.y + 0.5, t.z + 0.5);
    if (!dark) this.found(spot.id);
    return true;
  }

  /** Command. A dial of the Heart: turns to the next numeral (a saved edit, so it keeps its setting). */
  turnDial(site, t) {
    const d = blocks[t.id].umDigit, next = (d + 1) % 8;
    this.g.world.setBlock(t.x, t.y, t.z, ID[`um_dial_${next}`]);
    this.g.sound("gear_turn", t.x + 0.5, t.y + 0.5, t.z + 0.5);
    return true;
  }

  /** Command. The water gate's wheel: empties the Heart's sump (top first). */
  turnGate(site, t) {
    const g = this.g;
    if (!site) return false;
    if (this.state(site).drained) { g.say("The wheel is wound all the way. Far under the island the sump stands empty."); return true; }
    this.flags.add(`um:drained:${siteKey(site)}`);
    g.sound("gear_turn", t.x + 0.5, t.y + 0.5, t.z + 0.5);
    this.wave(site, {drained: true}, e => -e[1], DRAIN_RATE);
    g.say("The wheel turns, stiff at first. Somewhere under the island, water starts to run away.");
    this.found("gate");
    return true;
  }

  /** Command. A lever: the Heart's (wakes it if the sump is dry and the dials read the lost) or the Skyglass's (opens the hatch once the Heart runs). */
  pullLever(site, t) {
    if (!site) return false;
    const {floor} = heartRows(), [lx, lz] = islandCell(site, HEART_CONSOLE[0] - 1, HEART_CONSOLE[1]);
    return t.x === lx && t.z === lz && t.y === floor + 2 ? this.pullHeart(site, t) : this.pullSky(site, t);
  }

  /** Command. The Heart's lever. */
  pullHeart(site, t) {
    const g = this.g, st = this.state(site);
    if (st.heart) { g.say("The Heart is running. The lever stays thrown."); return true; }
    if (!st.drained) { g.say("The lever will not move against the water. The sump must be emptied first."); return true; }
    const read = this.dialsAt(site).map(([x, y, z]) => blocks[g.world.getBlock(x, y, z)]?.umDigit);
    if (!codeMatches(read)) { g.sound("gear_turn", t.x + 0.5, t.y + 0.5, t.z + 0.5); g.say("The lever moves a hand's width and stops. The dials hold it: they want a number."); return true; }
    const k = siteKey(site);
    this.flags.add(`um:heart:${k}`); this.flags.add(`um:awake:${k}`);
    g.world.setBlock(t.x, t.y, t.z, ID.um_lever_on);
    g.sound("dial_open", t.x + 0.5, t.y + 0.5, t.z + 0.5);
    this.wave(site, {heart: true}, e => d8(e[0] - site.x, e[2] - site.z), CEILING_RATE / 4);
    this.wave(site, {awake: true}, e => -d8(e[0] - site.x, e[2] - site.z), CEILING_RATE);
    g.music.stinger("chart");
    g.say("Twenty-nine. The lever drops, and deep fire climbs the pipes. Lamps wake across the city, then the roof, from the rim inward.");
    this.found("heart");
    return true;
  }

  /** Query. The two dials' world cells [x, y, z], eights first (the upper one). */
  dialsAt(site) {
    const {floor} = heartRows(), [x, z] = islandCell(site, ...HEART_CONSOLE);
    return [[x, floor + 3, z], [x, floor + 2, z]];
  }

  /** Command. The Skyglass lever. */
  pullSky(site, t) {
    const g = this.g, st = this.state(site);
    if (st.sky) { g.say("The hatch stands open. The light keeps coming."); return true; }
    if (!st.heart) { g.say("The lever will not move. The hatch's seal is cold: the Lampwrights' locks drew their strength from the Heart."); g.sound("gear_turn", t.x + 0.5, t.y + 0.5, t.z + 0.5); return true; }
    this.flags.add(`um:sky:${siteKey(site)}`);
    g.world.setBlock(t.x, t.y, t.z, ID.um_lever_on);
    g.sound("dial_open", t.x + 0.5, t.y + 0.5, t.z + 0.5);
    this.wave(site, {sky: true}, e => -e[1], DAYLIGHT_RATE);
    g.music.stinger("victory");
    g.say("The seal breaks and the hatch swings up. Light comes down Pell's shaft, real light from the open sky, and falls on the floor at your feet.");
    this.found("skyglass");
    return true;
  }

  /** Command. A winch: the top one lowers you to the rim path when a counterweight stands on its plate; the bottom one brings you back up. */
  useWinch(site, t) {
    const g = this.g;
    if (!site) return false;
    const bal = layoutFor(site).balcony, top = Math.abs(t.y - (bal.y + 1)) < 2;
    if (!top) { this.ride(this.balconyPoint(site, UP_AT[0], bal.y + UP_AT[1], UP_AT[2]), "The winch hauls you up to the balcony."); return true; }
    const [px, py, pz] = this.balconyPoint(site, PLATE[0], bal.y + PLATE[1] + 1, PLATE[2]);
    if (g.world.getBlock(px, py, pz) !== ID.um_weight) { g.say("The drum turns, but the rope runs slack. Something heavy must stand on the plate beside it."); g.sound("gear_turn", t.x, t.y, t.z); return true; }
    const [dx, , dz] = this.balconyPoint(site, DOWN_AT[0], 0, DOWN_AT[1]);
    this.ride([dx, groundTop(CAVERN) + 1, dz], "The counterweight drops and the winch lets you down to the rim.");
    return true;
  }

  /** Command. A reading stand: a book from an Age leaves its picture there; books from three Ages open the Stacks. */
  useRest(site, t, held) {
    const g = this.g;
    if (!site) return false;
    const key = siteKey(site), rested = restedAges(this.flags, key);
    if (!held || held.kind !== "book" || !held.age || held.age === "home") {
      g.say(rested.length >= BOOKS_FOR_DOOR ? "The stands hold their pictures. The door is open." : `A reading stand by a shut door. ${rested.length} of ${BOOKS_FOR_DOOR} stands hold a book's picture.`);
      return true;
    }
    if (rested.includes(held.age)) { g.say("A stand already holds this Age. Bring a book from another one."); return true; }
    if (t.id === ID.um_rest_full) { g.say("This stand already holds a picture. Try another."); return true; }
    this.flags.add(`um:rest:${key}:${held.age}`);
    g.world.setBlock(t.x, t.y, t.z, ID.um_rest_full);
    g.sound("page_turn", t.x + 0.5, t.y + 0.5, t.z + 0.5);
    const name = AGES.find(a => a.id === held.age)?.name ?? held.age, count = rested.length + 1;
    if (count < BOOKS_FOR_DOOR) { g.say(`The stand takes the picture of ${name}. ${count} of ${BOOKS_FOR_DOOR}.`); return true; }
    this.openStacks(site);
    return true;
  }

  /** Command. The book lock is solved: the Stacks door opens (saved as edits). */
  openStacks(site) {
    const g = this.g, h = layoutFor(site).halls.find(q => q.type === "stacks");
    for (const u of [-1, 0]) for (let y = h.L + 1; y <= h.L + 3; y++) { const [dx, dz] = rotateOffset(u, 0, h.rot); g.world.setBlock(h.x + dx, y, h.z + dz, 0); }
    this.flags.add(`um:door:${siteKey(site)}`);
    g.sound("dial_open", h.x + 0.5, h.L + 2, h.z + 0.5);
    g.music.stinger("discover");
    g.say("Three Ages on three stands. The door of the Stacks grinds open.");
  }

  /** Command. Carries the player with a fade (winch rides and books). */
  async ride([x, y, z], line) {
    const g = this.g;
    g.emit("fade", {on: true, seconds: FADE});
    g.sound("gear_turn");
    await new Promise(r => setTimeout(r, FADE * 1000));
    g.player.teleport(x + 0.5, y, z + 0.5);
    g.emit("fade", {on: false, seconds: FADE});
    g.say(line);
  }

  /** Command. The book in the Library of Ages: to the balcony of the nearest Undermere. */
  travelToCity() {
    const b = this.g.player.body, site = this.g.world.terrain.vast.nearest("undermere", b.x, b.z);
    if (!site) { this.g.say("The book's picture shows only dark rock."); return; }
    const bal = layoutFor(site).balcony;
    this.ride(this.balconyPoint(site, 0, bal.y + 1, 6), "The page opens on a lake under a stone sky, and you are there.");
  }

  /** Command. The book in the Stacks: to the door of the nearest Library of Ages. */
  async travelToLibrary() {
    const b = this.g.player.body, spot = await locateSlowly("ages:library", this.g.world.terrain, {x: b.x, z: b.z});
    if (!spot) { this.g.say("The book's picture is blurred: no library stands near enough."); return; }
    this.ride([Math.floor(spot.x), spot.y, Math.floor(spot.z)], "Pale brick and blue windows: the Library of Ages.");
  }
}

/** Query (memoized). The sump's and the core's cells in the island frame (island.js). */
const SUMP = (() => { let memo = null; return () => (memo ??= sumpCells()); })();
const CORE = (() => { let memo = null; return () => (memo ??= coreCells()); })();
