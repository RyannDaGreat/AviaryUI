/**
 * Cairn & Crest Outfitters — the outdoor gear demo store (packs, shelter, sleep, apparel, footwear, camp kit).
 * The exported default is plain JSON-compatible data; the helpers below only build it.
 * All brands, product names and reviews are fictional.
 */

/** Colour swatches shared across products: [id, label, hex]. */
const SWATCH = {
  glacier: ["glacier", "Glacier", "#2f6f6a"],
  glacierBlue: ["glacier-blue", "Glacier Blue", "#7fb7c9"],
  granite: ["granite", "Granite", "#4a4f55"],
  basalt: ["basalt", "Basalt", "#24282c"],
  moss: ["moss", "Moss", "#5a6b3c"],
  lichen: ["lichen", "Lichen", "#9aa66b"],
  ember: ["ember", "Ember", "#e0703a"],
  summitRed: ["summit-red", "Summit Red", "#b8442e"],
  ochre: ["ochre", "Ochre", "#c9922e"],
  sandstone: ["sandstone", "Sandstone", "#c9a47a"],
  sky: ["sky", "Sky", "#5b8fb0"],
  berry: ["berry", "Berry", "#8c3b4a"],
  fog: ["fog", "Fog", "#c9cfcd"],
  snow: ["snow", "Snow", "#eef0ee"],
  walnut: ["walnut", "Walnut", "#7a5a3c"],
};

/** Apparel sizes, smallest first. */
const APPAREL_SIZES = ["XS", "S", "M", "L", "XL"];
/** Footwear sizes (EU), smallest first. */
const EU_SIZES = [38, 39, 40, 41, 42, 43, 44, 45, 46];

/**
 * Pure function. A Colour option from SWATCH entries.
 *
 * Examples:
 *     colours(["moss", "Moss", "#5a6b3c"])  // {name: "Colour", values: [{id: "moss", label: "Moss", swatch: "#5a6b3c"}]}
 */
function colours(...swatches) {
  return {name: "Colour", values: swatches.map(([id, label, swatch]) => ({id, label, swatch}))};
}

/**
 * Pure function. A non-colour option from [label, priceDelta] pairs; ids are the lower-cased labels without spaces.
 *
 * Examples:
 *     choices("Volume", [["28 L", -20], ["38 L", 0]])
 *     // {name: "Volume", values: [{id: "28l", label: "28 L", priceDelta: -20}, {id: "38l", label: "38 L", priceDelta: 0}]}
 */
function choices(name, pairs) {
  return {name, values: pairs.map(([label, priceDelta = 0]) => ({id: String(label).toLowerCase().replace(/[^a-z0-9]/g, ""), label: String(label), priceDelta}))};
}

/**
 * Pure function. Every variant key of a list of options (value ids joined by "/"), in option order.
 *
 * Examples:
 *     variantKeys([{values: [{id: "a"}, {id: "b"}]}, {values: [{id: "s"}]}])  // ["a/s", "b/s"]
 *     variantKeys([])  // [""]
 */
function variantKeys(options) {
  return options.reduce((keys, option) => keys.flatMap(key => option.values.map(value => key === "" ? value.id : `${key}/${value.id}`)), [""]);
}

/** Fewest and spread of the made-up default stock per variant (so counts look natural, 3..11). */
const STOCK_MIN = 3, STOCK_SPREAD = 9;

/**
 * Pure function. Stock per variant: a deterministic 3..11 spread, then explicit overrides (low stock, sold out).
 *
 * Examples:
 *     stockGrid([{values: [{id: "a"}, {id: "b"}]}], {b: 0})  // {a: 6, b: 0}
 */
function stockGrid(options, overrides = {}) {
  const keys = variantKeys(options);
  for (const key of Object.keys(overrides)) if (!keys.includes(key)) throw new Error(`stockGrid: unknown variant "${key}"`);
  return Object.fromEntries(keys.map((key, i) => [key, overrides[key] ?? STOCK_MIN + ((i * 5 + 3) % STOCK_SPREAD)]));
}

/**
 * Pure function. A review row.
 *
 * Examples:
 *     review("Maren T.", 5, "Great", "Loved it.", "2026-09-14")  // {author: "Maren T.", rating: 5, title: "Great", body: "Loved it.", date: "2026-09-14"}
 */
function review(author, rating, title, body, date) {
  return {author, rating, title, body, date};
}

/**
 * Pure function. A full product from its parts, filling the fields every product shares (images empty, stock from options).
 *
 * Examples:
 *     product({id: "x", options: [], stockOverrides: {"": 0}, ...}).stock  // {"": 0}
 */
function product({stockOverrides, ...fields}) {
  return {images: [], compareAt: null, badges: [], ...fields, stock: stockGrid(fields.options, stockOverrides)};
}

