/**
 * The work round of a workshop trade on the rig, shared by every trade: one live step per working stretch that starts at the tool post by the workshop door and then follows the sim
 * (shopcrew.js shopAt). A trade module calls `registerShop(trade)` once at import; workrounds.js imports the module so that runs.
 * Every duration here is invented and not approved by owner.
 */
import {registerRound} from "./roundregistry.js";
import {registerTrade, SHOP_ACT} from "./shoptrades.js";
import {LIVE_STEP_SECONDS} from "./woodround.js";

/**
 * Pure function. The round of a worker of a workshop trade: one step that begins at the post and then lives by the crew (shopcrew.js).
 * @param {string} job @param {{shop: {view: {startOf: Function, shopAt: Function}, town: number}, field: {lot: object, turn: number}}} sites - runtime.sitesOf(town) with schedule.js's field
 * @param {{id: number}} person @returns {object} round (workrounds.js shape); carryOut is null
 * @example shopRound("smith", {shop: {town: 0, view: {startOf: () => ({stand: [1, 2], face: [3, 2]}), shopAt: () => ({})}}, field: {lot: {}, turn: 0}}, {id: 5}).morning.loop[0].act // "shop:smith"
 */
export function shopRound(job, sites, person) {
  const {shop, field} = sites, start = shop.view.startOf(job, shop.town, field.lot, field.turn);
  const loop = [{at: start.stand, face: start.face, act: SHOP_ACT + job, dur: LIVE_STEP_SECONDS, carry: null, live: (k, left) => shop.view.shopAt(job, person.id, shop.town, field.lot, field.turn, k, left)}];
  return {carryOut: null, morning: {pre: [], loop}, afternoon: {pre: [], loop}};
}

/** Command. Registers a workshop trade and its round (mutates the module registries). @param {{job: string}} trade */
export function registerShop(trade) {
  registerTrade(trade);
  registerRound(trade.job, (person, slot, sites) => sites.shop && sites.field?.lot ? shopRound(trade.job, sites, person) : null);
}
