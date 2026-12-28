/**
 * Hash routing, so the static build works from any subfolder: "#/s/<store>/p/<product>?Colour=moss".
 * Routes: #/s/<store> catalogue · /p/<id> product · /cart · /checkout · /wishlist · /admin · #/orders[/<id>] · #/lab · #/gallery
 */

/**
 * Pure function. Split a location hash into path segments and query.
 *
 * Examples:
 *     parseHash("#/s/cairn/p/tent?Colour=moss")  // {path: ["s", "cairn", "p", "tent"], query: {Colour: "moss"}}
 *     parseHash("")  // {path: [], query: {}}
 */
export function parseHash(hash) {
  const [path, query = ""] = hash.replace(/^#/, "").split("?");
  return {path: path.split("/").filter(Boolean).map(decodeURIComponent), query: Object.fromEntries(new URLSearchParams(query))};
}

/**
 * Pure function. Build a hash from path segments and a query (empty values are dropped).
 *
 * Examples:
 *     href(["s", "cairn"], {q: "tent", cat: ""})  // "#/s/cairn?q=tent"
 */
export function href(path, query = {}) {
  const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value !== "" && value !== undefined && value !== null));
  const text = params.toString();
  return `#/${path.map(encodeURIComponent).join("/")}${text ? `?${text}` : ""}`;
}

export const route = $state(parseHash(location.hash));
addEventListener("hashchange", () => Object.assign(route, parseHash(location.hash)));

/** Command. Navigate to a route (adds a browser history entry). */
export function go(path, query = {}) {
  location.hash = href(path, query);
}

/** Command. Change the current route's query without a new history entry (filters, sort, search typing). */
export function replaceQuery(query) {
  history.replaceState(null, "", href(route.path, query));
  Object.assign(route, parseHash(location.hash));
}
