/**
 * The five demos: a quick duel, a spectated duel between two strong decks, a tutorial duel that teaches chains, a "win this turn" puzzle
 * and the deck builder tour (see tour.js). `buildDemo` returns the duel configuration for the first four.
 */
import {makeCfg} from '../duel/setup.js';

export const DEMOS = [
  {id: 'quick', title: 'Quick duel vs AI', short: 'Quick duel', icon: 'mdi:flash', blurb: 'Gale-Corsairs against a Cinderkin AI. Start playing at once.'},
  {id: 'spectate', title: 'Spectate two strong decks', short: 'Spectate', icon: 'mdi:eye', blurb: 'Two Master AIs play Voltwrights against Stonewardens, with reasons for each move.'},
  {id: 'tutorial', title: 'Tutorial: chains', short: 'Tutorial', icon: 'mdi:school', blurb: 'Learn summons, battle and how a chain resolves, one step at a time.'},
  {id: 'puzzle', title: 'Puzzle: win this turn', short: 'Puzzle', icon: 'mdi:puzzle', blurb: 'The opponent has 5400 life and two guards. Find the lethal line.'},
  {id: 'tour', title: 'Deck builder tour', short: 'Builder tour', icon: 'mdi:map-marker-path', blurb: 'A short walk through search, filters, the deck list and saving.'},
];

const has = (g, p, zone, id) => g.find(p, [zone], c => c.id === id).length > 0;

/**
 * Query. The scripted opponent of the tutorial. In its first turn it activates Writ of Removal on the strongest creature, otherwise it passes
 * and ends its turn; after that turn it returns null and the normal AI plays.
 * @returns {{answer: any, why: string}|null}
 */
function tutorialOpponent(g) {
  const pend = g.s.pending;
  if (g.s.turn !== TUTORIAL.opponentTurn) return null;
  if (pend.type === 'ask') {
    if (pend.kind === 'pick') return {answer: [pend.options.reduce((best, uid) => (g.atk(uid) > g.atk(best) ? uid : best))], why: 'Scripted: aim at your strongest creature.'};
    return {answer: pend.kind === 'yesno' ? false : 0, why: 'Scripted.'};
  }
  const options = pend.options, find = test => options.findIndex(test);
  const writ = find(a => a.type === 'activate' && g.def(a.uid).id === 'writ-of-removal');
  const pass = find(a => a.type === 'pass');
  const end = find(a => a.type === 'phase' && a.to === 'end');
  if (writ >= 0 && pend.ctx !== 'respond') return {answer: writ, why: 'Scripted: use Writ of Removal to show you a chain.'};
  return {answer: pass >= 0 ? pass : end, why: 'Scripted: nothing else to do.'};
}

const TUTORIAL = {
  opponentTurn: 4,
  position: {
    fill: 'rimewater-fry', tp: 0, phase: 'main1', turn: 3, life: [8000, 8000],
    players: [
      {hand: ['crossroads-courier', 'travelers-pack'], mon: ['dustroad-hauler'], sup: [{id: 'veto-seal', face: false}]},
      {hand: ['writ-of-removal', 'brinewake-crab'], mon: [{id: 'tidal-tortoise', pos: 'def'}]},
    ],
  },
  guide: {
    name: 'Tutorial',
    failed: g => g.s.chain.length === 0 && has(g, 1, 'crypt', 'writ-of-removal') && !has(g, 0, 'crypt', 'veto-seal'),
    failedText: 'You passed, so Writ of Removal resolved. Press Ctrl+Z to take your last decision back and answer it with Veto Seal.',
    steps: [
      {title: 'Summon a creature', text: 'Click Crossroads Courier in your hand, then choose Summon. A level 4 creature needs no offer. Its effect gains you 500 life.',
        done: g => has(g, 0, 'mon', 'crossroads-courier')},
      {title: 'Go to battle', text: 'Press N (or choose "Go to battle phase" in the Actions list) to start your Battle phase.', done: g => g.s.phase === 'battle' || g.s.turn > 3},
      {title: 'Attack a guard', text: 'Tidal Tortoise sits in guard position, so Dustroad Hauler (2200 ATK) fights its 1900 DEF and wins. Click Hauler, then click the Tortoise. A creature in guard position does not hurt you when it loses.',
        done: g => !has(g, 1, 'mon', 'tidal-tortoise') || g.s.turn > 3},
      {title: 'End your turn', text: 'Press E to end your turn. Your face-down Veto Seal and Travelers Pack stay with you.', done: g => g.s.tp === 1},
      {title: 'The opponent acts', text: 'Watch the board. When the opponent activates a rite, you get a chance to respond before it resolves.', done: g => g.s.chain.length > 0},
      {title: 'Build a chain', text: 'Writ of Removal is link 1 of a chain. You may add link 2 now: Veto Seal, an ambush that answers a rite. Click it (or press its number) and discard Travelers Pack to pay its cost.',
        done: g => has(g, 0, 'crypt', 'veto-seal')},
      {title: 'Reverse order', text: 'A chain resolves from the last link back to the first. Veto Seal (link 2) resolves first and negates Writ of Removal (link 1), so Hauler stays. Open the Log tab to see the order.',
        manual: true, done: () => false},
      {title: 'That is a chain', text: 'Spell speeds decide what can answer what: speed 1 cards only start a chain, speed 2 can answer speed 1 or 2, speed 3 (counter ambushes) can answer anything. The duel goes on against a normal AI. Win it, or press Leave.',
        done: () => false},
    ],
  },
};

