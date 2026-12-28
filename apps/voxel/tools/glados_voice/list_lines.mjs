// Prints the table of every spoken line of the test facility as JSON: [{id, text, speech}]. Used by render.py (no arguments).
import {lineTable} from "../../src/game/testlab/voice_lines.js";

console.log(JSON.stringify(lineTable()));
