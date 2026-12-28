/**
 * Item icons of the front-line arsenal (16 x 16 pixel art): the new guns, attachments. Guns face right (barrel at the right edge); the hand
 * model is extruded from these pixels (hand.js), so the silhouette is what you hold. Plugs into icons.js as painters by icon kind
 * (`wpn_gun`, `wpn_attach`); icons.js adds the outline. Ammo reuses military/icons.js (`mil_ammo`).
 */
import {hex, lighten, darken} from "../textures/color.js";
import {paintThrown} from "./thrown.js";
import {paintKit} from "./bench.js";

/** Last pixel row and column of the icon grid. */
const GRID_END = 15;

/** Accent colours: spark, flame, rail glow, lens. */
const SPARK = [255, 226, 122], FLAME = [255, 140, 40], FLAME_HOT = [255, 220, 120], RAIL = [90, 208, 240], LENS = [127, 176, 208], DARK = [58, 62, 72], ORANGE = [218, 150, 50];

/**
 * Command. Paints rows of characters into a pixmap; '.' and ' ' are empty, the legend maps a character to an [r, g, b] colour.
 *
 * @param {object} p - 16 x 16 pixmap
 * @param {string[]} rows - up to 16 rows of up to 16 characters
 * @param {Record<string, number[]>} legend
 */
function art(p, rows, legend) {
  rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const c = legend[row[x]]; if (c) p.set(x, y, c); } });
}

