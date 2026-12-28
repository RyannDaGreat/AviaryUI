/**
 * Ember Hollow Roasters: a fictional small-batch coffee roaster. The exported store is plain JSON-compatible data;
 * the helpers below only build it. Coffees share the Weight and Grind options; equipment carries a Colour option
 * that recolours its art and 3D model. All names, farms, brands and reviews are invented.
 */

/** Weight steps of every coffee, as [id, label, price multiplier of the 250 g price]. */
const WEIGHTS = [["250g", "250 g", 1], ["500g", "500 g", 1.85], ["1kg", "1 kg", 3.4]];
/** Grind choices of every coffee. */
const GRINDS = [["whole", "Whole bean"], ["filter", "Filter"], ["espresso", "Espresso"], ["press", "French press"]];
/** Shipping weight of one coffee bag in kg (the 250 g bag plus packaging; the app ships by product, not by variant). */
const BAG_SHIPPING_KG = 0.3;

/**
 * Pure function. The Weight option of a coffee: price deltas follow WEIGHTS, rounded to whole dollars.
 *
 * Examples:
 *     weightOption(20).values.map(v => v.priceDelta)  // [0, 17, 48]
 */
function weightOption(price) {
  return {name: "Weight", values: WEIGHTS.map(([id, label, factor]) => ({id, label, priceDelta: Math.round(price * factor) - price}))};
}

/**
 * Pure function. The Grind option shared by every coffee.
 *
 * Examples:
 *     grindOption().values[0]  // {id: "whole", label: "Whole bean"}
 */
function grindOption() {
  return {name: "Grind", values: GRINDS.map(([id, label]) => ({id, label}))};
}

/**
 * Pure function. Stock of every Weight/Grind variant: `units` per weight (all grinds alike), then `overrides` by key.
 *
 * Args:
 *     units (number[]): Units for 250 g, 500 g and 1 kg
 *     overrides (Object<string, number>): Exact counts for some keys ("1kg/espresso": 0)
 *
 * Examples:
 *     coffeeStock([9, 4, 2], {"1kg/press": 0})["1kg/press"]  // 0
 *     coffeeStock([9, 4, 2])["500g/filter"]  // 4
 */
function coffeeStock(units, overrides = {}) {
  const keys = WEIGHTS.flatMap(([weight], i) => GRINDS.map(([grind]) => [`${weight}/${grind}`, units[i]]));
  return {...Object.fromEntries(keys), ...overrides};
}

/**
 * Pure function. A Colour option from [id, label, swatch] triples.
 *
 * Examples:
 *     colourOption([["bone", "Bone", "#ece4d6"]])  // {name: "Colour", values: [{id: "bone", label: "Bone", swatch: "#ece4d6"}]}
 */
function colourOption(colours) {
  return {name: "Colour", values: colours.map(([id, label, swatch]) => ({id, label, swatch}))};
}

/**
 * Pure function. A review object from a compact tuple.
 *
 * Examples:
 *     review(["Ines R.", 5, "Lovely", "Great cup.", "2026-03-01"])  // {author: "Ines R.", rating: 5, title: "Lovely", body: "Great cup.", date: "2026-03-01"}
 */
function review([author, rating, title, body, date]) {
  return {author, rating, title, body, date};
}

/**
 * Pure function. A coffee product: Weight + Grind options, facet attrs, the farm specs and a coffee-bag art/model.
 *
 * Args:
 *     c (Object): id, name, brand, category, price, compareAt, origin, process, roast, notes, farm, region,
 *         altitude, variety, harvest, summary, description, features, bag (coffee-bag params), units, overrides,
 *         reviews (tuples), badges, tags, added
 *
 * Examples:
 *     coffee({id: "x", price: 20, units: [1, 1, 1], reviews: [], bag: {}, ...}).options.map(o => o.name)  // ["Weight", "Grind"]
 */
function coffee(c) {
  return {
    id: c.id, name: c.name, brand: c.brand ?? "Ember Hollow", category: c.category, tags: c.tags,
    price: c.price, compareAt: c.compareAt ?? null, summary: c.summary, description: c.description, features: c.features,
    specs: [["Farm", c.farm], ["Region", c.region], ["Altitude", c.altitude], ["Variety", c.variety], ["Process", c.process],
      ["Harvest", c.harvest], ["Roast", c.roast], ["Tasting notes", c.notes]],
    attrs: {Origin: c.origin, Process: c.process, Roast: c.roast, Notes: c.notes},
    options: [weightOption(c.price), grindOption()], stock: coffeeStock(c.units, c.overrides),
    weight: BAG_SHIPPING_KG, art: {kind: "coffee-bag", params: c.bag}, model: {kind: "coffee-bag", params: c.bag},
    images: [], reviews: c.reviews.map(review), badges: c.badges ?? [], added: c.added,
  };
}

/**
 * Pure function. An equipment product: one art/model kind with the same params, optional Colour option.
 *
 * Args:
 *     g (Object): id, name, brand, category, price, compareAt, summary, description, features, specs, kind, params,
 *         options, stock, weight, reviews (tuples), badges, tags, added
 *
 * Examples:
 *     goods({kind: "mug", params: {shape: "mug"}, reviews: [], ...}).model  // {kind: "mug", params: {shape: "mug"}}
 */
