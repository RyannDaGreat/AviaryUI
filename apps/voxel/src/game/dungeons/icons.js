/**
 * Item icons of the dungeons: the 24 relics, the Temple Key and the Sand Bag, as 16 x 16 ASCII sprites (all original). Registered in icons.js
 * as the painter of icon kind "relic"; icons.js adds the one pixel outline. Forms are steps and octagons (no round things).
 */

/** Palette: letter to [r, g, b]. */
const PAL = {
  Y: [232, 184, 66], L: [255, 230, 140], y: [196, 148, 48], o: [150, 104, 34],
  g: [62, 140, 104], j: [120, 196, 150], G: [36, 92, 70],
  b: [48, 86, 168], B: [28, 52, 110], t: [80, 200, 196],
  k: [26, 24, 30], S: [110, 112, 124], s: [176, 178, 188], w: [246, 244, 236],
  c: [90, 168, 146], C: [52, 110, 96], n: [184, 124, 60], N: [120, 78, 36],
  r: [186, 98, 60], R: [120, 60, 36], p: [228, 216, 186], P: [190, 176, 144],
  d: [124, 88, 52], D: [80, 54, 30], i: [214, 238, 252], I: [150, 200, 236], v: [164, 110, 220], e: [110, 230, 150],
  f: [90, 150, 70], F: [52, 96, 44], m: [236, 232, 222], M: [192, 188, 180], a: [126, 180, 226], A: [80, 130, 190],
};

