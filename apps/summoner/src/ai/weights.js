/**
 * Evaluation weights of the strong AI levels (veteran, master): the hand-set table after tuning by self-play with scripts/tune.mjs
 * (hill climbing; a candidate table played greedy-with-candidate against greedy-with-defaults on the same 588 games; the best was 314 wins to 274).
 * The "greedy" baseline keeps DEFAULT_WEIGHTS from eval.js, so a win of veteran or master over greedy shows what tuning and search add.
 */
export const STRONG_WEIGHTS = {
  life: 0.25, lowLife: 1.2, hand: 500, setCard: 540, faceUpSupport: 210, terrain: 500, cryptCard: 25.5, vaultCard: 70, faceDownCreature: 765,
  effectBonus: 362.5, charge: 300, mainStat: 0.8, offStat: 0.3, deckPenalty: 600, pressure: 0.1, creatureFlat: -150, oppScale: 1,
};
