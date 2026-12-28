/**
 * Icon painters for the digging tools: `pickaxe`, `axe`, `hammer`. All three point up-right with the handle in the bottom-left corner.
 * The twelve grades (flint to null) share one shape per tool and differ in head size and in a small accent drawn at the collar (GRADE_ACCENTS).
 * The four special drills and saws have a look in SPECIAL_LOOKS.
 */
import {paintDiag, beam, crossBar, laneTone, pixelAt, GRIP, iconPalette, WHITE, TIP_U, sparkle} from "./icon_kit.js";

const GRADES = ["flint", "copper", "ferrite", "silvane", "aurel", "gloom", "comet", "hive", "rime", "cog", "ember", "null", "void"];
const GRADE_INDEX_BY_NAME = {void: 11};  // the void drill is a null-grade tool
const HANDLE_END = 15;  // u where the handle meets the head
const RED_GEM = "#e8424a", EMBER_CORE = "#ffd070", EMBER_HOT = "#ff8a3a", CORD = "#d8c8a0";

/** Pure function. Grade number 0..11 of a tool key from its prefix; keys with no grade prefix use the tier. @example gradeOf("copper_pick", 1) // 1 */
export function gradeOf(key, tier) {
  const i = GRADES.findIndex(g => key.startsWith(g));
  if (i < 0) return Math.min(11, tier + 3);
  return GRADE_INDEX_BY_NAME[GRADES[i]] ?? i;
}

/** Pure function. Per-grade head proportions: reach (lanes each way), bow (curvature), heft (thickness in u). @example HEADS[0].reach // 4 */
const HEADS = [
  {reach: 4, bow: 0.1, heft: 1.0}, {reach: 5, bow: 0.09, heft: 0.8}, {reach: 5, bow: 0.07, heft: 1.1}, {reach: 6, bow: 0.06, heft: 0.7},
  {reach: 5, bow: 0.09, heft: 0.9}, {reach: 6, bow: 0.12, heft: 0.8}, {reach: 5, bow: 0.08, heft: 0.9}, {reach: 5, bow: 0.04, heft: 1.1},
  {reach: 6, bow: 0.1, heft: 0.8}, {reach: 5, bow: 0.07, heft: 1.2}, {reach: 6, bow: 0.1, heft: 1.0}, {reach: 6, bow: 0.08, heft: 0.9},
];

/** Command. The handle: a two-lane leather and wood stick from the corner up to the head. */
function handle(a, end = HANDLE_END) {
  beam(a, {u0: 0.5, u1: end, lo: -1, hi: 0, tone: laneTone(GRIP)});
  a.px(0, 15, GRIP.d);
}

/** Command. A small decoration at the collar (u, k), by grade: cord, rivet, glint, gem, wisps, star, hex dots, icicles, cog, ember glow, void core. */
function accent(a, grade, P, u, k) {
  const [x, y] = pixelAt(u, k);
  const marks = [
    () => { a.px(x - 1, y + 1, CORD).px(x, y + 2, CORD); },
    () => {},
    () => { a.px(x, y, P.x); },
    () => { a.px(x - 1, y - 1, WHITE); },
    () => { a.px(x, y, RED_GEM); a.px(x - 1, y, P.h); },
    () => { a.px(x - 2, y - 2, P.l).px(x - 1, y - 3, P.h); },
    () => { sparkle(a, x - 2, y - 2, P.l, WHITE); },
    () => { a.px(x, y, P.x).px(x - 1, y + 1, P.x); },
    () => { a.px(x - 1, y - 2, P.h).px(x - 2, y - 1, P.l); },
    () => { a.rect(x - 1, y, 2, 2, P.x).px(x - 1, y, P.h); },
    () => { a.px(x, y, EMBER_CORE).px(x - 1, y, EMBER_HOT).px(x, y - 1, EMBER_HOT); },
    () => { a.px(x, y, WHITE).px(x - 1, y, P.x).px(x + 1, y, P.x); },
  ];
  marks[grade]();
}

/** Command. A crescent bar across the axis, bowed backward at both ends: the pick head. */
function crescent(a, P, {uc, reach, bow, heft}) {
  paintDiag(a, (u, k) => {
    if (Math.abs(k) > reach) return null;
    const edge = Math.abs(k) / reach, centre = uc - bow * k * k, half = heft * (1 - 0.35 * edge);
    if (Math.abs(u - centre) > half) return null;
    return k > reach - 2 ? P.l : k < 1 - reach ? P.d : u > centre + half * 0.3 ? P.l : u < centre - half * 0.3 ? P.d : P.m;
  });
}

