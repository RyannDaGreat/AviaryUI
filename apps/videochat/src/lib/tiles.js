/*
  Tiles: what the stage shows. One camera tile per person, and one screen tile for each person who shares a screen.
*/

/**
 * Pure function. The tiles for a list of participants: each person's camera tile, then their screen tile if they share.
 * A screen tile is called `<id>-screen`; the local person is 'self'.
 *
 * @param {{id: string, name: string, stream: object | null, screen: object | null, mic: boolean, cam: boolean, hand: boolean, blur: boolean, speaking: boolean}[]} participants
 * @returns {{id: string, owner: string, kind: 'camera' | 'screen', name: string, stream: object | null, self: boolean, mic: boolean, cam: boolean, hand: boolean, speaking: boolean}[]}
 *
 * @example buildTiles([{id: 'self', name: 'Me', stream: null, screen: null, mic: true, cam: true, hand: false, speaking: false}]).map(tile => tile.id) // ['self']
 * @example buildTiles([{id: 'a', name: 'Pip', stream: null, screen: {}, mic: true, cam: true, hand: false, speaking: false}]).map(tile => tile.id) // ['a', 'a-screen']
 */
export function buildTiles(participants) {
  return participants.flatMap(person => {
    const self = person.id === 'self';
    const camera = {id: person.id, owner: person.id, kind: 'camera', name: person.name, stream: person.stream, self, mic: person.mic, cam: person.cam, hand: person.hand, speaking: person.speaking};
    if (!person.screen) return [camera];
    const screen = {id: `${person.id}-screen`, owner: person.id, kind: 'screen', name: person.name, stream: person.screen, self, mic: true, cam: true, hand: false, speaking: false};
    return [camera, screen];
  });
}

/**
 * Pure function. Which tile is focused. A pinned tile wins; with 'none' nothing is focused; with no choice made the first
 * screen share is focused (everyone wants to see it large).
 *
 * @param {{id: string, kind: string}[]} tiles
 * @param {string | null} focus - the person's choice: a tile id, 'none', or null for automatic
 * @returns {number} index into tiles, or -1
 *
 * @example focusIndex([{id: 'a', kind: 'camera'}, {id: 'a-screen', kind: 'screen'}], null) // 1
 * @example focusIndex([{id: 'a', kind: 'camera'}, {id: 'a-screen', kind: 'screen'}], 'none') // -1
 * @example focusIndex([{id: 'a', kind: 'camera'}, {id: 'b', kind: 'camera'}], 'b') // 1
 * @example focusIndex([{id: 'a', kind: 'camera'}], 'gone') // -1
 */
export function focusIndex(tiles, focus) {
  if (focus === 'none') return -1;
  if (focus) return tiles.findIndex(tile => tile.id === focus);
  return tiles.findIndex(tile => tile.kind === 'screen');
}
