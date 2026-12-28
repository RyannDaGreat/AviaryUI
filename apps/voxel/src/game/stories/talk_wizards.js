/**
 * Dialogue trees of the four wizards (see wizards.js for their towers). Each one works with light in a different way, shows one small spell
 * (`spell` names a function in spells.js), asks for a favour that sends you to a vignette or secret (`{loc:kind}` becomes a direction and a
 * distance from the wizard) and pays you when the game has recorded that you saw it (flag `seen:<kind>:<type>`, set by the vignettes).
 * Style: at most 2 lines per node, each at most STORY_WORDS words (talk/style.js); the spell is within 2 clicks of the first meeting.
 */

/** A choice that ends the talk. */
const bye = text => ({text, end: true});

export const WIZARDS = {
  ossian: {
    name: "Ossian",
    entry: [{needs: "ossian_gift", node: "again"}, {needs: ["ossian_favour", "seen:vignette:stone_circle"], node: "return"}, {needs: "ossian_favour", node: "waiting"}, {node: "first"}],
    nodes: {
      first: {say: ["Mind the third step. It is crooked, and so am I.", "I keep a very large prism. It is the useful part of the tower."], choices: [
        {text: "A prism?", next: "prism"}, {text: "Why is the tower crooked?", next: "crooked"}, {text: "Can you do magic?", next: "magic"}]},
      prism: {say: ["White light is a crowd of colours walking together. A prism is the doorman who sorts them.", "That is the only trick I know. It took sixty years."], choices: [
        {text: "Can you do magic?", next: "magic"}]},
      crooked: {say: ["It leaned a little in the first year, and I let it.", "A tower allowed to lean learns to stand. One forced straight stands badly."], choices: [
        {text: "Can you do magic?", next: "magic"}]},
      magic: {say: ["Magic is light doing something you did not expect. I can show you a small one.", "It is not for show. It is for noticing."], choices: [
        {text: "Show me.", spell: "rainbow", next: "after"}, bye("Another time.")]},
      after: {say: ["Red outside, violet inside. The sky does it better, but it will not stay put."], choices: [
        {text: "Is there anything I can do for you?", next: "favour"}, bye("Thank you.")]},
      favour: {say: ["A ring of lantern-lit stones stands {loc:stone_circle}. My knees refuse the road.", "Stand in it, and tell me whether the stones are warm."], choices: [
        {text: "I will.", set: "ossian_favour", end: true}]},
      waiting: {say: ["The stones are {loc:stone_circle}. No hurry."], choices: [bye("I am going.")]},
      return: {say: ["You went? And?", "...Warm. Yes, I thought so. Nobody else would have gone."], choices: [
        {text: "What is this?", next: "gift"}]},
      gift: {say: ["A linking book to a grey moor of fogbound lamps. I wrote one page; be kind to it."], choices: [
        {text: "Thank you, Ossian.", give: ["book_moor", 1], set: "ossian_gift", end: true}]},
      again: {say: ["The one who went to the stones. Come in, mind the step.", "Would you like the colours again?"], choices: [
        {text: "Yes, please.", spell: "rainbow", end: true}, bye("Goodbye, Ossian.")]},
    },
  },

  ysolde: {
    name: "Ysolde",
    entry: [{needs: "ysolde_gift", node: "again"}, {needs: ["ysolde_favour", "seen:vignette:swing_cliff", "seen:vignette:telescope"], node: "return"}, {needs: "ysolde_favour", node: "waiting"}, {node: "first"}],
    nodes: {
      first: {say: ["Careful with the dome. It is thinner than it looks. So am I.", "I study the hour before dark, when the sky has the most to say."], choices: [
        {text: "What do you study, exactly?", next: "study"}, {text: "Can you show me something?", next: "spell"}, {text: "Do you need anything?", next: "favour"}]},
      study: {say: ["Colour, mostly. Why the sky goes gold, then rose, then a blue like a held breath.", "It is all one light taking the long way through more air."], choices: [
        {text: "Can you show me something?", next: "spell"}, {text: "Do you need anything?", next: "favour"}]},
      spell: {say: ["Hold out your hand. I will bring the evening closer for a while."], choices: [
        {text: "Please.", spell: "dusk", next: "after"}, bye("Not now.")]},
      after: {say: ["There. The long way round, made short. Stay as long as it lasts."], choices: [
        {text: "Do you need anything?", next: "favour"}, bye("Thank you.")]},
      favour: {say: ["Sit on the cliff swing at sunset, then try the telescope on the hill. Which is better?", "Swing {loc:swing_cliff}. Telescope {loc:telescope}."], choices: [
        {text: "I will go and see.", set: "ysolde_favour", end: true}]},
      waiting: {say: ["Swing {loc:swing_cliff}. Telescope {loc:telescope}."], choices: [bye("I am on my way.")]},
      return: {say: ["Both? Which was better?", "...The swing. I thought so. The sky is better when you hold on."], choices: [
        {text: "What is that?", next: "gift"}]},
      gift: {say: ["A portal gun I built. It does what it says, which is rarer than it should be."], choices: [
        {text: "Thank you, Ysolde.", give: ["portal_gun", 1], set: "ysolde_gift", end: true}]},
      again: {say: ["Would you like the evening again? It costs me a few minutes of dark."], choices: [
        {text: "Yes, please.", spell: "dusk", end: true}, bye("Goodbye, Ysolde.")]},
    },
  },

  pip: {
    name: "Pip",
    entry: [{needs: "pip_gift", node: "again"}, {needs: ["pip_favour", "seen:secret:fairy_door"], node: "return"}, {needs: "pip_favour", node: "waiting"}, {node: "first"}],
    nodes: {
      first: {say: ["Oh! A tall one! Everyone is tall. Hello.", "I am Pip, a wizard. Do not laugh. Well, laugh kindly."], choices: [
        {text: "What kind of wizard?", next: "kind"}, {text: "Why a mushroom?", next: "why"}, {text: "Show me a spell.", next: "spell"}]},
      kind: {say: ["Small lights. Big lights are for big problems, and I have none.", "There are more dark corners than big problems."], choices: [
        {text: "Show me a spell.", next: "spell"}]},
      why: {say: ["It was here when I came. I asked to stay, it did not say no.", "That is the whole of my property law."], choices: [
        {text: "Show me a spell.", next: "spell"}]},
      spell: {say: ["Stand still. Mind your feet. The lights come up through the ground."], choices: [
        {text: "Ready.", spell: "glow", next: "after"}]},
      after: {say: ["Ha! Every one is a very small sun with a very small opinion."], choices: [
        {text: "Could I do something for you?", next: "favour"}, bye("Thank you, Pip.")]},
      favour: {say: ["A friend lives behind a tiny tree door, {loc:fairy_door}.", "I have not seen them in ages. Knock twice for me."], choices: [
        {text: "I will knock twice.", set: "pip_favour", end: true}]},
      waiting: {say: ["The door is {loc:fairy_door}. It is small; look twice."], choices: [bye("I will find it.")]},
      return: {say: ["You knocked? What did they say?", "...Nothing, and the light was on. That is the best answer. Oh, thank you."], choices: [
        {text: "You are welcome.", next: "gift"}]},
      gift: {say: ["Take this map. I drew it from what the mice told me, so mind the north."], choices: [
        {text: "Thank you, Pip.", give: ["wayfarer_map", 1], set: "pip_gift", end: true}]},
      again: {say: ["Hello again! More lights? I am practically made of them."], choices: [
        {text: "Yes, please.", spell: "glow", end: true}, bye("Goodbye, Pip.")]},
    },
  },

  sabra: {
    name: "Sabra",
    entry: [{needs: "sabra_gift", node: "again"}, {needs: ["sabra_favour", "seen:vignette:wishing_well"], node: "return"}, {needs: "sabra_favour", node: "waiting"}, {node: "first"}],
    nodes: {
      first: {say: ["Mind the colours on the floor. They are the windows' leftovers.", "I melt sand until it behaves. What is sand but light not yet told?"], choices: [
        {text: "What are the windows for?", next: "windows"}, {text: "Is there a spell?", next: "spell"}, {text: "Any favours I could do?", next: "favour"}]},
      windows: {say: ["Each colour is a metal in the glass: copper green, cobalt blue, gold red.", "The floor goes amber, green, then blue by evening. The sun planned it; I get the credit."], choices: [
        {text: "Is there a spell?", next: "spell"}, {text: "Any favours I could do?", next: "favour"}]},
      spell: {say: ["Only one: the first hour of the day. It costs me little."], choices: [
        {text: "Show me.", spell: "dawn", next: "after"}, bye("Another time.")]},
      after: {say: ["Look at the floor. Amber first. The glass remembering what it was made for."], choices: [
        {text: "Any favours I could do?", next: "favour"}, bye("Thank you, Sabra.")]},
      favour: {say: ["Somewhere there is a wishing well. I have never seen one, only sand.", "Nearest: {loc:wishing_well}. Toss a coin and wish me well."], choices: [
        {text: "I will.", set: "sabra_favour", end: true}]},
      waiting: {say: ["The well is {loc:wishing_well}. Bring a brass coin."], choices: [bye("On my way.")]},
      return: {say: ["You threw it? What did you wish for me?", "...Do not tell me. A told wish is a spent wish. Thank you."], choices: [
        {text: "What is that?", next: "gift"}]},
      gift: {say: ["Two shards of a lens cracked in the kiln. They still bend light."], choices: [
        {text: "Thank you, Sabra.", give: ["lens_fragment", 2], set: "sabra_gift", end: true}]},
      again: {say: ["You came back. Morning again? I have plenty."], choices: [
        {text: "Yes, please.", spell: "dawn", end: true}, bye("Goodbye, Sabra.")]},
    },
  },
};
