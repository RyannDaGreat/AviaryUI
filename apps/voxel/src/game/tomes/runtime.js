/**
 * The books you can take out: reading a book in the pack. Books come from shelves (shelves/: a shelf is
 * a container that holds books by the place it stands in), shops and traders. A book in the pack opens when used (interact.js), the hand
 * model opening on its hinge (ages/manager.js `beginReading`) and the reading screen (ui/Tome.svelte) coming up.
 */
import {ITEM, items, recipes} from "../items.js";
import {TOMES, tomeById, KINDS} from "./catalog.js";
import {pagesOf} from "./pages.js";

/** Query. Item key to display name, for the recipe books. */
const nameOf = key => items[ITEM[key]].name;

export class Tomes {
  /** @param {object} g - the game */
  constructor(g) { this.g = g; }

  /** Command. Reads a book of the pack: the hand book opens and the reading screen comes up. */
  read(id) {
    const p = this.g.player.body;
    this.g.ages.beginReading({tome: id}, null, [p.x, p.y, p.z]);
  }

  /** Command. The reader turned a page (1 forward, -1 back): the hand book turns a leaf. */
  turned(dir) { this.g.ages.pageTurned(dir); }

  /** Query. The pages of a book now: recipe books are written from the recipe table as it is. @returns {{title: string, lines: string[]}[]} */
  pages(id) { return pagesOf(tomeById(id), recipes, nameOf); }
}

export {TOMES, KINDS};
