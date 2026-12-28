/**
 * The built-in creature skins (skins/index.js documents the spec). Inspired by how voxel mob textures are made, copied from none: a calm
 * coat per kind, darker feet and hooves, lighter bellies, and a few hand-placed pixels where a face or a pattern needs them.
 *
 * Kinds that are not listed here (and bring no `def.skin`) get the default grain and the part-name rules, so nothing is blank.
 * Face pixel art is placed for the texel size each part has at 16 texels per block (a dog's snout front is 3 x 2 texels).
 */
import {registerSkins} from "./index.js";

/* ---------- shared pieces ---------- */

/** Hooves: the lowest rows of a leg in a dark horn colour. */
const HOOF = "#3a3028";
const hooves = (rows = 1, c = HOOF) => ({marks: [{band: "bottom", rows, c}]});
/** A darker stripe along the back (most four-legged animals are darker on top). */
const DARK_BACK = {band: "top", rows: 1, c: -0.035};
/** Two nostrils on the bottom row of a muzzle's front face. */
const NOSTRILS = {px: ["a..a"], on: "front", at: ["c", -1], pal: {a: -0.16}};

/** People: clothes are cloth; faces and hands are skin; hats are cloth; hair is fur (rule); boots and belts are leather (rule). */
const PERSON = {
  coat: "cloth",
  parts: {
    "head|face|neck|nose|knee|hand*|ear*": {coat: "skin", amount: 0.8},
    "hat*|hood*|tricorn*|bandana|brim|cap|crown": {coat: "cloth"},
    "leg*": {rules: false, marks: [{band: "bottom", rows: 1, c: -0.05}]},
  },
};

/**
 * The penguin: dark navy feathers in shingled rows, a soft white belly with a faint rim, a horn beak with a dark tip and nostrils, skin
 * feet with a toe groove, flippers with a lighter inner face. Used by the player's own penguin, online players and the waddler.
 */
const PENGUIN = {
  coat: "feather",
  parts: {
    body: {rules: false, marks: [{band: "bottom", rows: 1, c: -0.04}]},
    belly: {amount: 0.55, marks: [{inset: "front", border: 1, c: 0.025}]},
    head: {amount: 0.8, marks: [{px: ["a.......a"], on: "front", at: ["c", 2], pal: {a: -0.05}}, {band: "top", rows: 1, c: 0.02}]},
    beak: {coat: "horn", amount: 0.6, marks: [{band: "front", rows: 1, c: -0.1}, {px: ["a..a"], on: "top", at: ["c", -2], pal: {a: -0.14}}]},
    "foot*": {coat: "skin", rules: false, marks: [{px: [".a.", ".a."], on: "top", at: ["c", 0], pal: {a: -0.09}}, {band: "bottom", rows: 1, c: -0.06}]},
    "flip*": {amount: 0.8, marks: [{band: "bottom", rows: 2, c: -0.04}, {band: "front", rows: 1, c: 0.04}]},
    flipL: {marks: [{face: "right", c: 0.1}]},
    flipR: {marks: [{face: "left", c: 0.1}]},
    "scarf|cap": {coat: "knit", marks: [{band: "bottom", rows: 1, c: -0.07}]},
    "wingL|wingR": {coat: "leaf"},
    "wing*Spine": {coat: "wood"},
    "hangSail*": {coat: "flat"}, "hangFrame*": {coat: "wood"},
    "eye*|pup*": {coat: "flat"},
    // the bestiary's penguin: a pale front panel (merged into the body), gold ear patches
    front: {coat: "feather", amount: 0.5},
  },
};

/* ---------- the animals (animals.js) ---------- */

