/**
 * The ONE skill-time law of the villagers' acts (theory1 spec 7.4): the same verbs and effects as the player's, only the time differs, and it is the longer the less skilled the
 * villager is. Every verb of the actor (actor.js `timeOf`) puts its seconds through `actSeconds`; nobody else writes a copy of this formula: crews, builders and the farm call
 * the actor's verbs or `actSeconds`.
 *
 *     seconds = base * (M - (M - m) * skill / 100)
 *
 * base: the player's seconds for the act (where it is 0, a capable adult's time); skill: 0 for a novice up to 100 for a master of this kind of act; M: how many times the base a
 * novice takes; m: how many times the base a master takes (m is at least 1: nobody is faster than the player). M and m are parameters of the law, not numbers of the code.
 */

/** The top of the skill scale: skill 0 is a novice, SKILL_MASTER a master (the law's own scale, spec 7.4: skill = 100 - 100 (1 + u/U)^-alpha). */
export const SKILL_MASTER = 100;

/**
 * The switch and the parameters of the law, one object for the whole game. OFF by default and M = m = 1, so every act takes the player's time until the owner says otherwise;
 * both defaults are "not approved by the owner" (they only say: no change yet). `firstStep` (U) and `exponent` (alpha) are skillOfUnits' parameters, used by the actor's practice (actor.js `learn`, `skillIn`) while the
 * law is on; 20 and 0.4 are the example's figures, invented, not approved by the owner.
 */
export const skillLaw = {enabled: false, novice: 1, master: 1, firstStep: 20, exponent: 0.4};

/**
 * Pure function. Seconds of an act for a villager of a given skill under a law with multiples M (novice) and m (master).
 *
 * @param {number} base - the player's seconds for the act
 * @param {number} skill - 0 (novice) to SKILL_MASTER (master)
 * @param {number} novice - M, the novice's multiple of the base
 * @param {number} master - m, the master's multiple of the base
 * @returns {number} seconds
 *
 * @example skillSeconds(4, 0, 3, 1.2) // 12 (a novice takes M times the base)
 * @example skillSeconds(4, 100, 3, 1.2) // 4.8 (a master takes m times the base)
 * @example skillSeconds(4, 50, 3, 1) // 8 (half way: linear in skill)
 * @example skillSeconds(0, 0, 3, 1) // 0 (an act that takes the player no time takes none)
 */
export const skillSeconds = (base, skill, novice, master) => base * (novice - (novice - master) * skill / SKILL_MASTER);

/**
 * Pure function. The seconds a villager's act takes: the base itself while the law is off, else skillSeconds with the law's M and m.
 *
 * @param {number} base - the player's seconds for the act
 * @param {number} skill - 0 to SKILL_MASTER
 * @param {{enabled: boolean, novice: number, master: number}} [law] - the game's law by default
 * @returns {number} seconds
 *
 * @example actSeconds(4, 0, {enabled: false, novice: 3, master: 1}) // 4 (off: the player's time)
 * @example actSeconds(4, 0, {enabled: true, novice: 3, master: 1.2}) // 12 (a novice)
 * @example actSeconds(4, 100, {enabled: true, novice: 3, master: 1.2}) // 4.8 (a master)
 * @example actSeconds(4, 0) // 4 (the game's law is off and 1x until the owner says)
 */
export const actSeconds = (base, skill, law = skillLaw) => law.enabled ? skillSeconds(base, skill, law.novice, law.master) : base;

/**
 * Command. Changes the game's law: switches it on or off and sets M (`novice`) and m (`master`); the fields not given stay. Mutates `skillLaw`.
 *
 * @param {{enabled?: boolean, novice?: number, master?: number}} change
 * @returns {object} the law now
 *
 * @example setSkillLaw({enabled: true, novice: 3, master: 1.2}) // {enabled: true, novice: 3, master: 1.2}
 */
export const setSkillLaw = change => Object.assign(skillLaw, change);

/**
 * Pure function. Skill (0 to SKILL_MASTER) of someone who has done `units` of a kind of act: the power law of practice, skill = 100 - 100 (1 + units/U)^-alpha. U (units of the first
 * big step) and alpha (the learning exponent) are parameters of the kind of act; the caller names them (spec 7.4).
 *
 * @param {number} units - acts done so far (taught ones weighed by the caller)
 * @param {number} firstStep - U
 * @param {number} exponent - alpha
 * @returns {number}
 *
 * @example skillOfUnits(0, 20, 0.4) // 0 (a novice)
 * @example skillOfUnits(20, 20, 1) // 50 (one first step at alpha 1: half way)
 * @example skillOfUnits(380, 20, 1) // 95
 */
export const skillOfUnits = (units, firstStep, exponent) => SKILL_MASTER - SKILL_MASTER * (1 + units / firstStep) ** -exponent;
