# Penguin Duel: rules

Penguin Duel is a two-player card game. You and your opponent each bring a deck of 40 or more cards. You drop
**springs** (energy sources), cast **creatures** and **spells**, and attack. The first player to take the other from
20 life to 0, or to draw from an empty library, wins. The engine in `src/engine/` implements everything below; the
tests in `tests/` check it rule by rule.

## Glossary

- **Energy**: the resource you spend to cast spells. Five colours: Frost `F`, Tide `T`, Abyss `A`, Ember `E`, Kelp `K`, plus colourless `C`.
- **Spring**: a resource card. It taps for one energy. You may play one per turn, in your main phase.
- **Permanent**: a card on the battlefield (creature, spring, enchantment or relic).
- **Creature**: a permanent with power/toughness that attacks and blocks.
- **Instant**: a spell you can cast any time you have priority. **Ritual**: a spell you cast only in your own main phase with an empty stack.
- **Enchantment**: a permanent with lasting effects. **Aura**: an enchantment that attaches to a creature when cast.
- **Relic**: a permanent object. **Gear**: a relic that attaches to a creature.
- **Stack**: the list of spells and abilities waiting to resolve. The last one added resolves first.
- **Priority**: the right to act. Both players must pass in a row for the top of the stack to resolve, or for the step to end.
- **Tap / untap**: turning a permanent sideways to use it / readying it again.
- **Controller / owner**: who controls a permanent now / whose deck the card came from.
- **Token**: a permanent made by an effect, not a card. It vanishes when it leaves the battlefield.
- **LKI (last known information)**: how a permanent looked just before it left the battlefield. Its "dies" trigger uses that.

## Setup

1. Each player shuffles their deck. A random player goes first (the first player skips their first draw).
2. Each player draws 7 cards. Starting with the first player, each decides to keep or mulligan. A mulligan shuffles the hand back and draws 7 again; after keeping you put as many cards on the bottom of your library as you mulliganed (up to 6 mulligans).
3. Starting life is 20.

## Turn structure

Each turn has these steps. Priority is given in every step except untap. Mana pools empty at the end of each step.

1. **Untap**: the active player untaps their permanents (except frozen ones, which stay tapped once).
2. **Upkeep**: "at the beginning of upkeep" triggers.
3. **Draw**: the active player draws a card.
4. **Main 1**: play a spring (one per turn), cast anything.
5. **Combat**: beginning of combat, declare attackers, declare blockers, first-damage step (only if a Lance creature is in combat), damage, end of combat. If no one attacks, the other combat steps are skipped.
6. **Main 2**.
7. **End step**.
8. **Cleanup**: the active player discards down to 7 cards; damage wears off; "until end of turn" effects end.

## Priority and the stack

After a spell or ability is put on the stack, the player who did it gets priority again, then the other player. If both pass in succession with something on the stack, the top item resolves; then the active player gets priority. If both pass with an empty stack, the step ends. Triggered abilities go on the stack the next time a player would get priority, the active player's first (so the other player's resolve first).

Before anyone gets priority, **state-based actions** are applied repeatedly until none apply:

- A player with 0 or less life, or who tried to draw from an empty library, loses. If both lose at once, it is a draw.
- A creature with toughness 0 or less dies.
- A creature with damage at least its toughness, or damaged by a Venom source, is destroyed (Permafrost prevents this).
- +1/+1 and -1/-1 counters on one permanent cancel in pairs.
- An Aura that is not attached to a legal creature goes to the graveyard. Gear attached to a non-creature becomes unattached.
- Unique rule: if you control two permanents with the same name and the **Unique** flag, the older one goes to the graveyard.

## Casting spells

To cast a spell you pick the card (from hand, or from the graveyard for Flashback), pick a mode (if it has modes), targets, X and Kicker, then pay the total cost. Costs are: generic energy (the number), coloured energy (letters), and extra costs (sacrifice, discard, pay life). Cost modifiers apply first (reductions never remove coloured energy or go below zero). Energy is paid automatically from your springs and other sources; the engine matches coloured requirements first and keeps flexible sources for last.

A spell with targets is checked again when it resolves: illegal targets are ignored; if all targets are illegal it does nothing ("fizzles"). Permanent spells enter the battlefield when they resolve; instants and rituals go to the graveyard (Flashback: exiled).

- **Targeting**: Veil stops opponents' spells and abilities from targeting. Shield (a colour) stops sources of that colour from targeting, damaging or blocking it.
- **Counter**: removes a spell from the stack without resolving it.

## Abilities