/** Sprites by item key; "." is clear. */
const ART = {
  relic_jade_mask: [
    "................", "....gggggggg....", "...gjjjjjjjjg...", "..gjggggggggjg..", "..gjgYYggYYgjg..", "..gjgkoggkogjg..", "..gjggggggggjg..", "..gjgggjjgggjg..",
    "..gjgggjjgggjg..", "...gjggggggjg...", "...gjgYYYYgjg...", "....gjggggjg....", ".....gjggjg.....", "......gggg......", "................", "................",
  ],
  relic_sun_idol: [
    "................", ".....oYYYYo.....", ".....YLLLYY.....", ".....YLYYYY.....", ".....oYYYYo.....", "...Y...YY...Y...", "...Yo.oYYo.oY...", "....YoYLLYoY....",
    "......YLYY......", "......YYYY......", ".....oYYYYo.....", ".....Y.YY.Y.....", ".....Y.oo.Y.....", "....oo....oo....", "...oYYYYYYYYo...", "...oooooooooo...",
  ],
  relic_feather_knife: [
    "................", ".............kk.", "............kSk.", "...........kSk..", "..........kSk...", ".........kSk....", "........kSk.....", ".......YkY......",
    "......fFY.......", ".....fFf........", "....fFf.........", "...fFf..........", "..fFf...........", "..ff............", "................", "................",
  ],
  relic_seed_rattle: [
    "................", "......dd........", "......dd........", "......dd........", ".....RRRR.......", "....RrrrrR......", "...RrRRRRrR.....", "...RrRpppRrR....",
    "...RrRpRpRrR....", "...RrRRRRRrR....", "...RrrrrrrrR....", "....RrrrrrR.....", ".....RRRRR......", "................", "................", "................",
  ],
  relic_beetle_seal: [
    "................", ".......bb.......", "......bBBb......", ".....b.bb.b.....", "....bbbbbbbb....", "...bBtbbbbtBb...", "..b.bbtbbtbb.b..", "....bbbtttbb....",
    "..b.bbbbbbbb.b..", "....bBbbbbBb....", "..b..bbbbbb..b..", "......bBBb......", ".......bb.......", "................", "................", "................",
  ],
  relic_sun_pendant: [
    ".....y....y.....", "......y..y......", ".......yy.......", "......oYYo......", "....oYYYYYYo....", "...oYYLLLLYYo...", "...YYLYYYYLYY...", "...YYLYbbYLYY...",
    "...YYLYbbYLYY...", "...YYLYYYYLYY...", "...oYYLLLLYYo...", "....oYYYYYYo....", "......oYYo......", "................", "................", "................",
  ],
  relic_pen_case: [
    "................", "..........w.....", ".........wp.....", "........wpp.....", ".......wpp......", "..dddddddddddd..", "..dbbbbbbbbbbd..", "..dbYbbYbbYbbd..",
    "..dbbbbbbbbbbd..", "..dddddddddddd..", "..dkrkkkkkrkkd..", "..dddddddddddd..", "................", "................", "................", "................",
  ],
  relic_burial_mask: [
    "....bYbYbYbY....", "...YbYbYbYbYb...", "..bYbYYYYYYbYb..", "..YbYLLLLLLYbY..", "..bYLYYYYYYLYb..", "..YbYkkYYkkYbY..", "..bYYYYYYYYYYb..", "..YbYYYooYYYbY..",
    "..bYYYYooYYYYb..", "...bYYYYYYYYb...", "...YbYYrrYYbY...", "....bYYYYYYb....", ".....YYYYYY.....", "......YbbY......", "......YbbY......", "......oooo......",
  ],
  relic_drowned_bell: [
    ".......cc.......", "......c..c......", ".......cc.......", "......cCCc......", ".....cCccCc.....", ".....cCccCc.....", "....cCccccCc....", "....cCccjcCc....",
    "...cCccccjcCc...", "...cCccccccCc...", "..cCccccccccCc..", "..cccccccccccc..", "..CCCCCCCCCCCC..", ".......cc.......", ".......CC.......", "................",
  ],
  relic_verdigris_crown: [
    "................", "................", "................", "..c..c..c..c..c.", "..cc.cc.cc.cc.cc", "..cccccccccccccc", "..cCcccCcccCcccC", "..cccccccccccccc",
    "..cCcjcCcjcCcjcC", "..cccccccccccccc", "..CCCCCCCCCCCCCC", "................", "................", "................", "................", "................",
  ],
  relic_bone_flute: [
    "................", "................", "............pp..", "...........pPPp.", "..........pPkp..", ".........pPpp...", "........pkPp....", ".......pPpp.....",
    "......pkPp......", ".....pPpp.......", "....pkPp........", "...pPpp.........", "..pPPp..........", "..pp............", "................", "................",
  ],
  relic_mourning_locket: [
    ".....c....c.....", "......c..c......", ".......cc.......", ".....cccccc.....", "....cCCCCCCc....", "....cCccccCc....", "....cCcssccCc...", "....cCcssccCc...",
    "....cCcccccCc...", "....cCccYccCc...", "....cCcccccCc...", "....cCcccccCc...", "....cCCCCCCCc...", "....ccccccccc...", "................", "................",
  ],
  relic_gear_crown: [
    "................", "................", "..n..n..n..n..n.", "..nn.nn.nn.nn.nn", "..nnnnnnnnnnnnnn", "..nNnnnNnnnNnnnN", "..nnnnnnnnnnnnnn", "..nnNNnnnnnNNnnn",
    "..nnNnnnnnnnNnnn", "..nnnnnnnnnnnnnn", "..NNNNNNNNNNNNNN", "................", "................", "................", "................", "................",
  ],
  relic_anvil_charm: [
    "................", "......nnnn......", ".....n....n.....", "......nnnn......", ".......SS.......", "..SSSSSSSSSSSS..", ".SSssssssssssS..", "..SSSssssssSS...",
    ".....SssssS.....", ".....SssssS.....", "....SSssssSS....", "...SSSSSSSSSS...", "...SSSSSSSSSS...", "................", "................", "................",
  ],
  relic_forge_lens: [
    "................", ".....nnnnnn.....", "....nNNNNNNn....", "...nNkkkkkkNn...", "..nNkkSkkkkkNn..", "..nNkSkkkkkkNn..", "..nNkkkkkkkkNn..", "..nNkkkkkkkkNn..",
    "..nNkkkkkkkkNn..", "..nNkkkkkkkkNn..", "...nNkkkkkkNn...", "....nNNNNNNn....", ".....nnnnnn.....", "......nnnn......", "......n..n......", "................",
  ],
  relic_tally_stone: [
    "................", "................", "...SSSSSSSSSS...", "..SssssssssssS..", "..SsSsSsSsSssS..", "..SsSsSsSsSssS..", "..SssssssssssS..", "..SsSsSsSsSssS..",
    "..SsSsSsSsSssS..", "..SssssssssssS..", "..SsSsSssssssS..", "..SsSsSssssssS..", "...SSSSSSSSSS...", "................", "................", "................",
  ],
  relic_wind_chime: [
    "................", "......aaaa......", ".....aMMMMa.....", "....a......a....", "...m.m.m.m.m....", "...m.m.m.m.m....", "...M.m.m.m.M....", "...m.M.m.M.m....",
    "...m.m.m.m.m....", ".....m.M.m......", ".....M.m.M......", ".......m........", ".......M........", "................", "................", "................",
  ],
  relic_sky_prism: [
    "................", ".......a........", "......aAa.......", "......aia.......", ".....aiiAa......", ".....aiiiA......", "....aiiiiAa.....", "....aiiiiiA.....",
    "...aiiiiiiAa....", "...aiiiiiiiA....", "..aiiiiiiiiAa...", "..aAAAAAAAAAA...", "................", "................", "................", "................",
  ],
  relic_feather_crown: [
    "................", "..m...m...m...m.", "..mm..mm..mm..mm", "...mM..mM..mM..m", "...mM..mM..mM..m", "....m...m...m...", "..YYYYYYYYYYYYYY", "..YLYYaYYLYYaYYL",
    "..YYYYYYYYYYYYYY", "..oooooooooooooo", "................", "................", "................", "................", "................", "................",
  ],
  relic_star_tablet: [
    "................", "................", "..MMMMMMMMMMMM..", "..MmmmmmmmmmmM..", "..MmYmmmmmmmmM..", "..MmmAmmmmYmmM..", "..MmmmAmmAmmmM..", "..MmmmmYAmmmmM..",
    "..MmmmmmmmmmmM..", "..MmmYmmmmmYmM..", "..MmmmAAAAAmmM..", "..MmmmmmmmmmmM..", "..MMMMMMMMMMMM..", "................", "................", "................",
  ],
  relic_frost_crown: [
    "................", "................", "..i...i...i...i.", "..iI..iI..iI..iI", "..iI..iI..iI..iI", "..iiiiiiiiiiiiii", "..iIiiiIiiiIiiiI", "..iiiiiiiiiiiiii",
    "..IIIIIIIIIIIIII", "................", "................", "................", "................", "................", "................", "................",
  ],
  relic_ice_dagger: [
    "................", ".............ii.", "............iIi.", "...........iIi..", "..........iIi...", ".........iIi....", "........iIi.....", ".......pIp......",
    "......pPp.......", ".....pPp........", "....pPp.........", "...pPp..........", "..pp............", "................", "................", "................",
  ],
  relic_snow_owl: [
    "................", ".....w....w.....", ".....wwwwww.....", "....wwwwwwww....", "....wkYwwYkw....", "....wwwwwwww....", ".....wwYYww.....", "....wwwwwwww....",
    "...wwMwwwwMww...", "...wwMwwwwMww...", "...wwwMwwMwww...", "....wwwwwwww....", ".....wwwwww.....", ".....YY..YY.....", "................", "................",
  ],
  relic_aurora_shard: [
    "................", "...........i....", "..........iei...", ".........ievi...", "........iveei...", ".......ieevi....", "......iveei.....", ".....ieevi......",
    "....iveei.......", "...ieevi........", "...ivei.........", "...iii..........", "................", "................", "................", "................",
  ],
  dg_key: [
    "................", "................", "...nnnn.........", "..n....n........", "..n.NN.n........", "..n....n........", "...nnnnnnnnnnnn.", "...........n.n..",
    "...........n.n..", "...........nnn..", "................", "................", "................", "................", "................", "................",
  ],
  dg_sand_bag: [
    "................", "................", "......D..D......", ".......DD.......", "......dddd......", ".....dPPPPd.....", "....dPPPPPPd....", "...dPPPPPPPPd...",
    "...dPPPdPPPPd...", "...dPPPPPPPPd...", "...dPPPPPdPPd...", "...dPPPPPPPPd...", "....dddddddd....", "................", "................", "................",
  ],
  relic_miner_lamp: [
    "................", "......kkkk......", ".....k.YY.k.....", ".....kYYYYk.....", "....nnnnnnnn....", "....nILLLLIn....", "....nLLYYLLn....", "....nLLYYLLn....",
    "....nILLLLIn....", "....nnnnnnnn....", ".....nNNNNn.....", "....NNNNNNNN....", "................", "................", "................", "................",
  ],
  relic_ore_heart: [
    "................", "................", ".....SSSSSS.....", "...SSssSSsSSS...", "..SSsSSSYYSSSS..", "..SsSSSYLYSSsS..", "..SSSSYYSSSSSS..", "..SSsSSSSSsSSS..",
    "...SSSSYYSSsS...", "....SSSSSSSS....", ".....SSSSSS.....", "................", "................", "................", "................", "................",
  ],
  relic_signal_horn: [
    "................", "................", "............YY..", "..........YYLLY.", "........YYLLLYY.", "......YyYYYYYY..", "....YyyYYYYY....", "..YYyyYY........",
    "..YLYYY.........", "..YYYY..........", "...YY...........", "................", "................", "................", "................", "................",
  ],
  relic_banner_ring: [
    "................", "................", ".....YYYYYY.....", "....YLLLLLLY....", "...YLy....yLY...", "...YL......LY...", "...YL......LY...", "...YLy....yLY...",
    "....YLLLLLLY....", ".....YYYYYY.....", "................", "................", "................", "................", "................", "................",
  ],
  relic_brass_valve: [
    "................", "......YYYY......", "....YYyyyyYY....", "...Yy..YY..yY...", "...Y..yYYy..Y...", "..Yy.YYYYYY.yY..", "..YYYYYLLYYYYY..", "..YYYYYLLYYYYY..",
    "..Yy.YYYYYY.yY..", "...Y..yYYy..Y...", "...Yy..YY..yY...", "....YYyyyyYY....", "......YYYY......", "................", "................", "................",
  ],
  relic_grate_key: [
    "................", "................", "..SSSS..........", ".SssssS.........", ".Ss..sS.........", ".Ss..sSSSSSSSSS.", ".SssssS........S", "..SSSS......S.SS",
    "............S.S.", "............SSS.", "................", "................", "................", "................", "................", "................",
  ],
  dg_delve_key: [
    "................", "................", "...YYYY.........", "..Y.rr.Y........", "..Y.rr.Y........", "..Y.rr.Y........", "...YYYYYYYYYYYY.", "...........Y.Y..",
    "...........Y.Y..", "...........YYY..", "................", "................", "................", "................", "................", "................",
  ],

};

/** Item keys that have a sprite (tests/dungeons.mjs checks every relic has one). */
export const RELIC_SPRITES = Object.keys(ART);

/**
 * Command. Paints a dungeon item's sprite on an icon pixmap.
 *
 * @param {object} p - Pixmap (clipped)
 * @param {object} ic - the item's icon hint (unused)
 * @param {Function} r - rng (unused)
 * @param {object} it - the item definition
 * @throws {Error} for an item without a sprite
 */
function relicIcon(p, ic, r, it) {
  const rows = ART[it.key];
  if (!rows) throw new Error(`dungeons/icons.js: no sprite for ${it.key}`);
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== ".") { if (!PAL[ch]) throw new Error(`dungeons/icons.js: ${it.key} uses unknown colour "${ch}"`); p.set(x, y, PAL[ch]); } }));
}

export const DUNGEON_ICON_PAINTERS = {relic: relicIcon};
