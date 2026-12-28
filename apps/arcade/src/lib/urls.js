/**
 * Query. Absolute URL of a file shipped with the site (relative to the page, so it works from any subfolder).
 *
 * @param {string} path - e.g. "games/gemcraft/htdocs/x.swf"
 * @returns {string}
 *
 * @example gameUrl("covers/a.jpg") // "https://host/arcade/covers/a.jpg" (page at https://host/arcade/)
 */
export const gameUrl = path => new URL(path, document.baseURI).href;
