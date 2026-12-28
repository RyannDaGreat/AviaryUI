/**
 * Priority stops. The engine gives a player priority in every step; a person does not want to press Pass a dozen
 * times per turn, so priority is passed automatically unless the player could do something worth stopping for.
 */
import {legalActions} from '../engine/rules.js';

export const STOP_MODES = [
  {value: 'smart', label: 'Smart stops'},
  {value: 'all', label: 'Every step'},
];

/** Steps where a player with priority and an empty stack gets a stop, when they are the active player. */
const OWN_STOPS = new Set(['main1', 'main2']);

/**
 * Query. Action to take for a player without asking them, or null if the player should decide.
 * Passes automatically when pass is the only legal action, and (in smart mode) when the stack is empty and the step
 * is not one where a person acts: the player's own main phases, and combat once creatures are attacking.
 *
 * @param {object} state - game state with a pending decision
 * @param {'smart' | 'all'} mode
 * @returns {{t: 'pass'} | null}
 *
 * @example autoAction(stateWithOnlyPass, 'all') // {t: 'pass'}
 * @example autoAction(stateInOwnMainPhase, 'smart') // null
 */
export function autoAction(state, mode = 'smart') {
  const pend = state.pending;
  if (pend.type !== 'priority') return null;
  const acts = legalActions(state);
  if (acts.every((a) => a.t === 'pass')) return {t: 'pass'};
  if (mode === 'all' || state.stack.length) return null;
  const p = pend.player;
  if (p === state.active && OWN_STOPS.has(state.step)) return null;
  const attacked = state.combat && state.combat.attackers.length > 0;
  if (attacked && (state.step === 'declare_blockers' || (state.step === 'declare_attackers' && p !== state.active))) return null;
  return {t: 'pass'};
}
