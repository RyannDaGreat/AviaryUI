# Penguin Summoner: rules

Two summoners duel. Each calls creatures, plays rites, sets ambushes, and tries to take the other's life from 8000 to 0.
This is an original game. Every term below is this game's own.

## Winning

- You win when the opponent's life is 0 or less.
- You win when the opponent must draw and has no cards left in the deck.
- A card may say you win. If both players lose at once, the duel is a draw.

## Cards

Three card types.

- **Creature**: has a level (1 to 12), ATK, DEF, an element and a kind. Lives in the creature row.
  - *normal*: no effect. *effect*: has effects.
  - Summoned by their own method: **merge**, **stack** and **chord** creatures are kept in the Vault; **invoke** creatures are kept in the main deck.
- **Rite**: a spell. *normal* (one use, then the crypt), *quick* (can be used as a response), *aura* (stays and keeps working), *gear* (attaches to a creature), *terrain* (the one shared slot on your side; a new terrain replaces the old one).
- **Ambush**: a trap. It is set face-down in the support row and turned up when it activates. *normal* (one use), *lingering* (stays face-up after it resolves), *counter* (the fastest kind, can answer almost anything).

## Zones (per player)

Deck, Hand, Crypt (discard pile, public), Void (banished cards), Vault (a second deck of merge, stack and chord creatures, 0 to 15 cards), 5 creature slots, 5 support slots (rites and ambushes), 1 terrain slot.
Face-down cards in the field are secret. Stack creatures hold **charges** under them: cards attached to them.

## Deck rules (checked by the deck builder; the engine accepts any deck)

Main deck: at least 40 cards. Vault: at most 15. At most 3 copies of a card, fewer if the limit list says so (limit 0, 1 or 2).

## Starting

Each player shuffles and draws 5. The first player is chosen by chance. The first player does not draw on turn 1 and cannot attack on turn 1.

## A turn

1. **Draw**: draw 1 card.
2. **Upkeep**: banished-until cards return to their owner.
3. **Main 1**: take actions in any order (below).
4. **Battle**: attack with creatures. (Skipped by choosing the end phase.)
5. **Main 2**: the same actions as Main 1, no attacks.
6. **End**: if you hold more than 6 cards, discard down to 6. Until-end-of-turn effects stop.

### Main phase actions

- **Normal Summon** or **Set** one creature from the hand per turn.
  - Level 1-4: free. Level 5-6: **offer** 1 creature you control (it goes to the crypt). Level 7+: offer 2.
  - A Normal Summon places the creature face-up in attack position. A Set places it face-down in guard position.