/** Command. A drill: a motor block on the handle and a spiral cone bit up to the tip. */
function drillBit(a, P) {
  beam(a, {u0: 4, u1: 9, lo: -2, hi: 2, tone: laneTone(P)});
  crossBar(a, 9.5, 3, () => P.x, 1.2);
  beam(a, {u0: 10, u1: TIP_U + 0.4, lo: u => -Math.floor((TIP_U + 0.6 - u) / 3), hi: u => Math.floor((TIP_U + 0.6 - u) / 3), tone: (k, lo, hi, u) => (Math.floor(u / 1.6) % 2 ? P.d : k === hi ? P.h : P.l)});
}

/** Command. A chainsaw bar: a long flat blade with a row of teeth, and a motor at the handle. */
function sawBar(a, P, teeth) {
  beam(a, {u0: 4, u1: 8.5, lo: -2, hi: 2, tone: laneTone(P)});
  beam(a, {u0: 9, u1: TIP_U, lo: 0, hi: 1, tone: (k, lo, hi, u) => (k === hi ? P.l : P.d)});
  beam(a, {u0: 9, u1: TIP_U, lo: 2, hi: 2, tone: (k, lo, hi, u) => (Math.floor(u / 1.4) % 2 ? P.h : null)});
  a.px(...pixelAt(6, 0), teeth);
}

const SPECIAL_LOOKS = {
  cog_drill: {drill: true}, void_drill: {drill: true, dark: true}, hive_saw: {saw: "serrated"}, ember_saw: {saw: "chain"},
};

/** Command. The pickaxe painter. */
export function paintPickaxe(a, ctx) {
  const {P, key, tier} = ctx, special = SPECIAL_LOOKS[key], grade = gradeOf(key, tier);
  handle(a);
  if (special?.drill) { drillBit(a, special.dark ? iconPalette(["#4a3a7a", "#1c1636", "#9a86e0"]) : P); accent(a, grade, P, 9.5, 0); return; }
  const head = HEADS[grade];
  crescent(a, P, {uc: 16.3, ...head});
  crossBar(a, 14.6, 1, (k, lo, hi) => (k === hi ? P.l : P.x), 1.0);  // collar
  accent(a, grade, P, 14.4, 0);
}

/** Command. The axe painter: a flared blade on the upper-left of the handle, a short butt on the other side. */
export function paintAxe(a, ctx) {
  const {P, key, tier} = ctx, special = SPECIAL_LOOKS[key], grade = gradeOf(key, tier), head = HEADS[grade];
  handle(a);
  if (special?.saw) { sawBar(a, P, special.saw === "chain" ? P.h : P.x); accent(a, grade, P, 6, 0); return; }
  const edgeK = head.reach + 1, flareMax = 3.2 + head.heft * 0.3, centre = 15.6;
  paintDiag(a, (u, k) => {
    if (k < -1 || k > edgeK) return null;
    const span = k <= 0 ? 1.1 + k * 0.3 : Math.min(flareMax, 0.9 + k * 0.4) - (k === edgeK ? 0.7 : 0);
    if (Math.abs(u - centre) > span) return null;
    return k === edgeK ? P.h : k === edgeK - 1 || u > centre + span - 0.7 ? P.l : k <= 0 ? P.d : u < centre - span + 0.9 ? P.d : P.m;
  });
  crossBar(a, 12.3, 0, () => P.x, 1.0);
  accent(a, grade, P, 13, 0);
}

/** Command. The hammer painter: a square block across the end of the handle, with a lit face and a dark face. */
export function paintHammer(a, ctx) {
  const {P, key, tier} = ctx, grade = gradeOf(key, tier), head = HEADS[grade], half = head.reach - 1, thick = 2.4 + head.heft;
  handle(a, 14);
  const centre = 15.6;
  paintDiag(a, (u, k) => {
    if (Math.abs(k) > half || Math.abs(u - centre) > thick) return null;
    if (k >= half - 1) return P.l;
    if (k <= 1 - half) return P.d;
    return u > centre + thick - 1.0 ? P.h : u < centre - thick + 1.0 ? P.x : P.m;
  });
  crossBar(a, 13.2, 1, () => P.x, 1.0);
  accent(a, grade, P, 15.6, 0);
}

export const TOOL_PAINTERS = {pickaxe: paintPickaxe, axe: paintAxe, hammer: paintHammer};