const ANIMALS = {
  dog: {
    coat: "fur",
    parts: {
      body: {marks: [DARK_BACK]},
      snout: {marks: [{px: ["n"], on: "front", at: ["c", 0], pal: {n: "#2a2220"}}, {px: ["m"], on: "front", at: ["c", 1], pal: {m: -0.08}}]},
      tail: {marks: [{band: "top", rows: 1, c: 0.07}]},
      collar: {coat: "leather", rules: false},
    },
    looks: {
      spotted: {parts: {body: {marks: [{spots: "#5a463a", chance: 0.22, size: 2}]}, head: {marks: [{px: ["aa", "a."], on: "right", at: [0, 0], pal: {a: "#5a463a"}}]}}},
      black: {parts: {"leg*": {marks: [{band: "bottom", rows: 1, c: "#8a6a48"}]}}},
    },
  },
  cat: {
    coat: "fur", amount: 0.8,
    parts: {
      head: {marks: [{px: ["p"], on: "front", at: ["c", -1], pal: {p: "#c98a86"}}]},
      tail: {marks: [{band: "top", rows: 1, c: -0.05}]},
    },
    looks: {
      tabby: {parts: {
        body: {marks: [{stripes: -0.08, period: 3, axis: "z", faces: ["right", "left", "top"]}]},
        tail: {marks: [{stripes: -0.08, period: 2, axis: "y"}]},
        head: {marks: [{px: ["a.a"], on: "top", at: ["c", 0], pal: {a: -0.08}}]},
        "leg*": {marks: [{stripes: -0.06, period: 2, axis: "y", faces: ["right", "left", "front", "back"]}]},
      }},
      grey: {parts: {body: {marks: [{stripes: -0.045, period: 3, axis: "z", faces: ["right", "left", "top"]}]}}},
      cream: {parts: {body: {marks: [{stripes: -0.03, period: 3, axis: "z", faces: ["right", "left", "top"]}]}}},
      black: {parts: {head: {marks: [{px: ["p"], on: "front", at: ["c", -1], pal: {p: "#4a3a3c"}}]}}},
      // the coats added with the cats (cats/model.js): a ginger tabby, a calico with orange and black patches, a tuxedo with a white bib, socks and muzzle, a siamese with a dark mask
      ginger: {parts: {
        body: {marks: [{stripes: -0.07, period: 3, axis: "z", faces: ["right", "left", "top"]}]},
        tail: {marks: [{stripes: -0.07, period: 2, axis: "y"}]},
      }},
      calico: {parts: {
        body: {marks: [{spots: "#d8742e", chance: 0.3, size: 3}, {spots: "#2e2d33", chance: 0.17, size: 2}]},
        head: {marks: [{spots: "#d8742e", chance: 0.3, size: 2}]},
        tail: {marks: [{band: "top", rows: 2, c: "#2e2d33"}]},
      }},
      tuxedo: {parts: {
        body: {marks: [{face: "front", c: "#f0ece2"}, {band: "bottom", rows: 2, c: "#f0ece2"}]},
        head: {marks: [{px: [".w.", "www"], on: "front", at: ["c", -1], pal: {w: "#f0ece2"}}]},
      }},
      siamese: {parts: {
        head: {marks: [{px: [".d.", "ddd"], on: "front", at: ["c", 0], pal: {d: "#4a3a34"}}]},
      }},
    },
  },
  sheep: {
    coat: "wool",
    parts: {
      body: {rules: false, marks: [{face: "bottom", c: -0.04}]},
      fleece: {coat: "wool", amount: 1.1},
      tail: {coat: "wool"},
      head: {coat: "skin", marks: [{px: ["a..a", ".bb."], on: "front", at: ["c", -2], pal: {a: -0.12, b: -0.06}}, {band: "top", rows: 1, c: 0.04}]},
      "ear*": {coat: "skin"},
      "leg*": {coat: "skin", ...hooves(1, "#2a2420")},
    },
  },
  goat: {
    coat: "hide",
    parts: {
      body: {marks: [DARK_BACK]},
      head: {marks: [NOSTRILS]},
      beard: {coat: "fur", amount: 1.5},
      "leg*": hooves(1, "#2e2822"),
      tail: {coat: "fur"},
    },
  },
  horse: {
    coat: "hide",
    parts: {
      body: {marks: [DARK_BACK]},
      neck: {marks: [{band: "top", rows: 1, c: -0.03}]},
      head: {marks: [NOSTRILS, {band: "front", rows: 1, c: -0.05}]},
      "leg*": hooves(2),
      "mane|tail": {coat: "fur", amount: 1.6},
    },
    looks: {
      chestnut: {parts: {
        head: {marks: [{px: ["..b.", ".bb.", ".bb.", ".b..", ".b..", ".b..", "..b."], on: "top", at: ["c", 1], pal: {b: "#eee4d4"}}]},
        "legF*": {marks: [{band: "bottom", rows: 4, c: "#ece2d2"}, {band: "bottom", rows: 2, c: HOOF}]},
      }},
      grey: {parts: {body: {marks: [{spots: 0.045, chance: 0.3, size: 1, faces: ["right", "left", "back", "top"]}]}, "leg*": {marks: [{band: "bottom", rows: 5, c: -0.06}, {band: "bottom", rows: 2, c: HOOF}]}}},
      palomino: {parts: {head: {marks: [{px: [".b.", ".b.", ".b."], on: "top", at: ["c", 2], pal: {b: "#f4ead8"}}]}}},
    },
  },
  deer: {
    coat: "hide",
    parts: {
      body: {marks: [DARK_BACK, {face: "back", c: "#efe6d8"}]},
      head: {marks: [{band: "front", rows: 1, c: -0.05}]},
      "leg*": hooves(1),
      "antler*": {coat: "horn"},
    },
    looks: {doe: {parts: {body: {marks: [{spots: "#ddc8a8", chance: 0.12, size: 1, faces: ["top"]}]}}}},
  },
  finch: {
    coat: "feather",
    parts: {
      body: {rules: false, marks: [{face: "bottom", c: 0.08}, {band: "bottom", rows: 1, c: 0.05, faces: ["right", "left", "front"]}]},
      head: {marks: [{band: "top", rows: 1, c: -0.04}]},
      "wing*": {marks: [{band: "back", rows: 1, c: -0.1}]},
      tail: {marks: [{band: "back", rows: 1, c: -0.08}]},
    },
  },
  fish: {
    coat: "scale",
    parts: {
      body: {marks: [{band: "top", rows: 1, c: -0.06}, {px: ["e"], on: "right", at: [-1, 0], pal: {e: "#141210"}}, {px: ["e"], on: "left", at: [0, 0], pal: {e: "#141210"}},
        {px: ["g"], on: "right", at: [-2, 1], pal: {g: -0.08}}, {px: ["g"], on: "left", at: [1, 1], pal: {g: -0.08}}]},
      "tail|fin": {coat: "skin", marks: [{stripes: -0.06, period: 2, axis: "y"}]},
    },
  },
  butterfly: {
    coat: "smooth",
    parts: {"wing*": {marks: [{band: "back", rows: 1, c: -0.16}, {band: "left", rows: 1, c: -0.1}, {band: "right", rows: 1, c: -0.1}, {px: ["e"], on: "top", at: ["c", "c"], pal: {e: "#f6f0e0"}}]}},
  },
  firefly: {coat: "chitin"},
};