function goods(g) {
  return {
    id: g.id, name: g.name, brand: g.brand, category: g.category, tags: g.tags, price: g.price, compareAt: g.compareAt ?? null,
    summary: g.summary, description: g.description, features: g.features, specs: g.specs, attrs: {},
    options: g.options, stock: g.stock, weight: g.weight,
    art: {kind: g.kind, params: g.params}, model: {kind: g.kind, params: g.params},
    images: [], reviews: g.reviews.map(review), badges: g.badges ?? [], added: g.added,
  };
}

const products = [
  coffee({
    id: "yirga-lantern", name: "Yirga Lantern", category: "Single Origin", price: 21, tags: ["floral", "filter", "bright"],
    origin: "Ethiopia", process: "Washed", roast: "Light", notes: "Bergamot · Jasmine · Peach",
    farm: "Hama Lantern washing station", region: "Yirgacheffe, Gedeo Zone", altitude: "1,950–2,150 m",
    variety: "Kurume and Wolisho landraces", harvest: "Nov 2025 – Jan 2026",
    summary: "A clean, tea-like washed Ethiopian that smells like a flower shop and finishes on ripe peach.",
    description: "Around eight hundred smallholders deliver cherry to the Hama Lantern station, where it is pulped, fermented for 36 hours and dried slowly on raised beds under shade nets.\n\nWe roast it light and short so the jasmine stays front and centre. Brew it as a pour-over and let it cool a little: the bergamot gets louder as it does.",
    features: ["Roasted to order every Tuesday", "Light roast for filter and pour-over", "Shipped within 48 hours of roasting", "Compostable bag with a one-way valve", "Traceable to a single washing station"],
    bag: {colour: "#efe9df", label: "#e9b44c", accent: "#6f8452", pattern: "botanical", tie: true},
    units: [34, 16, 7], badges: ["Staff pick"], added: "2026-02-10",
    reviews: [
      ["Maren T.", 5, "Smells like a garden", "Opened the bag and the whole kitchen went jasmine. Tastes like Earl Grey with peach jam.", "2026-03-02"],
      ["Tobias K.", 5, "My V60 coffee now", "Sweet, clean and never sour if you grind fine enough. I have reordered three times.", "2026-05-19"],
      ["Priya N.", 4, "Delicate", "Beautiful on a pour-over, a bit lost with milk. Know what you are buying.", "2026-07-08"],
      ["Joel A.", 5, "Peach!", "I thought tasting notes were a marketing trick until this one. It really is peach.", "2026-09-27"],
    ],
  }),
  coffee({
    id: "kanzu-ridge", name: "Kanzu Ridge AA", category: "Single Origin", price: 24, tags: ["juicy", "filter", "bright"],
    origin: "Kenya", process: "Washed", roast: "Light", notes: "Blackcurrant · Grapefruit · Cane sugar",
    farm: "Kanzu Ridge factory", region: "Nyeri County", altitude: "1,750–1,900 m",
    variety: "SL28, SL34, Ruiru 11", harvest: "Oct – Dec 2025",
    summary: "A big, juicy Kenyan AA with blackcurrant up front and a grapefruit snap at the end.",
    description: "Kanzu Ridge is a cooperative factory on the slopes above Nyeri. Cherry is sorted by hand, double-fermented and washed in channels of river water before drying on tall tables.\n\nOnly the largest AA screen size goes into this lot. It is loud and sweet: a coffee for people who like their cup to taste of fruit.",
    features: ["AA screen size, hand-sorted", "Double-fermented, traditional Kenyan washing", "Light roast to keep the acidity bright", "Excellent iced as a flash brew", "Roasted to order"],
    bag: {colour: "#b48e62", label: "#a8432f", accent: "#f1e4cc", pattern: "mountains", tie: false},
    units: [21, 9, 2], overrides: {"1kg/espresso": 1, "1kg/press": 3}, added: "2026-03-04",
    reviews: [
      ["Aiko M.", 5, "Ribena for adults", "Blackcurrant like nothing else I have bought. Iced on a hot afternoon it was unreal.", "2026-04-11"],
      ["Dev P.", 4, "Bright, very bright", "Gorgeous, but it bites if you under-extract. Go a bit finer and hotter than usual.", "2026-06-03"],
      ["Hanna L.", 5, "Worth the price", "Every cup tastes like a different fruit as it cools. My favourite of the year.", "2026-08-22"],
      ["Rafe O.", 3, "Too sharp for me", "Well roasted and clearly special, it is just more acidity than I enjoy at 7 am.", "2026-10-14"],
    ],
  }),
  coffee({
    id: "la-brasa", name: "Finca La Brasa", category: "Single Origin", price: 20, tags: ["sweet", "all-rounder", "new-crop"],
    origin: "Colombia", process: "Honey", roast: "Medium", notes: "Red apple · Panela · Cocoa",
    farm: "Finca La Brasa, Liliana Ortega", region: "Pitalito, Huila", altitude: "1,700–1,850 m",
    variety: "Pink Bourbon, Caturra", harvest: "May – Jul 2026",
    summary: "A honey-processed Colombian from a family farm: red apple, brown sugar and a cocoa finish.",
    description: "Liliana Ortega and her two sons run seven hectares in southern Huila. For this lot they pulp the cherry but leave the sticky mucilage on while it dries, which turns the cup into something like baked apple with panela.\n\nWe roast it to a sweet medium that works as filter, espresso or in a French press. This is the newest crop on our shelf.",
    features: ["Fresh 2026 harvest", "Honey process: fruit-sweet, round body", "Medium roast, great as espresso or filter", "Direct relationship, third year buying from the farm", "Roasted to order"],
    bag: {colour: "#b9936a", label: "#5f7a63", accent: "#e8d6b0", pattern: "waves", tie: true},
    units: [28, 12, 5], overrides: {"1kg/espresso": 0}, badges: ["New"], added: "2026-11-12",
    reviews: [
      ["Camila V.", 5, "Apple pie in a cup", "Sweet without being heavy, with a little crunch of acidity. Tastes like baked apples.", "2026-11-25"],
      ["Oskar B.", 4, "Great espresso", "Pulls a syrupy shot with milk chocolate. A touch earthy at the end, still lovely.", "2026-12-03"],
      ["Nadia F.", 5, "Easy to love", "Gave a bag to my dad, who drinks his coffee black and burnt. He asked for another.", "2026-12-11"],
    ],
  }),
  coffee({
    id: "huehue-terraces", name: "Huehue Terraces", category: "Single Origin", price: 19, tags: ["chocolate", "all-rounder", "everyday"],
    origin: "Guatemala", process: "Washed", roast: "Medium", notes: "Milk chocolate · Almond · Orange zest",
    farm: "Finca Los Bancales", region: "Huehuetenango", altitude: "1,600–1,800 m",
    variety: "Bourbon, Caturra, Pache", harvest: "Jan – Mar 2026",
    summary: "A comforting washed Guatemalan: milk chocolate and toasted almond with a twist of orange.",
    description: "Los Bancales is a farm of stepped terraces cut into the hills of Huehuetenango, where dry winds from Mexico keep frost away from the high plots.\n\nIt is our everyday coffee: balanced, chocolatey and forgiving of whatever brewer you own, from a moka pot to an automatic drip machine.",
    features: ["Balanced, low-acid and chocolatey", "Forgiving in any brewer", "Medium roast developed for sweetness", "Lovely with milk", "Roasted to order"],
    bag: {colour: "#2b2623", label: "#d9c3a0", accent: "#b5543a", pattern: "stripes", tie: false},
    units: [40, 18, 9], added: "2026-04-18",
    reviews: [
      ["Leo S.", 5, "Daily driver", "Chocolate milk vibes with a little orange peel. It tastes good however badly I brew it.", "2026-05-09"],
      ["Greta W.", 4, "Solid and cosy", "Nothing wild, just a really well made cup. Exactly what I want on a weekday.", "2026-07-21"],
      ["Samir H.", 5, "Great in a flat white", "The almond note comes through milk beautifully. I buy the 1 kg bag now.", "2026-09-02"],
      ["Bea C.", 4, "Reliable", "Good beans, even roast, no quakers. Would like a slightly darker version for winter.", "2026-11-17"],
    ],
  }),
  coffee({
    id: "nyamasheke-dawn", name: "Nyamasheke Dawn", brand: "Ember Hollow Reserve", category: "Single Origin", price: 26, tags: ["fruity", "experimental", "limited"],
    origin: "Rwanda", process: "Anaerobic", roast: "Light", notes: "Hibiscus · Strawberry · Black tea",
    farm: "Kivu Dawn washing station", region: "Nyamasheke, Lake Kivu", altitude: "1,800–2,000 m",
    variety: "Red Bourbon", harvest: "Apr – Jun 2026",
    summary: "A tiny anaerobic lot from the shores of Lake Kivu: hibiscus, strawberry and a black-tea finish.",
    description: "The Kivu Dawn team sealed whole cherries in tanks for 72 hours before drying them on raised beds, an experiment that produced only 18 bags of green coffee.\n\nWe roasted every last bean of it. It is sold out for this year; we hope to bring it back with the next harvest.",
    features: ["Micro-lot: 18 bags in total", "72-hour sealed-tank fermentation", "Light roast for clarity", "Best as filter or AeroPress", "Sold out until the next harvest"],
    bag: {colour: "#efe9df", label: "#c25b6e", accent: "#f3d7c8", pattern: "sunburst", tie: false},
    units: [0, 0, 0], badges: ["Limited"], added: "2026-07-01",
    reviews: [
      ["Ines R.", 5, "Wild in the best way", "Strawberry and hibiscus like a fruit tea, but with the body of coffee. Glad I got two bags.", "2026-07-14"],
      ["Marco D.", 4, "Fun, funky", "Very fruity, a little boozy. Not for every morning, but a great weekend coffee.", "2026-08-05"],
      ["Elin J.", 2, "Too funky for me", "Roasted well, but the fermented flavour reminded me of overripe fruit. Clearly a matter of taste.", "2026-08-19"],
      ["Kofi A.", 5, "Please bring it back", "Best coffee I had all year. Sold out before I could reorder.", "2026-09-30"],
    ],
  }),
  coffee({
    id: "gayo-ember", name: "Gayo Ember", category: "Single Origin", price: 18, compareAt: 21, tags: ["bold", "espresso", "low-acid"],
    origin: "Sumatra", process: "Natural", roast: "Dark", notes: "Cedar · Dark chocolate · Clove",
    farm: "Bener Meriah growers' group", region: "Gayo Highlands, Aceh", altitude: "1,400–1,650 m",
    variety: "Ateng, Tim Tim, Abyssinia", harvest: "Oct 2025 – Feb 2026",
    summary: "A heavy, low-acid Sumatran dark roast with cedar, dark chocolate and warming clove.",
    description: "Farmers around Bener Meriah grow coffee between pine and avocado trees and dry whole cherries on tarps by their houses.\n\nWe take it to a dark roast, just before the oils show, for a syrupy body that stands up to milk, a moka pot or a long French press steep.",
    features: ["Dark roast with a heavy, syrupy body", "Very low acidity", "Stands up to milk and sugar", "Great in a French press or moka pot", "On sale while this crop lasts"],
    bag: {colour: "#2b2623", label: "#7d4e2d", accent: "#e0a458", pattern: "dots", tie: true},
    units: [26, 11, 6], added: "2026-01-20",
    reviews: [
      ["Hugo P.", 5, "Campfire coffee", "Deep, smoky-sweet and smooth. My French press finally makes sense.", "2026-02-14"],
      ["Rosa M.", 4, "Bold but not burnt", "Dark without tasting like charcoal, which is rare. A little cedar note I really like.", "2026-04-26"],
      ["Theo G.", 3, "A bit one-note", "Fine for lattes, but black I find it flat after the first sip.", "2026-06-30"],
      ["Wanjiru K.", 5, "Perfect with milk", "Cuts through oat milk like a knife. Great price on sale too.", "2026-10-09"],
    ],
  }),
  coffee({
    id: "hollow-house", name: "Hollow House Blend", category: "Blends", price: 16, tags: ["everyday", "all-rounder", "chocolate"],
    origin: "Multi-origin", process: "Natural", roast: "Medium", notes: "Hazelnut · Caramel · Milk chocolate",
    farm: "60% Fazenda Serra Alta (Brazil), 40% Finca La Brasa (Colombia)", region: "Sul de Minas, Brazil · Huila, Colombia", altitude: "1,100–1,850 m",
    variety: "Yellow Catuaí, Pink Bourbon, Caturra", harvest: "2025–26 crop",
    summary: "Our house blend: hazelnut, caramel and milk chocolate, the coffee we drink at the roastery all day.",
    description: "A natural Brazilian brings the nutty body, a splash of our Colombian honey lot brings sweetness and a little fruit. We roast the two separately and blend after.\n\nIt is built to taste good every way: espresso, filter, French press or a big batch brewer at the office.",
    features: ["Roasted separately, blended after", "Medium roast for any brewer", "Nutty, sweet, low acidity", "Our best value per cup", "Roasted to order"],
    bag: {colour: "#b48e62", label: "#3f5a4a", accent: "#e6c88f", pattern: "waves", tie: false},
    units: [60, 30, 18], badges: ["Staff pick"], added: "2026-01-08",
    reviews: [
      ["Freya L.", 5, "The office has spoken", "Bought the 1 kg bag for the office batch brewer. Nobody has complained in months, which is a miracle.", "2026-02-03"],
      ["Arjun S.", 5, "Nutella in a cup", "Hazelnut and caramel, smooth as anything. Excellent espresso at home.", "2026-03-29"],
      ["Clara B.", 4, "Great value", "Not as exciting as the single origins, but I drink it every single day.", "2026-06-11"],
      ["Miles E.", 4, "Very drinkable", "Easy, sweet, chocolatey. The whole bean stays fresh for weeks in a good canister.", "2026-08-30"],
      ["Yusuf T.", 5, "Reordered again", "Fifth bag. It just works.", "2026-11-04"],
    ],
  }),
  coffee({
    id: "night-shift", name: "Night Shift Espresso", category: "Blends", price: 17, tags: ["espresso", "bold", "milk"],
    origin: "Multi-origin", process: "Natural", roast: "Dark", notes: "Molasses · Toasted walnut · Orange peel",
    farm: "50% Fazenda Cerrado Alto (Brazil), 30% Bener Meriah (Sumatra), 20% Los Bancales (Guatemala)", region: "Cerrado Mineiro · Gayo Highlands · Huehuetenango", altitude: "1,000–1,800 m",
    variety: "Mundo Novo, Ateng, Bourbon", harvest: "2025–26 crop",
    summary: "A dark, syrupy espresso blend with molasses and walnut that shines under milk.",
    description: "Three coffees, each roasted to its own profile: a Brazilian base for body, a Sumatran for depth and a Guatemalan for a lift of orange.\n\nIt pulls thick, forgiving shots with a hazelnut-brown crema and holds its own in a large milk drink. Rest it five days after roasting for the best espresso.",
    features: ["Built for espresso and milk drinks", "Thick crema, forgiving extraction", "Dark roast without bitterness", "Rest 5 days after roast for espresso", "Roasted to order"],
    bag: {colour: "#2b2623", label: "#c4572e", accent: "#2b2623", pattern: "sunburst", tie: true},
    units: [38, 20, 12], overrides: {"250g/press": 3}, added: "2026-02-02",
    reviews: [
      ["Paulo R.", 5, "Café at home", "Thick crema, sweet molasses. My cappuccinos finally taste like the café down the street.", "2026-03-15"],
      ["Sofie N.", 4, "Great with milk", "Lovely in a flat white. As a straight shot it is a bit intense for me.", "2026-05-27"],
      ["Grant H.", 5, "Forgiving", "My grinder is not great and this still pulls good shots. A beginner's best friend.", "2026-08-13"],
      ["Lucia F.", 2, "Too dark for my taste", "Well made, but I wanted more fruit. Probably my fault for buying a dark blend.", "2026-10-22"],
    ],
  }),
  goods({
    id: "ridgeline-cone", name: "Ridgeline Pour-Over Cone", brand: "Hollow Works", category: "Brewing", price: 32, tags: ["pour-over", "ceramic", "filter"],
    summary: "A stoneware pour-over cone with spiral ribs and a single wide outlet for fast, clean filter coffee.",
    description: "Slip-cast in stoneware and glazed inside, the Ridgeline cone holds heat through the whole brew. Ten spiral ribs keep the paper off the walls so the water drains evenly.\n\nIt sits on any mug or carafe and brews one to four cups with standard 02 cone filters.",
    features: ["Stoneware holds heat through the brew", "10 spiral ribs for even drainage", "Wide single outlet for clarity", "Fits mugs and carafes up to 10 cm across", "Uses standard 02 cone filters"],
    specs: [["Material", "Stoneware, glazed inside"], ["Size", "02 (1–4 cups)"], ["Filters", "02 cone papers"], ["Ribs", "10 spiral ribs"], ["Outlet", "Single 14 mm hole"], ["Height", "10 cm"], ["Weight", "410 g"]],
    kind: "dripper", params: {ribs: 10, holes: 1, carafe: false},
    options: [colourOption([["bone", "Bone", "#ece4d6"], ["terracotta", "Terracotta", "#b8613f"], ["sage", "Sage", "#8a9a7b"]])],
    stock: {bone: 14, terracotta: 6, sage: 2}, weight: 0.6, added: "2026-03-22",
    reviews: [
      ["Noor A.", 5, "Beautiful and fast", "The terracotta looks great on the counter and the brews are clean and sweet.", "2026-04-20"],
      ["Felix W.", 4, "Preheat it", "Stoneware needs a rinse of hot water first, then it is excellent.", "2026-06-07"],
      ["Mei L.", 5, "Better than my plastic one", "Brew times are steadier and it simply looks lovely.", "2026-08-16"],
    ],
  }),
  goods({
    id: "heron-kettle", name: "Heron Gooseneck Kettle", brand: "Heron Lab", category: "Brewing", price: 129, compareAt: 149, tags: ["pour-over", "electric", "temperature"],
    summary: "An electric gooseneck kettle with degree-precise temperature control and a slow, steady pour.",
    description: "The Heron's thin, curved spout gives a stream you can steer around a pour-over bed. Set any temperature from 40 to 100 °C and it will hold it for an hour.\n\nThe walnut handle stays cool, and the kettle lifts off its 360° base so you can pour from either hand.",
    features: ["Set 40–100 °C in 1 °C steps", "Hold mode keeps temperature for 60 minutes", "Counterweighted handle in walnut", "8 mm gooseneck spout for a precise pour", "360° cordless base"],
    specs: [["Capacity", "0.9 L"], ["Power", "1200 W"], ["Temperature", "40–100 °C, 1 °C steps"], ["Hold", "60 minutes"], ["Spout", "8 mm gooseneck"], ["Body", "304 stainless steel"], ["Weight", "1.1 kg"]],
    kind: "kettle", params: {handle: "#6b4a33", finish: "matte", electric: true, thermometer: false},
    options: [colourOption([["black", "Matte Black", "#2a2826"], ["steel", "Brushed Steel", "#b9b6b0"], ["copper", "Copper", "#b87348"]])],
    stock: {black: 9, steel: 4, copper: 0}, weight: 1.6, added: "2026-05-06",
    reviews: [
      ["Ruth K.", 5, "Pour control", "The stream is slow and steady, my pour-overs became consistent overnight.", "2026-06-01"],
      ["Diego M.", 5, "Looks stunning", "Matte black with walnut is gorgeous. Heats a full kettle in about four minutes.", "2026-07-25"],
      ["Agnes P.", 4, "Great, one nitpick", "Holds temperature perfectly. The beep is louder than I would like at 6 am.", "2026-09-12"],
      ["Bram V.", 3, "Lid is fiddly", "Pours beautifully, but the lid sticks a bit when it is hot.", "2026-11-08"],
    ],
  }),
  goods({
    id: "stillwater-press", name: "Stillwater French Press", brand: "Hollow Works", category: "Brewing", price: 48, tags: ["immersion", "glass", "full-body"],
    summary: "A borosilicate glass French press in a metal frame, with a fine double mesh for less silt.",
    description: "Heat-resistant borosilicate glass sits in a metal cradle, so the beaker never touches the counter. A double stainless mesh catches far more fines than a single screen.\n\nIt brews a litre: four big mugs of full-bodied coffee in four minutes.",
    features: ["Borosilicate glass beaker", "Double stainless mesh filter", "Frame lifts out for cleaning", "Walnut handle stays cool", "Dishwasher-safe glass and mesh"],
    specs: [["Capacity", "1 L (8 cups)"], ["Beaker", "Borosilicate glass"], ["Frame", "Stainless steel"], ["Filter", "Double 304 stainless mesh"], ["Handle", "Oiled walnut"], ["Height", "24 cm"], ["Weight", "780 g"]],
    kind: "french-press", params: {handle: "#5c3f2c", cups: 8},
    options: [colourOption([["steel", "Brushed Steel", "#bdb9b2"], ["black", "Matte Black", "#2b2927"], ["brass", "Brass", "#b8975a"]])],
    stock: {steel: 11, black: 7, brass: 3}, weight: 1.1, added: "2026-06-14",
    reviews: [
      ["Ola S.", 5, "Less sludge", "The double mesh really works. Way cleaner than my old press.", "2026-07-03"],
      ["Victor H.", 4, "Handsome", "Brass looks fantastic. The glass is thinner than I expected, so careful.", "2026-08-28"],
      ["June T.", 5, "Weekend ritual", "Four big mugs every Saturday. Pairs perfectly with the Gayo Ember.", "2026-10-18"],
    ],
  }),
  goods({
    id: "tare-scale", name: "Tare Brew Scale", brand: "Gram & Grain", category: "Brewing", price: 64, tags: ["scale", "timer", "precision"],
    summary: "A slim brew scale with 0.1 g precision and a timer that starts when you start pouring.",
    description: "Weighing your coffee and water is the single biggest step to a repeatable cup. The Tare reads to a tenth of a gram and its timer starts itself on the first drop.\n\nThe rubber pad is heat-safe and splash-proof, and a USB-C charge lasts about a month of morning brews.",
    features: ["0.1 g precision up to 2 kg", "Auto-start timer on first pour", "Heat-safe silicone pad", "USB-C rechargeable, ~30 hours of use", "Splash-resistant touch buttons"],
    specs: [["Capacity", "2 kg"], ["Precision", "0.1 g"], ["Timer", "Auto-start, mm:ss"], ["Battery", "USB-C rechargeable, ~30 h"], ["Size", "13 × 13 × 2.6 cm"], ["Weight", "340 g"]],
    kind: "scale", params: {display: "#f0a24a", platform: "#1f1d1b"},
    options: [colourOption([["charcoal", "Charcoal", "#33302d"], ["oat", "Oat", "#d9cfbf"]])],
    stock: {charcoal: 15, oat: 1}, weight: 0.5, added: "2026-04-02",
    reviews: [
      ["Ilse D.", 5, "Same cup every time", "I was guessing for years. Now every V60 tastes the same, in a good way.", "2026-04-29"],
      ["Moses O.", 4, "Accurate and quick", "Fast to settle. The auto timer occasionally starts when I just put the cup down.", "2026-07-17"],
      ["Petra Z.", 5, "Slim", "Fits under my espresso machine's drip tray. The amber display is easy to read.", "2026-10-02"],
    ],
  }),
  goods({
    id: "millstone-hand", name: "Millstone Hand Grinder", brand: "Gram & Grain", category: "Grinders", price: 145, tags: ["hand", "conical", "travel"],
    summary: "A precise hand grinder with 38 mm steel conical burrs and a walnut crank knob.",
    description: "Machined aluminium body, twin bearings and stainless conical burrs make the Millstone quick and wobble-free. Each click moves the burrs 25 microns, fine enough for espresso and coarse enough for a French press.\n\nIt holds 25 g of beans, enough for a big pour-over, and packs flat for travel with the crank removed.",
    features: ["38 mm stainless conical burrs", "Twin bearings for a stable, even grind", "25 µm per click, espresso to French press", "Holds 25 g of beans", "Removable crank packs for travel"],
    specs: [["Burrs", "38 mm stainless conical"], ["Adjustment", "Stepped, 25 µm per click"], ["Capacity", "25 g"], ["Body", "Anodised aluminium"], ["Knob", "Walnut"], ["Height", "17 cm"], ["Weight", "620 g"]],
    kind: "grinder", params: {style: "hand", accent: "#7a5235"},
    options: [colourOption([["gunmetal", "Gunmetal", "#4a4c4f"], ["sand", "Sand", "#cbbca4"]])],
    stock: {gunmetal: 8, sand: 3}, weight: 0.9, added: "2026-08-09",
    reviews: [
      ["Kasper J.", 5, "Smooth as butter", "20 g for a pour-over in under a minute. Really even grounds.", "2026-08-31"],
      ["Lin Y.", 5, "Travel companion", "Comes on every trip with me now. Solid enough to throw in a bag.", "2026-10-07"],
      ["Omar F.", 4, "Great grinder", "Excellent for filter. Espresso works, but it is a workout.", "2026-11-21"],
      ["Tess R.", 4, "Beautiful knob", "The walnut knob feels lovely. Wish the catch cup held a little more.", "2026-12-09"],
    ],
  }),
  goods({
    id: "cinder-burr", name: "Cinder Burr Grinder", brand: "Gram & Grain", category: "Grinders", price: 229, compareAt: 259, tags: ["electric", "flat-burr", "espresso"],
    summary: "A quiet electric grinder with 54 mm flat burrs and 41 settings from espresso to cold brew.",
    description: "The Cinder's flat steel burrs grind evenly at a low speed, so your beans stay cool and your kitchen stays quiet. A single dial covers everything from espresso to cold brew.\n\nIt retains almost no grounds between doses, so what you weigh in is what comes out.",
    features: ["54 mm flat steel burrs", "41 settings from espresso to cold brew", "Low-speed motor, under 70 dB", "Under 0.3 g retention", "Magnetic grounds cup"],
    specs: [["Burrs", "54 mm flat steel"], ["Settings", "41 steps"], ["Motor", "150 W, low speed"], ["Hopper", "250 g"], ["Retention", "< 0.3 g"], ["Size", "13 × 20 × 33 cm"], ["Weight", "3.4 kg"]],
    kind: "grinder", params: {style: "burr", accent: "#8a5a3a", hopper: "#a9b7b5"},
    options: [colourOption([["black", "Matte Black", "#2a2826"], ["cream", "Cream", "#e8dfcf"]])],
    stock: {black: 5, cream: 2}, weight: 4.2, badges: ["New"], added: "2026-10-28",
    reviews: [
      ["Henrik A.", 5, "Quiet!", "I can grind at 6 am without waking anybody. Consistent from espresso to filter.", "2026-11-14"],
      ["Sara P.", 4, "Great value on sale", "A real upgrade from my blade grinder. The dial could use clearer markings.", "2026-11-30"],
      ["Benji L.", 5, "Cream is gorgeous", "Looks like a little appliance from a design magazine, and grinds beautifully.", "2026-12-12"],
    ],
  }),
  goods({
    id: "hearth-mug", name: "Hearth Stoneware Mug", brand: "Hollow Works", category: "Cups & Mugs", price: 28, tags: ["mug", "stoneware", "handmade"],
    summary: "A wheel-thrown stoneware mug with a speckled glaze and a bare clay foot.",
    description: "Every Hearth mug is thrown on the wheel and dipped by hand, so the glaze line and the iron speckles are a little different on each one.\n\nIt holds a generous 350 ml, keeps coffee warm with thick walls, and has a handle wide enough for three fingers.",
    features: ["Wheel-thrown, hand-dipped glaze", "Thick walls keep coffee warm", "Generous three-finger handle", "Dishwasher and microwave safe", "Each one slightly unique"],
    specs: [["Capacity", "350 ml"], ["Material", "Speckled stoneware"], ["Glaze", "Food-safe, lead-free"], ["Size", "9 cm Ø × 10 cm"], ["Care", "Dishwasher and microwave safe"], ["Weight", "390 g"]],
    kind: "mug", params: {shape: "mug", clay: "#a2795a", speckle: 0.6, drip: 0.5},
    options: [colourOption([["oatmeal", "Oatmeal", "#d8ccb6"], ["ember", "Ember", "#b4532f"], ["sage", "Sage", "#8b9a7c"], ["midnight", "Midnight", "#2f3a45"]])],
    stock: {oatmeal: 22, ember: 12, sage: 3, midnight: 0}, weight: 0.55, added: "2026-01-15",
    reviews: [
      ["Alma G.", 5, "Feels like a hug", "Heavy in the best way. The Ember glaze is the colour of a good roast.", "2026-02-21"],
      ["Nils O.", 5, "Bought four", "Each one is slightly different. My guests always ask where they are from.", "2026-04-08"],
      ["Rita S.", 4, "Lovely but big", "Gorgeous mug. 350 ml is a lot of coffee, which is not really a complaint.", "2026-06-24"],
      ["Ezra B.", 3, "Wanted Midnight", "Oatmeal is nice, but Midnight sold out before I could get one.", "2026-09-19"],
      ["Paz C.", 5, "Perfect handle", "Three fingers fit, so it never feels wobbly.", "2026-12-01"],
    ],
  }),
  goods({
    id: "tasting-cup", name: "Cupping Cup Pair", brand: "Hollow Works", category: "Cups & Mugs", price: 34, compareAt: 40, tags: ["cup", "stoneware", "tasting"],
    summary: "Two small handleless stoneware cups for tasting filter coffee side by side.",
    description: "Small, wide and handleless: the shape we use at the roastery to taste every batch. The open rim brings the aroma to your nose and the satin glaze is pleasant on the lips.\n\nSold as a pair, so you can compare two coffees, or share one.",
    features: ["Set of two cups", "Wide rim for aroma", "Satin glaze inside and out", "Stacks neatly", "Dishwasher safe"],
    specs: [["Contents", "2 cups"], ["Capacity", "180 ml each"], ["Material", "Stoneware"], ["Size", "8.5 cm Ø × 6.5 cm"], ["Care", "Dishwasher safe"], ["Weight", "2 × 210 g"]],
    kind: "mug", params: {shape: "cup", clay: "#b08a68", speckle: 0.3, drip: 0.2},
    options: [colourOption([["ash", "Ash White", "#ebe6dd"], ["charcoal", "Charcoal", "#3a3633"], ["celadon", "Celadon", "#a9bfa8"]])],
    stock: {ash: 9, charcoal: 5, celadon: 2}, weight: 0.6, added: "2026-09-03",
    reviews: [
      ["Ida F.", 5, "Side by side", "We taste two coffees every Sunday now. It has become a little ritual.", "2026-09-25"],
      ["Jonah K.", 4, "Lovely shape", "Wide and calm to hold. A bit small for a full brew, which is the point.", "2026-11-02"],
      ["Mira P.", 5, "Celadon!", "The pale green is beautiful with dark coffee in it.", "2026-12-06"],
    ],
  }),
  goods({
    id: "hollow-vault", name: "Hollow Vault Canister", brand: "Hollow Works", category: "Gifts", price: 36, tags: ["storage", "airtight", "gift"],
    summary: "An airtight coffee canister with a one-way valve and a date dial on the lid.",
    description: "Fresh beans breathe out CO₂ for days after roasting. The Vault's one-way valve lets it out without letting air in, and the dial on the lid reminds you which day you opened the bag.\n\nIt holds a full 500 g bag, and the oiled ash lid looks good next to any kettle.",
    features: ["One-way CO₂ valve", "Airtight silicone seal", "Date dial on the lid", "Holds a 500 g bag of beans", "Powder-coated steel, ash wood lid"],
    specs: [["Capacity", "1.4 L (500 g beans)"], ["Body", "Powder-coated steel"], ["Lid", "Oiled ash with silicone seal"], ["Valve", "One-way CO₂"], ["Size", "11 cm Ø × 19 cm"], ["Weight", "520 g"]],
    kind: "canister", params: {lid: "wood", valve: true},
    options: [colourOption([["black", "Matte Black", "#2a2826"], ["sage", "Sage", "#8a9a7b"], ["cream", "Cream", "#e8dfcf"]])],
    stock: {black: 10, sage: 6, cream: 3}, weight: 0.7, added: "2026-07-20",
    reviews: [
      ["Lotte V.", 5, "Beans stay fresh", "Week three and the beans still bloom nicely. The dial is a clever touch.", "2026-08-12"],
      ["Caleb N.", 4, "Nice gift", "Gave one to my sister with a bag of House Blend. The sage colour is lovely.", "2026-10-25"],
      ["Ayla T.", 4, "Snug lid", "Seals well. The lid takes two hands to open, which I suppose is the point.", "2026-12-04"],
    ],
  }),
  goods({
    id: "roasters-gift-box", name: "Roaster's Gift Box", brand: "Ember Hollow", category: "Gifts", price: 52, tags: ["gift", "sampler", "coffee"],
    summary: "Two or three of this week's coffees in a ribboned gift box, with a hand-written card.",
    description: "Our roasters pick the coffees we are most excited about that week, pack them in tissue in a rigid kraft box, tie it with a ribbon and write your message on a card by hand.\n\nEvery bag comes with a tasting card so the person opening it knows what to expect.",
    features: ["Roaster's choice of current coffees", "Rigid kraft box with ribbon", "Hand-written gift card", "Tasting card for every coffee", "Ships within two days of roasting"],
    specs: [["Contents", "2 or 3 × 250 g bags"], ["Coffees", "Roaster's choice of the week"], ["Grind", "Whole bean"], ["Box", "Rigid kraft, 24 × 18 × 9 cm"], ["Card", "Hand-written message"], ["Ships", "Within 2 days of roasting"]],
    kind: "gift-box", params: {colour: "#a98257", ribbon: "#b4532f", tag: true},
    options: [{name: "Size", values: [{id: "two", label: "Two bags"}, {id: "three", label: "Three bags", priceDelta: 19}]}],
    stock: {two: 12, three: 4}, weight: 1.1, badges: ["Limited"], added: "2026-11-01",
    reviews: [
      ["Esther W.", 5, "Best gift I gave", "My father-in-law called just to talk about the Kenyan. Never happened before.", "2026-11-19"],
      ["Rohan D.", 5, "Beautiful box", "The hand-written card was a lovely touch. Arrived two days after roasting.", "2026-12-02"],
      ["Gabi M.", 4, "Lovely, pricey", "Great coffees and presentation. Shipping added up, so go for the three-bag box.", "2026-12-14"],
    ],
  }),
];