const products = [
  // ── Packs ───────────────────────────────────────────────────────────────
  product({
    id: "switchback-38", name: "Switchback Trek Pack", brand: "Cairn & Crest", category: "Packs",
    tags: ["backpacking", "top-loader", "hydration"], price: 189,
    summary: "A do-everything top-loader that carries a long weekend like it weighs nothing.",
    description: "The Switchback is the pack we reach for first: a floating lid, a stretch shove-pocket for the wet fly, and a ventilated back panel that keeps air moving on the climbs.\n\nThe frame sheet and load lifters bring heavy loads close to your spine, and the hip belt pockets fit a phone, a bar and a map. Pick the volume that matches your trips.",
    features: ["Floating lid with two zip pockets", "Stretch shove-pocket for a wet fly or layers", "Ventilated tension-mesh back panel", "Hip belt pockets sized for a phone", "Hydration sleeve and dual hose ports", "Ice-axe loop and trekking-pole stow"],
    specs: [["Volume", "28 / 38 / 48 L"], ["Weight", "1.35 kg (38 L)"], ["Fabric", "210D ripstop nylon, 420D base"], ["Max load", "16 kg"], ["Torso", "Adjustable, 41–53 cm"], ["Frame", "HDPE sheet + aluminium stay"]],
    attrs: {Activity: "Backpacking", Season: "3-season", Capacity: "28–48 L"},
    options: [colours(SWATCH.glacier, SWATCH.granite, SWATCH.ember, SWATCH.moss), choices("Volume", [["28 L", -20], ["38 L", 0], ["48 L", 30]])],
    stockOverrides: {"ember/48l": 2, "moss/28l": 1},
    weight: 1.8,
    art: {kind: "backpack", params: {accent: "#e0703a", trim: "#2b2f33", style: "trek", height: 1.0, pockets: 2, lid: true, frontPanel: "shove"}},
    model: {kind: "backpack", params: {accent: "#e0703a", trim: "#2b2f33", style: "trek", height: 1.0, pockets: 2, lid: true, frontPanel: "shove"}},
    reviews: [
      review("Maren T.", 5, "Carried a bear can without complaint", "Three nights in the high country with a canister inside and the load lifters actually did their job. The shove pocket swallowed a soaked fly every morning.", "2026-06-02"),
      review("Dev R.", 4, "Great pack, tiny lid zip", "Fits and carries beautifully. The lid zipper is a bit small for gloved hands, but that's my only gripe.", "2026-07-19"),
      review("Ines K.", 5, "Back panel is the real deal", "Sweaty climbs, dry back. I didn't think tension mesh would make that much difference. It does.", "2026-08-30"),
      review("Tobias W.", 4, "Went with the 48", "The 48 L handles a full winter-ish load in the shoulder season. Hip belt pockets fit my big phone, barely.", "2026-10-11"),
    ],
    badges: ["Staff pick"], added: "2026-03-04",
  }),
  product({
    id: "ridgeback-65", name: "Ridgeback 65 Expedition Pack", brand: "Talus Works", category: "Packs",
    tags: ["expedition", "alpine", "load-hauler"], price: 329,
    summary: "A tall, stiff hauler for glacier approaches, base camps and anything with a rope on top.",
    description: "Ridgeback is built for the days when the pack weighs more than you'd like to admit. A twin-stay frame and a wide, sculpted hip belt carry heavy loads without wobble, and the extendable lid takes overflow.\n\nTwo ice-axe loops, crampon-safe bungee on the front and burly 500D base fabric mean it shrugs off scree, sharp tools and airport baggage handlers alike.",
    features: ["Twin aluminium stays, sculpted hip belt", "Extendable lid with crampon-safe bungee", "Two ice-axe loops with shaft holders", "Side and front zip access to the main bag", "Removable lid becomes a summit bum bag", "Haul loop and ski-carry straps"],
    specs: [["Volume", "65 L + 10 L extension"], ["Weight", "2.25 kg"], ["Fabric", "420D ripstop, 500D base"], ["Max load", "28 kg"], ["Torso sizes", "S 40–46, M 45–51, L 50–56 cm"], ["Frame", "Twin aluminium stays"], ["Hip belt", "Thermo-moulded, swappable"]],
    attrs: {Activity: "Alpine", Season: "4-season", Capacity: "65 L"},
    options: [colours(SWATCH.granite, SWATCH.ember, SWATCH.glacierBlue), choices("Size", [["S"], ["M"], ["L"]])],
    stockOverrides: {"granite/l": 2, "ember/s": 1, "glacier-blue/l": 2},
    weight: 2.9,
    art: {kind: "backpack", params: {accent: "#d9a441", trim: "#1f2326", style: "expedition", height: 1.3, pockets: 3, lid: true, frontPanel: "bungee"}},
    model: {kind: "backpack", params: {accent: "#d9a441", trim: "#1f2326", style: "expedition", height: 1.3, pockets: 3, lid: true, frontPanel: "bungee"}},
    reviews: [
      review("Hallie P.", 5, "Glacier approach, zero drama", "Hauled 24 kg up a moraine for two days and my hips were the happiest part of me. Removable lid as a summit bag is genius.", "2026-07-08"),
      review("Jonas E.", 5, "Stiff in the best way", "No barrel roll, no sag. It stands up on its own at camp, which my partner found weirdly charming.", "2026-08-15"),
      review("Priya N.", 3, "Heavy empty", "It carries brilliantly but you feel the 2.25 kg on lighter trips. This is a heavy-load pack; buy it for that.", "2026-09-21"),
      review("Callum B.", 4, "Size L sold out twice", "Finally got one. Fit is spot on for a long torso. Front zip access saves unpacking the whole thing.", "2026-11-02"),
    ],
    badges: [], added: "2026-05-12",
  }),
  product({
    id: "daybreak-22", name: "Daybreak 22 Daypack", brand: "Cairn & Crest", category: "Packs",
    tags: ["day hiking", "commute", "lightweight"], price: 89, compareAt: 109,
    summary: "A light, tidy daypack that goes from trailhead to train without looking like it.",
    description: "Daybreak opens like a suitcase, so the lunch at the bottom is never a dig away. The padded sleeve takes a laptop or a hydration bladder, and the low-profile straps disappear under a shell.\n\nIt's simple on purpose: one zip front pocket, two stretch bottle pockets and a grab handle that's actually comfortable.",
    features: ["Clamshell zip opening", "Padded sleeve fits a 15\" laptop or a 2 L bladder", "Zip front pocket with key clip", "Two stretch bottle pockets", "Sternum strap with whistle buckle"],
    specs: [["Volume", "22 L"], ["Weight", "0.68 kg"], ["Fabric", "Recycled 300D polyester"], ["Back", "Padded foam with air channels"], ["Dimensions", "47 × 29 × 19 cm"]],
    attrs: {Activity: "Day hiking", Season: "3-season", Capacity: "22 L"},
    options: [colours(SWATCH.moss, SWATCH.sky, SWATCH.berry, SWATCH.sandstone, SWATCH.basalt)],
    stockOverrides: {berry: 0, sandstone: 2},
    weight: 0.9,
    art: {kind: "backpack", params: {accent: "#e0703a", trim: "#2b2f33", style: "day", height: 0.85, pockets: 1, lid: false, frontPanel: "zip"}},
    model: {kind: "backpack", params: {accent: "#e0703a", trim: "#2b2f33", style: "day", height: 0.85, pockets: 1, lid: false, frontPanel: "zip"}},
    reviews: [
      review("Saoirse L.", 5, "My everything bag", "Commute on weekdays, ridge walk on Saturday. The clamshell opening means no more lunch archaeology.", "2026-04-27"),
      review("Mateo G.", 4, "Bottle pockets are a touch tight", "Fits a standard bottle fine, an insulated one takes a shove. Otherwise lovely, and the moss colour is great.", "2026-06-16"),
      review("Anouk V.", 5, "Got it on sale, would pay full", "Light, neat and it doesn't scream 'hiker' on the train. Whistle buckle got a laugh from my kid.", "2026-09-05"),
      review("Rafi S.", 2, "Too small for winter days", "With a puffy, a shell and a flask it's full. Fair enough for 22 L, but I needed bigger. Returned for a Switchback.", "2026-11-18"),
    ],
    badges: [], added: "2026-02-10",
  }),

  // ── Shelter ─────────────────────────────────────────────────────────────
  product({
    id: "hollow-pine", name: "Hollow Pine Tent", brand: "Cairn & Crest", category: "Shelter",
    tags: ["backpacking", "freestanding", "two doors"], price: 349,
    summary: "A freestanding two-door dome that pitches in four minutes and sleeps like a cabin.",
    description: "Hollow Pine is our everyday backpacking shelter: two doors, two vestibules and a hubbed pole set that clips together almost on its own. Steep walls give real sitting headroom for card games when the rain sets in.\n\nThe fly pitches first in a downpour, so the inner stays dry. Choose the 2P for fast trips or the 3P when the dog insists on coming.",
    features: ["Hubbed aluminium poles, colour-coded clips", "Two doors and two vestibules", "Fly-first pitch for wet weather", "Mesh inner with light-diffusing ceiling pocket", "Pre-cut guylines with reflective tensioners"],
    specs: [["Capacity", "2 or 3 people"], ["Trail weight", "1.6 kg (2P), 2.0 kg (3P)"], ["Floor", "218 × 132 cm (2P), 218 × 178 cm (3P)"], ["Peak height", "104 cm"], ["Fly", "20D silicone ripstop, 1500 mm"], ["Floor fabric", "30D nylon, 3000 mm"], ["Poles", "DAC-style aluminium hub set"]],
    attrs: {Activity: "Backpacking", Season: "3-season", Capacity: "2–3P"},
    options: [colours(SWATCH.ember, SWATCH.glacier, SWATCH.lichen), choices("Capacity", [["2P", 0], ["3P", 80]])],
    stockOverrides: {"lichen/3p": 1},
    weight: 2.6,
    art: {kind: "tent", params: {accent: "#d9d3c4", floor: "#3a3f44", style: "dome", doors: 2, vestibule: true, poles: 2}},
    model: {kind: "tent", params: {accent: "#d9d3c4", floor: "#3a3f44", style: "dome", doors: 2, vestibule: true, poles: 2}},
    reviews: [
      review("Wren A.", 5, "Pitched it in a thunderstorm", "Fly first, inner clipped in underneath, everything stayed dry. Four minutes is honest if you've done it twice.", "2026-05-30"),
      review("Ollie F.", 5, "Room for cards and boots", "Two people can sit up and play rummy. Two vestibules end the who-climbs-over-whom argument forever.", "2026-07-04"),
      review("Beatriz M.", 4, "Stakes are meh", "Tent is excellent. The included stakes bend in rocky ground, so I swapped them for heavier ones.", "2026-08-22"),
      review("Kenji H.", 4, "Ember glows at night", "The orange fly with a lamp inside looks like a lantern from across the lake. Ventilation could be a touch better on still nights.", "2026-09-28"),
      review("Lotte D.", 5, "3P for two plus a dog", "The 3P floor fits us and a very spoiled collie. Light enough to carry split between two packs.", "2026-10-20"),
    ],
    badges: ["Staff pick"], added: "2026-04-01",
  }),
  product({
    id: "summit-bivouac", name: "Summit Bivouac 4S", brand: "Talus Works", category: "Shelter",
    tags: ["mountaineering", "geodesic", "snow"], price: 649,
    summary: "A low, four-pole geodesic dome for windswept cols and snow camps.",
    description: "Summit Bivouac is made for places where the wind has opinions. Four crossing poles make a stiff geodesic frame, and snow skirts let you bury the edges when the stakes won't hold.\n\nThe single door faces downwind, the vestibule fits two packs and a stove, and the vents are adjustable from inside so you never have to open the door at 3 a.m.",
    features: ["Four-pole geodesic frame", "Snow skirts around the fly", "Internal adjustable vents", "Vestibule large enough to cook in (with care)", "Inner pitches with the fly in one go"],
    specs: [["Capacity", "2 people"], ["Trail weight", "3.2 kg"], ["Floor", "215 × 140 cm"], ["Peak height", "110 cm"], ["Fly", "40D silicone nylon, 3000 mm"], ["Poles", "4 × 9.6 mm aluminium"], ["Wind rating", "Tested to 90 km/h"]],
    attrs: {Activity: "Alpine", Season: "4-season", Capacity: "2P"},
    options: [colours(SWATCH.summitRed, SWATCH.ochre)],
    stockOverrides: {"summit-red": 0, ochre: 0},
    weight: 3.8,
    art: {kind: "tent", params: {accent: "#2b2f33", floor: "#2b2f33", style: "geodesic", doors: 1, vestibule: true, poles: 4}},
    model: {kind: "tent", params: {accent: "#2b2f33", floor: "#2b2f33", style: "geodesic", doors: 1, vestibule: true, poles: 4}},
    reviews: [
      review("Ana-Lucía C.", 5, "Survived a night I didn't", "Gusts all night on a col, tent didn't flinch. I barely slept, but that was nerves, not the tent.", "2026-02-18"),
      review("Finn O.", 5, "Snow skirts are a must", "Buried the skirts in a snow camp and it was silent inside. Inside vents are worth every gram.", "2026-03-09"),
      review("Greta J.", 4, "Heavy, as it should be", "It's 3.2 kg. That's the price of standing up to the weather. Wish the door zip had a two-way pull.", "2026-04-14"),
    ],
    badges: ["Limited"], added: "2026-01-20",
  }),
  product({
    id: "meadowhouse-6", name: "Meadowhouse 6 Cabin Tent", brand: "Cairn & Crest", category: "Shelter",
    tags: ["car camping", "family", "stand-up height"], price: 429, compareAt: 499,
    summary: "A near-vertical-walled cabin tent with stand-up headroom for the whole crew.",
    description: "Meadowhouse is for campsites you drive to. Near-vertical walls make every bit of the floor usable, a centre divider splits it into two rooms, and big mesh windows open the whole place up on warm nights.\n\nA porch awning on two poles keeps muddy boots outside, and the colour-coded sleeves make it a two-person pitch, even with helpers who mostly ask questions.",
    features: ["Stand-up height across most of the floor", "Removable room divider", "Big mesh windows with roll-down panels", "Porch awning with two steel poles", "E-port for a power cord", "Colour-coded pole sleeves"],
    specs: [["Capacity", "6 people"], ["Packed weight", "9.4 kg"], ["Floor", "305 × 244 cm"], ["Peak height", "198 cm"], ["Fly", "75D polyester, 2000 mm"], ["Poles", "Fibreglass + steel"]],
    attrs: {Activity: "Camping", Season: "3-season", Capacity: "6P"},
    options: [colours(SWATCH.sandstone, SWATCH.glacier, SWATCH.fog)],
    stockOverrides: {fog: 3},
    weight: 10.5,
    art: {kind: "tent", params: {accent: "#5a6b3c", floor: "#3a3f44", style: "cabin", doors: 2, vestibule: true, poles: 3}},
    model: {kind: "tent", params: {accent: "#5a6b3c", floor: "#3a3f44", style: "cabin", doors: 2, vestibule: true, poles: 3}},
    reviews: [
      review("Hamid Z.", 5, "We can all stand up!", "Two adults, three kids, one inflatable crocodile. Standing up to get dressed feels like a luxury hotel.", "2026-07-23"),
      review("Clara Y.", 4, "Porch is the best bit", "Boots and wet jackets live under the awning. Takes us about fifteen minutes to pitch with the kids 'helping'.", "2026-08-09"),
      review("Pieter S.", 3, "Big in wind", "Lovely space, but it catches the wind like a sail. Use every guyline and you'll be fine.", "2026-08-31"),
      review("Nadia R.", 5, "Divider saved our holiday", "Teenagers on one side, us on the other. Peace in our time.", "2026-09-14"),
    ],
    badges: [], added: "2026-06-03",
  }),

  // ── Sleep ───────────────────────────────────────────────────────────────
  product({
    id: "larch-20", name: "Larch 20 Down Bag", brand: "Loftwell", category: "Sleep",
    tags: ["down", "mummy", "backpacking"], price: 299,
    summary: "A light 750-fill mummy that packs to a loaf of bread and keeps you warm to freezing.",
    description: "Larch is the three-season bag we'd keep if we could only keep one. Responsibly sourced 750-fill down sits in offset baffles so there are no cold seams, and a contoured hood cinches down to a breathing hole on cold nights.\n\nA draft collar, an anti-snag zip and a roomy footbox (for warm socks and a water bottle) round it out.",
    features: ["750-fill responsibly sourced down", "Offset baffles, no cold stitch lines", "Contoured hood with one-hand cinch", "Draft collar and full-length zip baffle", "Anti-snag zip slider", "Compression and storage sacks included"],
    specs: [["Comfort rating", "-1 °C / 30 °F"], ["Limit rating", "-7 °C / 20 °F"], ["Fill", "750-fill duck down, 480 g"], ["Weight", "0.98 kg (Regular)"], ["Fits up to", "183 cm (Regular), 198 cm (Long)"], ["Packed size", "18 × 30 cm"], ["Shell", "15D water-resistant nylon"]],
    attrs: {Activity: "Backpacking", Season: "3-season", Fill: "750-fill down"},
    options: [colours(SWATCH.glacier, SWATCH.ember), choices("Length", [["Regular", 0], ["Long", 25]])],
    stockOverrides: {"ember/long": 2},
    weight: 1.4,
    art: {kind: "sleeping-bag", params: {lining: "#e0703a", style: "mummy", baffles: 10, loft: 1.1}},
    model: {kind: "sleeping-bag", params: {lining: "#e0703a", style: "mummy", baffles: 10, loft: 1.1}},
    reviews: [
      review("Esther B.", 5, "Toasty at -3 °C", "Frost on the tent, sweat on me. Wore a base layer and slept like a bear. The hood cinch is lovely.", "2026-05-11"),
      review("Arjun T.", 4, "Footbox is roomy", "Fits a Nalgene of hot water down there with space to spare. Zip snags occasionally despite the anti-snag claims.", "2026-06-28"),
      review("Mira H.", 5, "Packs tiny", "Squashed to the size of a loaf, as promised. It's the first thing in my pack and the last thing I'd leave.", "2026-08-07"),
      review("Linus K.", 4, "Get the Long if you're tall", "I'm 185 and the Regular was snug at the hood. The Long is perfect.", "2026-10-02"),
    ],
    badges: [], added: "2026-03-22",
  }),
  product({
    id: "cornice-0", name: "Cornice 0 Expedition Bag", brand: "Loftwell", category: "Sleep",
    tags: ["down", "expedition", "winter"], price: 549,
    summary: "A deep-lofted 850-fill winter bag for snow camps and high, cold nights.",
    description: "Cornice is the warmest bag we stock. 850-fill down in deep box baffles stays lofted even after a week of frosty mornings, and a water-resistant shell shrugs off tent condensation.\n\nThe hood is shaped like a hug, the draft collar seals with a soft snap, and an internal pocket keeps phone and batteries warm overnight.",
    features: ["850-fill down in deep box baffles", "Water-resistant shell for condensation", "Wraparound draft collar with snap", "Internal stash pocket for batteries", "Two-way zip with glow-in-the-dark pulls"],
    specs: [["Comfort rating", "-12 °C / 10 °F"], ["Limit rating", "-18 °C / 0 °F"], ["Fill", "850-fill goose down, 900 g"], ["Weight", "1.55 kg (Regular)"], ["Fits up to", "183 cm (Regular), 198 cm (Long)"], ["Packed size", "24 × 40 cm"]],
    attrs: {Activity: "Alpine", Season: "4-season", Fill: "850-fill down"},
    options: [colours(SWATCH.summitRed, SWATCH.basalt), choices("Length", [["Regular", 0], ["Long", 30]])],
    stockOverrides: {"basalt/long": 0, "summit-red/long": 3},
    weight: 2.1,
    art: {kind: "sleeping-bag", params: {lining: "#d9a441", style: "mummy", baffles: 13, loft: 1.3}},
    model: {kind: "sleeping-bag", params: {lining: "#d9a441", style: "mummy", baffles: 13, loft: 1.3}},
    reviews: [
      review("Siv N.", 5, "Snow camp, slept in my socks", "Minus fifteen outside and I unzipped a bit at 2 a.m. because I was too warm. Unreal.", "2026-11-28"),
      review("Bruno A.", 5, "Glow pulls are clever", "Finding the zip in the pitch dark without a headlamp is a small joy.", "2026-12-02"),
      review("Yara Q.", 4, "Bulky but worth it", "Takes a big chunk of the pack. For the warmth, I'll make the room.", "2026-12-07"),
      review("Theo M.", 3, "Too warm for autumn", "My fault: bought it for a mild autumn trip and roasted. A winter bag through and through.", "2026-12-15"),
    ],
    badges: ["New"], added: "2026-11-24",
  }),
  product({
    id: "driftwood-40", name: "Driftwood 40 Camp Quilt", brand: "Loftwell", category: "Sleep",
    tags: ["quilt", "synthetic", "summer"], price: 149, compareAt: 179,
    summary: "A roomy synthetic quilt for warm nights, hammocks and sprawling side sleepers.",
    description: "Driftwood is a quilt, not a bag: no zip to wrestle, no hood, just a sewn footbox and a big warm blanket you can tuck in or kick off. Synthetic fill stays warm when damp, so it's happy by the lake or in a hammock.\n\nPad straps hold it in place on restless nights, and it unclips flat into a picnic blanket.",
    features: ["Synthetic fill that stays warm when damp", "Sewn footbox, open back", "Pad straps keep it in place", "Opens flat into a blanket", "Machine washable"],
    specs: [["Comfort rating", "7 °C / 45 °F"], ["Fill", "CloudLoft synthetic, 300 g"], ["Weight", "0.72 kg"], ["Size", "200 × 140 cm"], ["Packed size", "16 × 28 cm"]],
    attrs: {Activity: "Camping", Season: "3-season", Fill: "Synthetic"},
    options: [colours(SWATCH.moss, SWATCH.sandstone, SWATCH.sky)],
    stockOverrides: {},
    weight: 1.0,
    art: {kind: "sleeping-bag", params: {lining: "#c9cfcd", style: "quilt", baffles: 7, loft: 0.9}},
    model: {kind: "sleeping-bag", params: {lining: "#c9cfcd", style: "quilt", baffles: 7, loft: 0.9}},
    reviews: [
      review("Juno P.", 5, "Side sleeper's dream", "No zip twisting around me all night. I sprawl, it follows.", "2026-06-21"),
      review("Marcus L.", 4, "Perfect in a hammock", "Slung it under me and over me in the hammock, warm enough for a cool August night by the lake.", "2026-08-13"),
      review("Edie W.", 4, "Picnic blanket bonus", "Unclips flat and lives in the car boot for picnics. A bit drafty without the pad straps.", "2026-09-09"),
    ],
    badges: [], added: "2026-05-28",
  }),

  // ── Apparel ─────────────────────────────────────────────────────────────
  product({
    id: "firn-down-hoody", name: "Firn Down Hoody", brand: "Fellcraft", category: "Apparel",
    tags: ["down", "insulation", "hooded"], price: 279,
    summary: "An 800-fill hooded puffy that packs into its own pocket and turns a cold summit into a nice place to sit.",
    description: "Firn is the jacket you pull on the minute you stop moving. Stitched-through baffles keep it light, 800-fill down keeps it warm, and a water-resistant shell handles light snow and drizzle.\n\nThe hood fits over a helmet, the hem cinches from inside the hand pockets, and the whole jacket stuffs into its chest pocket with a clip loop.",
    features: ["800-fill responsibly sourced down", "Helmet-compatible hood", "Packs into its own chest pocket", "Hem cinch reachable from the hand pockets", "Water-resistant 10D ripstop shell"],
    specs: [["Fill", "800-fill goose down, 140 g (M)"], ["Weight", "365 g (M)"], ["Shell", "10D nylon ripstop, DWR"], ["Fit", "Regular, layers over a fleece"], ["Pockets", "2 hand, 1 chest (stuff sack)"], ["Packed size", "12 × 20 cm"]],
    attrs: {Activity: "Alpine", Season: "4-season", Fill: "800-fill down"},
    options: [colours(SWATCH.glacier, SWATCH.ember, SWATCH.basalt, SWATCH.berry), choices("Size", APPAREL_SIZES.map(size => [size]))],
    stockOverrides: {"ember/m": 2, "ember/l": 1, "berry/xs": 1},
    weight: 0.6,
    art: {kind: "jacket", params: {accent: "#e0703a", style: "down", hood: true, baffles: 7, pockets: 2}},
    model: {kind: "jacket", params: {accent: "#e0703a", style: "down", hood: true, baffles: 7, pockets: 2}},
    reviews: [
      review("Rosa F.", 5, "Summit sandwich jacket", "Pull it on at the top, eat a sandwich in comfort. Packs into a pocket the size of a grapefruit.", "2026-02-06"),
      review("Elias V.", 5, "Fits over my helmet", "Belayed in it for an hour in the wind and stayed warm. Hood over the helmet works well.", "2026-03-27"),
      review("Hana I.", 4, "Runs a little small", "Lovely jacket, but size up if you want to layer a thick fleece underneath.", "2026-09-30"),
      review("Oscar D.", 4, "Ember is very orange", "Visible from three valleys away, which my mum appreciates. Shell is thin, so mind the brambles.", "2026-11-09"),
    ],
    badges: ["Staff pick"], added: "2026-01-14",
  }),
  product({
    id: "squall-shell", name: "Squall 3L Rain Shell", brand: "Fellcraft", category: "Apparel",
    tags: ["waterproof", "shell", "hardshell"], price: 239,
    summary: "A three-layer waterproof shell with pit zips and a brimmed hood that actually stays put.",
    description: "Squall is built around the StormVeil 3-layer membrane: fully waterproof, properly breathable and tough enough for scrambling with a pack. Taped seams, water-resistant zips and long pit zips let you dump heat on the climbs.\n\nThe stiffened brim keeps rain off your glasses, and a single pull adjusts the hood volume, even with gloves on.",
    features: ["StormVeil 3-layer waterproof membrane", "Fully taped seams", "Long two-way pit zips", "Stiffened brim hood, one-pull adjust", "Pack-friendly chest pockets above the hip belt"],
    specs: [["Waterproofing", "20,000 mm"], ["Breathability", "20,000 g/m²/24h"], ["Weight", "410 g (M)"], ["Face fabric", "40D nylon"], ["Fit", "Regular, room for a midlayer"], ["Seams", "Fully taped"]],
    attrs: {Activity: "Backpacking", Season: "3-season"},
    options: [colours(SWATCH.ember, SWATCH.sky, SWATCH.moss, SWATCH.granite), choices("Size", APPAREL_SIZES.map(size => [size]))],
    stockOverrides: {"sky/s": 2, "moss/xl": 2, "granite/m": 1},
    weight: 0.65,
    art: {kind: "jacket", params: {accent: "#2b2f33", style: "shell", hood: true, baffles: 0, pockets: 2}},
    model: {kind: "jacket", params: {accent: "#2b2f33", style: "shell", hood: true, baffles: 0, pockets: 2}},
    reviews: [
      review("Iona M.", 5, "Five hours of sideways rain", "Dry underneath after a full day on the ridge. Pit zips stayed open the whole way up.", "2026-04-19"),
      review("Felix R.", 4, "Brim is brilliant", "Glasses stayed dry, which has never happened before. Slight rustle when you walk, as hardshells do.", "2026-05-25"),
      review("Amara O.", 5, "Pockets above the hip belt", "Finally, a shell where I can reach my snacks with the pack on.", "2026-07-30"),
      review("Gustav E.", 3, "Hood is big without a helmet", "Cinches down fine, but it's roomy for bare heads. Great waterproofing though.", "2026-10-15"),
      review("Lena B.", 4, "Sky colour is lovely", "Soft blue that goes with everything. Sleeves are long enough for my monkey arms.", "2026-11-27"),
    ],
    badges: [], added: "2026-04-08",
  }),
  product({
    id: "scree-grid-fleece", name: "Scree Grid Fleece", brand: "Fellcraft", category: "Apparel",
    tags: ["fleece", "midlayer", "breathable"], price: 119, compareAt: 139,
    summary: "A grid-back fleece that breathes on the climb and keeps warm at the top.",
    description: "Scree is our favourite midlayer. Grid fleece traps warmth in its little squares and lets sweat escape through the channels, so you can keep it on from car park to cairn.\n\nA half-height collar, thumb loops and a zip chest pocket in a contrast colour make it as useful as it is good-looking.",
    features: ["Grid fleece: warm squares, breathable channels", "Contrast zip chest pocket", "Thumb loops", "Flat seams that sit well under a pack", "Recycled polyester"],
    specs: [["Fabric", "Recycled grid polyester, 200 g/m²"], ["Weight", "330 g (M)"], ["Fit", "Trim, for layering"], ["Zip", "Full-length, chin guard"], ["Pockets", "2 hand, 1 chest"]],
    attrs: {Activity: "Day hiking", Season: "3-season"},
    options: [colours(SWATCH.lichen, SWATCH.fog, SWATCH.granite, SWATCH.ochre), choices("Size", APPAREL_SIZES.map(size => [size]))],
    stockOverrides: {"ochre/xs": 2, "fog/xl": 2},
    weight: 0.45,
    art: {kind: "jacket", params: {accent: "#e0703a", style: "fleece", hood: false, baffles: 0, pockets: 3}},
    model: {kind: "jacket", params: {accent: "#e0703a", style: "fleece", hood: false, baffles: 0, pockets: 3}},
    reviews: [
      review("Noor K.", 5, "Never take it off", "Wore it up, wore it down, wore it to the pub. Breathes far better than my old fleece.", "2026-09-26"),
      review("Bastian H.", 4, "Trim fit", "Sizes trim, which I like under a shell. Size up if you want it loose.", "2026-10-18"),
      review("Cecile T.", 5, "Thumb loops for cold mornings", "Small thing, big comfort. The ochre with the orange pocket is gorgeous.", "2026-11-21"),
    ],
    badges: ["New"], added: "2026-09-15",
  }),

  // ── Footwear ────────────────────────────────────────────────────────────
  product({
    id: "scree-mid", name: "Scree Mid Hiking Boot", brand: "Talus Works", category: "Footwear",
    tags: ["hiking boot", "waterproof", "leather"], price: 189,
    summary: "A waterproof leather-and-mesh mid that's comfortable out of the box and grippy on wet rock.",
    description: "Scree Mid pairs a supple nubuck upper with breathable mesh panels and a waterproof liner. The ankle collar supports without pinching, and speed hooks let you lace tight for descents.\n\nThe TreadGrip outsole has deep, multi-directional lugs and a sticky compound that holds on wet slabs and muddy forest paths alike.",
    features: ["Nubuck leather and mesh upper", "Waterproof, breathable liner", "TreadGrip rubber outsole, 5 mm lugs", "Speed hooks for quick lace-up", "Protective toe cap and heel counter"],
    specs: [["Weight", "1.12 kg per pair (EU 42)"], ["Upper", "Nubuck leather, mesh"], ["Lining", "Waterproof membrane"], ["Outsole", "TreadGrip rubber, 5 mm lugs"], ["Drop", "12 mm"], ["Fit", "Medium width"]],
    attrs: {Activity: "Backpacking", Season: "3-season"},
    options: [colours(SWATCH.walnut, SWATCH.granite, SWATCH.moss), choices("Size", EU_SIZES.map(size => [`EU ${size}`]))],
    stockOverrides: {"walnut/eu38": 1, "walnut/eu46": 1, "granite/eu45": 0, "moss/eu44": 2},
    weight: 1.6,
    art: {kind: "boots", params: {accent: "#e0703a", sole: "#2b2f33", style: "mid", hooks: 3}},
    model: {kind: "boots", params: {accent: "#e0703a", sole: "#2b2f33", style: "mid", hooks: 3}},
    reviews: [
      review("Hugo P.", 5, "No break-in needed", "Took them straight out of the box on a 20 km day. Not a single blister.", "2026-03-19"),
      review("Dagny S.", 5, "Grippy on wet slabs", "Crossed a soaked granite slab I'd normally crawl. Felt glued on.", "2026-05-02"),
      review("Rohan C.", 4, "Waterproof for real", "Stood in a stream for a photo. Dry feet. Toe box is a touch narrow for my wide feet.", "2026-07-12"),
      review("Freya L.", 4, "Walnut ages nicely", "Scuffed and muddy after a season and they look better than new. Laces could be thicker.", "2026-10-25"),
      review("Victor N.", 2, "Size 45 sold out forever", "Wanted granite in 45 and it's been out for weeks. The pair I got in walnut is great, though.", "2026-12-03"),
    ],
    badges: [], added: "2026-02-26",
  }),
  product({
    id: "couloir-alpine", name: "Couloir Alpine Boot", brand: "Talus Works", category: "Footwear",
    tags: ["mountaineering", "crampon-compatible", "insulated"], price: 429,
    summary: "A stiff, insulated mountaineering boot with welts for step-in crampons.",
    description: "Couloir is made for snow, ice and long glacier days. A stiff midsole and toe and heel welts take step-in crampons, a full rubber rand guards against rock and ice, and light insulation keeps toes alive at dawn starts.\n\nThe integrated gaiter keeps snow out, and the lacing locks at the ankle so you can climb tight and walk loose.",
    features: ["Toe and heel welts for step-in crampons", "Full rubber rand", "Integrated stretch gaiter", "Light insulation, waterproof liner", "Locking ankle hook for two-zone lacing", "Stiff, climbing-zone toe"],
    specs: [["Weight", "1.98 kg per pair (EU 42)"], ["Crampons", "Step-in, hybrid or strap-on"], ["Upper", "Synthetic with gaiter"], ["Insulation", "200 g synthetic"], ["Outsole", "TreadGrip Alpine rubber"], ["Midsole", "Stiff composite"]],
    attrs: {Activity: "Alpine", Season: "4-season"},
    options: [colours(SWATCH.ochre, SWATCH.basalt), choices("Size", EU_SIZES.map(size => [`EU ${size}`]))],
    stockOverrides: {"ochre/eu38": 1, "ochre/eu39": 2, "ochre/eu43": 1, "basalt/eu46": 1, "basalt/eu41": 2, "basalt/eu42": 3},
    weight: 2.6,
    art: {kind: "boots", params: {accent: "#2b2f33", sole: "#1f2326", style: "alpine", hooks: 4}},
    model: {kind: "boots", params: {accent: "#2b2f33", sole: "#1f2326", style: "alpine", hooks: 4}},
    reviews: [
      review("Astrid H.", 5, "Toes survived the 3 a.m. start", "First mountaineering boots where my toes didn't go numb waiting at the hut door.", "2026-03-02"),
      review("Leon F.", 5, "Crampons click right in", "Step-ins lock with a satisfying clunk. Gaiter keeps the snow out completely.", "2026-04-23"),
      review("Iris W.", 4, "Stiff on the approach", "As designed, but the walk in on dry trail is clunky. Up high, they're superb.", "2026-07-17"),
    ],
    badges: ["Limited"], added: "2026-01-08",
  }),
  product({
    id: "tarn-trail", name: "Tarn Trail Runner", brand: "Talus Works", category: "Footwear",
    tags: ["trail running", "lightweight", "breathable"], price: 139, compareAt: 159,
    summary: "A light, cushioned trail shoe for fast day hikes and rocky runs.",
    description: "Tarn is a nimble shoe for days that start before the sun and end with a swim. A breathable mesh upper drains quickly, a rock plate shields your soles, and a soft midsole keeps long descents kind to your knees.\n\nThe lugs are shaped for mixed trail: grippy enough for mud, low enough to run on the road to the trailhead.",
    features: ["Quick-draining mesh upper", "Flexible rock plate", "Cushioned midsole for long descents", "4 mm multi-directional lugs", "Gaiter attachment points"],
    specs: [["Weight", "290 g per shoe (EU 42)"], ["Drop", "6 mm"], ["Stack", "30 / 24 mm"], ["Outsole", "TreadGrip rubber, 4 mm lugs"], ["Upper", "Engineered mesh"]],
    attrs: {Activity: "Day hiking", Season: "3-season"},
    options: [colours(SWATCH.sky, SWATCH.lichen, SWATCH.ember, SWATCH.fog), choices("Size", EU_SIZES.map(size => [`EU ${size}`]))],
    stockOverrides: {"ember/eu40": 2, "fog/eu38": 1},
    weight: 0.9,
    art: {kind: "boots", params: {accent: "#eef0ee", sole: "#e0703a", style: "trail", hooks: 0}},
    model: {kind: "boots", params: {accent: "#eef0ee", sole: "#e0703a", style: "trail", hooks: 0}},
    reviews: [
      review("Sol R.", 5, "Ran a ridge, swam a tarn", "Drained dry within a kilometre after the swim. Light and grippy.", "2026-06-11"),
      review("Kai A.", 4, "Rock plate works", "Sharp scree didn't bruise my feet. Wish the tongue was gusseted to keep grit out.", "2026-07-26"),
      review("Mila Z.", 5, "Comfy for big days", "30 km and my feet were still smiling. The sky colour with the orange sole is ace.", "2026-08-28"),
      review("Peregrine T.", 3, "Wears fast on road", "Great on trail, but the lugs wore quickly on my tarmac commute. Keep them for the dirt.", "2026-10-30"),
    ],
    badges: [], added: "2026-05-05",
  }),

  // ── Camp Kit ────────────────────────────────────────────────────────────
  product({
    id: "hut-flask", name: "Hut Flask Insulated Bottle", brand: "Hutkettle", category: "Camp Kit",
    tags: ["insulated", "bottle", "steel"], price: 36,
    summary: "A double-wall steel bottle that keeps tea hot from the hut to the summit and back.",
    description: "Hut Flask is vacuum-insulated stainless steel with a powder-coat finish that grips in cold, wet hands. Coffee stays hot for 12 hours, water stays cold for 24, and the leakproof loop cap clips to a pack strap.\n\nChoose from eight colours and three sizes. It will outlive your car.",
    features: ["Double-wall vacuum insulation", "Hot 12 h, cold 24 h", "Grippy powder-coat finish", "Leakproof loop cap", "Fits most pack bottle pockets (500 and 750 ml)"],
    specs: [["Capacity", "500 ml / 750 ml / 1 L"], ["Weight", "390 g (750 ml)"], ["Material", "18/8 stainless steel"], ["Hot", "12 hours"], ["Cold", "24 hours"], ["Dishwasher", "Cap only"]],
    attrs: {Activity: "Day hiking", Season: "All-season", Capacity: "0.5–1 L"},
    options: [colours(SWATCH.glacier, SWATCH.ember, SWATCH.moss, SWATCH.sky, SWATCH.berry, SWATCH.ochre, SWATCH.snow, SWATCH.basalt), choices("Size", [["500 ml", -6], ["750 ml", 0], ["1 L", 8]])],
    stockOverrides: {"berry/1l": 2, "snow/500ml": 2, "ochre/750ml": 1},
    weight: 0.55,
    art: {kind: "bottle", params: {cap: "#2b2f33", shape: "bottle", finish: "matte", height: 1.0}},
    model: {kind: "bottle", params: {cap: "#2b2f33", shape: "bottle", finish: "matte", height: 1.0}},
    reviews: [
      review("Bea G.", 5, "Hot tea at the top", "Filled it at 6 a.m., poured steaming tea on the summit at 2 p.m. Magic.", "2026-02-15"),
      review("Tomasz K.", 5, "Survived a fall", "Bounced down a gully and only lost a chip of paint. Still holds heat like new.", "2026-04-04"),
      review("Lucia F.", 4, "1 L is heavy but mighty", "Big enough for two people's coffee. Won't fit side pockets, rides inside the pack.", "2026-06-25"),
      review("Arvid J.", 5, "Bought three colours", "Glacier for me, ember for my partner, moss for the car. No more mix-ups.", "2026-09-17"),
      review("Selin O.", 4, "Cap loop is great", "Clips straight to my pack strap. Mouth is a bit narrow for ice cubes.", "2026-11-12"),
    ],
    badges: [], added: "2026-01-30",
  }),
  product({
    id: "firefly-stove", name: "Firefly Canister Stove", brand: "Hutkettle", category: "Camp Kit",
    tags: ["stove", "canister", "ultralight"], price: 69,
    summary: "A palm-sized canister stove that boils a litre in three and a half minutes.",
    description: "Firefly screws onto any standard threaded gas canister and folds down to fit inside a mug. The wide burner spreads the flame for real cooking, not just boiling, and the long wire valve stays cool and easy to feel with gloves.\n\nAdd the nesting pot set for a complete kitchen: a 1 L hard-anodised pot with a strainer lid and a mug that doubles as a bowl.",
    features: ["Boils 1 L in about 3.5 minutes", "Wide burner for simmering", "Glove-friendly wire flame adjuster", "Serrated folding pot supports", "Folds to fit inside a 450 ml mug"],
    specs: [["Weight", "88 g (stove)"], ["Output", "2.8 kW"], ["Boil time", "3.5 min / 1 L"], ["Fuel", "Threaded isobutane-propane canister (not included)"], ["Pot supports", "3 folding, serrated"], ["Folded size", "5 × 8 cm"]],
    attrs: {Activity: "Backpacking", Season: "All-season"},
    options: [choices("Kit", [["Stove only", 0], ["With pot set", 35]])],
    stockOverrides: {withpotset: 3},
    weight: 0.4,
    art: {kind: "stove", params: {colour: "#d9a441", accent: "#e0703a", canister: "small", arms: 3}},
    model: {kind: "stove", params: {colour: "#d9a441", accent: "#e0703a", canister: "small", arms: 3}},
    reviews: [
      review("Elodie S.", 5, "Coffee before sunrise", "Three and a half minutes, near enough, and it simmered porridge without scorching. Tiny when folded.", "2026-05-17"),
      review("Magnus B.", 4, "Get the pot set", "The stove is great, the pot set makes it a kitchen. Wind affects it, bring a stone or a screen.", "2026-07-02"),
      review("Zainab A.", 5, "Glove-friendly", "I can adjust the flame with winter gloves on. That wire valve is underrated.", "2026-08-19"),
      review("Rory D.", 3, "Struggles in the cold", "Below freezing the canister fades, like all canister stoves. Keep it in your jacket first.", "2026-11-30"),
    ],
    badges: [], added: "2026-03-11",
  }),
  product({
    id: "glimmer-400", name: "Glimmer 400 Headlamp", brand: "Glimmerlight", category: "Camp Kit",
    tags: ["headlamp", "rechargeable", "red light"], price: 49,
    summary: "A rechargeable 400-lumen headlamp with a red night mode and a lock that survives the pack.",
    description: "Glimmer is bright enough to find the trail at night and gentle enough to read in a tent. A single button cycles flood, spot and red modes, and a lockout keeps it from switching on in your pack and draining overnight.\n\nIt charges over USB-C, shows battery level with a tiny four-dot gauge, and the soft reflective strap is comfortable over a hat or a helmet.",
    features: ["400-lumen spot and flood beams", "Red night mode to keep your night vision", "Lockout so it never drains in the pack", "USB-C rechargeable, four-dot battery gauge", "Tilting housing, reflective strap"],
    specs: [["Max output", "400 lumens"], ["Beam distance", "90 m"], ["Run time", "4 h high, 60 h low"], ["Battery", "1500 mAh Li-ion"], ["Weight", "78 g"], ["Water resistance", "IPX4"]],
    attrs: {Activity: "Camping", Season: "All-season"},
    options: [colours(SWATCH.glacier, SWATCH.ember, SWATCH.basalt, SWATCH.lichen)],
    stockOverrides: {lichen: 2},
    weight: 0.2,
    art: {kind: "headlamp", params: {strap: "#2b2f33", strapPattern: "stripe", lumens: 400}},
    model: {kind: "headlamp", params: {strap: "#2b2f33", strapPattern: "stripe", lumens: 400}},
    reviews: [
      review("Ivy C.", 5, "Red mode for tent life", "Read my book in red light without blinding my tentmate. The lockout means it's always charged.", "2026-06-07"),
      review("Nikolai P.", 4, "Bright enough for night hikes", "Found every cairn on a night descent. Battery gauge is small but handy.", "2026-08-04"),
      review("Paloma R.", 5, "Comfy over a beanie", "Doesn't slip, doesn't pinch. Ember colour is easy to find in a dark pack.", "2026-10-08"),
      review("Dmitri G.", 3, "Button is fiddly with gloves", "Works great bare-handed; with thick gloves it takes a few tries.", "2026-12-12"),
    ],
    badges: [], added: "2026-05-20",
  }),
];