/* ---------- the older kinds of mobs.js ---------- */


/**
 * The designer people (people/designer.js): one spec for every gnome, villager and sidewalk person. Painted on a NEUTRAL grey and multiplied by the vertex colour (skins/tint.js),
 * so the clothes keep their own colours and the atlas gains nothing per outfit. The body parts (legL, body, armL, head...) go through the generic skin as cloth and skin; each
 * worn box is a window of its MATERIAL's patch, and the material names below are the part names those patches are painted under. Each is a texture a few steps stronger than a
 * creature coat, because a worn box is small and only shows a few texels of it: weave, strands, scuffs, freckles.
 */
const PERSON_MATERIALS = {
  cloth: {coat: "cloth", amount: 1.3, marks: [{stripes: -0.05, period: 4, width: 1, axis: "x"}, {spots: -0.06, chance: 0.1, size: 1}, {spots: 0.05, chance: 0.08, size: 1}]},
  knit: {coat: "knit", amount: 2.4, marks: [{spots: -0.07, chance: 0.14, size: 1}]},
  leather: {coat: "leather", amount: 2, marks: [{spots: -0.08, chance: 0.1, size: 1}, {spots: 0.05, chance: 0.05, size: 1}]},
  hair: {coat: "fur", amount: 2.4, marks: [{stripes: -0.04, period: 5, width: 1, axis: "y"}]},
  skin: {coat: "skin", amount: 1.5, marks: [{spots: -0.05, chance: 0.2, size: 1}]},
  wood: {coat: "wood", amount: 1.8, marks: [{spots: -0.07, chance: 0.1, size: 1}]},
  metal: {coat: "metal", amount: 1.4, marks: [{spots: 0.07, chance: 0.1, size: 1}]},
  flat: {coat: "flat"},
};