- **Static abilities** apply all the time while the permanent is on the battlefield (anthems, cost changes, restrictions).
- **Triggered abilities** start with "when", "whenever" or "at the beginning of". Events: enters, leaves, dies, attacks, blocks, becomes blocked, deals damage, is dealt damage, a spell is cast, a card is drawn or discarded, life is gained or lost, and the start of a step.
- **Activated abilities** have a cost and a colon: `{TAP}, {1}{E}: effect`. They use the stack. `{TAP}` needs the permanent untapped and (for creatures) not summoning sick.
- **Energy abilities** (`{TAP}: Add {F}`) do not use the stack; the engine uses them to pay costs.
- **Replacement effects** change an event as it happens: "if damage would be dealt to you, prevent it", "if a creature would die, exile it instead", "enters tapped". Each applies once per event.

**Summoning sickness**: a creature cannot attack or use `{TAP}` abilities unless its controller has controlled it continuously since the start of their most recent turn (or it has Rush).

## Combat

1. **Declare attackers**: the active player chooses any untapped creatures that are not summoning sick and do not have Anchor. Attacking taps them unless they have Steady. Creatures with Reckless must attack. Attackers all attack the opponent.
2. **Declare blockers**: the defending player assigns untapped creatures to block. A creature blocks one attacker; several creatures may block the same attacker. Evasion: Glide needs a Glide or Skywatch blocker; Pack needs two or more blockers; Slip cannot be blocked; Dread needs an Abyss or relic blocker; Shield stops blockers of that colour; Meek creatures cannot block.
3. If an attacker has several blockers, its controller orders them (damage assignment order).
4. **Damage**: in the first-damage step, Lance and Twin Lance creatures deal combat damage. In the normal step, everything else deals damage, and Twin Lance creatures deal damage again. An attacker assigns its power to its blockers in order: it must assign lethal damage (toughness minus damage already marked; 1 if it has Venom) to each blocker before the next; the last blocker may take the rest, unless it has Overrun, in which case the rest goes to the defending player. A blocked creature whose blockers all left combat deals no damage unless it has Overrun. An unblocked attacker deals its damage to the defending player. All damage in a step is dealt at the same time.
5. Warmth gains life equal to the damage dealt.

## Layers (how continuous effects combine)

Characteristics (name, types, colours, keywords, abilities, power/toughness, controller) are computed in this order:

1. Copy effects. 2. Control changes. 3. Type changes. 4. Colour changes. 5. Ability changes (gain or lose keywords and abilities). 6. Base power/toughness. 7. Power/toughness changes (counters first, then +N/+N). 8. Switching power and toughness.

Within a layer, effects apply in timestamp order (the order permanents entered or effects were created). Filters of static effects see the results of earlier layers. Not implemented: dependency reordering inside a layer; static abilities granted by effects do not create new static effects; "loses all abilities" keeps static and energy abilities (documented limits).

## Keywords

| Keyword | Meaning |
|---|---|
| Glide | Can be blocked only by Glide or Skywatch creatures |
| Skywatch | Can block Glide creatures |
| Rush | Ignores summoning sickness |
| Steady | Attacking does not tap it |
| Lance | Deals combat damage in the first-damage step |
| Twin Lance | Deals combat damage in both damage steps |
| Overrun | Excess combat damage goes to the defending player |
| Venom | Any damage it deals to a creature is lethal |
| Warmth | Damage it deals also gains you that much life |
| Pack | Needs two or more blockers |
| Anchor | Cannot attack |
| Meek | Cannot block |
| Reckless | Must attack each turn |
| Veil | Opponents cannot target it |
| Permafrost | Not destroyed by damage or destroy effects |
| Snap | Can be cast any time you have priority |
| Slip | Cannot be blocked |
| Dread | Only Abyss or relic creatures can block it |
| Shield `X` | Colour X sources cannot damage, target or be blocked by it |
| Scorch N | Enters: N damage to any target |
| Rally N | Attacks: your other attackers get +N/+0 |
| Frenzy N | Attacks: gets +N/+0 |
| Sprout N | Enters with N +1/+1 counters |
| Bloom | Upkeep: +1/+1 counter on it |
| Siphon N | Enters: each opponent loses N, you gain N |
| Peer N | Enters: look at the top N cards, put any on the bottom |
| Recycle `cost` | Pay `cost`, discard this card: draw a card |
| Revive `cost` | Pay `cost`: return this card from the graveyard to your hand |

## Building a deck

- A deck has at least 40 cards.
- It may hold at most 4 copies of one card. The basic springs (`spring_F`, `spring_T`, `spring_A`, `spring_E`, `spring_K`) have no limit.
- A deck with 40 or more cards needs at least one spring.
- These are game rules, checked by the deck builder (`src/decks/stats.js`). The engine itself plays any deck.
- A deck file is `{"format": "penguin-duel-deck", "version": 1, "name": "...", "cards": {"<card id>": <copies>}}`.
- A saved match file is `{"format": "penguin-duel-match", "version": 1, "config": {...}, "actions": [...]}`: the decks, the seed and every action taken. Loading one replays the actions, so the position is exact.

