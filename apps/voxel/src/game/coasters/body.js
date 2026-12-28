/**
 * Great coasters, the body of the train (pure): how far the cart and the rails reach from the track's points, which the supports, the tunnels and the tests keep clear.
 * A Track's points are the path of the cart. On an inverted coaster (style `inverted`) the rails are HANG blocks over that path along the up vector (the cart hangs
 * under them, and in a loop or a roll the rails stay on the side of the rider's head), and a beam runs HANG_BEAM over the rails, which the gantries hold.
 */
import {BODY} from "../themepark/coaster.js";

/** Inverted style: blocks from the cart's path to the rails (the rider's eye is rails/seat.js EYE_HEIGHT over the path, under the rails), and from the rails to the beam over them. */
export const HANG = 2.2, HANG_BEAM = 1;

/** Pure function. How far the body of the train reaches along the up vector over the track's point, in blocks. @example bodyUp("inverted") // 2.25 @example bodyUp("ridge") // 1.2 */
export const bodyUp = style => style === "inverted" ? HANG + 0.05 : BODY.over;

/** Pure function. The distance from the cart's path to its rails: HANG for an inverted coaster, 0 for the others. @example railHang("inverted") // 2.2 */
export const railHang = style => style === "inverted" ? HANG : 0;
