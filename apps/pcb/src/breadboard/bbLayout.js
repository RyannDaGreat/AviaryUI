/**
 * Schematic to breadboard: an automatic, tidy, collision-free layout.
 *
 *   1. Chips straddle the middle channel, left to right, with room between them.
 *   2. A two-leg part (resistor, LED, capacitor ...) is plugged into a spare hole of a chip strip that already carries one of its nets when it can,
 *      so the strip joins it for free. Otherwise it gets two strips of its own, standing across the channel or lying in a row.
 *   3. Ground and the first supply get a rail along the top and one along the bottom, tied together by one wire; a battery plugs into the top rails.
 *   4. Every net that is still split over several strips is joined by jumper wires (never more wires than needed).
 * The result is checked against the schematic's own netlist before it is returned: any mismatch throws.
 * Pure: runs in node and the browser.
 */
import {symbolById} from "../core/symbols.js";
import {buildNetlist, annotate} from "../core/netlist.js";
import {naturalCompare} from "../core/model.js";
import {newId} from "../core/geom.js";
import {catalogueEntry, unsupportedReason, placeLegs} from "./bbCatalogue.js";
import {analyzeBreadboard} from "./bbNets.js";
import {pinPartition} from "./bbSchematic.js";
import {cellHole, parseHole, stripOf, stripHoles, railIndexAt, railGx, unionFind, holeExists, DEFAULT_COLUMNS, ROW_GZ, TOP_ROWS, BOTTOM_ROWS, GAP_PITCHES} from "./bbGeometry.js";

const WORKING_COLUMNS = 1e6;  // while laying out, the board has no end: its length is decided afterwards (a hard stop would only be a limit on the circuit's size)
const FIRST_CHIP_COLUMN = 2;  // one empty column at the left edge
const CHIP_GAP_COLUMNS = 4;  // empty columns between two chips: room for the parts that plug into their strips
const PART_GAP_COLUMNS = 1;  // empty columns between two parts in the plain area
const MAX_SHARE_SPAN = 12;  // widest leg spacing tried when plugging a part into a chip strip: a search window for tidy results, not a limit on parts
const RESERVE_HOLES = 3;  // a strip keeps at least this many free holes before another part is plugged in, so jumper wires still have somewhere to go
const SUPPLY_COLOURS = Object.freeze({ground: "black", supply: "red"});
const SIGNAL_COLOURS = Object.freeze(["yellow", "green", "blue", "orange", "white", "purple"]);
const GROUND_NAME = /^(A|D|P|S)?GND$|^0V$|^VSS$/i;
const SHARE_ROWS = Object.freeze([...TOP_ROWS.slice(0, 3), ...BOTTOM_ROWS.slice(2)]);  // rows a-c and h-j: one row of room between a part body and the chip legs on rows e and f (a capacitor body is wider than one row)
const FAR_FIRST = Object.freeze({top: Object.freeze([...TOP_ROWS]), bottom: Object.freeze([...BOTTOM_ROWS].reverse())});  // wires go in the holes farthest from the channel
const BLOCK_STRIP = /^(top|bottom)(\d+)$/;

/**
 * Pure function. The column of a block strip key. @example stripColumn('top12') // 12
 * @example stripColumn('rail+T') // 0
 */
export const stripColumn = strip => Number(BLOCK_STRIP.exec(strip)?.[2] ?? 0);

/**
 * Pure function. Lay out a breadboard from a schematic.
 *
 * @param {{parts: object[], wires: object[], labels: object[], powers: object[], noconnects?: object[]}} schematic
 * @returns {{parts: object[], wires: object[], columns: number, skipped: string[], refs: Map<string, string>}}
 *   parts/wires: the breadboard content (part.from is the schematic part's uid); columns: board length needed (30 unless the circuit is bigger);
 *   skipped: plain-words reasons for parts that cannot go on a breadboard; refs: uid -> new reference for schematic parts that had none ("R?").
 * @throws {Error} when the layout does not reproduce the schematic's connections (a bug, reported loudly)
 * @example layoutBreadboardFromSchematic({parts: [], wires: [], labels: [], powers: [], noconnects: [], texts: []}).parts // []
 */
