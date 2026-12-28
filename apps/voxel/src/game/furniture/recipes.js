/**
 * Bench recipes of every furniture piece (the `recipe` field of catalog.js). items.js calls `registerFurnitureRecipes(R)` after all other recipes.
 */
import {CATALOG} from "./catalog.js";

/**
 * Command. Adds one bench recipe per catalogue piece that has a recipe.
 *
 * @param {(out: string, n: number, ins: Array<[string, number]>, station?: string) => void} R - items.js recipe adder
 */
export function registerFurnitureRecipes(R) {
  for (const p of CATALOG) if (p.recipe) R(p.key, 1, p.recipe, "bench");
}
