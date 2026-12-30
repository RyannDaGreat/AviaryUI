/**
 * What the bodies' trades actually got done, counted at the moment it happens (not read back from the sim's amounts, which the world shows even when nobody did the work).
 * The trade crews are not edited: each counted method is wrapped on the instance so the call goes through and is counted. Counted: woods (blows of the axe that landed on a tree while the sim's wood was ahead),
 * pits (blows landed on the face), workshops (pieces of work finished), fishers (fish caught), farms (sheaves cut: events of the plan).
 * Glossary: piece = one piece of work of a workshop (a plank, a tool); blow = one strike that landed; tally = {job: {name: count}}.
 */
import {UNITS_PER_TREE, STROKES_PER_TREE} from "../world/woods.js";
import {UNITS_PER_BLOCK, STROKES_PER_BLOCK} from "../world/pits.js";

/**
 * Pure function. Adds `n` to `tally[job][name]`.
 * @example (() => { const t = {}; bump(t, "smith", "pieces"); bump(t, "smith", "pieces", 2); return t.smith.pieces; })() // 3
 */
export function bump(tally, job, name, n = 1) { (tally[job] ??= {})[name] = (tally[job]?.[name] ?? 0) + n; }

/**
 * Pure function. Sim units of a good that a counted amount stands for: wood blows -> units by UNITS_PER_TREE / STROKES_PER_TREE; pit blows -> units by UNITS_PER_BLOCK / STROKES_PER_BLOCK; workshop pieces and fish are units one to one (perPiece 1 in shop trades, one fish a catch).
 * @param {string} job @param {{[name: string]: number}} counts @returns {number|null} null when the world has no unit for the job's work (farmers: the field's cells are a fixed cycle, farming.js, with no grain unit)
 * @example simUnits("woodcutter", {blows: 8}) // 6 (one tree of 8 blows is 6 units)
 * @example simUnits("miner", {blows: 3}) // 1
 * @example simUnits("smith", {pieces: 4}) // 4
 * @example simUnits("farmer", {sheaves: 9}) // null
 */
export function simUnits(job, counts) {
  if (job === "woodcutter") return (counts.blows ?? 0) * UNITS_PER_TREE / STROKES_PER_TREE;
  if (job === "miner" || job === "quarrier") return (counts.blows ?? 0) * UNITS_PER_BLOCK / STROKES_PER_BLOCK;
  if (job === "fisher") return counts.fish ?? 0;
  if (job === "smith" || job === "sawyer") return counts.pieces ?? 0;
  return null;
}

/**
 * Command. Installs the counters on a head town's work view. Returns the tally that fills as the bodies work.
 * @param {object} head - makeHeadTown({work: true}) result @returns {Object<string, Object<string, number>>} tally
 */
export function installCounters(head) {
  const tally = {}, view = head.rt.work;
  const stroke = view.stroke.bind(view); view.stroke = (s, ...a) => { bump(tally, "woodcutter", "blows"); return stroke(s, ...a); };
  const strike = view.pits.strike.bind(view.pits); view.pits.strike = rec => { bump(tally, rec.job, "blows"); return strike(rec); };
  for (const [job, crew] of view.shops.crews) { const finish = crew.finishUnit.bind(crew); crew.finishUnit = (w, led) => { if (w.unit) bump(tally, job, "pieces"); return finish(w, led); }; }
  const fishers = view.fishers, advance = fishers.advance.bind(fishers);
  fishers.advance = (w, led, left) => { const c = w.c; advance(w, led, left); if (w.c > c) bump(tally, "fisher", "fish", w.c - c); };
  return tally;
}
