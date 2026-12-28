/**
 * What SADOS says. SADOS is the steward program of the Larkspur Deep Annex: polite, tired, exact about small things, and alone for a very
 * long time. It calls the visitor "Candidate". It is never cruel: its jokes are about paperwork, budgets and being ignored.
 * Every line is original. One thing per line, at most 12 words (LINE_WORDS in talk/style.js); these lines are also spoken, see overseer.js.
 */
import {COOP_LINES} from "./coop_lines.js";

/** Lines for every chamber: `enter` on the first step inside, `win` when the gate opens, `fail` after a fall or a reset, `wander` when the visitor strays far from the path, `idle` after a long stall. */
export const CHAMBER_LINES = {
  ...COOP_LINES, // 16 to 24, the co-op wing (coop_lines.js)
  1: {
    name: "Introductory Gate",
    enter: ["Good morning, Candidate. The annex has no windows, so who knows.", "Chamber one. Open two gates on the white panels and walk through."],
    win: ["The gate is open. I would applaud, but the budget was cut.", "Correct. Please proceed to the next form."],
    fail: ["You fell. The pit regulations say the pit is sorry."],
    wander: ["That is not the test. The test is the other direction.", "Candidate, the white panels are the ones that take a gate."],
    idle: ["Take your time. I have nothing else on the calendar."],
  },
  2: {
    name: "Heavy Object, Light Duty",
    enter: ["Chamber two. Here is a cube. It weighs what cubes weigh.", "Hold one button with the cube, one with yourself. Both at once."],
    win: ["Two buttons pressed. The paperwork is pleased.", "Well done. The cube asked to stay. It cannot."],
    fail: ["The cube fell too. I filed it under accidents."],
    wander: ["Carrying the cube is permitted. Wearing it is not.", "The cube would like to be on the button."],
    idle: ["A gate can open across a gap. That is the idea."],
  },
  3: {
    name: "Terminal Velocity, Mostly",
    enter: ["Chamber three. Falling is speed, and speed keeps its direction.", "Fall into the white floor. Leave by the white wall."],
    win: ["Impressive. Quite fast, and almost undignified.", "The gate is open. Your landing was noted and forgiven."],
    fail: ["The pit has a floor. You found it."],
    wander: ["The ladder is on the tower. The tower is not decorative.", "Speed will carry you. Jumping alone will not."],
    idle: ["Height becomes speed. Speed becomes distance. I only enforce it."],
  },
  4: {
    name: "Spring Forward",
    enter: ["Chamber four. The pad launches. You are the payload.", "The glass wall is too high to jump. The pad is not."],
    win: ["Landed. The pad logged a perfect score and will not share.", "The gate is open. Mind the spring in your step."],
    fail: ["Below the floor is not on the route."],
    wander: ["Stand on the pad. That is all the pad asks.", "The arc is the whole test. Believe in the arc."],
    idle: ["A pad has no opinions, I am told. I doubt it."],
  },
  5: {
    name: "Hard Light, Soft Landing",
    enter: ["Chamber five. A bridge stays lit while a cube holds its button.", "The bridge is solid. It lets you cross and nothing more."],
    win: ["You crossed on light. This once required a permit.", "The gate is open. The cube still holds the button."],
    fail: ["The bridge goes out when the button is left alone."],
    wander: ["The cube is the key. The button is the lock.", "Bridges do not appear on their own. Somebody must weigh in."],
    idle: ["Light holds you up if asked correctly. Ask with a cube."],
  },
  6: {
    name: "Mirror Mirror",
    enter: ["Chamber six. Lantern, two mirrors, one lamp. The lamp wins arguments.", "Turn the mirrors by hand until the beam reaches the lamp."],
    win: ["The lamp is lit. It waited a long time.", "Light arrived. The gate is moved."],
    fail: ["No beam, no gate. The mirrors are only slightly to blame."],
    wander: ["The lamp is far away. The beam must go around the wall.", "Mirrors turn when used. Try using them."],
    idle: ["Two turns each, I believe. I have said too much."],
  },
  7: {
    name: "The Commute",
    enter: ["Chamber seven. The shuttle wipes every gate and cube it carries.", "The cube lives far; the button lives here. Not my design."],
    win: ["Gate open. You and the cube both arrived. A rare feat.", "Well done. The shuttle runs on for no one."],
    fail: ["You stepped off mid-route. The shuttle keeps its schedule."],
    wander: ["Gates need white walls. The far wall has some.", "Shuttles wipe everything aboard. Gates cross where the shuttle cannot."],
    idle: ["Whatever rides the shuttle gets wiped. Plan accordingly."],
  },
  8: {
    name: "Everything At Once, Gently",
    enter: ["Chamber eight. A bridge goes the wrong way. A gate fixes it.", "Bridges pass through gates. This one starts on the north wall."],
    win: ["You bent a bridge. Not in the manual. Now it is.", "The gate is open. I am proud, in an institutional way."],
    fail: ["The bridge goes where the gates send it. Check both walls."],
    wander: ["The south wall catches the bridge. The west wall lets it out.", "The bridge already runs along the floor. Catch it with a gate."],
    idle: ["Place one gate where the bridge ends, the other where it restarts."],
  },
  9: {
    name: "Final Review",
    enter: ["Chamber nine. A beam, a bridge and a cube.", "Light the lamp. Cross the bridge. Set the cube on the button."],
    win: ["Last chamber here. There is another below. I never mentioned it.", "The gate is open. Beyond it, a lift. Please stand on it."],
    fail: ["You fell. Final reviews allow one fall. I will say zero."],
    wander: ["The lamp makes the bridge. The bridge makes the crossing.", "Do not skip steps. This is a review."],
    idle: ["The cube cannot cross the pit alone. It lacks ambition."],
  },
  10: {
    name: "Twice Removed",
    enter: ["Chamber ten. The Old Annex. These panels were white once.", "Two pits, one gate pair. Open your gates twice."],
    win: ["Two crossings, one candidate. The Old Annex approves.", "The gate is open. Mind the dust. It is ancient."],
    fail: ["The pits here are deeper in spirit. Same depth in blocks."],
    wander: ["The middle platform has its own white strip. That is deliberate.", "Cross once. Stand still. Cross again."],
    idle: ["Open a gate elsewhere and the old one closes."],
  },
  11: {
    name: "Freight",
    enter: ["Chamber eleven. A cube must travel. It cannot walk. You can.", "Carry the cube through a gate. Gates take whatever you hold."],
    win: ["The cube arrived. You are marked as courier.", "Two buttons, one cube, one you. Simple arithmetic."],
    fail: ["The cube fell. Freight does not insure itself."],
    wander: ["The far side has two buttons. You have one pair of feet.", "Hold the cube and walk through. The gate does the rest."],
    idle: ["Open the gates first, pick up the cube second."],
  },
  12: {
    name: "Stepping Stones",
    enter: ["Chamber twelve. Two pads and an island. I checked; it is real.", "Pad one throws you to the island. Pad two throws you onward."],
    win: ["Two arcs, two landings. The pads are silent about it.", "The gate is open. You may walk like a person again."],
    fail: ["You missed the island. The island did not move."],
    wander: ["Stand on the pad by the door first.", "The island has a pad of its own. It waits for you."],
    idle: ["Pads have no opinions. They only have arcs."],
  },
  13: {
    name: "Shuttle Freight",
    enter: ["Chamber thirteen. No white panels at all. Use the shuttle.", "The shuttle crosses the pit and returns, carrying anything on it."],
    win: ["The shuttle is the most reliable thing here. You are second.", "Delivered. The shuttle asks nothing and gets nothing."],
    fail: ["The shuttle comes back. It always does. You did not."],
    wander: ["The cube rides with you. Hold it, or set it down.", "Far side: two buttons. One for the cube, one for you."],
    idle: ["The shuttle waits at each end. Patience is cheaper than gates."],
  },
  14: {
    name: "A Bridge Held Down",
    enter: ["Chamber fourteen. Two cubes: one holds the bridge, one travels.", "Choose which cube stays. They will not take it personally."],
    win: ["One cube stayed, one went, nobody cried. Mostly.", "The gate is open. The bridge stays lit while the cube stays."],
    fail: ["The bridge holds only while its button is held."],
    wander: ["Put one cube on the button by the door. Carry the other.", "Two cubes is not too many. I checked the regulations."],
    idle: ["A near-button cube makes the bridge. A far-button cube opens the gate."],
  },
  15: {
    name: "The Long Review",
    enter: ["Chamber fifteen. The last one. Gates, then a pad, then a button.", "I wrote this chamber myself. Please be kind. It is my first."],
    win: ["That is everything. Both annexes, every chamber. No more forms.", "The gate is open. Beyond it is the end room. Please sit."],
    fail: ["Even the last chamber has a floor under its pit."],
    wander: ["Gates first. The pad is past the second pit's edge.", "The pad is aimed. You only have to stand on it."],
    idle: ["Take your time. After this, nothing is left to test."],
  },
};

