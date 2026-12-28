/**
 * Buffs and debuffs. `effects` use the effect vocabulary of SCHEMA.md (numbers add, booleans OR, negative numbers hurt).
 * `tick` is damage over time. A few debuffs and buffs have rules the effect map cannot say; the engine checks their KEY:
 *   cursed (the player cannot use items), darkness (the light around the player shrinks, no night vision), confused (left and right swap),
 *   potion_sickness (blocks healing potions until it ends), battle (enemy spawn rate up), stunned (no input), hunter (enemies glow through walls).
 */

/** Icon spec shorthand. */
const icon = (art, main, dark, light) => ({art, c: [main, dark, light]});

export const BUFFS = {
  // ---- potion buffs
  regeneration: {name: "Regeneration", desc: "Slowly heals you", debuff: false, effects: {regenHp: 3}, color: "#e8566a", icon: icon("heart", "#e8424a", "#a82028", "#ff9aa0")},
  swiftness: {name: "Swiftness", desc: "Move faster", debuff: false, effects: {moveSpeed: 0.2, acceleration: 0.1}, color: "#7ad8a0", icon: icon("boots", "#52b043", "#2f7a30", "#8ee070")},
  ironskin: {name: "Ironskin", desc: "Take less damage", debuff: false, effects: {defense: 8}, color: "#b9b2a6", icon: icon("charm", "#b9b2a6", "#8a8378", "#d8d2c8")},
  mining: {name: "Mining", desc: "Dig faster", debuff: false, effects: {mine: 0.25}, color: "#d9a85a", icon: icon("pickaxe", "#d9a85a", "#8a6a2a", "#f0d090")},
  spelunker: {name: "Spelunker", desc: "Ore and treasure glow", debuff: false, effects: {spelunker: true}, color: "#f0c040", icon: icon("gem", "#f0c040", "#b8962a", "#ffe890")},
  night_vision: {name: "Night Vision", desc: "See in the dark", debuff: false, effects: {nightVision: true}, color: "#9affd8", icon: icon("charm", "#9affd8", "#3aa088", "#d8fff0")},
  archery: {name: "Archery", desc: "Arrows hit harder", debuff: false, effects: {dmgRanged: 0.15}, color: "#f0a050", icon: icon("arrow", "#f0a050", "#a8602a", "#ffd090")},
  magic_power: {name: "Magic Power", desc: "Spells hit harder", debuff: false, effects: {dmgMagic: 0.2}, color: "#b06cf0", icon: icon("orb", "#b06cf0", "#6c4a9a", "#d4a0ff")},
  battle: {name: "Battle", desc: "More enemies, better aim", debuff: false, effects: {crit: 4, dmgAll: 0.05}, color: "#e8424a", icon: icon("sword", "#e8424a", "#a82028", "#ff9aa0")},
  featherfall: {name: "Featherfall", desc: "Fall slowly", debuff: false, effects: {glide: true, fallImmune: true}, color: "#d8f0ff", icon: icon("feather", "#d8f0ff", "#9aaac4", "#ffffff")},
  gills: {name: "Gills", desc: "Breathe underwater", debuff: false, effects: {breathe: true, swim: 0.3}, color: "#4a8cf0", icon: icon("shell", "#4a8cf0", "#2a5ab8", "#a0c8ff")},
  heartreach: {name: "Heartreach", desc: "Pickups fly to you", debuff: false, effects: {magnet: 10}, color: "#ff7a9a", icon: icon("heart", "#ff7a9a", "#a8405a", "#ffc0d0")},
  lifeforce: {name: "Lifeforce", desc: "More maximum health", debuff: false, effects: {maxHp: 40}, color: "#e8424a", icon: icon("heart", "#ff5a5a", "#a82028", "#ffb0b0")},
  shine: {name: "Shine", desc: "You glow", debuff: false, effects: {light: [0.9, 0.85, 0.6]}, color: "#ffe890", icon: icon("torch", "#ffe890", "#c8a040", "#fffbe0")},
  hunter: {name: "Hunter", desc: "Enemies glow through walls", debuff: false, effects: {danger: true}, color: "#f0c040", icon: icon("lens", "#f0c040", "#8a6a2a", "#fff0a0")},
  endurance: {name: "Endurance", desc: "Hits land softer", debuff: false, effects: {defense: 6, knockbackImmune: true}, color: "#8a92a8", icon: icon("charm", "#8a92a8", "#5a6070", "#c0c8d8")},
  thornskin: {name: "Thornskin", desc: "Attackers get hurt too", debuff: false, effects: {thorns: 0.3}, color: "#7f9a3a", icon: icon("leaf", "#7f9a3a", "#4a5a18", "#a8c45a")},
  clarity: {name: "Clarity", desc: "Mana comes back faster", debuff: false, effects: {regenMana: 4}, color: "#7ad4ff", icon: icon("orb", "#7ad4ff", "#3a9ad8", "#c0ecff")},
  builder: {name: "Builder", desc: "Reach farther", debuff: false, effects: {build: 4}, color: "#b87c44", icon: icon("hammer", "#b87c44", "#6a4222", "#d09a5c")},
  leaping: {name: "Leaping", desc: "Jump higher", debuff: false, effects: {jump: 0.4}, color: "#8ee070", icon: icon("boots", "#8ee070", "#2f7a30", "#c8f4b0")},
  frostward: {name: "Frostward", desc: "Cold cannot hold you", debuff: false, effects: {immune: ["chilled", "frostbite"]}, color: "#9ee8ff", icon: icon("flask", "#9ee8ff", "#5a8aa8", "#d8f8ff")},
  purity: {name: "Purity", desc: "Poison, fire and bleeding wash off", debuff: false, effects: {immune: ["poisoned", "burning", "bleeding"]}, color: "#d8fff0", icon: icon("flask", "#9affd8", "#3aa088", "#ffffff")},
  lavaproof: {name: "Lavaproof", desc: "Walk through lava for a while", debuff: false, effects: {lavaTime: 25, immune: ["burning"]}, color: "#ff7a3a", icon: icon("flask", "#ff7a3a", "#a8402a", "#ffb070")},
  rage: {name: "Rage", desc: "Critical hits more often", debuff: false, effects: {crit: 10}, color: "#e8424a", icon: icon("sword", "#ff5a3a", "#a82028", "#ffb0a0")},
  wrath: {name: "Wrath", desc: "All damage up", debuff: false, effects: {dmgAll: 0.1}, color: "#ff8a3a", icon: icon("flask", "#ff8a3a", "#b83a1a", "#ffd070")},
  tidewalk: {name: "Tidewalk", desc: "Stand on water", debuff: false, effects: {waterWalk: true}, color: "#4a8cf0", icon: icon("boots", "#4a8cf0", "#2a5ab8", "#a0c8ff")},
  skyfuel: {name: "Skyfuel", desc: "Wings last longer", debuff: false, effects: {wingTime: 1.5}, color: "#d0f0f0", icon: icon("wings", "#d0f0f0", "#7ac0c8", "#ffffff")},
  // ---- food
  well_fed: {name: "Well Fed", desc: "A little regeneration and speed", debuff: false, effects: {regenHp: 1, mine: 0.05, moveSpeed: 0.05}, color: "#c8844a", icon: icon("food", "#c8844a", "#7a4a22", "#e8b078")},
  plenty_satisfied: {name: "Plenty Satisfied", desc: "Strong regeneration, damage and speed", debuff: false, effects: {regenHp: 2, dmgAll: 0.1, crit: 5, moveSpeed: 0.1, mine: 0.1}, color: "#f0a050", icon: icon("food", "#f0a050", "#a8602a", "#ffd090")},
  // ---- debuffs
  burning: {name: "Burning", desc: "On fire", debuff: true, effects: {}, tick: {dps: 8, type: "fire"}, color: "#ff7a3a", icon: icon("torch", "#ff7a3a", "#a8402a", "#ffd070")},
  poisoned: {name: "Poisoned", desc: "Losing health slowly", debuff: true, effects: {regenHp: -1}, tick: {dps: 5, type: "poison"}, color: "#7fd048", icon: icon("flask", "#7fd048", "#3a7a20", "#c0f08a")},
  chilled: {name: "Chilled", desc: "Moving slowly", debuff: true, effects: {moveSpeed: -0.3, acceleration: -0.2}, color: "#9ee8ff", icon: icon("shard", "#9ee8ff", "#5a8aa8", "#d8f8ff")},
  frostbite: {name: "Frostbite", desc: "Freezing: slow and hurting", debuff: true, effects: {moveSpeed: -0.2, atkSpeed: -0.15}, tick: {dps: 4, type: "frost"}, color: "#74b5d6", icon: icon("shard", "#74b5d6", "#3a6a88", "#d8f3ff")},
  bleeding: {name: "Bleeding", desc: "No natural healing, losing blood", debuff: true, effects: {regenHp: -2}, tick: {dps: 4, type: "bleed"}, color: "#c0303a", icon: icon("heart", "#c0303a", "#781018", "#ff7a80")},
  weakened: {name: "Weakened", desc: "Deal less damage, take more", debuff: true, effects: {dmgAll: -0.15, defense: -4}, color: "#8a8a98", icon: icon("sword", "#8a8a98", "#4a4a58", "#c0c0d0")},
  slowed: {name: "Slowed", desc: "Heavy legs", debuff: true, effects: {moveSpeed: -0.4, jump: -0.2}, color: "#a898c8", icon: icon("boots", "#a898c8", "#5a4a78", "#d0c0e8")},
  stunned: {name: "Stunned", desc: "Cannot move or act", debuff: true, effects: {moveSpeed: -1, jump: -1, atkSpeed: -1}, color: "#ffe890", icon: icon("star", "#ffe890", "#c8a040", "#fffbe0")},
  confused: {name: "Confused", desc: "Left is right, right is left", debuff: true, effects: {acceleration: -0.3}, color: "#e870d0", icon: icon("orb", "#e870d0", "#983a88", "#ffb0f0")},
  honey_stuck: {name: "Stuck in Honey", desc: "Slow and sticky", debuff: true, effects: {moveSpeed: -0.5, jump: -0.4, acceleration: -0.4}, color: "#f2c04a", icon: icon("orb", "#f2c04a", "#b8861a", "#ffe890")},
  cursed: {name: "Cursed", desc: "You cannot use items", debuff: true, effects: {}, color: "#6a3a98", icon: icon("scroll", "#6a3a98", "#3a1a58", "#b890f0")},
  darkness: {name: "Darkness", desc: "The light fades around you", debuff: true, effects: {}, color: "#3a3a5a", icon: icon("orb", "#3a3a5a", "#15142a", "#6a6a96")},
  potion_sickness: {name: "Potion Sickness", desc: "You cannot drink another healing potion yet", debuff: true, effects: {}, color: "#8a9a6a", icon: icon("potion", "#8a9a6a", "#4a5a3a", "#c0d098")},
};
