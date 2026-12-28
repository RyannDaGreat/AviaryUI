/**
 * Durations in integer ticks. A duration is {type, dots}; a tuplet member also carries {actual, normal}
 * (actual notes in the time of normal notes). Everything here is pure.
 */

// 20160 = 2^6 * 3^2 * 5 * 7. A 64th note (1/16 quarter) and dots, triplets, quintuplets, septuplets and nonuplets stay whole
// numbers of ticks. A tuplet that does not divide evenly (eleven, thirteen) is refused in `tupletTicks`.
export const TICKS_PER_QUARTER = 20160;
export const TICKS_PER_WHOLE = 4 * TICKS_PER_QUARTER;

/** Note value name -> how many of them fit in a whole note. */
const PER_WHOLE = {breve: 0.5, whole: 1, half: 2, quarter: 4, eighth: 8, '16th': 16, '32nd': 32, '64th': 64};
export const TYPES = ['64th', '32nd', '16th', 'eighth', 'quarter', 'half', 'whole'];  // shortest first; breve is read from files but not offered
export const TYPE_BY_KEY = {1: '64th', 2: '32nd', 3: '16th', 4: 'eighth', 5: 'quarter', 6: 'half', 7: 'whole'};  // digit keys, as in the usual editors
export const KEY_BY_TYPE = Object.fromEntries(Object.entries(TYPE_BY_KEY).map(([key, type]) => [type, key]));
const MAX_DOTS = 3;  // beyond three dots the tick count stops being a whole number for a 64th

/**
 * Pure function. Ticks of a plain note value (no dots, no tuplet).
 * @param {string} type
 * @returns {number}
 * @example baseTicks('quarter') // 20160
 * @example baseTicks('16th') // 5040
 */
export function baseTicks(type) {
  if (!(type in PER_WHOLE)) throw new Error(`Unknown note value "${type}"`);
  return TICKS_PER_WHOLE / PER_WHOLE[type];
}

/**
 * Pure function. Ticks of a note with dots in a tuplet ratio. Throws when the result is not a whole number of ticks.
 * @param {{type: string, dots?: number, actual?: number, normal?: number}} dur
 * @returns {number}
 * @example ticksOf({type: 'quarter'}) // 20160
 * @example ticksOf({type: 'quarter', dots: 1}) // 30240
 * @example ticksOf({type: 'eighth', actual: 3, normal: 2}) // 6720
 */
export function ticksOf({type, dots = 0, actual = 1, normal = 1}) {
  const dotted = baseTicks(type) * (2 - 2 ** -dots);
  const ticks = dotted * normal / actual;
  if (!Number.isInteger(ticks)) throw new Error(`A ${actual}:${normal} tuplet of ${type} notes is not a whole number of ticks`);
  return ticks;
}

/**
 * Pure function. The note value and dots that make exactly `ticks`, or null when none does.
 * @param {number} ticks
 * @returns {{type: string, dots: number}|null}
 * @example durFromTicks(30240) // {type: 'quarter', dots: 1}
 * @example durFromTicks(25000) // null
 */
export function durFromTicks(ticks) {
  for (const type of [...TYPES, 'breve']) {
    for (let dots = 0; dots <= MAX_DOTS; dots++) if (baseTicks(type) * (2 - 2 ** -dots) === ticks) return {type, dots};
  }
  return null;
}

/**
 * Pure function. How a tuplet of `count` notes is counted: in the time of the largest power of two not above it
 * (three in the time of two, five in four, seven in four, nine in eight).
 * @param {number} count
 * @returns {{actual: number, normal: number}}
 * @example tupletRatio(3) // {actual: 3, normal: 2}
 * @example tupletRatio(5) // {actual: 5, normal: 4}
 */
export function tupletRatio(count) {
  if (!Number.isInteger(count) || count < 2) throw new Error(`A tuplet needs at least 2 notes, got ${count}`);
  return {actual: count, normal: 2 ** Math.floor(Math.log2(count))};
}

/**
 * Pure function. Beat length in ticks for a time signature: the denominator note, or three of them in compound time
 * (6/8, 9/8, 12/8).
 * @param {{num: number, den: number}} time
 * @returns {number}
 * @example beatTicks({num: 4, den: 4}) // 20160
 * @example beatTicks({num: 6, den: 8}) // 30240
 */
export function beatTicks({num, den}) {
  const unit = TICKS_PER_WHOLE / den;
  const compound = num % 3 === 0 && num > 3 && den >= 8;
  return compound ? 3 * unit : unit;
}

