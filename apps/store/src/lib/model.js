/**
 * The catalogue data model: the shape of a store and its products, plus pure helpers that read it.
 * A store is plain JSON (no functions), so the admin can save it to a file and load it back.
 * Art and 3D models are referenced by `kind` + `params`; the code that draws them lives in
 * src/data/stores/<id>/art.js and models.js and is looked up by kind.
 *
 * @typedef {Object} OptionValue
 * @property {string} id - Stable id, unique within its option ("moss", "m", "250g")
 * @property {string} label - Shown to the shopper ("Moss", "M", "250 g")
 * @property {string} [swatch] - Hex colour for colour options ("#5a6b3c"); drives the art and 3D colour
 * @property {number} [priceDelta] - Added to the product price when chosen (e.g. 1 kg bag +28)
 *
 * @typedef {Object} ProductOption
 * @property {string} name - "Colour", "Size", "Weight", "Grind"…  ("Colour" is the one that recolours art)
 * @property {OptionValue[]} values
 *
 * @typedef {Object} Review
 * @property {string} author - Fictional first name + initial ("Maren T.")
 * @property {number} rating - 1..5
 * @property {string} title
 * @property {string} body
 * @property {string} date - ISO date "2026-09-14"
 * @property {boolean} [mine] - Written by the shopper in this browser
 *
 * @typedef {Object} Product
 * @property {string} id - Unique in its store, kebab-case ("switchback-38")
 * @property {string} name
 * @property {string} brand - Fictional maker/line name
 * @property {string} category
 * @property {string[]} tags
 * @property {number} price - Base price in USD
 * @property {number|null} compareAt - Previous price (shows a sale), or null
 * @property {string} summary - One sentence for cards and search
 * @property {string} description - A paragraph or two (blank line separates paragraphs)
 * @property {string[]} features - Bullet points
 * @property {Array<[string, string]>} specs - Label/value rows
 * @property {Object<string, string>} attrs - Facet attributes ("Roast": "Medium", "Origin": "Ethiopia")
 * @property {ProductOption[]} options - In display order; may be empty
 * @property {Object<string, number>} stock - Units per variant key (see variantKey); "" key when no options
 * @property {number} weight - Shipping weight in kg
 * @property {{kind: string, params: Object}} art - 2D product art: kind in the store's art.js, its params
 * @property {{kind: string, params: Object}} model - 3D model: kind in the store's models.js, its params
 * @property {string[]} images - Uploaded image ids (src/lib/images.js) shown before the drawn views
 * @property {Review[]} reviews - Sample reviews (fictional, labelled as such in the UI)
 * @property {string[]} badges - "New", "Staff pick", "Limited"…
 * @property {string} added - ISO date the product was added (sort: newest)
 *
 * @typedef {Object} Promo
 * @property {string} code - Upper case ("TRAIL10")
 * @property {"percent"|"fixed"|"shipping"} type - percent off subtotal, fixed USD off, or free shipping
 * @property {number} value - Percent or USD (ignored for shipping)
 * @property {number} minSubtotal - Subtotal needed, USD (0 for none)
 * @property {string} description - "10% off your order"
 *
 * @typedef {Object} Facet
 * @property {string} key - "category", "brand", "tag", "attr:<name>" or "option:<name>"
 * @property {string} label - Heading in the filter pane
 *
 * @typedef {Object} Store
 * @property {string} id - "cairn", "ember", "voltage"
 * @property {string} name - "Cairn & Crest Outfitters"
 * @property {string} short - Short name for tight spaces ("Cairn & Crest")
 * @property {string} tagline
 * @property {string} about - A paragraph about the fictional shop
 * @property {string} family - Suggested Aviary colour family ("tide", "sandstone"…)
 * @property {{title: string, subtitle: string, cta: string, category: string}} hero - Store home banner text; cta opens category
 * @property {string[]} categories - In display order
 * @property {Facet[]} facets - Filter pane groups, in order (price, rating and stock are always added)
 * @property {Promo[]} promos
 * @property {number} freeShippingOver - USD subtotal for free standard shipping
 * @property {Product[]} products
 */

/** Data model version written into saved catalogue files. */
export const CATALOGUE_FORMAT = "penguin-store-catalogue/1";

/**
 * Pure function. The stock key of a choice: the chosen value ids in option order, joined by "/".
 *
 * Args:
 *     product (Product): Product whose options define the order
 *     choice (Object<string,string>): Option name -> value id
 *
 * Returns:
 *     string: "" for a product with no options
 *
 * Examples:
 *     variantKey({options: [{name: "Colour"}, {name: "Size"}]}, {Size: "m", Colour: "moss"})  // "moss/m"
 *     variantKey({options: []}, {})  // ""
 */
export function variantKey(product, choice) {
  return product.options.map(option => choice[option.name]).join("/");
}

/**
 * Pure function. The first choice of every option (the default selection).
 *
 * Examples:
 *     defaultChoice({options: [{name: "Colour", values: [{id: "moss"}, {id: "slate"}]}]})  // {Colour: "moss"}
 */
export function defaultChoice(product) {
  return Object.fromEntries(product.options.map(option => [option.name, option.values[0].id]));
}