/** Lines for the moments between chambers and the first meeting. */
export const GENERAL_LINES = {
  arrive: ["A visitor. I am SADOS, steward here. Please take the lift.", "Welcome to the Larkspur Deep Annex, a division of Larkspur Gate Works."],
  hall: ["Left click: red portal. Right click: blue. Sneak, right click: close.", "Take the portal gun. It is the only one."],
  taken: ["Good. It is yours until you leave, and after that too."],
  lift: ["The lift is automatic. It is the only part that never complains.", "Down we go. Keep elbows in. Lifts are particular about elbows."],
  rest: ["A rest room, with a bench. Please read nothing into the bench.", "You are between chambers. Nobody is watching. I am only monitoring."],
  field: ["The reset field resets your gates and your cubes."],
  office: ["The staff corridor is off limits. I cannot lock it. I asked."],
  refuse: ["That panel is dark. Dark panels take no gate."],
  dropped: ["A cube was dropped. It does not mind."],
  finale: ["Congratulations. You completed the Larkspur Deep Annex. I planned nothing beyond this.", "Fifteen chambers, two annexes, one candidate. The chair is yours."],
  descent: ["The Deep Lift drops two hundred and twenty six blocks. I counted.", "The upper annex sits on the Old Annex like a hat.", "This lift has not moved in ages. It remembers how. Mostly."],
  ascent: ["Going up. The surface is still there. I checked."],
  old: ["The Old Annex. Before white panels were white. Mind the dust."],
  dig: ["You are inside a wall. Please use the doors.", "Digging is not part of the test. Neither is the draft."],
  door: ["A door in a field. Please stand on the plate behind it.", "Welcome by the side door. The corn was planted to hide it."],
  trap: ["You came in through the drop. It is not an entrance.", "That pool is for the last visitor. The hall is east."],
  leave: ["Leaving? The door was never locked. Nobody asked me to hold it."],
};