const MOBS = {
  person: {...PERSON, parts: {...PERSON.parts, ...PERSON_MATERIALS}},
  gnome: {...PERSON, parts: {...PERSON.parts, beard: {coat: "fur", amount: 1.2}, "hat*": {coat: "knit"}, belt: {coat: "leather"}, nose: {coat: "skin", marks: [{band: "bottom", rows: 1, c: -0.05}]}}},
  fluffback: {coat: "wool", parts: {head: {coat: "skin", marks: [{band: "top", rows: 1, c: 0.03}]}, snout: {marks: [NOSTRILS]}, "leg*": {coat: "skin", ...hooves(1, "#2a221c")}, body: {rules: false}}},
  puddlehop: {coat: "skin", amount: 0.6, parts: {body: {marks: [{spots: -0.03, chance: 0.12, size: 1, faces: ["top", "right", "left", "back"]}]}, belly: {coat: "smooth"}, "leg*": {marks: [{stripes: -0.06, period: 2, axis: "z"}], rules: false}}},
  waddler: PENGUIN,
  glowmoth: {coat: "fur", amount: 0.8, parts: {"ant*": {coat: "horn"}}},
  mite: {coat: "chitin", parts: {plate: {coat: "chitin", amount: 1.4}}},
  sporeling: {coat: "skin", parts: {stem: {coat: "wood", amount: 0.5}, "cap|capTop": {coat: "cap"}, "spot*": {coat: "smooth"}}},
  boulderback: {coat: "stone", parts: {"shell*": {coat: "stone", amount: 1.3}, brow: {coat: "stone", marks: [{band: "bottom", rows: 1, c: -0.06}]}, "ore*": {coat: "crystal"}}},
};

/* ---------- enemies (enemies/) ---------- */

