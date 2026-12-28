// What every block SHOULD be, by what it is in the world (not by how it is currently drawn). First matching rule wins; everything else is opaque.
//
//  opaque      : solid pixels only, drawn in the opaque pass with depth writes.
//  cutout      : pixels are fully clear or fully solid (alpha exactly 0 or 255), drawn in the opaque pass with the alpha test, so it sorts perfectly.
//  translucent : glass, ice, water, crystal, paper: constant partial alpha, drawn in the blended pass.
//
// RULE for new blocks: a block must declare its class the same way the existing ones do: `alpha: "cutout"` or `alpha: "blend"` in its def (leave it off for
// opaque), a tile that matches (cutout tiles hold only alpha 0 and 255, blend tiles one constant alpha per material, see textures.js CUTOUT and BLEND sets),
// and `opaque: false` for anything with holes or partial alpha (so neighbours still draw the faces behind it). tests/transparency.mjs fails on a mismatch,
// and when the new block's key is not covered here it checks the declaration against the tile, so add a rule below for any family that should NOT be plain opaque.

/** Pure function. Rule for a key pattern: [regex, class, why]. `raw` tests the whole key instead of the key without its slab/stair/facing suffix (for a key that is also the prefix of a family, like dg_vine). */
const r = (re, cls, why, raw = false) => ({re, cls, why, raw});