- **Set** any number of rites and ambushes from the hand into free support slots.
- **Activate** a rite from the hand (or a set one), or activate a creature's effect.
- **Reveal** a face-down creature you set on an earlier turn: it turns face-up in attack position (this counts as a summon for the opponent's responses and cannot be done the turn it was set).
- **Change position** of a face-up creature between attack and guard, once per turn, not on the turn it was summoned or set, and not after it attacked.
- **Special summons** (below).
- Go to the Battle phase (not on the first player's first turn) or the End phase.

### Special summons

Creatures with their own method are put onto the field without using the Normal Summon.

- **Call**: an effect puts a creature onto the field ("Call from the hand"). A merge, invoke, stack or chord creature can only be Called if it was earlier summoned by its own method and has not since gone to a hand, deck or vault.
- **Merge Summon**: a merge creature from the Vault, by a rite that says so. The creature lists its materials (named cards, or a number of creatures of a kind). The materials are sent to the crypt, from the zones the rite allows (usually field and hand).
- **Invoke Summon**: an invoke creature from the hand, by a rite that says so. Offer cards (usually from hand and field) whose levels add up to at least the creature's level.
- **Stack Summon**: a stack creature from the Vault, any time you may take a main phase action. Put N face-up creatures you control with the same level as the stack creature (N is 2 unless the card says otherwise) under it as charges. They are not sent to the crypt. If the stack creature leaves the field, its charges go to the crypt. Effects may detach charges as a cost.
- **Chord Summon**: a chord creature from the Vault, any time you may take a main phase action. Choose a **lead** creature (a creature with the lead mark) and 1 to 3 other creatures (without the mark) you control so that all their levels add up to the chord creature's level. All are sent to the crypt.

A summon can be answered (see Responses). If it is negated the creature is destroyed and its summon effects do not happen.

## Battle

In the Battle phase, choose a face-up attack-position creature that has not attacked this phase (extra attacks may be granted) and choose a target: a creature of the opponent, or the opponent directly. A direct attack is only allowed when the opponent controls no creatures, unless the attacker says it can attack directly. A creature with *taunt* must be attacked first if the opponent controls any.

1. **Declare**: the opponent may respond.
2. **Flip**: a face-down target turns face-up (its flip effects start).
3. **Damage step**: both players may respond.
4. **Damage**:
   - Target in attack position: compare ATK. The higher side survives and the difference is damage to the loser's player. Equal: both are destroyed, no damage.
   - Target in guard position: compare the attacker's ATK with the target's DEF. If ATK is higher, the target is destroyed (and *pierce* creatures also deal the difference to the opponent). If DEF is higher, the attacker's controller takes the difference. Equal: nothing happens.
   - Direct attack: the attacker's ATK is damage.

Protection (cannot be destroyed by battle, replacement effects) stops the destruction but not the damage.

## Effects

- **Ignite** effects: you start them in your own main phase when nothing else is going on.
- **Trigger** effects: happen after an event ("When this card is summoned ..."). They are optional (the game asks) unless the text says otherwise.
- **Quick** effects: can be used any time you could respond, and in your own main phase.
- **Static** effects: always on while the card is face-up in the right zone. They need no chain.
- **Replace** effects: "if this would be destroyed, instead ...".
- **Once per turn**: the effect can be used once per turn by that card name, even if you own several copies. (Some say "each copy".) Once per duel is once for the whole game.

### Costs and targets

Costs are paid when you activate (discard, pay life, detach, send or banish a card). If you cannot pay, you cannot activate. Targets are chosen when you activate. If every target is gone when the effect resolves, the effect does not happen. An effect that asks you to choose more cards than exist ("discard 1 card" with an empty hand) does as much as it can; a cost is different: if you cannot pay all of it, you cannot activate.

### Spell speed and chains

Every effect has a **speed**: 1 (ignite, trigger, normal rites), 2 (quick effects, quick rites, ambushes), 3 (counter ambushes and counter effects).

- Activating an effect puts it on the **chain**. The other player then gets to respond: they may activate an effect whose speed is at least 2 and at least the speed of the last link. If they do, the first player may respond to that, and so on.
- When a player does not respond, the chain resolves **last link first**.
- A speed-3 effect can only be answered by another speed-3 effect.
- Effects that trigger during a chain's resolution wait until the whole chain has resolved, then start a new chain (the turn player's triggers first, so the other player's triggers resolve first).
- Rites and ambushes that resolve go to the crypt (not aura, gear, terrain or lingering ones). A negated one still goes to the crypt.

### Response windows

After these events the opponent of the acting player may respond (the game skips a window in which they have no possible response):
a summon, a Set, an attack declaration, the damage step, a phase change, and every chain link. A set ambush or rite cannot be used on the turn it was set unless it says it can.

## Information

Both players' crypts, voids, face-up cards, life and hand sizes are public. Hands, decks, vaults and face-down cards are secret to the other player.

## Glossary

- **Offer**: send a creature you control to the crypt as the cost of a high-level Normal Summon or Invoke.
- **Charge**: a card attached under a stack creature.
- **Lead**: a creature marked to start a chord summon.
- **Call**: Special Summon by an effect.
- **Banish until**: the card goes to the Void and comes back at the start of its owner's next turn.
