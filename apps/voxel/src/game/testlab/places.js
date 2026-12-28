/**
 * Places rows of the test facility's chambers: one row per chamber (1 to 24, with how many players it is for) and one per co-op lobby, each
 * arriving at the nearest annex that has it, at the chamber's door looking in. places.js registers them in the group "Test chambers".
 */
import {searchPlans} from "../places.js";
import {CHAMBER_LINES} from "./lines.js";
import {COOP_ROWS} from "./coop.js";

/** Group of the rows in the Places menu, and the Places time of day (the annex has no windows; daylight only matters on the way out). */
const GROUP = "Test chambers", TIME = 0.3;
/** Every chamber number, in order (1-15 on the tiers, 16-24 in the co-op wing). */
const NUMBERS = Object.keys(CHAMBER_LINES).map(Number).sort((a, b) => a - b);

/**
 * Pure function. The words for how many players a chamber is for.
 *
 * @example playersText(1) // "1 player"
 * @example playersText(3) // "3 players"
 */
export const playersText = n => n === 1 ? "1 player" : `${n} players`;

/**
 * Pure function. A chamber's standing spot: its start cell, facing into the chamber (the chamber runs east when `dir` is 1, west when -1;
 * yaw 0 looks toward -z, so east is -pi/2).
 *
 * @param {{start: number[], dir: number}} ch - plan.js chamber
 * @returns {{x: number, y: number, z: number, yaw: number, pitch: number, exact: boolean}}
 *
 * @example chamberSpot({start: [10.5, 32, 4.5], dir: 1}).yaw // -Math.PI / 2
 */
export const chamberSpot = ch => ({x: ch.start[0], y: ch.start[1], z: ch.start[2], yaw: -ch.dir * Math.PI / 2, pitch: 0, exact: true});

/** Players of each co-op chamber, by number. */
const PLAYERS = Object.fromEntries(COOP_ROWS.flatMap(r => r.chambers));

export const LAB_PLACES = [
  ...NUMBERS.map(n => ({
    id: `testlab:chamber:${n}`, label: `Chamber ${n}: ${CHAMBER_LINES[n].name} (${playersText(PLAYERS[n] ?? 1)})`, group: GROUP, time: TIME,
    blurb: n <= 15 ? `Test chamber ${n} of the Larkspur Deep Annex.` : `Chamber ${n} of the co-op wing, for ${playersText(PLAYERS[n])}.`,
    locate: function* (gen, from) {
      const plan = yield* searchPlans(gen, "testlab", from, p => p.lab.chambers.some(c => c.n === n));
      return plan && chamberSpot(plan.lab.chambers.find(c => c.n === n));
    },
  })),
  ...COOP_ROWS.map((row, i) => {
    const players = Math.max(...row.chambers.map(([, p]) => p)), first = row.chambers[0][0], last = row.chambers.at(-1)[0];
    return {
      id: `testlab:lobby:${i}`, label: `Co-op lobby ${i + 1}: chambers ${first} to ${last}`, group: GROUP, time: TIME,
      blurb: `The lobby of a row of the co-op wing: ${playersText(players)}, a Portal Gun case for each.`,
      locate: function* (gen, from) {
        const plan = yield* searchPlans(gen, "testlab", from, p => p.lab.coop);
        const room = plan?.lab.rooms.find(r => r.kind === "lobby" && r.tier === row.tier);
        return room && {x: (room.x0 + room.x1) / 2 + 0.5, y: room.y0, z: room.z1 - 1 + 0.5, yaw: 0, pitch: 0, exact: true};
      },
    };
  }),
];