export const RULES = [
  // opaque on purpose, ahead of the bars pattern below (its gate_ prefix would catch them): the ring is a solid plate, the dialer a solid console (gates/blockdefs.js)
  r(/^gate_(ring|dialer)$/, "opaque", "ring gate blocks: solid plates, no holes"),
  // opaque on purpose, ahead of the plant patterns below (these keys start like a flower)
  r(/^flower_bed_/, "opaque", "garden flower beds: a full block of soil with the flowers painted on its top (garden/blocks.js)"),
  // translucent: you see the world through it, and it is tinted
  r(/^(glass|glass_(red|blue|green|amber)|glass_tower|window_lit|moon_glass)$/, "translucent", "glass blocks"),
  r(/^pane_/, "translucent", "glass panes"),
  r(/^(ice|icicle|glimmer_plank)$|^(icicle|icemound)_\d+_\d+$/, "translucent", "ice, icicles and ice spikes, glimmer"),
  r(/^(glacier_ice|lake_ice|frozen_fall)$/, "translucent", "the Rime Hollows ice cave's glacier, lake ice and frozen waterfall: constant partial alpha, declared alpha blend"),
  r(/^lab_(glass|frost|field|bridge)$/, "translucent", "lab glass, frost, force field and light bridge"),
  r(/^(crystal_|xtal_|um_crystal_)/, "translucent", "crystal blocks and formations, Undermere's ceiling crystals"),
  r(/^water_\d$/, "translucent", "water"),
  r(/^curtain_glass/, "translucent", "curtain wall glass"),
  r(/^(table_coffee_glass|shower_cabin|fish_tank)/, "translucent", "furniture with glass"),
  r(/^(door_glass|door_shoji|door_auto|door_revolving)/, "translucent", "doors with glass or paper"),
  r(/^(ship_glass|rime_crystal)$|^pillar_(moon_glass|ice|crystal_)/, "translucent", "the belt's canopy glass and rime crystal, world pillars built of glass, ice or crystal (space/blocks.js)"),
  r(/^(tinted_glass|jelly_block|syrup_block|lt_porthole|lt_bottle_glass|lim_puddle)$/, "translucent", "tinted glass, jelly and syrup blocks, the Low Tide porthole and bottle glass, the Limits puddle: constant partial alpha, declared alpha blend"),
  // cutout: holes you can see through
  r(/(_leaves|^leaves_)/, "cutout", "leaves"),
  r(/^(tallgrass|fern|fern_big|reed|dry_brush|bracken|clover|cattail|lily_pad|seaweed|kelp|kelp_wrack|bamboo_leaf|bush|bush_bloom|bush_autumn|blueberry_bush|snow_bush|berry_bush|bogbulb)$/, "cutout", "plants"),
  r(/^(grass_|flower_(?!pot)|sapling_|sprout_|crop_|fruit_|spike_(amber|teal|rose|violet|azure|jade)|coral_fan_|plant_(?!cactus)|mushroom_|toadcap|glowcap|puffball|sporegrass|lumbell|agave|prickly_pear|cactus_flower|anemone|hanging_plant|hanging_roots|willow_strand|berry_vine|dangler|hangvine)/, "cutout", "plants, flowers, saplings, fruit"),
  r(/^(litter_|pine_needles|moss_patch|petals_|pebbles|beach_shells|rock_small|driftwood|starfish|sea_glass|crab_burrow|bird_tracks)/, "cutout", "ground cover decals"),
  r(/^(web|chain|ladder|scaffold|lab_gate|cage_bars|iron_gate|iron_grating|portcullis|door_jail|gate_|lantern_hanging)/, "cutout", "bars, grates, strings, webs"),
  r(/^(lantern_chained|lantern_brass_chained|lantern_paper_|shelf_wall_white|planter_box|shopping_trolley|shopping_basket|razor_wire)/, "cutout", "wire, mesh, chains, paper cut-outs"),
  r(/^lab_grate$/, "cutout", "lab grating: holes between the bars"),
  r(/^um_weight_plate$/, "cutout", "Undermere's weight plate: a grate"),
  r(/^(track_|mine_rail|rail_[xz]$)/, "cutout", "minecart rails: gaps between sleepers and rails"),
  r(/^(corn_stalk|corn_top|lab_weeds|glimmer_lichen|ore_lichen|ashbloom|silverblade|lanternweed|bean_(sprout|shoot|vine|leaf)|lt_(kelp_frond|coral_branch|weed|orange))$/, "cutout", "plants and fruit added after the first table: crops, lab weeds, cave lichens, ash dune and meadow plants, the beanstalk, Low Tide plants"),
  r(/^(hang_lantern|lt_chain|dg_(spikes_old|bones|case|icicle))$/, "cutout", "a hanging lantern and Low Tide chain (chain links), dungeon spikes, bones, relic case and icicle: models with clear gaps"),
  r(/^dg_vine$/, "cutout", "the dungeon hanging vine (its key is also the prefix of the Vine theme blocks dg_vine_slab and the like, which are opaque)", true),
  r(/^(link_book_|um_book)/, "cutout", "linking books: a small book model with a clear tile around the cover"),
  r(/^lim_(stain|streamer|grille|rail|stop_sign|standee)/, "cutout", "Limits (liminal levels) decals and props: stains, streamers, grilles, rails, stop signs, standees"),
  r(/^(glow_thread|glow_snare|iron_fence|iron_fence_white|trellis|trellis_ivy)$/, "cutout", "the Glowworm Cave hanging thread and snare line, the garden iron fences and trellises: thin bars and lattice with clear gaps"),
  r(/^starfruit$/, "cutout", "the Garden Cube's starfruit: a small fruit on a clear tile (space/blocks.js)"),
  r(/^cn_(gill|spore_bud)$/, "cutout", "the Cinderlands' Glow Gill and Spore Bud: cross-shaped plants on a clear tile (worlds/cinder/blocks.js)"),
  r(/^cn_(ember_crystal|gate)$/, "translucent", "the Cinderlands' Ember Crystal and the lit Gate Light: constant partial alpha, declared alpha blend"),
  r(/^fo_tools$/, "cutout", "the Fossil Gallery's Dig Tools: a pick, brush and trowel on a stake, clear tile around them"),
  r(/^(silk_sheet_[xyz]|egg_sac)$/, "cutout", "the Silk Warren's hanging web sheets (a net with clear gaps) and the Spider Egg Sac (a cross-shaped sac on a clear tile), see deep/silk_tiles.js SILK_CUTOUT"),
  r(/^(giant_crystal_|prism_beam_)(amber|teal|rose|violet|azure|jade)$|^(heart_crystal|resonant_seal)$/, "translucent", "the Crystal Geode Hall: great crystals, the heart crystal, prism beams and the Resonant Seal, one alpha per tile, declared alpha blend (deep/biomes/geode_tiles.js)"),
  r(/^(desert_glass|storm_glass|prism_glass_(red|orange|yellow|green|teal|blue|violet|rose))$/, "translucent", "the Glass Hollows' desert glass, storm glass and eight prism glasses: one alpha for the body and one for the frame, declared alpha blend (deep/biomes/glass_tiles.js GLASS_BLEND)"),
  r(/^sap$/, "translucent", "the Sap of the Root Caverns: a golden pool, three alphas, declared alpha blend (deep/root_tiles.js ROOT_BLEND)"),
  r(/^root_fruit$/, "cutout", "the Root Fruit of the Root Caverns: a fruit on a stem on a clear tile, a cross-shaped cutout hung from a root (deep/root_tiles.js ROOT_CUTOUT)"),
  r(/^light_shaft$/, "translucent", "the Light Shaft of the deep nooks: a faint see-through column, declared alpha blend"),
  r(/^(rainbow|prism)_(red|orange|yellow|green|blue|violet)$/, "translucent", "Falls Reach: the rainbow bands and the prism beams, faint see-through coloured columns, declared alpha blend (deep/biomes/falls_blocks.js)"),
  r(/^(stained_(red|amber|green|blue|violet|teal)|spore_cloud|spore_haze|halite_crystal|salt_crystal_lamp|amt_orb_weight|moonbeam)$/, "translucent", "stained glass, the Glowcap and Spore Maze clouds, the Salt Bed's crystals, Amateria's glass weight and the Moon Meadow's moonbeam: see-through, declared alpha blend"),
  r(/^(crypt_gate|ember_bud|ember_fruit|ember_flame|moonflower|moonbud)$/, "cutout", "the crypt gate (bars), the Ember Orchard's bud, fruit and flame and the Moon Meadow's flowers: models with clear gaps on a clear tile"),
  r(/^cage_rail_[xz]$/, "cutout", "the cage rail (rail_t_station tile): rails with gaps between the sleepers, like every other rail"),
  r(/^elevator_door_brass_/, "cutout", "the brass elevator door leaf: an etched grille with clear gaps (elevator/blocks.js)"),
  r(/^elevator_(door|wall)_glass_/, "translucent", "glass elevator doors and walls: see-through panes, declared alpha blend"),
];

/**
 * Pure function. Expected render class of a block key, or null when no rule matches (then opaque is expected).
 * @example expectedClass("track_x") // "cutout"
 * @example expectedClass("glass_red") // "translucent"
 * @example expectedClass("stone") // "opaque"
 */
export function expectedClass(key) {
  const base = key.replace(/[@:~].*$/, "").replace(/_(slab_top|slab|stair_top|stair_[nesw]|vslab)$/, "").replace(/_(n|e|s|w)$/, "");
  return RULES.find(rule => rule.re.test(rule.raw ? key : base))?.cls ?? "opaque";
}
