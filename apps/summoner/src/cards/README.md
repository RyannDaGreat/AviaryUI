# Writing cards for Penguin Summoner

Read `../../RULES.md` first (the rules), then this file (the card API). Study `../../tests/pool.js` (one small card of every kind)
and `../../tests/engine.test.js` (how to test). Never edit `src/engine/*`. If the API cannot express a card, pick a different design
and write the missing feature in `agents/.scratchpad/summoner/engine-requests.md`.

## Files

One file per archetype: `src/cards/<arch>.js`. It imports `defineCard` and defines cards (side effects only), and exports
`deck` (the prebuilt deck, see the end). Do not touch other archetype files.

```js
import {defineCard} from '../engine/registry.js';
```

## Card fields

```js
defineCard({
  name: 'Frostbound Warden',          // unique over the whole pool; id is the slug ('frostbound-warden')
  type: 'creature',                   // 'creature' | 'rite' (spell-like) | 'ambush' (trap-like, set face-down)
  sub: 'effect',                      // creature: normal effect merge invoke stack chord
                                      // rite: normal quick aura gear terrain      ambush: normal lingering counter
  arch: 'tidecallers',                // archetype id: one string for the whole archetype
  element: 'frost', kind: 'aqua',     // creatures only. element: frost ember gale stone spark shade bloom radiant
                                      //   kind: beast drake spirit golem sprite wraith knight mage swarm machine aqua plant
  level: 4, atk: 1800, def: 1200,     // creatures: level 1-12, atk/def multiples of 100
  text: 'When this card is Normal Summoned: draw 1 card.',   // rules text, must match the effects exactly (<= 330 chars)
  flavor: 'One short original line.', // optional
  effects: [ ... ],
  // creature extras:
  materials: [{name: 'Frost Pup'}, {kind: 'aqua'}],   // merge: fixed slots (name / kind / element / arch / filter(info)), or
  materials: {count: [2, 3], filter: i => i.kind === 'aqua'},   // a variable count of cards matching the filter
  mats: 2, stackFilter: (info, g) => bool,            // stack: needs `mats` (default 2) face-up creatures on your field with the SAME level as the stack creature
  lead: true,                                         // a "lead" creature may lead a chord summon
  chord: {lead: (info, g) => bool, others: (info, g) => bool, min: 1, max: 3},  // chord: lead + 1..3 non-lead creatures whose levels add up to this creature's level
  offers: 0,                                          // override the offers (tributes) needed to Normal Summon (default: level 5-6: 1, 7+: 2)
  noNormal: true,                                     // cannot be Normal Summoned or Set (use for hand creatures that only Call themselves)
  limit: 3,                                           // limit list: copies allowed (0 banned, 1, 2, 3)
});
```

Merge, stack and chord creatures live in the **Vault** (extra deck). Invoke creatures live in the main deck (hand) and are only
summoned by an invoke rite. A merge/invoke/stack/chord creature can only be Called (effect Special Summon) from the crypt, void or hand
if it was once summoned by its own method ("proper").

Types: **creature**, **rite** (spell-like: normal = one-shot main phase, quick = speed 2, aura = stays and has static effects, gear = attaches to a creature,
terrain = the single shared-zone card), **ambush** (set face-down in the support row; activates from there; normal = one-shot, lingering = stays face-up after resolving,
counter = speed 3).

## Effects

`effects: [{kind, ...}]`. Kinds:

| kind | meaning | speed | where it is used |
|---|---|---|---|
| `activate` | the card's own activation (rites, ambushes). Must be effect 0 of a rite/ambush. | rite normal 1, quick 2, ambush 2, counter 3 | from hand (rites) and from the support row face-down |
| `ignite` | creature or other card ability the owner starts in their own main phase (chain empty) | 1 | on the field face-up by default; use `from: 'hand'/'crypt'/'void'` for others |
| `trigger` | happens after an event. Needs `on: 'eventName'`. Optional (asks "Activate?") unless `mandatory: true`. | 1 | the card must be in a zone of `from` (default: face-up on the field) |
| `quick` | like ignite but at any response window (their turn too) and in your own main phase; add `on` to restrict it to one event window | 2 | |
| `counter` | like quick, speed 3 | 3 | |
| `static` | continuous effect, no chain | - | while face-up in a zone of `from` |
| `replace` | "if this would be destroyed, instead..." | - | see below |

