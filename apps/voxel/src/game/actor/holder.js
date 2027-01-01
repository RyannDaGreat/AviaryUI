/**
 * A villager using an item on a creature through the FARM's code (farm/runtime.js `use`), which was written for the player: it spends the item in the PLAYER's hand
 * (`g.mobs.hooks.consumeHeld`) and speaks to the player's screen (`g.say`). For the length of one call those two are pointed at the actor, then put back, so the very
 * same code runs and no line of it is copied.
 */

/**
 * Command. Runs `fn` with the game's "spend the held item" and "say" pointed at the actor: what the code spends comes out of the actor's hand (always, as creative
 * mode is the player's), what it says is collected. Both are put back afterwards, also when `fn` throws (the error goes on). Synchronous: nothing else runs meanwhile.
 *
 * @param {{mobs: {hooks: {consumeHeld: Function}}, say?: Function}} g - the game (or a stand-in with the same two seams)
 * @param {{spend: () => void}} actor
 * @param {() => any} fn
 * @returns {{result: any, said: string[]}}
 *
 * @example asHolder(g, actor, () => g.farm.use(hen, wheat, false)) // {result: true, said: ["Chicken: peckish"]}, one wheat gone from the actor's hand
 */
export function asHolder(g, actor, fn) {
  const hooks = g.mobs.hooks, spend = hooks.consumeHeld, said = [], own = Object.getOwnPropertyDescriptor(g, "say");
  hooks.consumeHeld = () => actor.spend();
  g.say = text => said.push(text);
  try {
    return {result: fn(), said};
  } finally {
    hooks.consumeHeld = spend;
    if (own) Object.defineProperty(g, "say", own); else delete g.say;
  }
}