/**
 * Pure function. Ticks in a bar of this time signature.
 * @param {{num: number, den: number}} time
 * @returns {number}
 * @example measureTicks({num: 3, den: 4}) // 60480
 */
export function measureTicks({num, den}) {
  return num * TICKS_PER_WHOLE / den;
}

/**
 * Pure function. Cut `length` ticks that start `offset` ticks into a bar into notated pieces that keep to the beat
 * (the way a copyist splits a long rest or a note tied over beats). A piece stays inside one beat, or is whole beats
 * starting on a beat. Rests use dots only inside one beat; notes may also be dotted over whole beats (a dotted half).
 * @param {number} offset Ticks from the bar's start
 * @param {number} length Ticks to fill
 * @param {{num: number, den: number}} time
 * @param {boolean} [forRest]
 * @returns {Array<{type: string, dots: number}>}
 * @example splitTicks(0, 80640, {num: 4, den: 4}).map(d => d.type) // ['whole']
 * @example splitTicks(20160, 40320, {num: 4, den: 4}).map(d => d.type) // ['quarter', 'quarter']
 * @example splitTicks(0, 60480, {num: 6, den: 8}, true).map(d => d.type + d.dots) // ['quarter1', 'quarter1']  (6/8: two dotted quarters)
 * @example splitTicks(0, 60480, {num: 4, den: 4}, false).map(d => d.type + d.dots) // ['half1']
 */
export function splitTicks(offset, length, time, forRest = false) {
  const beat = beatTicks(time);
  const pieces = cut(offset, length, beat, forRest);
  if (!pieces) throw new Error(`No note value fits ${length} ticks at ${offset}`);
  return pieces;
}

/**
 * Pure function. The pieces that fill `left` ticks from `at`: the longest fitting piece first, and when the rest of the span then
 * cannot be filled (a dotted piece can leave a gap no note value fills), the next shorter piece instead. null when nothing fills it.
 */
function cut(at, left, beat, forRest) {
  if (left === 0) return [];
  for (const piece of fitsAt(at, left, beat, forRest)) {
    const rest = cut(at + piece.ticks, left - piece.ticks, beat, forRest);
    if (rest) return [piece.dur, ...rest];
  }
  return null;
}

/** Pure function. The note values that fit at `at` in `left` ticks and keep to the beat, longest first. */
function fitsAt(at, left, beat, forRest) {
  const candidates = [];
  for (const type of [...TYPES].reverse()) {
    const plain = baseTicks(type);
    candidates.push({dur: {type, dots: 0}, ticks: plain, align: plain});
    const dotted = plain * 3 / 2;
    // A dotted value that spans whole beats (the dotted quarter beat of 6/8, 9/8, 12/8) sits on any beat start. A dotted note may also
    // start on its own dot (a 16th, then a dotted eighth); every other case keeps the plain value's alignment.
    if (Number.isInteger(dotted)) candidates.push({dur: {type, dots: 1}, ticks: dotted, align: dotted % beat === 0 ? dotted : forRest ? plain : plain / 2});
  }
  const inBeat = ticks => at % beat + ticks <= beat;
  const wholeBeats = ticks => ticks % beat === 0 && at % beat === 0;
  return candidates.filter(({dur, ticks, align}) => ticks <= left && at % align === 0
    && (inBeat(ticks) || (wholeBeats(ticks) && (!forRest || dur.dots === 0)))).sort((x, y) => y.ticks - x.ticks);
}

/**
 * Pure function. Group note positions into beams: the ticks (from the bar's start) where a beam must break, one per beat
 * (compound time: per dotted beat).
 * @param {{num: number, den: number}} time
 * @returns {number[]} Break ticks, ascending, from 0 up to the bar length
 * @example beamBreaks({num: 4, den: 4}).length // 4
 */
export function beamBreaks(time) {
  const beat = beatTicks(time), bar = measureTicks(time);
  return Array.from({length: Math.ceil(bar / beat)}, (_, i) => i * beat);
}

/**
 * Pure function. Label for a duration, for tooltips.
 * @param {{type: string, dots?: number}} dur
 * @returns {string}
 * @example durLabel({type: 'quarter', dots: 1}) // 'Dotted quarter'
 */
export function durLabel({type, dots = 0}) {
  const prefix = ['', 'Dotted ', 'Double-dotted ', 'Triple-dotted '][dots];
  const name = {'64th': '64th', '32nd': '32nd', '16th': '16th', eighth: 'eighth', quarter: 'quarter', half: 'half', whole: 'whole', breve: 'breve'}[type];
  return prefix + (dots ? name : name[0].toUpperCase() + name.slice(1));
}