export function layoutBreadboardFromSchematic(schematic) {
  const refs = annotate(schematic.parts.map(p => ({...p})));
  const sheet = {...schematic, parts: schematic.parts.map(p => ({...p, ref: refs.get(p.uid) ?? p.ref}))};
  const netlist = buildNetlist(sheet);
  const skipped = [], todo = [];
  for (const part of [...sheet.parts].sort((a, b) => naturalCompare(a.ref, b.ref))) {
    const reason = unsupportedReason(part.symbol);
    if (reason) skipped.push(`${part.ref}: ${reason}`);
    else todo.push(part);
  }
  const board = makeBoard(netlist, todo);
  const entries = new Map(todo.map(p => [p.uid, catalogueEntry(p.symbol)]));
  const chips = todo.filter(p => entries.get(p.uid).dip), others = todo.filter(p => !entries.get(p.uid).dip);

  let column = FIRST_CHIP_COLUMN;
  for (const chip of chips) { board.putAt(chip, {gx: column, gz: ROW_GZ.e}); column += entries.get(chip.uid).dip / 2 + CHIP_GAP_COLUMNS; }
  const rest = others.filter(p => !(entries.get(p.uid).flex && board.putShared(p, entries.get(p.uid))));
  for (const lead of rest.filter(p => entries.get(p.uid).free)) board.putLead(lead);
  let next = board.lastColumn() + PART_GAP_COLUMNS + 1;
  for (const part of rest.filter(p => !entries.get(p.uid).free)) next = board.putPlain(part, entries.get(part.uid), next) + PART_GAP_COLUMNS + 1;
  board.joinNets();

  const columns = board.finishColumns();
  const result = {parts: board.parts, wires: board.wires, columns, skipped, refs};
  const supported = new Set(todo.map(p => p.ref));
  const wanted = pinPartition({nets: netlist.nets.map(n => ({pins: n.pins.filter(p => supported.has(p.ref))})).filter(n => n.pins.length)});
  const made = pinPartition(analyzeBreadboard(result));
  if (JSON.stringify(wanted) !== JSON.stringify(made)) throw new Error(`The breadboard layout does not match the schematic (a bug in the breadboard module). Wanted ${wanted.join(" | ")} but made ${made.join(" | ")}.`);
  return result;
}

/**
 * Command. The working state of one layout run: which holes are taken, which net each used strip carries, and the parts and wires made so far.
 * Mutates only its own closure. Returns the placing functions used by layoutBreadboardFromSchematic.
 * @param {object} netlist from buildNetlist
 * @param {object[]} parts the supported schematic parts (to find their pins' nets)
 */