const ENEMIES = {
  hollowarmor: {coat: "metal"}, cellghost: {coat: "smooth"}, pagefly: {coat: "cloth", amount: 0.6}, jailer: {coat: "metal", parts: {"apron|hood*|skirt|hem": {coat: "leather"}}},
  chestmimic: {coat: "wood", parts: {"band*|lock|rim|hook|key|ring": {coat: "metal"}, "tongue|maw": {coat: "skin"}}},
  wickimp: {coat: "smooth", parts: {"flame*": {coat: "flat"}}},
  gloombat: {coat: "fur", parts: {"wing*": {coat: "skin", marks: [{stripes: -0.06, period: 2, axis: "x", faces: ["top", "bottom"]}]}, "ear*": {coat: "skin"}}},
  mudmaw: {coat: "wrinkle"}, dripfang: {coat: "crystal", amount: 0.7}, magmaleaper: {coat: "stone"}, cavefin: {coat: "scale"}, snarevine: {coat: "leaf", parts: {"stem|base|mound": {coat: "wood"}}},
  glintswarm: {coat: "crystal"}, geodebrute: {coat: "stone", parts: {"crown|spike*|core*": {coat: "crystal"}}}, prismeye: {coat: "crystal"}, shardhopper: {coat: "crystal"},
  sentinel: {coat: "metal"}, wardrone: {coat: "metal"},
  zombie: {...PERSON, parts: {...PERSON.parts, "head|hand*|knee|tear": {coat: "skin", amount: 1.6}, "body|arm*": {coat: "cloth", marks: [{spots: -0.07, chance: 0.15, size: 1}]}}},
  nightkite: {coat: "skin", parts: {"wing*": {marks: [{stripes: -0.05, period: 2, axis: "x", faces: ["top", "bottom"]}, {band: "front", rows: 2, c: -0.09}, {band: "back", rows: 1, c: 0.07}, {spots: -0.07, chance: 0.12, size: 2, faces: ["top"]}]}}},
  // the Spook: black on black would hide every texel (the colour is below what a lightness step can show), so the smoke is painted in dark blue-violet
  spk_grin: {coat: "smooth", parts: {"body|head|arm*": {marks: [{stripes: "#16161f", period: 4, width: 1, axis: "y"}, {band: "top", rows: 1, c: "#20202c"}, {spots: "#0b0b11", chance: 0.15, size: 2}, {stripes: "#2c2c3e", period: 9, width: 1, axis: "y"}]}}},
  glowsnail: {coat: "jelly", parts: {"shell*": {coat: "shell"}}}, puffcap: {coat: "cap"}, mycelid: {coat: "skin", parts: {"cap*|hood*": {coat: "cap"}}}, sporedrifter: {coat: "cap"},
  vesper: {...PERSON, coat: "cloth", parts: {...PERSON.parts, cape: {coat: "cloth", marks: [{band: "bottom", rows: 1, c: -0.08}]}}},
  mycora: {coat: "cap"}, geodeheart: {coat: "crystal"},
};

/* ---------- bestiary and Buddy kinds (bestiary/, buddies/): coats only; their own files may add `skin` to a definition ---------- */

const BESTIARY = {
  giraffe: {coat: "hide", parts: {"leg*": hooves(1)}}, zebra: {coat: "hide", parts: {"leg*": hooves(1)}}, lion: {coat: "fur", parts: {"mane*": {coat: "fur", amount: 1.6}}},
  elephant: {coat: "wrinkle"}, hippo: {coat: "wrinkle", amount: 0.7}, rhino: {coat: "wrinkle"}, meerkat: {coat: "fur"}, flamingo: {coat: "feather", parts: {"leg*": {coat: "skin"}}},
  penguin: PENGUIN,
  whale: {coat: "skin", parts: {belly: {coat: "skin", marks: [{stripes: -0.05, period: 2, axis: "x"}]}}}, manta: {coat: "skin"}, shark: {coat: "skin"}, jellyfish: {coat: "jelly"},
  turtle: {coat: "scale", parts: {"shell*|dome": {coat: "shell"}}}, crab: {coat: "chitin", parts: {"shell*": {coat: "shell"}}},
  drakeling: {coat: "scale"}, ashwing: {coat: "scale"}, cinder_dragon: {coat: "scale"},
  rillfin: {coat: "scale"}, sprigling: {coat: "leaf"}, cinderkit: {coat: "fur"}, cragling: {coat: "stone"}, gustling: {coat: "feather"}, rimeling: {coat: "crystal", amount: 0.7},
  sparkhop: {coat: "skin"}, duskmote: {coat: "smooth"}, glintfawn: {coat: "hide"}, bogbelly: {coat: "skin", amount: 1.3},
  orc: PERSON, elf: PERSON, bandit: PERSON, bandit_slinger: PERSON, bandit_chief: PERSON, pirate: PERSON, pirate_gunner: PERSON, pirate_captain: PERSON, parrot: {coat: "feather"},
  buddy_dummy: {coat: "wood", parts: {"head|target": {coat: "cloth"}}}, "buddy_trainer_*": PERSON,
  lt_mudlark: {coat: "skin"},
};

/* ---------- scenery figures (finds/figures.js buildFigure): box models with a schedule and no creature, painted like the creatures ---------- */