/** Gun drawings by key. w, W, x: body (light, mid, dark; stock and grip). m, M, n: metal (light, mid, dark). K: dark steel. O: accent. y: spark. f, F: flame. c: rail glow. l: lens. */
export const WEAPON_GUN_ART = {
  hunting_bow: [
    "", "",
    ".........WWw....",
    "........W.Wmm...",
    ".......W..m.....",
    "......W...m.....",
    "....KKKKKKKKKKm.",
    "......W...m.....",
    ".......W..m.....",
    "........W.Wmm...",
    ".........WWw....",
  ],
  longbow: [
    "......wWWw......",
    ".....W...m......",
    "....W....m......",
    "...W.....m......",
    "...W.....m......",
    "..KKKKKKKKKKKKm.",
    "...W.....m......",
    "...W.....m......",
    "....W....m......",
    ".....W...m......",
    "......wWWw......",
  ],
  repeater_crossbow: [
    "", "", "",
    "..........mWWm..",
    "....W..mmmMMMMm.",
    "...WwWWWMMMMMMMn",
    "..W.xWWnnnnnnn..",
    "...W.KKn.cc.....",
    "....W.KKn.......",
    "........n.......",
  ],
  heavy_crossbow: [
    "", "",
    "........WW.m....",
    ".........W.m....",
    "........W..m....",
    ".....wWWWWMMMMMm",
    ".....xxxxxnnnnnn",
    "........W..m....",
    ".........W.m....",
    "........WW.m....",
    "....wWWn........",
    "....xxx.........",
  ],
  pulse_pistol: [
    "", "", "", "", "",
    "......mmmmmmmc..",
    "...wWWMMMMMMMMc.",
    "...xWWnnnnnnnn..",
    "....WW.cc.......",
    "....WWx.........",
    "....xx..........",
  ],
  arc_rifle: [
    "", "", "",
    "........K.K.....",
    "..mmmmmmMMMMmcc.",
    ".wWWWMMMcMcMMMMc",
    ".xWWWnnnnnnnnnn.",
    "..xWW.KKn.......",
    "...xW.KKn.......",
    "......KK........",
  ],
  plasma_rifle: [
    "", "", "", "",
    "......mmmmmmmm..",
    "..wwWWMMlllMMMMl",
    ".wWWWWMMlllMMMM.",
    ".xWWWxnnnnnnnnn.",
    "..xWW.KKn.......",
    "...xW.KKn.......",
  ],
  storm_caster: [
    "", "", "", "", "",
    "....mmmmmmmmmm..",
    "..wWWMMMMMMMMMMc",
    "..xWWnnnnnnnnnn.",
    "...xWW..cccc....",
    "....xx..........",
  ],
  ion_cannon: [
    "", "", "", "",
    "...mmmmmmmmmmmm.",
    "..MMMMMMMMMMMMMc",
    ".wWWWWllllllMMMc",
    ".WWWWWllllllMMMM",
    ".xxxxxnnnnnnnnn.",
    "..xWW..KKn......",
    "...xW..KKn......",
  ],
  carbine: [
    "", "", "",
    "........K.K.....",
    "...mmmmMMMMMmm..",
    ".wWWWMMMMMMMMMn.",
    ".xWWWnnnnnnnnn..",
    "..xWW.KKn.......",
    "...xW.KKn.......",
  ],
  sawed_off: [
    "", "", "", "",
    "......mmmmmmmmm.",
    "..wwwMMMMMMMMMMn",
    "..WWWWmmmmmmmmmn",
    "..xWWWnnnnnnnnn.",
    "...xWW..........",
    "....xW..........",
  ],
  suppressed_sniper: [
    "", "",
    ".......KKKKK....",
    "......KllllllK..",
    ".......KKKKK....",
    ".wwwwMMMMMMMKKKK",
    ".WWWWMMMMMMMKKKK",
    ".xWWWnnnnnnnKKKK",
    "..xWW...KK..KKK.",
    "...xx...KK......",
  ],
  squad_automatic: [
    "", "", "",
    "........KKK.....",
    "..nnnnMMMMMMMmm.",
    ".wWWWMMMMMMMMMMn",
    ".xWWWnnnnnnnnnn.",
    "..xW..KKKK..n.n.",
    "......KOOK..n.n.",
    "......KKKK......",
  ],
  trench_gun: [
    "", "", "", "",
    "...........mmmm.",
    ".wwwwwMMMMMMMMn.",
    ".WWWWWMMMMMMMMn.",
    ".xWWWWnnnnnnnnn.",
    "..xWWW.wWWWn....",
    "...xWW.wWWWx....",
    "...xW...........",
  ],
  minigun: [
    "", "",
    "...........mmmmm",
    "..KKKK.mmmmmmmmm",
    ".KMMMMKmmmmmmmmm",
    ".KMMMMKMMMMMMMMn",
    ".KOOOOKnnnnnnnn.",
    ".KKKKKK.wWWx....",
    "..OOOO..wWWx....",
    "..OOOO..xxx.....",
  ],
  field_mortar: [
    "", "",
    "..........mm....",
    ".........mMMm...",
    "........mMMMMm..",
    ".......mMMMMMn..",
    "......nMMMMMn...",
    ".....nnMMMMn....",
    "....wWWnnnn.....",
    "...xWWx.........",
    "..xxxxxx........",
  ],
  assault_rifle: [
    "", "", "",
    "........KKK.....",
    "..mmmmmMMMMMmmm.",
    ".wWWWMMMMMMMMMMn",
    ".xWWWnnnnnnnnnn.",
    "..xWW.KKn.......",
    "...xW.KKn.......",
    ".......Kn.......",
  ],
  battle_rifle: [
    "", "", "",
    "......KK....KK..",
    ".wwwwwMMMMMMMMm.",
    ".WWWWWMMMMMMMMMn",
    ".xWWWWnnnnnnnnn.",
    "..xWW..wWWn.....",
    "...xx..wWWx.....",
    "......KKK.......",
  ],
  marksman_rifle: [
    "", "",
    "......KKKKK.....",
    ".....KllllllK...",
    "......KKKKK.....",
    ".wwwwMMMMMMMMMm.",
    ".WWWWMMMMMMMMMMn",
    ".xWWWnnnKKnnnnn.",
    "..xWW...KK......",
    "...xx...KK......",
  ],
  light_machine_gun: [
    "", "", "",
    ".......mmm.mmmm.",
    "..nnnnMMMMMMMMm.",
    ".wWWWMMMMMMMMMMn",
    ".xWWWnnnnnnnnnn.",
    "..xW..KKKKK..n.n",
    "......KOOOK..n.n",
    "......KKKKK.....",
  ],
  combat_shotgun: [
    "", "", "", "",
    "...........mmmm.",
    ".wwwwwMMMMMMMMn.",
    ".WWWWWMMMMMMMMn.",
    ".xWWWWnnnnnnnnn.",
    "..xWWW.KKKKn....",
    "...xWW.KKKKx....",
    "...xW...........",
  ],
  double_barrel: [
    "", "", "",
    "...........mmmmm",
    ".wwwwwMMMMMMMMMm",
    ".WWWWWmmmmmmmmmm",
    ".xWWWWMMMMMMMMMn",
    "..xWWWnnnnnnnnn.",
    "..xWW.WWn.......",
    "...xW...........",
  ],
  suppressed_pistol: [
    "", "", "",
    "...mmmmmmKKKKKK.",
    "...MMMMMMKKKKKKn",
    "...MMMMMMKKKKKKn",
    "...nnnnnnKKKKKn.",
    "...wWWnn........",
    "...wWW..........",
    "...wWWx.........",
    "...wWWx.........",
    "....xx..........",
  ],
  suppressed_smg: [
    "", "", "",
    "...mmmmmmmmKKKK.",
    ".wwMMMMMMMMKKKKK",
    ".WWMMMMMMMMKKKKK",
    ".xWnnnnnnnnKKKK.",
    "..xwWn..KKK.....",
    "..xWWn..KKK.....",
    "...xx...KKK.....",
    "........nnn.....",
  ],
  machine_pistol: [
    "", "", "", "",
    "...mmmmmmmmm....",
    "...MMMMMMMMMMm..",
    "...MMOMMMMMMMn..",
    "...nnnnnnnnn....",
    "...wWWn.KKK.....",
    "...wWWn.KKK.....",
    "...wWWx.KKK.....",
    "....xx..nnn.....",
  ],
  magnum_pistol: [
    "", "",
    "........mmmmmmmm",
    ".mm....mMMMMMMMn",
    ".nMMMMMMMMMMMMMn",
    ".nMMOMMMnnnnnnn.",
    "..nMMMn.........",
    "..wWWn..........",
    "..wWWx..........",
    ".wWWWx..........",
    ".xxxx...........",
  ],
  anti_materiel_rifle: [
    "", "",
    ".......KKKKK....",
    "......KllllllK..",
    ".......KKKKK...m",
    ".wwwwMMMMMMMMMmm",
    ".WWWWMMMMMMMMMMn",
    ".xWWWnnnnKnnnnmn",
    "..xWW....K..n.n.",
    "...xx....K..n.n.",
  ],
  flamethrower: [
    "", "",
    ".........m.f.F.y",
    "..KKKKK.mmmmFfFy",
    ".KOOOOOKMMMMMFfF",
    ".KOOOOOKMMMMMMfy",
    ".KKKKKKKnnnnn.F.",
    "..wWWx..wWWx....",
    "..wWWx..wWWx....",
    "..xxx...xxx.....",
  ],
  railgun: [
    "", "",
    "......mmmmmmmmm.",
    "....cccccccccccc",
    "..mmMMMMMMMMMMMn",
    ".wWWMMccccccMMMn",
    ".WWWMMMMMMMMMMn.",
    ".xWWnnnnnnnnnn..",
    "..xWW.WWn.......",
    "...xx.xxx.......",
  ],
  grenade_machine_gun: [
    "", "", "",
    ".........mmmmm..",
    ".wwwwMMMMMMMMMm.",
    ".WWWWMMMMMMMMMMO",
    ".xWWWnKKKKKKnnn.",
    "..xWW.KOOOOK....",
    "...xW.KOOOOK....",
    "......KKKKKK....",
    "......wWWx......",
  ],
  repeater_rockets: [
    "", "",
    "..mmmmmmmmmmmm..",
    ".mMMMMMMMMMMMMn.",
    ".MMOOOOMMOOOOMn.",
    ".MMMMMMMMMMMMMn.",
    ".nMMOOOOMMOOOMn.",
    "..nnnnnnnnnnnn..",
    "....wWWn..KK....",
    "....wWWx........",
    "....xxx.........",
  ],
  bunker_buster: [
    "", "",
    "..........mmm...",
    ".....mmmmmMMMMm.",
    "..mmMMMMMMMMMMMn",
    ".MMMMMMMMMMMOOOn",
    ".MMMMMMMMMMMMMMn",
    "..nnnnnnnnnnnn..",
    "....wWWn..OO....",
    "....wWWx........",
    "....xxx.........",
  ],
};

