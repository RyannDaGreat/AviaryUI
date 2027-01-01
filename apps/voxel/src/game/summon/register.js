/**
 * Registers the spawn eggs in the item registry. Import it once, before the game starts (game.js does; so do the tests that read the registry).
 *
 * It is a module of its own, and not a line at the end of items.js, because the egg list is built from the creature registry (mobs.js), and mobs.js reaches items.js through the shops: items.js
 * importing it would be a cycle. Nothing else (but the elevator extras, below) adds items after items.js has run, so the eggs are the last items and their ids never move (tests/registry_ids.mjs checks it).
 * The items of the long and tall furniture (furniture/multi.js) follow the eggs, for the same reason.
 */
import {item, R, ITEM, recipes} from "../items.js";
import {blocks, ID} from "../blocks.js";
import {registerFurnitureMultiItems} from "../furniture/multi.js";
import {registerTardisItems, registerTardisLargeItem} from "../tardis/blocks.js";
import {DEPARTMENT_KEYS, kindOffers} from "../furniture/shops.js";
import {SHOPS} from "../trades.js";
import {reprice} from "../shops/offers.js";
import {registerSpawnEggs} from "./items.js";
import {LATE_EGGS, LATEST_EGGS, LAST_EGGS, NEWEST_EGGS} from "./late_eggs.js";
import {registerElevatorExtraItems} from "../elevator/blockdefs.js";
import {registerRodItems} from "../lightrods/blockdefs.js";
import {registerStormItems} from "../lightrods/stormdefs.js";
import {registerTomeItems} from "../tomes/items.js";
import {SHELF_TOMES, SPELLBOOKS} from "../tomes/catalog.js";
import {registerMagicItems} from "../magic/items.js";
import {registerShelfItems} from "../shelves/items.js";
import {registerGuideItems} from "../liminal/guide/items.js";
import {registerSurveyItems} from "../liminal/survey/items.js";
import {registerFlashlightItems} from "../flashlights/items.js";
import {registerCoinItems} from "../frontier/coins.js";
import {registerHusbandryItems} from "../farm/items.js";
import {registerLateSundryItems} from "../sundries/items.js";
import {registerKilnItems} from "../kilns/blockdefs.js";

registerSpawnEggs(item, e => !LATE_EGGS.has(e.key) && !LATEST_EGGS.has(e.key) && !LAST_EGGS.has(e.key) && !NEWEST_EGGS.has(e.key));

/* The items of the long and tall furniture (furniture/multi.js): after the eggs, because nothing may be added to items.js any more without moving the eggs. */
registerFurnitureMultiItems(item, R);
for (const shop of DEPARTMENT_KEYS) SHOPS[shop].sells.push(...reprice(kindOffers(shop))); // the Nookery sells them: trades.js had no such items when it priced its shops
registerElevatorExtraItems(item, recipes, ID, blocks, ITEM); // the elevator's wall panels, doors in four styles, buttons and lantern: items after the eggs, so no saved item id moves
registerSpawnEggs(item, e => LATE_EGGS.has(e.key)); // the eggs of newer kinds (late_eggs.js): after everything above, so no saved item id moves
registerTardisItems(item, ID, blocks); // the Tardis (tardis/blocks.js): last, so no recorded item id moves
registerRodItems(item, R, blocks); // the Lightning Rod and the Rod Pole (lightrods/blockdefs.js): last, so no recorded item id moves
registerStormItems(item, R, blocks); // the Storm Orb, Lab Coil and Lab Table (lightrods/stormdefs.js): last, so no recorded item id moves
registerSpawnEggs(item, e => LATEST_EGGS.has(e.key)); // the Patchwork Golem egg (late_eggs.js): after the storm items, so no recorded item id moves
registerTomeItems(item, SHELF_TOMES); // the books of the shelves (tomes/catalog.js after the first 18): after everything above, so no saved item id moves
registerShelfItems(item, R); // the Blank Book (shelves/items.js)
registerGuideItems(item);
registerFlashlightItems(item, R); // the flashlights and lamps (flashlights/): last, so no recorded item id moves
registerSurveyItems(item); // Amber Water, the Survey Reel and the Surveyor's Medal (liminal/survey/items.js): last, so no recorded item id moves // the Wanderer's Notebook (liminal/guide/items.js): last, so no recorded item id moves
registerTardisLargeItem(item); // the large Tardis (tardis/blocks.js): last (after every item above), so no recorded item id moves
registerSpawnEggs(item, e => LAST_EGGS.has(e.key)); // the Pool Guest egg (late_eggs.js): after every item above, so no recorded item id moves
registerSpawnEggs(item, e => NEWEST_EGGS.has(e.key)); // the Orc and Elf eggs (late_eggs.js): after the Pool Guest egg, so no recorded item id moves
registerMagicItems(item, R); // the Wand, the Staff and the Mana Potion (magic/items.js): last, so no recorded item id moves
registerTomeItems(item, SPELLBOOKS); // the spellbooks (tomes/catalog.js kind "spells"): after the magic items, so no recorded item id moves
registerCoinItems(item, R); // the Frontier's copper, silver and gold coins (frontier/coins.js): last, so no recorded item id moves
registerHusbandryItems(item, R); // the fertile egg, raw chicken and roast chicken (farm/items.js): last, so no recorded item id moves
registerLateSundryItems(item, blocks); // Trodden Sand (sundries/items.js): after every item above, so no recorded item id moves
registerKilnItems(item, R, blocks); // the Oven, Dough and Burnt Loaf (kilns/blockdefs.js): after every item above, so no recorded item id moves