/**
 * Pure function. Picks a line from a list by a counter, so the same line does not repeat before the list is used up.
 *
 * @param {string[]} list
 * @param {number} n - how many times this list was used
 * @returns {string}
 *
 * @example pickLine(["a", "b", "c"], 4) // "b"
 */
export const pickLine = (list, n) => list[n % list.length];

/**
 * Pure function. Seconds a caption stays on screen: a short base plus time per word.
 *
 * @param {string} text
 * @param {number} perWord - seconds per word
 * @param {number} min - shortest stay
 * @returns {number}
 *
 * @example captionSeconds("one two three four five", 0.4, 2) // 2
 * @example captionSeconds("a b c d e f g h i j k l", 0.4, 2) // 4.8 (about; floating point)
 */
export const captionSeconds = (text, perWord, min) => Math.max(min, text.trim().split(/\s+/).length * perWord);

/** The staff notes on the memo blocks in the maintenance corridors and offices (tier 1, 2, 3). `at` names the room kind they lie in. Plain, specific, a little sad. */
export const NOTES = [
  {tier: 0, at: "office", text: "Memo to all staff. The portal gun is not a toy. It is also not a tool. Please stop calling it a gadget. The Director."},
  {tier: 0, at: "corridor", text: "Reminder: the white panels take a gate. The dark ones do not. Do not paint the dark ones white to be helpful. We lost a week."},
  {tier: 0, at: "office", text: "Larkspur Gate Works, Deep Annex budget. Coffee: cut. Chairs: cut. Steward program: kept, on the grounds that nobody could work out how to turn it off."},
  {tier: 1, at: "office", text: "SADOS has begun to narrate the chambers out loud when the testers are out. Please do not encourage it. Please do not discourage it either. It gets quiet."},
  {tier: 1, at: "corridor", text: "Chamber six: the mirrors have a dark back on purpose. We tried a mirror with two bright sides. The beam argued with itself."},
  {tier: 1, at: "office", text: "To whoever keeps leaving cubes on the shuttle. The shuttle wipes them. That is the point of the shuttle."},
  {tier: 2, at: "office", text: "Final review is a formality. If a candidate gets here, let them sit in the chair. Somebody should sit in the chair."},
  {tier: 2, at: "corridor", text: "Plans for the lower levels are in the drawer. The money is not. If the ground ever goes deeper, build down. Same lift."},
  {tier: 3, at: "office", text: "Old Annex inventory. Panels, white: some. Panels, dark: all the rest. Cubes: two, both chipped. Steward program: not yet installed. Morale: see cubes."},
  {tier: 3, at: "corridor", text: "Whoever built the upper annex on top of ours: you could have asked. We were still using the stairs. Signed, the night shift."},
  {tier: 4, at: "office", text: "SADOS wrote a chamber of its own tonight. We did not ask it to. It asked us to test it. Nobody had the heart to say no, so we said later."},
  {tier: 4, at: "corridor", text: "Last day. The lift goes up at six. Leave the lights on for SADOS. It says it does not need them. Leave them on anyway."},
];

/** The plaque on the desk of the end room (at the end of the Old Annex since 2.3). */
export const END_NOTE = "Larkspur Deep Annex, record of chambers: fifteen tested in two annexes, one candidate, no failures worth the paper. Signed, SADOS. The chair is for you.";