/** Command. A gun: body colour `ic.c1`, metal accent `ic.c2`. */
function gun(p, ic) {
  const rows = WEAPON_GUN_ART[ic.style];
  if (!rows) throw new Error(`weapons/icons.js: unknown gun style "${ic.style}"`);
  const body = hex(ic.c1), metal = hex(ic.c2);
  art(p, rows, {
    w: lighten(body, 0.35), W: body, x: darken(body, 0.4), m: lighten(metal, 0.4), M: metal, n: darken(metal, 0.4), K: DARK, O: ORANGE, y: SPARK,
    f: FLAME, F: FLAME_HOT, c: RAIL, l: LENS,
  });
}

/** Command. An attachment: a scope (a tube with a lens and rings), a suppressor (a can with vent holes), an extended magazine (a long curved box). */
function attachment(p, ic) {
  const c = hex(ic.c1), hi = lighten(c, 0.3), lo = darken(c, 0.35);
  if (ic.style === "scope_x4") {
    p.rect(2, 6, 12, 4, c); p.rect(2, 6, 12, 1, hi); p.rect(2, 9, 12, 1, lo); p.rect(1, 5, 3, 6, lo); p.rect(11, 5, 4, 6, lo);
    p.rect(14, 6, 1, 4, LENS); p.rect(6, 4, 2, 2, hi); p.rect(6, 10, 2, 2, hi); p.rect(4, 7, 1, 2, RAIL);
  } else if (ic.style === "red_dot") {
    p.rect(3, 8, 10, 4, lo); p.rect(2, 11, 12, 2, c); p.rect(3, 4, 10, 5, c); p.rect(3, 4, 10, 1, hi); p.rect(4, 5, 8, 3, LENS); p.rect(7, 6, 2, 1, [255, 70, 60]);
  } else if (ic.style === "short_scope" || ic.style === "long_scope") {
    const len = ic.style === "long_scope" ? 15 : 10, x0 = ic.style === "long_scope" ? 0 : 3;
    p.rect(x0, 6, len, 4, c); p.rect(x0, 6, len, 1, hi); p.rect(x0, 9, len, 1, lo); p.rect(x0 + len - 4, 5, 4, 6, lo); p.rect(x0 + len - 1, 6, 1, 4, LENS); p.rect(x0 + 2, 10, 2, 2, hi); p.rect(x0 + len - 6, 10, 2, 2, hi);
  } else if (ic.style === "vertical_grip") {
    p.rect(5, 2, 6, 3, lo); p.rect(6, 5, 4, 9, c); p.rect(6, 5, 1, 9, hi); p.rect(9, 5, 1, 9, lo); for (const y of [7, 9, 11]) p.rect(6, y, 4, 1, DARK);
  } else if (ic.style === "angled_grip") {
    p.rect(2, 2, 9, 3, lo); for (let i = 0; i < 9; i++) p.rect(4 + Math.floor(i * 0.6), 5 + i, 4, 1, i % 3 === 2 ? DARK : c); p.rect(4, 5, 1, 4, hi);
  } else if (ic.style === "compensator") {
    p.rect(3, 5, 10, 6, c); p.rect(3, 5, 10, 1, hi); p.rect(3, 10, 10, 1, lo); for (const x of [5, 8, 11]) { p.rect(x, 3, 1, 2, DARK); p.rect(x, 11, 1, 2, DARK); } p.rect(13, 7, 2, 2, DARK);
  } else if (ic.style === "long_barrel") {
    p.rect(0, 7, 16, 3, c); p.rect(0, 7, 16, 1, hi); p.rect(0, 9, 16, 1, lo); p.rect(2, 5, 2, 7, lo); p.rect(8, 5, 2, 7, lo); p.rect(14, 6, 2, 5, DARK); p.rect(15, 8, 1, 1, ORANGE);
  } else if (ic.style === "quick_mag") {
    p.rect(4, 1, 7, 13, c); p.rect(4, 1, 7, 1, hi); p.rect(4, 1, 1, 13, hi); p.rect(10, 1, 1, 13, lo); p.rect(2, 12, 11, 3, lo); p.rect(6, 3, 3, 1, ORANGE); p.rect(6, 5, 3, 1, ORANGE);
  } else if (ic.style === "drum_mag") {
    p.rect(3, 3, 10, 10, c); p.rect(4, 2, 8, 12, c); p.rect(4, 2, 8, 1, hi); p.rect(3, 4, 1, 8, hi); p.rect(12, 4, 1, 8, lo); p.rect(4, 13, 8, 1, lo); p.rect(6, 6, 4, 4, lo); p.rect(7, 7, 2, 2, ORANGE);
  } else if (ic.style === "match_barrel") {
    p.rect(0, 7, 16, 2, c); p.rect(0, 7, 16, 1, hi); p.rect(0, 8, 16, 1, lo); p.rect(1, 6, 2, 4, lo); p.rect(13, 6, 2, 4, DARK); p.rect(14, 7, 1, 2, ORANGE);
  } else if (ic.style === "laser_sight") {
    p.rect(3, 6, 9, 5, c); p.rect(3, 6, 9, 1, hi); p.rect(3, 10, 9, 1, lo); p.rect(11, 7, 2, 3, DARK); p.set(13, 8, [255, 70, 60]); p.rect(14, 8, 2, 1, [255, 110, 100]); p.rect(5, 11, 3, 2, lo);
  } else if (ic.style === "recoil_buffer") {
    p.rect(2, 5, 4, 6, lo); p.rect(10, 5, 4, 6, lo); p.rect(6, 6, 4, 4, c); p.rect(6, 6, 4, 1, hi);
    for (const x of [6, 8]) { p.rect(x, 7, 1, 2, DARK); } p.rect(1, 6, 1, 4, hi); p.rect(14, 6, 1, 4, hi);
  } else if (ic.style === "speed_loader") {
    p.rect(3, 3, 10, 10, c); p.rect(3, 3, 10, 1, hi); p.rect(3, 12, 10, 1, lo);
    for (const x of [4, 7, 10]) { p.rect(x, 5, 2, 5, ORANGE); p.rect(x, 4, 2, 1, [200, 170, 90]); }
  } else if (ic.style === "heavy_receiver") {
    p.rect(2, 4, 12, 8, c); p.rect(2, 4, 12, 1, hi); p.rect(2, 11, 12, 1, lo); p.rect(4, 6, 6, 2, DARK); p.rect(11, 6, 2, 4, lo); p.rect(5, 9, 5, 1, lo); p.set(12, 5, ORANGE);
  } else if (ic.style === "suppressor") {
    p.rect(2, 5, 12, 6, c); p.rect(2, 5, 12, 1, hi); p.rect(2, 10, 12, 1, lo); p.rect(1, 6, 1, 4, lo); p.rect(14, 6, 1, 4, DARK);
    for (const x of [4, 7, 10]) { p.set(x, 7, DARK); p.set(x, 8, DARK); }
  } else {
    p.rect(5, 1, 6, 14, c); p.rect(5, 1, 6, 1, hi); p.rect(5, 1, 1, 14, hi); p.rect(10, 1, 1, 14, lo); p.rect(5, 14, 6, 1, lo);
    p.rect(6, 4, 4, 1, lo); p.rect(6, 7, 4, 1, lo); p.rect(6, 10, 4, 1, lo); p.rect(6, 2, 4, 1, ORANGE);
  }
}

