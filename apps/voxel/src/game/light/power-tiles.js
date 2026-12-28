/**
 * Tile glyphs for the power parts (power.js): a wooden plate with a picture of what turns it. Looked up by tiles.js like STEAM_GLYPHS;
 * painters take (tile, colour).
 */

const SIZE = 16, LAST = SIZE - 1;
const WOOD = [[58, 38, 22], [96, 64, 36], [138, 96, 56], [176, 130, 80]];
const WATER = [[40, 90, 160], [70, 130, 200], [150, 200, 240]];
const CLOTH = [[200, 190, 170], [239, 230, 208]];

/** Command. A plank plate: boards across with a dark seam every fourth row and a bevel. */
function woodPlate(t) {
  t.each((x, y) => {
    if (x === 0 || y === 0) return WOOD[3];
    if (x === LAST || y === LAST) return WOOD[0];
    return y % 4 === 3 ? WOOD[1] : WOOD[2];
  });
}

/** Command. Spokes and paddles of a wheel round (8, 8). */
function wheel(t, radius, paddles) {
  for (let i = 0; i < paddles; i++) {
    const a = i * Math.PI * 2 / paddles;
    for (let k = 1; k <= radius; k++) t.set(Math.round(8 + Math.cos(a) * k), Math.round(8 + Math.sin(a) * k), WOOD[0]);
    t.set(Math.round(8 + Math.cos(a) * (radius + 1)), Math.round(8 + Math.sin(a) * (radius + 1)), WOOD[3]);
  }
  t.ellipse(8, 8, 1.5, 1.5, () => WOOD[0]);
}

export const POWER_GLYPHS = {
  water_wheel(t) {
    woodPlate(t);
    t.rect(1, 12, 14, 3, WATER[1]); t.rect(1, 12, 14, 1, WATER[2]);
    wheel(t, 4, 8);
  },
  great_water_wheel(t) {
    woodPlate(t);
    t.rect(1, 13, 14, 2, WATER[1]); t.rect(1, 13, 14, 1, WATER[2]); t.rect(2, 1, 3, 9, WATER[0]); t.rect(3, 1, 1, 9, WATER[2]);
    wheel(t, 5, 12);
  },
  windmill_sails(t) {
    woodPlate(t);
    for (let k = 2; k < 14; k++) { t.set(k, k, WOOD[0]); t.set(LAST - k, k, WOOD[0]); }
    for (const [x, y] of [[3, 5], [10, 3], [12, 10], [5, 12]]) t.rect(x, y, 2, 2, CLOTH[1]);
    for (const [x, y] of [[4, 4], [11, 4], [11, 11], [4, 11]]) t.set(x, y, CLOTH[0]);
    t.ellipse(8, 8, 1.5, 1.5, () => WOOD[0]);
  },
};
