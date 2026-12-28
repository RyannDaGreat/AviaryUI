/**
 * Numbers of the elevator: how it moves, how long it waits, how the player aims at its buttons. Block keys of the family. Pure data.
 */

/** Block keys of the elevator family. The family tag (`elev`) of each block says what part it is. */
export const KEYS = {
  rail: "elevator_rail", car: "elevator_car", console: "elevator_console",
  door: "elevator_door", open: "elevator_door_open", openTop: "elevator_door_open_top",
};

/** Cab: the car floor plates, the consoles, the wall panels and ceiling cells (`trim`) and the rails of a mine cage (rails/pieces.js `cage_rail_<axis>`) that touch each other (6 neighbours) move together as one assembly. */
export const CAB_PARTS = ["car", "console", "cagerail", "trim"];
/** Doors: the closed door and its two open forms (an open door is a frame with a lintel on its top row). */
export const DOOR_PARTS = ["door", "open", "openTop"];

/** Car acceleration (blocks per second squared) and top speed (blocks per second). A five block floor takes about 2.1 s. */
export const ACCEL = 5.5, MAX_SPEED = 9;
/** Seconds the doors take to shut before the car leaves, and the car waits at a stop with its doors open before it goes to the next queued stop. */
export const DOORS_SHUT_SECONDS = 0.7, DWELL_SECONDS = 3;
/** Rows above the cab floor that a landing door covers at least (the cab's own height counts when it is taller). */
export const MIN_DOOR_ROWS = 2;
/** Height fraction of a console face at which the lower half (down) ends and the upper half (up) starts. */
export const UP_FROM = 0.4;
/** Horizontal reach (blocks) from a call console to the landing door it belongs to, and to the nearest rail of its shaft. */
export const DOOR_REACH = 2, RAIL_REACH = 5;
/** Kind of the assembly that carries a moving cab. */
export const ASSEMBLY_KIND = "elevator";
/** The one-line hint shown when a console finds no shaft. */
export const BUILD_HINT = "Build a shaft: stand rails beside a car of floor plates, put doors at each floor and a console in the car and by every door.";