/** Blade shapes by style: [length along the diagonal, thickness (pixels across), handle length]. */
const BLADES = {combat_knife: [8, 1, 3], machete: [10, 2, 3], dusk_saber: [12, 1, 3]};

/**
 * Command. A blade on the diagonal (handle bottom left, point top right): a steel edge with a dark spine, a guard and a wrapped grip.
 * `ic.c1` is the grip colour, `ic.c2` the steel.
 */
function blade(p, ic) {
  const [length, thick, grip] = BLADES[ic.style], steel = hex(ic.c2), edge = lighten(steel, 0.4), spine = darken(steel, 0.35), wrap = hex(ic.c1);
  const START = 4;
  for (let i = 0; i < grip; i++) { p.set(START - i, GRID_END - START + i, i % 2 ? darken(wrap, 0.3) : wrap); }
  p.set(START + 1, GRID_END - START - 1, DARK); p.set(START, GRID_END - START - 1, DARK); p.set(START + 1, GRID_END - START, DARK);
  for (let i = 0; i < length; i++) {
    const x = START + 2 + i, y = GRID_END - START - 2 - i;
    p.set(x, y, edge);
    for (let t = 1; t <= thick; t++) p.set(x, y + t, t === thick ? spine : steel);
  }
  p.set(START + 2 + length, GRID_END - START - 2 - length, edge);
}

