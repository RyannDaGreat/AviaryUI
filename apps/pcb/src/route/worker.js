/**
 * Web worker that runs the autorouter off the main thread, so the page stays alive while a hard board routes.
 * Message in: {board, custom, options}. Message out: {result} or {error: string}.
 */
import {autoroute} from "./autorouter.js";
import {placedPads} from "../core/board.js";
import {fillZones} from "../core/zones.js";

/** Command. Route the board in the message and post back the tracks and vias found. */
self.onmessage = ({data: {board, custom, options}}) => {
  const pads = placedPads(board, custom);
  const fills = board.zones.length ? fillZones(board, pads) : [];
  self.postMessage({result: autoroute(board, custom, {...options, pads, fills})});
};
