/**
 * Narration for the test facility, in the inspect registry (inspect/registry.js): the blocks of the annex, and the staff notes (each memo
 * block says its own text, read from the plan by cell through `game.testlab.noteAt`).
 */
import {block, where} from "../inspect/registry.js";
import {NOTES, END_NOTE} from "./lines.js";

block("lab_panel_white", ["A white panel. It is the only kind that takes a gate."]);
block("lab_panel_dark", ["A dark panel. It has been told no, and it has taken the instruction personally."]);
block(/^lab_floor/, ["A floor plate, scuffed by nobody for a very long time."]);
block("lab_ceiling", ["A ceiling plate. It holds up the earth and does not ask for thanks."]);
block("lab_light", ["A flat lamp that has never once been switched off."]);
block("lab_hazard", ["Yellow and black stripes. The universal sign for do not."]);
block("lab_glass", ["Thick glass. Someone used to stand behind it, taking notes."]);
block("lab_frost", ["Frosted glass. It hides a desk that is not very tidy."]);
block("lab_grate", ["A steel grate. Light goes through it. Nothing else is allowed to."]);
block(/^lab_button/, ["A floor button. It wants weight on it, not opinions."]);
block("lab_pad", ["A launch pad. It throws you with great care."]);
block("lab_gate", ["Bars of light. They know when you have done the chamber."]);
block("lab_field", ["A reset field. It wipes your gates and cubes, and only those."]);
block("lab_bridge", ["Hard light, as flat as a table and as polite."]);
block("lab_node", ["A bridge emitter. It points where it points."]);
block("lab_hatch", ["A cube hatch. It has handed out one cube and never held it against anyone."]);
block("lab_case", ["A glass case with a Portal Gun in it. Right click to take it."]);
block("lab_lift", ["A lift plate with yellow edges. Stand on it and wait a moment."]);
block("lab_cube", ["A test cube. It is heavy, loyal and does not take offence."]);
block(/^lab_num/, ["The number of a chamber, in orange, in case you lose count."]);
block("corn_stalk", ["Corn, taller than you. A whole field of it hides one door."]);
block("corn_top", ["The tassel of a corn plant, and a cob nobody will pick."]);
block("lab_weeds", ["A mat of weeds. It looks like ground. It is not ground."]);

/** One narration per staff note: the memo block under the crosshair is matched to its text by cell. */
[...NOTES.map(n => n.text), END_NOTE].forEach((text, i) => where(`lab_note_${i}`, (t, g) => g.testlab?.noteAt(t.x, t.y, t.z) === text, [text]));
