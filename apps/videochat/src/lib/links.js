/*
  Links to a room. Pure helpers.
*/

/**
 * Pure function. The link to a room from the current page address: the same page, the room in the hash, extra URL
 * parameters added to the ones kept (relays, theme and family carry over so a second tab matches the first).
 *
 * @param {string} href - the current page address
 * @param {string} room - room name
 * @param {Object<string, string>} [extra] - parameters to add or replace
 * @param {string[]} [keep] - parameter names to carry over from the current address
 * @returns {string}
 *
 * @example roomLink('https://x.dev/call/?view=lobby', 'ice-nest-42') // "https://x.dev/call/#ice-nest-42"
 * @example roomLink('https://x.dev/call/?relays=wss://r', 'a b', {name: 'Tab 2', join: '1'}, ['relays']) // "https://x.dev/call/?relays=wss%3A%2F%2Fr&name=Tab+2&join=1#a%20b"
 */
export function roomLink(href, room, extra = {}, keep = []) {
  const url = new URL(href);
  const kept = new URLSearchParams();
  for (const name of keep) if (url.searchParams.has(name)) kept.set(name, url.searchParams.get(name));
  for (const [name, value] of Object.entries(extra)) kept.set(name, value);
  const query = kept.toString();
  return `${url.origin}${url.pathname}${query ? '?' + query : ''}#${encodeURIComponent(room)}`;
}
