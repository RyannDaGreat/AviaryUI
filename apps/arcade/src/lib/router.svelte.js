// Hash routing (works on GitHub Pages in a subfolder). Routes: #/ (library, with ?q=&genre=&decade=&sort=&fav=1&demo=), #/play/<id>, #/demo/<id>, #/archive, #/open.

export const route = $state({name: "library", id: null, params: new URLSearchParams()});

/**
 * Pure function. Parses a location hash into a route.
 *
 * @param {string} hash - e.g. "#/play/gemcraft" or "#/?genre=Puzzle"
 * @returns {{name: string, id: string|null, params: URLSearchParams}}
 *
 * @example parseHash("#/play/gemcraft") // {name: "play", id: "gemcraft", params: URLSearchParams {}}
 * @example parseHash("#/?genre=Puzzle").params.get("genre") // "Puzzle"
 * @example parseHash("").name // "library"
 */
export function parseHash(hash) {
  const [path, query = ""] = hash.replace(/^#\/?/, "").split("?");
  const [name, id = null] = path.split("/");
  return {name: name || "library", id: id ? decodeURIComponent(id) : null, params: new URLSearchParams(query)};
}

/** Command. Copies the current location hash into `route`. */
export function sync() { Object.assign(route, parseHash(location.hash)); }

/** Pure function. The hash for a route. @example hashFor("play", "gemcraft") // "#/play/gemcraft" */
export function hashFor(name, id = null, params = null) {
  const query = params && [...params].length ? `?${params}` : "";
  return `#/${name === "library" ? "" : name}${id ? `${name === "library" ? "" : "/"}${encodeURIComponent(id)}` : ""}${query}`;
}

/** Command. Goes to a route (adds a history entry). */
export function go(name, id = null, params = null) { location.hash = hashFor(name, id, params); }

/** Command. Rewrites the current hash without adding a history entry and without re-parsing (filters in the library). */
export function replaceParams(params) {
  const next = hashFor(route.name, route.id, params);
  if (next !== location.hash) history.replaceState(null, "", next || "#/");
}

addEventListener("hashchange", sync);
sync();