const PUZZLE = {
  position: {
    fill: 'rimewater-fry', fillCount: 4, tp: 0, phase: 'main1', turn: 3, life: [8000, 5400],
    players: [
      {hand: ['cutlass-hand', 'twin-cutlasses', 'fog-cover'], mon: ['lookout-pip', 'bosun-marrow', 'corsair-deckhand'], vault: ['cannonade-reaver']},
      {mon: [{id: 'tidal-tortoise', pos: 'def'}, {id: 'brinewake-crab', pos: 'def'}]},
    ],
  },
  guide: {
    name: 'Puzzle',
    steps: [{title: 'Win this turn', text: 'The Guard has 5400 life and two creatures in guard position. You may not lose a single card of value: find the line that deals exactly enough.', done: () => false}],
    hints: [
      'Direct attackers skip the guards: Lookout Pip, and Cannonade Reaver once it is on the field.',
      'Cannonade Reaver is a Chord Summon. Its lead is a Bosun or Pip; the other materials add up to its level (4) minus the lead level.',
      'Twin Cutlasses lets one creature attack twice. Choose which creature gets it, and summon before you equip.',
      'Bosun Marrow (lead, level 3) and Corsair Deckhand (level 1) make the Chord Summon. Put Twin Cutlasses on Cannonade Reaver, then attack with Reaver twice and Pip once: 2300 + 2300 + 800 = 5400.',
    ],
    solved: g => g.over && g.s.winner === 0,
    solvedText: 'Lethal. Every other line leaves the Guard with some life.',
    failed: g => g.s.turn > 3 && !g.over,
    failedText: 'The turn passed and the Guard still stands. Press Ctrl+Z to take back your last decisions and try again.',
  },
};

/**
 * Query. The duel configuration of a demo.
 * @param {'quick'|'spectate'|'tutorial'|'puzzle'} id
 * @param {number} seed
 * @returns {object} cfg for `new Session(cfg)`
 */
export function buildDemo(id, seed) {
  switch (id) {
    case 'quick': return makeCfg({mode: 'vsai', deckA: 'gale-corsairs', deckB: 'cinderkin', level: 'veteran', seed});
    case 'spectate': return {...makeCfg({mode: 'spectate', deckA: 'voltwrights', deckB: 'stonewardens', level: 'master', levelB: 'master', seed}), speed: 2};
    case 'tutorial': return {kind: 'tutorial', title: 'Tutorial', position: TUTORIAL.position, names: ['You', 'Guide'], seed, controllers: [{type: 'human'}, {type: 'ai', level: 'greedy', script: tutorialOpponent}], guide: TUTORIAL.guide};
    case 'puzzle': return {kind: 'puzzle', title: 'Puzzle', position: PUZZLE.position, names: ['You', 'Guard'], seed, controllers: [{type: 'human'}, {type: 'ai', level: 'greedy'}], guide: PUZZLE.guide};
    default: throw new Error(`Unknown demo: ${id}`);
  }
}
