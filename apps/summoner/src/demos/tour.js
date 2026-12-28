/**
 * Steps of the deck builder tour. `target` is the value of a data-tour attribute in the builder.
 */
export const TOUR_STEPS = [
  {target: 'search', title: 'Search', text: 'Type part of a name or of the rules text. Every word you type must appear in the card.'},
  {target: 'filters', title: 'Filters', text: 'Narrow the pool by type, element, kind, archetype and level. Clear resets them all.'},
  {target: 'cards', title: 'The pool', text: 'Click a card to add a copy to your deck; right-click or press Backspace to take one out. Merge, stack and chord creatures go to the vault by themselves.'},
  {target: 'deck', title: 'Your deck', text: 'The main deck needs 40 cards or more, the vault at most 15, and no card more than 3 times. A red number on a card is the limit list.'},
  {target: 'stats', title: 'Curve and checks', text: 'The bars show how many creatures you have at each level. Problems are listed in red until the deck is legal.'},
  {target: 'open', title: 'Start from a deck', text: 'Open any of the fourteen prebuilt decks as a copy, or one of your own.'},
  {target: 'save', title: 'Save it', text: 'Save keeps the deck in this browser. The file buttons next to it save and open deck files.'},
];
