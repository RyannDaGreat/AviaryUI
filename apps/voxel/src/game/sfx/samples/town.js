/** Written by agents/.scratchpad/sfx2/tools/build_town.py from the recordings in samples/CREDITS.md. Do not edit: run the build again. Takes are [start s, duration s] inside the group's atlas. */
export const TOWN_ATLASES = [
  {group: "town", url: new URL("./town.ogg", import.meta.url).href, takes: {
    town_scythe: {at: [[0.04, 0.48], [0.56, 0.45002], [1.05002, 0.52], [1.61002, 0.52], [2.17002, 0.58], [2.79002, 0.52]], jit: 1.0},
    town_sow: {at: [[3.35002, 0.43], [3.82002, 0.65], [4.51002, 0.46], [5.01002, 0.67002], [5.72004, 0.49]], jit: 1.0},
    town_fish_flop: {at: [[6.25004, 0.42], [6.71004, 0.42], [7.17004, 0.42]], jit: 1.5},
    town_reel: {at: [[7.63004, 0.78]], jit: 1.0},
    town_tree_fall: {at: [[8.45004, 6.9], [15.39004, 4.05]], jit: 0.6},
    town_paper: {at: [[19.48004, 1.02], [20.54004, 1.0], [21.58004, 1.3]], jit: 1.0},
    town_lute: {at: [[22.92004, 0.58], [23.54004, 0.58], [24.16004, 0.58], [24.78004, 0.58], [25.40004, 0.58], [26.02004, 0.58], [26.64004, 0.58], [27.26004, 0.58]], jit: 0.0},
    bell_tower: {at: [[27.88004, 2.05], [29.97004, 2.05998], [32.07002, 2.04], [34.15002, 4.33]], jit: 0.3},
    bell_caravan: {at: [[38.52002, 0.66], [39.22002, 0.58], [39.84002, 0.6], [40.48002, 0.51998]], jit: 0.8},
  }},
  {group: "townbed", url: new URL("./townbed.ogg", import.meta.url).href, takes: {
    town_hearth: {at: [[0.04, 4.0], [4.08, 4.0]], jit: 0.5},
    town_sizzle: {at: [[8.12, 3.5], [11.66, 3.5]], jit: 0.5},
    town_stew: {at: [[15.2, 3.5]], jit: 0.5},
    town_crowd: {at: [[18.74, 4.0], [22.78, 4.0], [26.82, 4.0]], jit: 0.3},
  }},
  {group: "beasts", url: new URL("./beasts.ogg", import.meta.url).href, takes: {
    beast_wolf_howl: {at: [[0.04, 3.7], [3.78, 2.99998], [6.81998, 2.15], [9.00998, 2.2]], jit: 0.8},
    beast_bear_roar: {at: [[11.24998, 2.9], [14.18998, 1.75], [15.97998, 2.7], [18.71998, 1.85]], jit: 0.8},
    beast_lion_roar: {at: [[20.60998, 1.05], [21.69998, 1.5], [23.23998, 1.94998], [25.22996, 1.95], [27.21996, 2.09998]], jit: 0.6},
    beast_tiger_roar: {at: [[29.35994, 1.7]], jit: 0.6},
    beast_growl: {at: [[31.09994, 1.4], [32.53994, 1.15], [33.72994, 0.84998], [34.61992, 1.4]], jit: 0.8},
    beast_hippo: {at: [[36.05992, 1.83]], jit: 0.8},
  }},
  {group: "retake", url: new URL("./retake.ogg", import.meta.url).href, takes: {
    retake_hammer_tap: {at: [[0.04, 0.1605], [0.2405, 0.15169], [0.43219, 0.179], [0.65119, 0.2229]], jit: 0.5},
    retake_dig_stone: {at: [[0.91408, 0.2106], [1.16469, 0.11521], [1.3199, 0.1], [1.4599, 0.33729]], jit: 0.8},
    retake_page_flip: {at: [[1.83719, 0.39242], [2.2696, 0.372], [2.6816, 0.3931], [3.11471, 0.19021]], jit: 0.5},
    retake_oven_roar: {at: [[3.34492, 1.39171], [4.77662, 1.3924], [6.20902, 1.38998]], jit: 0.5},
    retake_crate_thump: {at: [[7.639, 0.27771], [7.95671, 0.17081], [8.16752, 0.27681], [8.48433, 0.2871]], jit: 0.5},
  }},
];