/**
 * Command. A pole weapon on the diagonal (butt bottom left): a wrapped shaft, and a leaf head for the spear or a block head for the hammer.
 * `ic.c1` is the shaft colour, `ic.c2` the steel.
 */
function polearm(p, ic) {
  const wood = hex(ic.c1), steel = hex(ic.c2), edge = lighten(steel, 0.4), spine = darken(steel, 0.35), SHAFT = 9, START = 2;
  for (let i = 0; i < SHAFT; i++) { p.set(START + i, GRID_END - START - i, i % 3 === 2 ? darken(wood, 0.3) : wood); p.set(START + i, GRID_END - START - i + 1, darken(wood, 0.35)); }
  if (ic.style === "war_hammer") {
    p.rect(8, 1, 6, 5, steel); p.rect(8, 1, 6, 1, edge); p.rect(8, 1, 1, 5, edge); p.rect(13, 1, 1, 5, spine); p.rect(8, 5, 6, 1, spine); p.rect(14, 2, 1, 3, spine);
    return;
  }
  const [HEAD_START, HEAD_END, MAX_HALF, CENTRE] = [6, 14, 3.2, 15.5]; // along the diagonal (x - y); widest half width across it; the shaft's line (x + y)
  for (let y = 0; y <= GRID_END; y++) for (let x = 0; x <= GRID_END; x++) {
    const along = x - y, across = x + y - CENTRE, half = Math.min(MAX_HALF, (HEAD_END + 1 - along) * 0.9);
    if (along >= HEAD_START && along <= HEAD_END && Math.abs(across) <= half) p.set(x, y, across < -1 ? edge : across > 1 ? spine : steel);
  }
}

