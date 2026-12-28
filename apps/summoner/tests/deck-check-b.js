import {hasCard, CARD} from '../src/engine/registry.js';

const MAIN_SIZE = 40, VAULT_MAX = 15, COPY_MAX = 3;
const sum = obj => Object.values(obj).reduce((total, n) => total + n, 0);

/**
 * Query. Problems of a prebuilt deck export (empty list when it is fine): 40 main cards, vault of at most 15,
 * every id registered, vault ids are Vault creatures and main ids are not, at most 3 copies, texts present.
 * @param {{main: object, vault: object, howToPlay: string, blurb: string, id: string, name: string, plan: string}} deck
 * @returns {string[]}
 */
export function deckProblems(deck) {
  const problems = [];
  if (sum(deck.main) !== MAIN_SIZE) problems.push(`main deck has ${sum(deck.main)} cards, not ${MAIN_SIZE}`);
  if (sum(deck.vault ?? {}) > VAULT_MAX) problems.push(`vault has ${sum(deck.vault)} cards`);
  for (const [zone, list] of [['main', deck.main], ['vault', deck.vault ?? {}]]) {
    for (const [id, copies] of Object.entries(list)) {
      if (!hasCard(id)) { problems.push(`unknown card ${id}`); continue; }
      const card = CARD(id);
      if (copies > COPY_MAX || copies > card.limit) problems.push(`${id}: ${copies} copies`);
      if (!!card.vault !== (zone === 'vault')) problems.push(`${id} is in the wrong zone (${zone})`);
    }
  }
  for (const key of ['id', 'name', 'plan', 'blurb', 'howToPlay']) if (!deck[key]) problems.push(`missing ${key}`);
  return problems;
}