Common effect fields (all optional unless stated):

```js
{
  kind: 'ignite', id: 'burn',             // id defaults to e0, e1... ; give names to effects used in tests
  from: 'hand',                           // zone name or array: hand deck mon sup terrain crypt void vault (default: field)
  faceDown: true,                         // (field) may be used while face-down (rare)
  on: 'summoned',                         // event name (triggers; quick/counter/activate windows)
  cond: (g, x) => boolean,                // may it be activated / does the trigger apply? (no side effects!)
  cost: {discard: 1},                     // see "Costs"
  target: {zones: ['mon'], who: 'opp', filter: (info, g, x) => info.atk >= 2000, min: 1, max: 1, face: 'up', title: 'Choose a creature'},   // chosen on activation
  resolve: (g, x) => { ... },             // the effect (runs when the chain link resolves)
  once: 'turn',                           // once per turn for this card NAME (all copies share). once: 'duel' = once per duel. perCard: true makes it per copy.
  optional: false / mandatory: true,      // triggers
  flash: true,                            // set ambush/rite may be activated the turn it was set
  text: '...',                            // optional per-effect text
}
```

`x` (effect context): `x.uid` (this card), `x.me` (0|1 the controller), `x.opp`, `x.ev` (the event/window data), `x.targets` (uids chosen on activation,
only those still in the same place), `x.paid` (uids paid as cost), `x.link`.

### Costs
`cost` is one item or an array: `{life: n}` (pay life; you must keep more than n), `{discard: n, filter?: (info,g,x)=>bool}`, `{detach: n}` (charges of this stack creature),
`{self: 'crypt'|'void'|'hand'|'deck'}` (move this card), `{send: {zones: ['mon'], who: 'me', n: 1, filter, to: 'crypt'}}`, `{banish: {zones: ['crypt'], n: 2, filter}}`.
A cost the player cannot pay makes the effect unavailable.

### Targets
`target` picks on activation (the opponent can respond; if all targets are gone the effect does not resolve). Creatures with `grant: 'cantBeTargeted'` cannot be chosen.
If a choice is forced (as many candidates as `min`) it is made automatically. For choices made at resolution, use `g.pick`.

### Events (`on:`) and their data (`x.ev`)
`summoned {uid, kind, p}` (kind: normal call merge invoke stack chord reveal return) | `set {uid, p}` | `flipped {uid, p}` | `revealed {uid, p}` (a set rite/ambush turned face-up) |
`moved {uid, from, to, p, reason, by}` and the specific `toCrypt`, `banished`, `toHand`, `toDeck`, `leftField` (same data; `from`/`to` are zone names; `p` = who controlled/owned it before; `reason`: draw summon destroy battle offer material cost discard banish effect mill search used handLimit return ...) |
`destroyed {uid, p, reason: 'battle'|'effect', by}` | `drew {p, uid}` | `damaged {p, n, src: 'battle'|'effect'}` | `healed {p, n}` | `posChanged {uid, pos}` | `controlChanged {uid, p, from}` |
`activated {uid, p, speed, type, sub, link, effKind}` | `attackDeclared {uid, target|null, p}` (p attacks) | `damageStep {a, t, p}` | `battled {a, t, p}` | `battleDamage {p (who took it), n, attacker, target}` | `battleEnd {a,t,p}` |
`phaseStart {phase, p}` (p = turn player; phases: draw upkeep main1 battle main2 end) | `phaseEnd {phase, p}` | `turnEnd {p}`.

A trigger whose card has already moved must use the right zone: "When this card is sent from the field to the crypt" is `from: 'crypt'` with
`cond: (g, x) => x.ev.uid === x.uid && x.ev.from === 'mon'` (use 'sup' for support cards).
Response windows (a `quick`/`counter`/ambush `activate` with `on:` can only be used right after that event): `summoned`, `attackDeclared`, `damageStep`, `phaseEnd`, `chainLink`
(`x.ev` = `{link, uid, p, speed, type, sub}`: the chain link just added; use `g.negateLink(x.ev.link)`). `activate`/`quick` without `on` may be used at any window.
Events caused while a chain resolves open no windows (triggers only).