export default {
  id: "cairn",
  name: "Cairn & Crest Outfitters",
  short: "Cairn & Crest",
  tagline: "Gear for the long way up.",
  about: "Cairn & Crest is a small, fictional outfitter at the foot of an imaginary range. We stock the gear we actually carry: packs that sit right, tents that stay up, bags that stay warm and boots that stay dry. Everything is trail-tested by our staff before it goes on the shelf, and we will happily talk you out of anything you don't need.",
  family: "tide",
  hero: {title: "Gear for the long way up", subtitle: "Packs, shelters and layers chosen on the trail, not in a catalogue. Free shipping over $99.", cta: "Shop Packs", category: "Packs"},
  categories: ["Packs", "Shelter", "Sleep", "Apparel", "Footwear", "Camp Kit"],
  facets: [
    {key: "category", label: "Category"},
    {key: "brand", label: "Brand"},
    {key: "attr:Activity", label: "Activity"},
    {key: "attr:Season", label: "Season"},
    {key: "option:Colour", label: "Colour"},
    {key: "option:Size", label: "Size"},
  ],
  promos: [
    {code: "TRAILHEAD10", type: "percent", value: 10, minSubtotal: 0, description: "10% off your order"},
    {code: "SUMMIT25", type: "fixed", value: 25, minSubtotal: 200, description: "$25 off orders over $200"},
    {code: "BASECAMP", type: "shipping", value: 0, minSubtotal: 0, description: "Free shipping on any order"},
  ],
  freeShippingOver: 99,
  products,
};