/**
 * Pure function. The first in-stock choice, else the default choice.
 *
 * Examples:
 *     firstAvailableChoice({options: [{name: "Size", values: [{id: "s"}, {id: "m"}]}], stock: {s: 0, m: 4}})  // {Size: "m"}
 */
export function firstAvailableChoice(product) {
  const key = Object.keys(product.stock).find(key => product.stock[key] > 0);
  if (key === undefined) return defaultChoice(product);
  const ids = key === "" ? [] : key.split("/");
  return Object.fromEntries(product.options.map((option, i) => [option.name, ids[i]]));
}

/**
 * Pure function. Every variant key of a product (the cartesian product of its option values).
 *
 * Examples:
 *     allVariantKeys({options: [{values: [{id: "a"}, {id: "b"}]}, {values: [{id: "s"}]}]})  // ["a/s", "b/s"]
 *     allVariantKeys({options: []})  // [""]
 */
export function allVariantKeys(product) {
  return product.options.reduce((keys, option) => keys.flatMap(key => option.values.map(value => key === null ? value.id : `${key}/${value.id}`)), [null])
    .map(key => key ?? "");
}

/**
 * Pure function. Unit price of a choice: base price plus each chosen value's priceDelta.
 *
 * Examples:
 *     unitPrice({price: 18, options: [{name: "Weight", values: [{id: "1kg", priceDelta: 28}]}]}, {Weight: "1kg"})  // 46
 */
export function unitPrice(product, choice) {
  return product.options.reduce((sum, option) => sum + (option.values.find(value => value.id === choice[option.name])?.priceDelta ?? 0), product.price);
}

/**
 * Pure function. Units in stock for a choice (0 for an unknown variant).
 *
 * Examples:
 *     stockOf({options: [{name: "Size"}], stock: {m: 3}}, {Size: "m"})  // 3
 */
export function stockOf(product, choice) {
  return product.stock[variantKey(product, choice)] ?? 0;
}

/**
 * Pure function. Total units across all variants.
 *
 * Examples:
 *     totalStock({stock: {a: 2, b: 5}})  // 7
 */
export function totalStock(product) {
  return Object.values(product.stock).reduce((sum, units) => sum + units, 0);
}

/**
 * Pure function. The swatch colour of the chosen Colour option, else the art's own colour param.
 *
 * Examples:
 *     choiceColour({options: [{name: "Colour", values: [{id: "moss", swatch: "#5a6b3c"}]}], art: {params: {}}}, {Colour: "moss"})  // "#5a6b3c"
 */
export function choiceColour(product, choice) {
  const colour = product.options.find(option => option.name === "Colour");
  return colour?.values.find(value => value.id === choice?.Colour)?.swatch ?? colour?.values[0]?.swatch ?? product.art.params.colour ?? null;
}

/**
 * Pure function. Human label of a choice: "Moss · M".
 *
 * Examples:
 *     choiceLabel({options: [{name: "Colour", values: [{id: "moss", label: "Moss"}]}]}, {Colour: "moss"})  // "Moss"
 */
export function choiceLabel(product, choice) {
  return product.options.map(option => option.values.find(value => value.id === choice[option.name])?.label ?? "?").join(" · ");
}

/**
 * Pure function. Average rating and count of a product's reviews.
 *
 * Examples:
 *     ratingOf({reviews: [{rating: 5}, {rating: 4}]})  // {average: 4.5, count: 2}
 *     ratingOf({reviews: []})  // {average: 0, count: 0}
 */
export function ratingOf(product) {
  const count = product.reviews.length;
  return {average: count ? product.reviews.reduce((sum, review) => sum + review.rating, 0) / count : 0, count};
}

/**
 * Pure function. Throws an Error naming the first problem in a store, so a bad catalogue file fails loudly.
 *
 * Args:
 *     store (Store): Store to check
 *
 * Returns:
 *     Store: the same store, when valid
 *
 * Examples:
 *     validateStore({id: "x"})  // throws Error('Store "x": missing "name"')
 */
export function validateStore(store) {
  const need = (object, keys, where) => keys.forEach(key => { if (object[key] === undefined) throw new Error(`${where}: missing "${key}"`); });
  need(store, ["id", "name", "short", "tagline", "about", "family", "hero", "categories", "facets", "promos", "freeShippingOver", "products"], `Store "${store.id}"`);
  const ids = new Set();
  for (const product of store.products) {
    const where = `Store "${store.id}", product "${product.id}"`;
    need(product, ["id", "name", "brand", "category", "tags", "price", "compareAt", "summary", "description", "features", "specs", "attrs", "options", "stock", "weight", "art", "model", "images", "reviews", "badges", "added"], where);
    if (ids.has(product.id)) throw new Error(`${where}: duplicate id`);
    ids.add(product.id);
    if (!store.categories.includes(product.category)) throw new Error(`${where}: category "${product.category}" is not in the store's categories`);
    for (const key of allVariantKeys(product)) if (typeof product.stock[key] !== "number") throw new Error(`${where}: no stock number for variant "${key}"`);
    for (const review of product.reviews) if (!(review.rating >= 1 && review.rating <= 5)) throw new Error(`${where}: review rating ${review.rating} is not 1..5`);
  }
  return store;
}
