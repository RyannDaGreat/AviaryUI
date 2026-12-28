/**
 * What the Picnic Hamper of the Moon Meadow holds (block `picnic_hamper`, loot "picnic"): rows [item key, least, most, weight] (loot.js). Food first, because somebody packed it for a day out,
 * then what the meadow gives (moonpetals), and now and then a small thing left behind.
 */
const PACKED = [["trail_loaf", 2, 4, 3], ["berries", 4, 8, 3], ["moon_tea", 1, 2, 2], ["grilled_chop", 1, 2, 2]];
const MEADOW_GIFTS = [["moonpetal", 2, 5, 3], ["glow_dust", 1, 3, 2], ["gnome_coin", 3, 8, 2]];
const LEFT_BEHIND = [["hand_lantern", 1, 1, 1], ["bandage", 1, 3, 2]];

export const MOON_TABLES = {
  picnic: [
    {rows: PACKED, least: 2, spread: 2},
    {rows: MEADOW_GIFTS, least: 1, spread: 1},
    {rows: LEFT_BEHIND, least: 1, spread: 1, chance: 0.4},
  ],
};