## Hidden information and the AI

Libraries and the opponent's hand are hidden. The AI searches with determinization: it samples the cards it cannot
see (assuming your unseen cards come from your deck list) and runs Monte-Carlo tree search on each sample. See
`src/ai/` and the tournament results in `README.md`.

## Simplifications (known gaps)

- Trigger order: a player's own triggers go on the stack in the order they happened; the player does not choose.
- Mana is paid automatically; you cannot choose which sources to tap.
- Damage assignment order is asked only when an attacker is blocked by two or more creatures.
- Scry lets you pick which cards go to the bottom; the rest stay on top in their old order.
- No planeswalker-style permanents, no commander, no multiplayer, no sideboard.
- A creature that changes controller counts as having just arrived (summoning sick).

# Card data format (for card authors)

Cards are JS objects passed to `registerCards`. Text is generated from the data (`src/engine/text.js`), so the
printed text can never disagree with the effect. `validateCard` (`src/engine/validate.js`) checks every card.

```js
{
  id: 'ember_cinderling',    // unique snake_case id
  name: 'Cinderling',
  faction: 'E',              // F T A E K, N (neutral), M (gold, two colours: set `colors`)
  type: 'creature',          // creature | spring | instant | ritual | enchantment | relic
  subtypes: ['Imp'],         // Penguin, Seal ..., Aura (enchantment that attaches), Gear (relic that attaches)
  unique: true,              // optional: Unique rule
  cost: '1E',                // digits = generic, letters F T A E K C (colourless), X
  pow: 2, tou: 1,            // creatures only
  rarity: 'common',          // common | uncommon | rare | mythic
  kw: ['rush', 'scorch:2'],  // keywords (see table; parameter after a colon)
  abilities: [ ... ],        // static / trigger / activated / mana / replace / costmod / restrict
  targets: [ {what, filter?, who?, owner?, min?} ],   // instants, rituals
  effect: [ {op: ...}, ... ],                          // instants, rituals
  modes: [ {label, targets?, effect} ],               // modal spells: choose one
  attach: {what: 'creature', filter?},                 // Aura: what it attaches to
  kicker: {cost: '2'},     flashback: '4E',            // optional extras
  addCost: {sac: {filter}, discard: {n, filter}, life: n},   // extra cost to cast
  enters: {tapped: true, xCounters: 'p1'},            // enters tapped / with X counters
  produces: ['F'],         // springs only: colours it taps for
  text: '...'              // rarely: override generated text (avoid)
}
```

**Target specs**: `{what: 'creature'|'permanent'|'player'|'any'|'spell'|'gy', filter, who: 'you'|'opp', owner: 'you'|'opp', min: 0}`.
`any` = creature or player. `gy` = a card in a graveyard. `min: 0` = "up to one". Effects refer to targets as `'t0'`, `'t1'`.

**Filters** (used in targets, selectors, subjects, statics): `type, types[], notType, sub, subs[], notSub, color, colors[], notColor,
colorless, multicolor, faction, controller ('you'|'opp'), owner, other, self, powMin/powMax, touMin/touMax, cmc, cmcMin/cmcMax,
tapped, attacking, blocking, token, kw, noKw, damaged, counter, name, id, not:{filter}, any:[filters]`.

**Selectors**: `'self'`, `'you'`, `'opp'`, `'eachPlayer'`, `'t0'`..., `'it'` (current forEach item), `'trigger'` (the object that caused the trigger), `'triggerPlayer'`, `'attached'`, `{all: filter}` (battlefield), `{gy: {who, filter}}`.

**Values** (amounts): a number, or `{x: 1}` (X), `{count: filter}` (matching permanents), `{life: 'you'|'opp'}`, `{hand: who}`, `{gy: {who, filter}}`, `{pow: sel}`, `{tou: sel}`, `{cmc: sel}`, `{ev: 'amount'}` (trigger event amount), `{sumPow: filter}`, `{counters: {sel, kind}}`, `{cast: 'you'}`, `{drawn: 'you'}`, `{kicked: [a, b]}`, `{add: [..]}`, `{max: [..]}`, `{min: [..]}`, `{half: v}`, `{halfUp: v}`; any of them may carry `mul` and `add`.

**Conditions**: `{all:[..]}`, `{any:[..]}`, `{not:c}`, `{gte:[a,b]}`, `{lte}`, `{gt}`, `{lt}`, `{eq}`, `{has: filter, n}`, `{kicked: true}`, `{myTurn: true}`, `{targetIs: filter}`.

**Abilities**:

