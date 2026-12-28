/**
 * Who a Buddy that is out fights (the assist rule; runtime.js `tend` asks it every step).
 *
 * The rules, in order:
 *  1. A Buddy you told to wait fights nothing (it waits, even when it is hit).
 *  2. It fights what you hit last: a blow of yours (sword, fist, arrow, gun, thrown thing) names its target.
 *  3. Otherwise it keeps the creature it already fights, while that one is alive and within the leash of you.
 *  4. Otherwise it guards you: the nearest creature that fights it or is hostile near you.
 * The Buddy runs to the target from wherever it is (it teleports to you past 40 blocks); a target farther than the leash from you is let go.
 */

/**
 * Pure function. Picks the creature a Buddy fights this step.
 *
 * @param {object} o
 * @param {boolean} o.stay - the Buddy was told to wait
 * @param {object|null} o.order - the creature its owner hit last
 * @param {object|null} o.current - the creature it fought last step
 * @param {function(object|null): boolean} o.fair - whether a creature is still a fair target (alive, free, near the owner)
 * @param {function(): object|null} o.threat - finds the nearest threat; called only when order and current are no use (it searches the creature grid)
 * @returns {object|null}
 *
 * @example chooseTarget({stay: false, order: zombie, current: bat, fair: () => true, threat: () => rat}) // zombie (what you hit wins)
 * @example chooseTarget({stay: false, order: null, current: null, fair: () => true, threat: () => rat}) // rat (guarding you)
 * @example chooseTarget({stay: true, order: zombie, current: null, fair: () => true, threat: () => rat}) // null (told to wait)
 */
export const chooseTarget = ({stay, order, current, fair, threat}) => stay ? null : [order, current].find(fair) ?? threat();