function makeBoard(netlist, parts) {
  const taken = new Map();  // hole -> uid of the part or wire in it
  const covered = new Set();  // holes under the body of a lying part: nothing else may be plugged in there
  const stripNet = new Map();  // strip key -> name of the net it carries
  const joined = unionFind();  // strips joined by wires and by parts' inside connections
  const out = {parts: [], wires: []};
  const railOf = railAssignment(netlist);
  let signalColour = 0;

  /** Pure function. The net name a part's pin is on. */
  const netOf = (part, pin) => netlist.pinNet.get(`${part.uid}:${pin}`);
  /** Query. Free holes of a strip (nothing in them, no body over them), in the order wires should use them. */
  const freeIn = strip => { const holes = stripHoles(strip, WORKING_COLUMNS); return holes.filter(h => !taken.has(h) && !covered.has(h)); };
  /** Query. The highest column used by any leg or wire so far. */
  const lastColumn = () => Math.max(1, ...[...taken.keys()].map(h => parseHole(h).gx));

  /** Command. Record a placed part: its legs take holes, its strips carry its nets. */
  function record(part, placement, bodyHoles = []) {
    const uid = newId("b");
    const symbol = symbolById(part.symbol);
    out.parts.push({uid, symbol: part.symbol, ref: part.ref, value: part.value ?? symbol.value, footprint: part.footprint ?? symbol.footprint, legs: placement.legs, pose: placement.pose, from: part.uid});
    const first = new Map();
    for (const leg of placement.legs) {
      taken.set(leg.hole, uid);
      stripNet.set(stripOf(leg.hole), netOf(part, leg.pin));
      if (first.has(leg.pin)) joined.union(stripOf(first.get(leg.pin)), stripOf(leg.hole)); else first.set(leg.pin, leg.hole);
    }
    bodyHoles.forEach(h => covered.add(h));
  }

  /** Command. Put a part (chip, button, row part) with its top-left leg on a cell. Throws with the reason when it does not fit. */
  function putAt(part, cell) {
    const placement = placeLegs(part.symbol, cell, {rot: 0, columns: WORKING_COLUMNS});
    if (!placement.ok) throw new Error(`${part.ref}: ${placement.error}`);
    if (placement.legs.some(l => taken.has(l.hole))) throw new Error(`${part.ref} would land on a hole that is already taken (a bug in the breadboard layout).`);
    record(part, placement);
  }

  /**
   * Command. Plug a two-leg part into a spare hole of a strip that already carries one of its nets, lying in a row beside a chip.
   * Returns false when no such spot exists (the part is then placed on its own).
   */
  function putShared(part, entry) {
    const nets = {1: netOf(part, "1"), 2: netOf(part, "2")};
    let best = null;
    for (const [strip, net] of stripNet) {
      if (!BLOCK_STRIP.test(strip) || freeIn(strip).length < RESERVE_HOLES) continue;
      for (const pin of ["1", "2"]) {
        if (nets[pin] !== net) continue;
        const other = pin === "1" ? "2" : "1";
        for (const hole of freeIn(strip)) {
          const here = parseHole(hole);
          if (!SHARE_ROWS.includes(here.row)) continue;
          for (const direction of [1, -1]) for (let span = entry.flex.min; span <= MAX_SHARE_SPAN; span++) {
            const far = cellHole(here.gx + direction * span, here.gz, WORKING_COLUMNS);
            if (!far || taken.has(far) || covered.has(far)) continue;
            const between = Array.from({length: span - 1}, (_, k) => cellHole(here.gx + direction * (k + 1), here.gz, WORKING_COLUMNS));
            if (between.some(h => taken.has(h) || covered.has(h))) continue;
            const farStrip = stripOf(far), carried = stripNet.get(farStrip);
            if (carried !== undefined && (carried !== nets[other] || freeIn(farStrip).length < RESERVE_HOLES)) continue;
            const score = 1 + Number(carried === nets[other]);
            if (!best || score > best.score || (score === best.score && span < best.span)) best = {score, span, hole, far, pin, other, direction, between, gx: here.gx, gz: here.gz};
          }
        }
      }
    }
    if (!best) return false;
    const legs = [{pin: best.pin, hole: best.hole}, {pin: best.other, hole: best.far}];
    const leftPin = best.direction === 1 ? best.pin : best.other;
    const left = Math.min(best.gx, best.gx + best.direction * best.span);
    record(part, {legs: legs.sort((a, b) => Number(a.pin) - Number(b.pin)), pose: {gx: left, gz: best.gz, rot: leftPin === "1" ? 0 : 180, span: best.span}}, best.between);
    return true;
  }

  /** Command. Plug a battery or speaker: leads into the rails of their nets near the left end (else into strips of their own, far from other parts). */
  function putLead(part) {
    const legs = ["1", "2"].map(pin => {
      const rail = railOf.get(netOf(part, pin));
      if (rail) return {pin, hole: freeRailHole(rail === "+" ? "+T" : "-T", FIRST_CHIP_COLUMN)};
      return {pin, hole: null};
    });
    if (legs.some(l => !l.hole)) {
      const column = lastColumn() + 2;
      legs.forEach((leg, i) => { leg.hole ??= `d${column + 2 * i}`; });
    }
    const cells = legs.map(l => parseHole(l.hole));
    record(part, {legs, pose: {gx: cells[0].gx, gz: cells[0].gz, rot: 0, span: 1}});
  }

  /** Query. The free hole of a rail nearest to a column. */
  function freeRailHole(rail, column) {
    for (let d = 0; ; d++) for (const gx of [column - d, column + d]) {
      const index = railIndexAt(gx);
      const hole = index !== null ? `rail${rail}${index}` : null;
      if (hole && !taken.has(hole)) return hole;
    }
  }

  /** Command. A part on its own strips at the first free column from `column`: across the channel (resistor like parts), straddling (button) or in a row. Returns the last column it used. */
  function putPlain(part, entry, column) {
    const standing = ["axial", "crystal", "buzzer"].includes(entry.kind);
    const straddle = entry.kind === "button";
    const cell = {gx: column, gz: standing || straddle ? ROW_GZ.e : ROW_GZ.d};
    const placement = standing ? placeLegs(part.symbol, cell, {rot: 270, span: GAP_PITCHES, columns: WORKING_COLUMNS}) : placeLegs(part.symbol, cell, {columns: WORKING_COLUMNS});
    if (!placement.ok) throw new Error(`${part.ref}: ${placement.error}`);
    record(part, placement);
    return Math.max(...placement.legs.map(l => parseHole(l.hole).gx));
  }

  /** Command. Join every net that still lies over several strips with jumper wires: to the rails for ground and the first supply, else strip to strip. */
  function joinNets() {
    const names = [...new Set(stripNet.values())];
    for (const name of names) {
      const rail = railOf.get(name);
      const strips = [...stripNet].filter(([, n]) => n === name).map(([s]) => s).filter(s => BLOCK_STRIP.test(s));
      if (rail) joinToRails(name, rail, strips);
      else chainStrips(name, strips);
    }
  }

  /** Command. Wire every strip of a net to its rail (top block to the top rail, bottom block to the bottom rail), then tie the two rails together once. */
  function joinToRails(name, rail, strips) {
    const colour = rail === "-" ? SUPPLY_COLOURS.ground : SUPPLY_COLOURS.supply;
    let usedBottom = false;
    for (const strip of strips) {
      const edge = strip.startsWith("top") ? "T" : "B", railStrip = `rail${rail}${edge}`;
      stripNet.set(railStrip, name);
      usedBottom ||= edge === "B";
      if (joined.find(strip) === joined.find(railStrip)) continue;
      const hole = takeHole(strip), railHole = freeRailHole(`${rail}${edge}`, stripColumn(strip));
      addWire(hole, railHole, colour);
    }
    if (usedBottom && joined.find(`rail${rail}T`) !== joined.find(`rail${rail}B`)) addWire(freeRailHole(`${rail}T`, lastColumn() + 1), freeRailHole(`${rail}B`, lastColumn() + 1), colour);
  }

  /** Command. Wire the strips of a net in a chain, joining the closest pair of separate groups each time. */
  function chainStrips(name, strips) {
    const groups = () => { const m = new Map(); for (const s of strips) m.set(joined.find(s), [...(m.get(joined.find(s)) ?? []), s]); return [...m.values()]; };
    const colour = SIGNAL_COLOURS[signalColour++ % SIGNAL_COLOURS.length];
    for (let all = groups(); all.length > 1; all = groups()) {
      const [base, ...others] = all.sort((a, b) => Math.min(...a.map(stripColumn)) - Math.min(...b.map(stripColumn)));
      let best = null;
      for (const group of others) for (const a of base) for (const b of group) {
        const gap = Math.abs(stripColumn(a) - stripColumn(b));
        if (freeIn(a).length && freeIn(b).length && (!best || gap < best.gap)) best = {a, b, gap};
      }
      if (!best) throw new Error(`There is no free hole left to wire net ${name}. A strip holds only five holes.`);
      addWire(takeHole(best.a), takeHole(best.b), colour);
    }
  }

  /** Query. The free hole of a block strip farthest from the channel (the first one a wire should use). */
  function takeHole(strip) {
    const block = BLOCK_STRIP.exec(strip), want = FAR_FIRST[block[1]].map(row => `${row}${block[2]}`);
    const hole = want.find(h => !taken.has(h) && !covered.has(h));
    if (!hole) throw new Error(`There is no free hole left in strip ${strip}. A strip holds only five holes.`);
    return hole;
  }

  /** Command. Add a jumper wire and join its two strips. */
  function addWire(a, b, color) {
    const uid = newId("j");
    taken.set(a, uid); taken.set(b, uid);
    joined.union(stripOf(a), stripOf(b));
    out.wires.push({uid, a, b, color});
  }

  /** Query. The board length (columns) that holds every used hole: 30 unless the circuit needs more. */
  function finishColumns() {
    const holes = [...out.parts.flatMap(p => p.legs.map(l => l.hole)), ...out.wires.flatMap(w => [w.a, w.b])];
    let columns = Math.max(DEFAULT_COLUMNS, ...holes.map(h => { const p = parseHole(h); return p.kind === "strip" ? p.col : railGx(p.index); }));
    while (!holes.every(h => holeExists(h, columns))) columns++;
    return columns;
  }

  return {putAt, putShared, putLead, putPlain, joinNets, lastColumn, finishColumns, parts: out.parts, wires: out.wires};
}

/**
 * Pure function. Which nets get a rail: the first ground net the '-' rails, the first other power net the '+' rails.
 * @param {{nets: {name: string, powers: string[]}[]}} netlist from buildNetlist
 * @returns {Map<string, '+'|'-'>} net name -> rail polarity
 * @example [...railAssignment({nets: [{name: 'GND', powers: ['GND']}, {name: '+5V', powers: ['+5V']}, {name: '+3V3', powers: ['+3V3']}, {name: 'Net-(R1-Pad1)', powers: []}]})] // [['GND', '-'], ['+5V', '+']]
 */
export function railAssignment(netlist) {
  const power = netlist.nets.filter(n => n.powers.length);
  const ground = power.find(n => GROUND_NAME.test(n.name)), supply = power.find(n => !GROUND_NAME.test(n.name));
  return new Map([[ground?.name, "-"], [supply?.name, "+"]].filter(([name]) => name));
}


