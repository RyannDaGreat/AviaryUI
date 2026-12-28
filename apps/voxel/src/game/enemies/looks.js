/**
 * Projectile looks of the new enemies, merged into combat.js `LOOKS`: colour, size (blocks) and light radius (0 for none).
 * The six prism colours match the six crystal and shard colours (biomes2/items.js `SHARDS`).
 */
export const PRISM_COLOURS = {rose: "#ff6a9a", amber: "#ffb040", jade: "#4ae08a", teal: "#3ad8d0", azure: "#4a90ff", violet: "#a060ff"};

export const ENEMY_LOOKS = {
  spore_blue: {color: "#6ab8ff", size: 0.15, light: 5},
  ember: {color: "#ff9a3a", size: 0.13, light: 7},
  fireball: {color: "#ff6a1a", size: 0.42, light: 10}, // the Fire Elemental's (bestiary/underground/elemental.js): big and slow
  shade: {color: "#7a4ac8", size: 0.2, light: 3},
  pulse: {color: "#78e0ff", size: 0.12, light: 8},
  web_spit: {color: "#e6e6f0", size: 0.22}, // the Silk Matron's ball of silk (bestiary/underground/lairs.js): slows you where it hits
  haze_spore: {color: "#b48cff", size: 0.24, light: 4}, // the Maze Keeper's spore ball (bestiary/underground/maze.js): slows you and makes your head swim
  acid: {color: "#b6e03a", size: 0.17, light: 3}, // the Spitter's (plague/zombies.js)
  grenade: {color: "#4a5a3a", size: 0.2}, // a soldier's hand grenade (front/grenade.js)
  needle: {color: "#cfeaff", size: 0.07, long: 0.6, light: 4},
  ...Object.fromEntries(Object.entries(PRISM_COLOURS).map(([name, color]) => [`prism_${name}`, {color, size: 0.14, light: 7}])),
};
