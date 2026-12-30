// Frontier iteration registry: one line per iteration. The harness, story detectors and debug panel pick an iteration from here by id.
// Deleting an iteration = delete its folder and its line.
import {v1} from "./v1/index.js";
import {v2} from "./v2/index.js";
import {v3} from "./v3/index.js";
import {v4} from "./v4/index.js";
import {v5} from "./v5/index.js";
import {v6} from "./v6/index.js";
import {v7} from "./v7/index.js";
import {v8} from "./v8/index.js";
import {v9} from "./v9/index.js";

/** All Frontier sim iterations by id (each follows ./adapter.js). */
export const iterations = {v1, v2, v3, v4, v5, v6, v7, v8, v9};
