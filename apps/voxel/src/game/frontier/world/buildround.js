/**
 * The work round of a builder. A builder has no workshop: when the town has work for them (a hole to mend, a house or the wall under way, a house to change), they go to the work and stay there for the
 * working day like any other worker out at their work: through the market leg, with a packed midday meal when the walk home and back would take longer than the meal (life.js isFar, packDay), and home in
 * the evening. The blocks themselves are carried to the place by crew.js, which borrows a builder who stands at the post; this round only says where the builder is, so the same rules of the day that hold
 * for every worker hold for the builders. Every number here is invented, not approved by owner.
 */
import {registerRound} from "./roundregistry.js";
import {LIVE_STEP_SECONDS} from "./woodround.js";

/**
 * Pure function. The round of a builder at their post by the work: stand there, facing the pile.
 *
 * @param {{stand: number[], face: number[]}} site - stand: [x, z] where the builder stands; face: [x, z] what they face (the pile)
 * @returns {{carryOut: null, morning: {pre: object[], loop: object[]}, afternoon: {pre: object[], loop: object[]}}} workrounds.js round shape; carryOut is null (nothing is carried away)
 * @example builderRound({stand: [3.5, 4.5], face: [6.5, 4.5]}).morning.loop[0].at // [3.5, 4.5]
 * @example builderRound({stand: [3.5, 4.5], face: [6.5, 4.5]}).afternoon.pre // []
 */
export function builderRound(site) {
  const loop = [{at: site.stand, face: site.face, act: null, dur: LIVE_STEP_SECONDS, carry: null}];
  return {carryOut: null, morning: {pre: [], loop}, afternoon: {pre: [], loop}};
}

registerRound("builder", (person, slot, sites) => {
  const site = sites.build?.(person.id);
  return site ? builderRound(site) : null;
});
