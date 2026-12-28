/** Narrations for the wild places (wild/): one `wild:<type>` entry each, from wild/text.js. */
import {plan} from "./registry.js";
import {WILD_LINES} from "../wild/text.js";

for (const [key, lines] of Object.entries(WILD_LINES)) plan(`wild:${key}`, lines);
