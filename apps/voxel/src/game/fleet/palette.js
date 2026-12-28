/** Block colours of a plane by team: the body, the wings, and the marking (fin, nose, wingtips). Friends are slate and blue, raiders olive, tan and red. */
import {ID} from "../blocks.js";

export const PALETTE = {
  player: {body: ID.hull_plate, wing: ID.hull_dark, mark: ID.concrete_blue},
  ally: {body: ID.hull_plate, wing: ID.hull_dark, mark: ID.concrete_green},
  enemy: {body: ID.hull_olive, wing: ID.hull_tan, mark: ID.concrete_red},
};
