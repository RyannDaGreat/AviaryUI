/**
 * The size of the mine cart and where its rider sits and looks from, in blocks over the track point (the rail's top). One place for the numbers, so the mesh (cartmesh.js) and the
 * rider's camera (camera.js, runtime.js) agree: the eyes are the seat's height plus a head. Pure data.
 */

/** Body size [width, height, length]: the walls rise HEIGHT over the floor. The floor's centre is `FLOOR` over the track point, its thickness `FLOOR_THICK`. */
export const SIZE = [1.0, 0.55, 1.4], FLOOR = 0.12, FLOOR_THICK = 0.07;
/** The seat's cushion: thickness, and how far from the end wall (length) it reaches over the floor. */
export const CUSHION = 0.1, SEAT_DEPTH = 0.38;
/** The floor board is centred FLOOR_LIFT over `FLOOR` (the old mesh's value), so its top is FLOOR_TOP; the top of the cushion is the seat. */
export const FLOOR_LIFT = 0.05, FLOOR_TOP = FLOOR + FLOOR_LIFT + FLOOR_THICK / 2, SEAT_HEIGHT = FLOOR_TOP + CUSHION;
/** How far a seated rider's eyes are over the cushion (a head over the shoulders: 0.85 gives a view over the rim, which is 0.7 over the track point, without leaving the cart's room). */
export const HEAD_ABOVE_SEAT = 0.85;
/** The rider's eyes over the track point, along the cart's up. */
export const EYE_HEIGHT = SEAT_HEIGHT + HEAD_ABOVE_SEAT;