/** Grapple hook drawing: a three-prong steel claw (top right) on a rope that ends in a coil (bottom left). r: rope, R: rope shadow, M, m, n: steel (light, mid, dark). */
const GRAPPLE_ART = [
  "..........m..m..",
  "..........Mm.Mm.",
  "...........MMMm.",
  "...........MMm..",
  "..........nMm...",
  ".........r.n....",
  "........r.......",
  ".......r........",
  "..rrrr.r........",
  ".rRRRRrr........",
  "rRrrrrRr........",
  "rRr..rRr........",
  "rRrrrrRr........",
  ".rRRRRr.........",
  "..rrrr..........",
];
/** Command. The grapple hook icon (`wpn_grapple`). */
function paintGrapple(p, ic) {
  const rope = hex(ic.c1), steel = hex(ic.c2);
  art(p, GRAPPLE_ART, {r: rope, R: darken(rope, 0.4), M: lighten(steel, 0.4), m: steel, n: darken(steel, 0.35)});
}

/** Ammo pouch drawing: a leather pouch with a flap and a buckle, two rounds poking out. l, L, d: leather (mid, light, dark); b: buckle; y: brass; k: case. */
const POUCH_ART = [
  "................",
  "......yy..yy....",
  "......yy..yy....",
  "......kk..kk....",
  "....llllllllll..",
  "...lLLLLLLLLLl..",
  "...lLLLLLLLLLl..",
  "...lddddddddddl.",
  "...lllllbblllll.",
  "...lllllbbllll..",
  "...lllllllllll..",
  "...lllllllllll..",
  "...ldllllllldl..",
  "....dddddddddd..",
  "................",
];
/** Command. The ammo pouch icon (`wpn_pouch`). */
function paintPouch(p, ic) {
  const leather = hex(ic.c1), metal = hex(ic.c2);
  art(p, POUCH_ART, {l: leather, L: lighten(leather, 0.3), d: darken(leather, 0.35), b: metal, y: [216, 168, 64], k: [120, 90, 40]});
}

/**
 * Command. A shield seen from the front (`wpn_shield`): a rounded plate with a rim, a boss in the middle; the tower shield is taller. `ic.c1` is the plate, `ic.c2` the rim and boss.
 */
function paintShield(p, ic) {
  const plate = hex(ic.c1), rim = hex(ic.c2), tall = ic.style === "tower_shield", top = tall ? 1 : 2, bottom = tall ? 14 : 13, left = tall ? 3 : 2, width = tall ? 10 : 12;
  p.rect(left, top, width, bottom - top + 1, rim); p.rect(left + 1, top + 1, width - 2, bottom - top - 1, plate);
  p.rect(left + 1, top + 1, width - 2, 1, lighten(plate, 0.3)); p.rect(left + 1, bottom - 1, width - 2, 1, darken(plate, 0.35));
  const cx = left + width / 2 - 1, cy = Math.floor((top + bottom) / 2) - 1;
  p.rect(cx, cy, 2, 2, lighten(rim, 0.3)); p.set(cx, cy + 1, rim); p.set(cx + 1, cy + 1, darken(rim, 0.3));
  p.rect(left + 1, top + 1, 1, bottom - top - 1, lighten(plate, 0.15));
}

/** Painters by icon kind, merged into icons.js PAINTERS. */
export const WEAPON_ICON_PAINTERS = {wpn_gun: gun, wpn_attach: attachment, wpn_blade: blade, wpn_polearm: polearm, wpn_grapple: paintGrapple, wpn_pouch: paintPouch, wpn_shield: paintShield, wpn_throw: paintThrown, wpn_kit: paintKit};
