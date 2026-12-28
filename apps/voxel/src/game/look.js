/**
 * The Look closer key (U). One action, one dispatcher, so nothing fires twice. Priority, first match wins:
 *   1. at a spaceship's helm                              hail a shuttle (space/index.js; the key does nothing else up there)
 *   2. a sign, board, plaque, shop front or finger post   the reading view
 *   3. a person or vehicle with words AND a guide entry   the Field Guide on that entry, with the words and a Read button
 *   4. a person or vehicle with words but no entry        the reading view
 *   5. otherwise                                          the Field Guide on the creature, the held item, or the block looked at
 */
import {ENTRIES} from "./summon/entries.js";

/** Pure function. The thing the crosshair reads, as the dispatcher sees it.
 * @typedef {{kind: "block"|"plane"|"mob"|"asm", entryId: string|null}} Aimed  entryId: Field Guide entry of a person or vehicle, else null */

/** Pure function. Guide entry id of the vehicle kind of an assembly (summon/entries.js), or null when it has no summon entry.
 * @example vehicleEntryId("tank") // "vehicle:tank"
 * @example vehicleEntryId("not_a_vehicle") // null
 */
export function vehicleEntryId(kind) {
  const e = ENTRIES.find(x => x.kind === kind && x.category !== "creature" && x.category !== "boat");
  return e ? `vehicle:${e.id}` : null;
}

/**
 * Pure function. What the Look closer key does.
 *
 * @param {{helm: boolean, aimed: Aimed|null, guideId: string|null}} ctx - helm: at a spaceship's helm; aimed: what the crosshair reads (signs/runtime.js); guideId: the guide entry of the creature, held item or block looked at
 * @returns {{act: "hail"}|{act: "read"}|{act: "guide", id: string, read: boolean}|{act: "none"}} read: the guide entry carries a Read button
 *
 * @example lookCloser({helm: true, aimed: {kind: "block", entryId: null}, guideId: "item:torch"}) // {act: "hail"}
 * @example lookCloser({helm: false, aimed: {kind: "plane", entryId: null}, guideId: "item:torch"}) // {act: "read"}
 * @example lookCloser({helm: false, aimed: {kind: "mob", entryId: "creature:gnome"}, guideId: "creature:gnome"}) // {act: "guide", id: "creature:gnome", read: true}
 * @example lookCloser({helm: false, aimed: {kind: "asm", entryId: null}, guideId: null}) // {act: "read"}
 * @example lookCloser({helm: false, aimed: null, guideId: "item:torch"}) // {act: "guide", id: "item:torch", read: false}
 * @example lookCloser({helm: false, aimed: null, guideId: null}) // {act: "none"}
 */
export function lookCloser({helm, aimed, guideId}) {
  if (helm) return {act: "hail"};
  if (aimed && (aimed.kind === "block" || aimed.kind === "plane" || !aimed.entryId)) return {act: "read"};
  if (aimed) return {act: "guide", id: aimed.entryId, read: true};
  return guideId ? {act: "guide", id: guideId, read: false} : {act: "none"};
}
