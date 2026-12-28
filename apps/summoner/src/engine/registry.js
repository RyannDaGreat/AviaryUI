/**
 * Card registry. Every card is a plain object built once at load time (see src/cards/*.js and src/cards/README.md).
 * The game state only stores card ids; this registry holds names, stats and effect functions.
 */

export const TYPES = ['creature', 'rite', 'ambush'];
export const SUBS = {
  creature: ['normal', 'effect', 'merge', 'invoke', 'stack', 'chord'],
  rite: ['normal', 'quick', 'aura', 'gear', 'terrain'],
  ambush: ['normal', 'lingering', 'counter'],
};
export const ELEMENTS = ['frost', 'ember', 'gale', 'stone', 'spark', 'shade', 'bloom', 'radiant'];
export const KINDS = ['beast', 'drake', 'spirit', 'golem', 'sprite', 'wraith', 'knight', 'mage', 'swarm', 'machine', 'aqua', 'plant'];
/** Creature subs that live in the Vault (extra deck). */
export const VAULT_SUBS = ['merge', 'stack', 'chord'];
export const EFFECT_KINDS = ['activate', 'ignite', 'trigger', 'quick', 'counter', 'static', 'replace'];

const CARDS = new Map();
const ORDER = [];

/**
 * Pure function. Turns a card name into its id.
 * @param {string} name
 * @returns {string}
 * @example slug("Glacier Warden's Oath") // "glacier-wardens-oath"
 */
export const slug = name => name.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Pure function. The default effect speed of an effect kind on a card. */
export function defaultSpeed(card, effect) {
  if (effect.speed) return effect.speed;
  if (effect.kind === 'quick') return 2;
  if (effect.kind === 'counter') return 3;
  if (effect.kind === 'activate') {
    if (card.type === 'ambush') return card.sub === 'counter' ? 3 : 2;
    if (card.type === 'rite' && card.sub === 'quick') return 2;
  }
  return 1;
}

/** Pure function. Zones an effect may be used from when `from` is not given. */
export function defaultFrom(card, effect) {
  if (effect.from) return Array.isArray(effect.from) ? effect.from : [effect.from];
  if (effect.kind === 'activate') return card.type === 'ambush' ? ['sup'] : ['hand', 'sup'];
  if (card.type === 'creature') return ['mon'];
  return card.sub === 'terrain' ? ['terrain'] : ['sup'];
}

/**
 * Command. Validates and registers one card. Throws on any malformed card: a bad card must fail at load time.
 * @param {object} def Card fields (name, type, sub, arch, text, effects ...).
 * @returns {object} The registered card (frozen shape, id filled in).
 */
export function defineCard(def) {
  const card = {limit: 3, effects: [], arch: 'neutral', ...def};
  const where = `card "${card.name}"`;
  if (!card.name) throw new Error('card without a name');
  card.id = card.id ?? slug(card.name);
  if (CARDS.has(card.id)) throw new Error(`duplicate card id ${card.id}`);
  if (!TYPES.includes(card.type)) throw new Error(`${where}: bad type ${card.type}`);
  if (!SUBS[card.type].includes(card.sub)) throw new Error(`${where}: bad sub ${card.sub} for ${card.type}`);
  if (!card.text) throw new Error(`${where}: no text`);
  if (card.type === 'creature') {
    for (const field of ['level', 'atk', 'def']) if (!Number.isInteger(card[field])) throw new Error(`${where}: ${field} must be an integer`);
    if (!ELEMENTS.includes(card.element)) throw new Error(`${where}: bad element ${card.element}`);
    if (!KINDS.includes(card.kind)) throw new Error(`${where}: bad kind ${card.kind}`);
    if (card.sub === 'merge' && !card.materials) throw new Error(`${where}: merge creature needs materials`);
    if (card.sub === 'chord' && !card.chord) throw new Error(`${where}: chord creature needs chord`);
    card.vault = VAULT_SUBS.includes(card.sub);
  }
  const seen = new Set();
  card.effects.forEach((effect, index) => {
    if (!EFFECT_KINDS.includes(effect.kind)) throw new Error(`${where}: bad effect kind ${effect.kind}`);
    effect.id = effect.id ?? `e${index}`;
    if (seen.has(effect.id)) throw new Error(`${where}: duplicate effect id ${effect.id}`);
    seen.add(effect.id);
    if (effect.kind === 'trigger' && !effect.on) throw new Error(`${where}: trigger without "on"`);
    if (card.type !== 'creature' && effect.kind === 'activate' && index !== 0) throw new Error(`${where}: the activation must be effect 0`);
    effect.speed = defaultSpeed(card, effect);
    effect.fromList = defaultFrom(card, effect);
  });
  if (card.type !== 'creature' && card.effects[0]?.kind !== 'activate' && !card.effects.every(effect => effect.kind === 'static')) {
    throw new Error(`${where}: a rite or ambush needs an activate effect first`);
  }
  CARDS.set(card.id, card);
  ORDER.push(card.id);
  return card;
}

/** Query. The card with this id; throws when unknown. */
export function CARD(id) {
  const card = CARDS.get(id);
  if (!card) throw new Error(`unknown card id "${id}"`);
  return card;
}

/** Query. Whether a card id is registered. */
export const hasCard = id => CARDS.has(id);
/** Query. Every registered card in definition order. */
export const allCards = () => ORDER.map(id => CARDS.get(id));
/** Command. Removes every card (used by tests). */
export function clearCards() { CARDS.clear(); ORDER.length = 0; }
