/**
 * Lazy loaders of the scored pieces (score.js) by id, next to the converted pieces of `pieces/index.js` (whose ids are Mutopia numbers; a score's
 * id is a name, so the two never meet). `LOADERS` is what the engine and the tests ask.
 */
import {PIECE_LOADERS} from "../pieces/index.js";

export const SCORE_LOADERS = {
  clair: () => import("./clair_de_lune.js"),
};

/** Every piece loader, converted and scored. */
export const LOADERS = {...PIECE_LOADERS, ...SCORE_LOADERS};