export default {
  id: "ember",
  name: "Ember Hollow Roasters",
  short: "Ember Hollow",
  tagline: "Small-batch coffee, roasted low and slow.",
  about: "Ember Hollow started as a five-kilo drum roaster in a converted barn at the bottom of a wooded hollow. We still roast in small batches every Tuesday and Friday, buy from farms we know by name, and ship within two days of roasting. Alongside the coffee we stock the brewers, grinders and cups we use ourselves.",
  family: "sandstone",
  hero: {title: "Roasted this week, in small batches", subtitle: "Single-origin coffees from farms we know by name, shipped within two days of roasting.", cta: "Shop single origins", category: "Single Origin"},
  categories: ["Single Origin", "Blends", "Brewing", "Grinders", "Cups & Mugs", "Gifts"],
  facets: [
    {key: "category", label: "Category"},
    {key: "attr:Roast", label: "Roast"},
    {key: "attr:Origin", label: "Origin"},
    {key: "attr:Process", label: "Process"},
    {key: "option:Colour", label: "Colour"},
    {key: "brand", label: "Brand"},
  ],
  promos: [
    {code: "FIRSTCRACK", type: "percent", value: 10, minSubtotal: 0, description: "10% off your order"},
    {code: "BLOOM15", type: "fixed", value: 15, minSubtotal: 100, description: "$15 off orders over $100"},
    {code: "SLOWPOUR", type: "shipping", value: 0, minSubtotal: 0, description: "Free shipping on your order"},
  ],
  freeShippingOver: 55,
  products,
};