### Static effects
```js
{kind: 'static',
 affects: (g, x, c) => c.ctrl === x.me && c.kind === 'aqua',    // which cards (c = info); default: all cards
 active: (g, x) => g.life(x.me) <= 4000,                         // optional condition
 atk: 300, def: 300,                    // number or (g, x, c) => number
 setAtk: 0, setDef: 1000,               // number or function (sets the base)
 grant: 'pierce',                       // one ability or an array: pierce direct taunt cantAttack cantBeAttacked cantBeTargeted safeBattle (cannot be destroyed by battle)
                                        //   safeEffect (cannot be destroyed by effects) cantChangePos cantBeBanished cantLeave
 extraAttacks: 1,                       // extra attacks per battle phase
 lock: 'noSpecial', who: 'opp',         // lock a PLAYER ('me'|'opp'|'both'): noSpecial noNormal noDraw noRite noAmbush noBattle noSearch noEffectDamage noBattleDamage
 blocks: (g, x, info) => info.level > 4 // optional: only what this returns true for is blocked (info = the summoned/activated card)
}
```
Statics from a creature are off while it is face-down or its effects are negated. Statics must be pure (no side effects).

### Replace effects
```js
{kind: 'replace', for: 'destroy', cond: (g, x) => x.ev.uid === x.uid && x.ev.reason === 'battle', optional: true, once: 'turn',
 resolve: (g, x) => g.toCrypt(g.find(x.me, 'hand', c => c.type === 'creature').slice(0, 1))}   // what you do instead
```
It is asked ("replace?") unless `optional: false`. `x.ev = {uid (victim), reason, by, victim}`; it works from any face-up field card you control.

## The game object `g` (in `cond`, `filter`, `resolve`)

Queries (no side effects; safe in `cond`/`filter`): `g.life(p)`, `g.turn`, `g.tp` (turn player), `g.phase`, `g.card(uid)` (raw: `.zone .face .pos .ctrl .owner .charges .counters .summonKind`),
`g.info(uid)` -> `{uid, id, name, type, sub, arch, element, kind, level, atk, def, baseAtk, baseDef, zone, owner, ctrl, face, pos, lead, charges}`,
`g.find(p, zones, filter)` -> uids (`zones` a string or array: deck hand mon sup terrain crypt void vault; `filter(info, g)`), `g.count(p, zones, filter)`,
`g.findAny(zones, filter, me)`, `g.mons(p)`, `g.upMons(p)`, `g.sups(p)`, `g.z(p, zone)` (raw array; deck index 0 = top), `g.list(p, zone)`, `g.freeSlot(p, 'mon'|'sup')` (null if full),
`g.atk(uid)`, `g.dfn(uid)`, `g.level(uid)`, `g.has(uid, ability)`, `g.counters(uid, key)`, `g.name(uid)`, `g.canMerge(p, o)`, `g.invokeOptions(p, o)`, `g.locked(p, key)`.