/** Planks: wood grain plus a seam every few rows along the long axis. */
const PLANKS = {coat: "wood", marks: [{stripes: -0.06, period: 4, width: 1, axis: "y"}]};
const FIGURES = {
  // the caravan wagon: plank bed, striped canvas hood, spoked wheels with iron hubs
  figure_wagon: {
    coat: "wood",
    parts: {
      "bed|side*|backB|shaft": PLANKS,
      "hood*": {coat: "cloth", marks: [{stripes: -0.07, period: 4, width: 1, axis: "z"}, {band: "bottom", rows: 1, c: -0.08}, {spots: 0.05, chance: 0.1, size: 2}]},
      "wheel*": {coat: "wood", marks: [{inset: "right", border: 2, c: 0.07}, {inset: "left", border: 2, c: 0.07}, {stripes: -0.09, period: 5, width: 1, axis: "y", faces: ["right", "left"]}, {stripes: -0.09, period: 5, width: 1, axis: "z", faces: ["right", "left"]}]},
      "hub*": {coat: "metal", marks: [{band: "top", rows: 1, c: 0.06}]},
    },
  },
  // the road lamp: dark iron post with a lit rim, a cage of bars
  figure_lamp: {coat: "metal", parts: {post: {marks: [{stripes: -0.07, period: 5, width: 1, axis: "y"}, {band: "bottom", rows: 2, c: -0.07}, {band: "top", rows: 1, c: 0.07}]}, "arm|cage|bar*|lanternCap": {marks: [{band: "top", rows: 1, c: 0.07}, {spots: -0.06, chance: 0.2, size: 1}]}}},
  // what a gnome carries or swings: a wheat sheaf, a pole, a wicker basket, a letter, a pick
  figure_gear: {
    coat: "wood",
    parts: {
      "sheaf": {coat: "fur", marks: [{stripes: -0.07, period: 2, width: 1, axis: "x", faces: ["right", "left", "front", "back"]}]},
      "sheafTie|poleCup|pickHead": {coat: "metal", marks: [{band: "top", rows: 1, c: 0.07}]},
      basket: {coat: "wood", marks: [{stripes: -0.09, period: 2, width: 1, axis: "y"}, {stripes: -0.09, period: 2, width: 1, axis: "x", faces: ["front", "back"]}]},
      letter: {coat: "cloth", marks: [{band: "front", rows: 1, c: -0.08}, {inset: "top", border: 1, c: 0.05}]},
    },
  },
  // props and ships made of boxes (finds/propkinds.js, finds/skyships.js, sleds/model.js): planks, iron, canvas, rock, and drifting oddities
  prop_wood: PLANKS, prop_metal: {coat: "metal"}, prop_stone: {coat: "stone"}, prop_oddity: {coat: "crystal", amount: 0.7},
  prop_cloth: {coat: "cloth", marks: [{stripes: -0.06, period: 4, width: 1, axis: "y"}]},
  figure_ox: {coat: "hide", parts: {"leg*": hooves(1, "#2a2420")}},
  figure_citizen: {...PERSON, parts: {...PERSON.parts, hair: {coat: "fur", amount: 1.4}, "legL|legR": {coat: "cloth", marks: [{band: "bottom", rows: 2, c: -0.08}, {stripes: -0.04, period: 3, width: 1, axis: "y"}]}}},
  // the people of the stories and secrets (vignettes/models.js humanParts)
  figure_human: {...PERSON, parts: {...PERSON.parts, "hair*|beard": {coat: "fur", amount: 1.4}, "shoe*": {coat: "leather", marks: [{band: "bottom", rows: 1, c: -0.1}]}, "hand*": {coat: "skin", amount: 0.8}, "leg*": {coat: "cloth", rules: false, marks: [{band: "bottom", rows: 1, c: -0.06}, {stripes: -0.04, period: 3, width: 1, axis: "y"}]}, "skirt|scarf": {coat: "knit"}, "cone*": {coat: "cloth", marks: [{stripes: -0.06, period: 3, width: 1, axis: "y"}]}}},
};

registerSkins({...ANIMALS, ...MOBS, ...ENEMIES, ...BESTIARY, ...FIGURES, player: PENGUIN});

/** The penguin skin (the player's model and online players use kind "player"). */
export {PENGUIN};