- `{type:'trigger', on, subject?, who?, step?, whose?, combat?, toPlayer?, cond?, targets?, effect}`. `on`: etb, leaves, dies, attacks, blocks, blocked, dealsDamage, damaged, damagedPlayer, cast, draw, discard, gainLife, loseLife, step. `subject` is `'self'` (default for object events) or a filter (any matching object, e.g. `{type:'creature', controller:'you', other:true}`). `who` is `'you'` (default for player events), `'opp'`, `'any'`. For `step`: `step` is upkeep, draw, main1, combat_begin, main2 or end; `whose` is `'you'`, `'opp'`, `'each'`.
- `{type:'activated', cost:{mana?:'1E', tap?:true, sacSelf?:true, sac?:{filter, n}, discard?:{n, filter}, discardSelf?:true, exileSelf?:true, life?:n, removeCounter?:{kind, n}}, targets?, effect, timing?:'sorcery', limit?:n, zone?:'battlefield'|'hand'|'graveyard'}`.
- `{type:'mana', produces:['F','T'], amount?}`: energy ability (`{TAP}` implied).
- `{type:'static', affects: 'self'|'attached'|filter, cond?, pow?, tou?, kw?:[], lose?:true|[kws], grant?:[abilities], addTypes?, addSubtypes?, setTypes?, setColors?, addColors?, setPow?, setTou?, switch?, control?, copyOf?}`.
- `{type:'replace', event: 'damage'|'dies'|'toGraveyard'|'draw'|'gain'|'lose'|'enter'|'destroy', subject?: 'self'|filter, who?, source?: filter, combat?, cond?, prevent?: true|n, plus?, double?, halve?, exile?, to?: 'hand'|'library'|'exile', tapped?, counters?, regenerate?, instead?: [ops]}`.
- `{type:'costmod', who?:'you'|'opp'|'any', filter (spell filter), reduce?|add?, cond?}`.
- `{type:'restrict', who?, what:'cast'|'spring', filter?, cond?}`.

**Effect ops** (each is `{op: name, ...}`):

| op | fields |
|---|---|
| `damage` | `to` sel, `n` value, `from?` sel |
| `gain`, `lose` | `who` sel, `n` |
| `draw` | `who`, `n` |
| `discard` | `who`, `n` (or `'all'`), `random?`, `filter?`, `chooser?:'you'` |
| `mill` | `who`, `n` |
| `scry` | `n` |
| `dig` | `n`, `filter`, `count?`, `to?` ('hand'), `rest?` ('bottom'\|'graveyard') |
| `tutor` | `filter`, `to?` ('hand'\|'top'\|'battlefield'), `tapped?` |
| `return` | `sel`, `zone` ('hand'\|'battlefield') (from graveyard or anywhere) |
| `tuck` | `sel`, `pos` ('top'\|'bottom') |
| `destroy`, `exile`, `bounce`, `tap`, `untap`, `freeze` | `sel` |
| `sacrifice` | `sel`, or `who` + `filter` + `n` (they choose) |
| `counters` | `sel?`, `kind` ('p1' = +1/+1, 'm1' = -1/-1, or any name), `n` (negative removes) |
| `token` | `who?`, `n?`, `token: {name, pow, tou, colors, subtypes, kw, abilities}` |
| `pump` | `to` sel, `pow`, `tou`, `kw?`, `until?` ('eot' default, 'forever') |
| `grant` | `sel`, `kw?`, `abilities?`, `lose?`, `until?` |
| `setPT` | `sel`, `pow`, `tou`, `until?` |
| `continuous` | `sel`, then any static field (addTypes, setColors, switch...), `until?` |
| `control` | `sel`, `until?` ('eot' or 'forever' default) |
| `becomeCopy` | `sel`, `of` sel |
| `replaceFor` | `sel?`, `repl` (a replace ability), `until?` |
| `fight` | `a`, `b` |
| `counter` | `sel` (a spell) |
| `counterUnless` | `sel`, `pay` (generic number) |
| `mana` | `produce: 'EE'` (adds energy to your pool until end of step) |
| `extraTurn`, `extraSpring` | `n?` |
| `shuffle` | `who?` |
| `delayed` | `when` ('end'\|'upkeep'), `effect` ops (runs at the next end step / your next upkeep; keeps the targets) |
| `attach` | `sel?` ('self'), `to` sel |
| `if` | `cond`, `then`, `else?` |
| `repeat` | `n`, `do` |
| `forEach` | `sel`, `do` (uses `'it'`) |
| `may` | `do`, `prompt?`, `who?` (a yes/no question to the controller) |
| `choose` | `options: [{label, do}]` (choose one on resolution) |
| `unlessPays` | `do`, `pay` (opponent may pay generic energy to stop it) |
| `loseGame` | `who?` |
| `note` | `text` (log line only) |