Commands (resolve time; all return what they did):
- Cards: `g.draw(p, n)`, `g.mill(p, n)`, `g.search(p, filter, {n, from: 'deck', title, src})` (adds to hand, shuffles), `g.toHand(uids)`, `g.toDeck(uids, {bottom, shuffle})`, `g.toCrypt(uids, {reason})`, `g.discard(uids)`,
  `g.banish(uids, {until: 'nextTurn'})` (returns during its owner's next upkeep), `g.destroy(uids, {by})` (respects protection and replace effects; only field cards), `g.shuffle(p)`.
- Summon: `g.call(uid, {p, pos: 'atk'|'def'|'choose', face: true, by})` (Special Summon from anywhere, false if no room/locked), `g.mergeSummon(p, {pool: ['mon','hand'], filter, src})`,
  `g.invokeSummon(p, {pool: ['hand','mon'], filter, src})`, `g.flipUp(uid)`, `g.setPos(uid, 'atk'|'def')`, `g.takeControl(uid, p, 'end'|null)`, `g.addNormal(p, n)` (extra Normal Summons this turn).
- Stats and flags: `g.boost(uid, {atk, def, level, set: {atk, def}}, 'end'|'forever')`, `g.grant(uid, ability, 'end'|'forever')`, `g.lock(p, key)` (this turn; `g.lock(p, key, 1)` also next turn), `g.negateEffects(uid)`, `g.equip(gearUid, targetUid)`,
  `g.addCounter(uid, key, n)`, `g.removeCounter(uid, key, n)`, `g.addCharge(stackUid, uid)`, `g.detach(stackUid, n)`.
- Life: `g.damage(p, n)` (effect damage), `g.heal(p, n)`, `g.win(p)`.
- Negation: `g.negateLink(x.ev.link, {destroy: true})`, `g.negateSummon(x.ev)` (destroys the summoned creature, its triggers do not happen), `g.negateAttack()`.
- Questions (ask the player; the engine re-runs your function with the answers, so keep `resolve` deterministic and do not mutate before asking when avoidable):
  `g.pick(p, uids, {min, max, title, src})` -> chosen uids (auto when forced), `g.choose(p, ['label A','label B'], {title})` -> index, `g.yesno(p, 'Question?')` -> boolean.
- `g.log('text')` adds a line to the duel log.
Randomness only through `g.random()`, `g.randInt(n)`, `g.shuffle(p)`.

## Design rules

- **Cards must be fun and legible.** Text matches the effect exactly. Short, concrete, plain words. No words from `agents/ai_words.txt` (the lint checks). No existing game's names, card names or phrases (no "Summoned Skull", no "Polymerization", no "Blue-Eyes"...).
  Terms: Normal Summon, Call (effect Special Summon), Merge/Invoke/Stack/Chord Summon, offer (tribute), crypt (graveyard), void (banished), vault (extra deck), charge (overlay unit), rite/ambush, support row.
- **Power budget.** Vanilla stats about: L1 500-800, L2 800-1200, L3 1000-1500, L4 1400-1900, L5-6 (one offer) 2000-2500, L7+ (two offers) 2600-3300. Effects cost stats. Vault creatures may be 300-500 above the same level.
- **Every archetype needs a plan**, not a pile: engine pieces that search or recycle, starters, a few payoff creatures, 2-3 vault creatures that reward the plan, 5-6 rites, 4-5 ambushes. Cards must name each other or share a `kind`/`element`/`arch` so they synergize (searchers find archetype cards; payoffs count archetype cards in the crypt or on the field).
- Use `once: 'turn'` on any repeatable engine effect. Avoid effects that can loop forever.
- A card must be playable in a real deck: do not write a creature whose only effect needs a condition no card in the pool can create.
- At most 3 questions per resolution. Prefer `target` (asked on activation) to `g.pick` at resolution.
- Level 7+ creatures: add a second way to get them out (a Call from the hand under a condition, an invoke or a merge), so decks are not stuck with them.
- Distribution per archetype of ~24 cards: 12-14 creatures (including 2-3 vault creatures and at least 3 vanilla-or-nearly), 5-6 rites, 4-5 ambushes.

## The prebuilt deck

Export from each archetype file:

```js
export const deck = {
  id: 'tidecallers', name: 'Tidecallers', plan: 'control',            // plan: combo control stun burn swarm graveyard tempo midrange
  blurb: 'Freeze attackers, bounce threats, win with a few big ones.', // 1-2 plain sentences, no hype words
  main: {'frostbound-warden': 3, 'frost-pup': 2, ...},                // 40 cards, card id -> copies (max 3 each)
  vault: {'glacier-merge-lord': 1, ...},                              // 0-15
  howToPlay: 'Two or three plain sentences telling the player what to do on turn 1, turn 2 and how the deck wins.',
};
```
The deck must have 40 main cards exactly and a distinct strategy: write `howToPlay` from what you observed in tests.

## Testing your archetype

1. `node scripts/cards-check.mjs src/cards/<arch>.js 80` : lint (words, stats, text length) and 80 random games; must print no LINT PROBLEMS and no ENGINE ERRORS.
2. Write `tests/cards-<arch>.test.js`: at least 10 scenario tests with `position({...})` for the engine pieces and combos of your archetype (search works, merge works, a payoff gives the promised result, an ambush responds at the right window). Run `node --test tests/cards-<arch>.test.js`.
   Import the helpers from `./helpers.js` (`U, take, can, pick, yes, no, pass, endTurn, zoneIds, position`). Import your card file first. A forced choice (one candidate) is answered automatically: do not `pick` for it.
3. Play your deck against itself with the check script and read the log of one game (`g.s.log`) to see that it behaves like the plan.
