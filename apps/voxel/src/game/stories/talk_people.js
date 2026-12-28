/**
 * Dialogue trees of the people at the end of the story threads (see dialogue.js for the format and threads.js for the notes that lead to
 * them). Each tree has a first meeting, a second meeting after a gift, and often a different line at dusk or night. Flags are strings in a
 * per-world set; `read:<thread>:<index>` is set by reading a note, `met_*` and `*_gift` by these trees.
 * Style: at most 2 lines per node, each at most STORY_WORDS words (talk/style.js); the first meeting offers the gift within 2 clicks.
 */

/** A choice that ends the talk. */
const bye = text => ({text, end: true});

export const PEOPLE = {
  wren: {
    name: "Wren",
    entry: [{needs: "wren_gift", node: "again"}, {needs: "night", node: "night"}, {needs: "dusk", node: "dusk"}, {node: "day"}],
    nodes: {
      day: {say: ["You found me. Nobody looks up.", "The jar holds a little light. It hides best in daytime."], choices: [
        {text: "What is in the jar?", next: "gift"}, {text: "Who taught you to hide?", next: "grandfather"}, bye("Just passing through.")]},
      jar: {say: ["Light, a little. Ask nicely, then wait, like for a cat.", "It hides best in daytime, when there is plenty."], choices: [
        {text: "Who taught you this?", next: "grandfather"}, {text: "I will come back at dusk.", end: true, set: "wren_promised"}]},
      grandfather: {say: ["My grandfather says lamps are people thinking about each other.", "Look at one long enough and somebody looks back. I waved."], choices: [
        {text: "That is a good way to see it.", next: "gift"}]},
      dusk: {say: ["Nearly time. Watch the jar. I will not say when."], choices: [
        {text: "I will watch.", next: "glow"}, {text: "Tell me about the jar first.", next: "jar"}]},
      glow: {say: ["(The jar turns the colour of a very small, kind sun. Wren watches your face, not the jar.)", "Now you have seen it. You cannot stop having seen it."], choices: [
        {text: "How do you do it?", next: "grandfather"}, {text: "Thank you for showing me.", next: "gift"}]},
      night: {say: ["Look. Do not ask how. I do not know how I do it.", "(The jar glows. It lights her face from below, and the grass around.)"], choices: [
        {text: "Who taught you?", next: "grandfather"}, {text: "It is wonderful.", next: "gift"}]},
      gift: {say: ["Glow dust, from the bottom of the jar. Take a pinch.", "Put it somewhere dark, and the dark will be a little less sure."], choices: [
        {text: "Thank you, Wren.", give: ["glow_dust", 3], set: "wren_gift", end: true}]},
      again: {say: ["You came back. The jar says hello. It does not say much."], choices: [bye("Goodnight, Wren.")]},
    },
  },

  harl: {
    name: "Harl",
    entry: [{needs: "harl_gift", node: "again"}, {needs: "night", node: "night"}, {node: "day"}],
    nodes: {
      day: {say: ["Somebody finished the walk. Most turn back at the gull post.", "Sit. The kettle is on. The lamp and I are both old."], choices: [
        {text: "How long have you kept the lamp?", next: "years"}, {text: "What about the sock?", needs: "read:harl:2", next: "sock"}, {text: "What is that on the shelf?", next: "gift"}, bye("I am only passing.")]},
      years: {say: ["Forty-one years in March. I counted ninety-six stairs the first year.", "Then I stopped counting and they got easier. The job is mostly sitting."], choices: [
        {text: "Do you get lonely?", next: "lonely"}]},
      lonely: {say: ["Sometimes. But somewhere a sailor steers by this lamp and does not know my name.", "We are still very close. I think about that more than the sea."], choices: [
        {text: "A good way to be close.", next: "gift"}, bye("I should go.")]},
      sock: {say: ["Grey wool, one hole, smelled of somebody else's boat.", "It is on the windowsill. Nobody has claimed it. I can wait."], choices: [
        {text: "How long have you kept the lamp?", next: "years"}]},
      gift: {say: ["My father's compass. It stopped agreeing with north, but it points at something. A keeper needs none. Take it."], choices: [
        {text: "I will take care of it.", give: ["old_compass", 1], set: "harl_gift", end: true}]},
      night: {say: ["Shh. Not yet. I am about to light it.", "My favourite moment, and I still do it as if somebody were watching."], choices: [
        {text: "Go ahead.", next: "lit"}]},
      lit: {say: ["(He climbs. Later the lamp comes on, and the far water turns old gold.)", "Hear that? That is the whole sea noticing."], choices: [
        {text: "May I stay a while?", next: "gift"}, bye("Goodnight, Harl.")]},
      again: {say: ["You came back. The tea is still bad. I am glad anyway."], choices: [bye("Goodnight, Harl.")]},
    },
  },

  odile: {
    name: "Odile",
    entry: [{needs: "odile_gift", node: "again"}, {needs: "dusk", node: "dusk"}, {node: "day"}],
    nodes: {
      day: {say: ["You are in my light. No, stay. I needed a person there.", "I paint the hour before sunset. Eleven minutes, if I am quick."], choices: [
        {text: "What are you painting?", next: "paint"}, {text: "Why that hour?", next: "why"}, {text: "Could I see your work?", next: "gift"}, bye("I will let you work.")]},
      paint: {say: ["The hills. The sun is a hole in the picture; the hills are what it does.", "Near ones are warm, far ones blue. Distance is a colour."], choices: [
        {text: "Why that hour?", next: "why"}]},
      why: {say: ["At noon light hides everything. Low light gives every stone a shadow, and every shadow a colour.", "I used to fear the end of the day. Now I plan my life around it."], choices: [
        {text: "Could I see what you made?", next: "gift"}, bye("Thank you.")]},
      dusk: {say: ["Quiet, please. It is the eleven minutes."], choices: [{text: "I will be quiet.", next: "dusk2"}]},
      dusk2: {say: ["(She paints. The hills go rose, then violet, then shell-blue. She is silent until the last light goes.)", "There. That was a good one."], choices: [
        {text: "It was lovely to watch.", next: "gift"}]},
      gift: {say: ["Take this glass I look at light through. It is cracked, so it is honest."], choices: [
        {text: "Thank you, Odile.", give: ["lens_fragment", 1], set: "odile_gift", end: true}]},
      again: {say: ["You again. Good. Stand there. You make the shadows interesting."], choices: [bye("Goodbye, Odile.")]},
    },
  },

  tomas: {
    name: "Tomas",
    entry: [{needs: "tomas_gift", node: "again"}, {node: "first"}],
    nodes: {
      first: {say: ["Ilse? No, you are taller. Nobody is less like my sister.", "Sit. I have a fire and half a loaf. I am not lost."], choices: [
        {text: "Are you lost?", next: "lost", set: "met_tomas"}, {text: "Your sister is looking for you.", needs: "met_ilse", next: "sister", set: "met_tomas"},
        {text: "Can I share the loaf?", next: "gift", set: "met_tomas"}, bye("I will leave you to it.")]},
      lost: {say: ["I am exploring in a direction. It is different.", "...Fine, a little lost. But look at the fire: two sticks and a lot of language."], choices: [
        {text: "Do you want to go home?", next: "home"}]},
      home: {say: ["Yes. But I want to arrive with something. Ilse always finds a feather or a good stone.", "I come home with stories. So I will find a thing first."], choices: [
        {text: "I will keep my eyes open.", next: "gift"}]},
      sister: {say: ["You saw her? By the water? She always goes where the water is.", "Tell her... no, I will tell her myself. Tell her I wore a hat."], choices: [
        {text: "I will tell her.", next: "gift"}]},
      gift: {say: ["Take the rest of the loaf. I ate the other half and feel bad. The feeling is yours now."], choices: [
        {text: "Thank you, Tomas.", give: ["trail_loaf", 1], set: "tomas_gift", end: true}]},
      again: {say: ["Still here. Still not lost. I am being very brave about it."], choices: [bye("Good luck, Tomas.")]},
    },
  },

  ilse: {
    name: "Ilse",
    entry: [{needs: "ilse_gift", node: "again"}, {node: "first"}],
    nodes: {
      first: {say: ["You are not him. He walks too loudly.", "I am waiting for my brother, who is not lost. He will tell you himself."], choices: [
        {text: "I read his notes.", needs: "read:tomas:0", next: "notes", set: "met_ilse"}, {text: "I found him. He is by a fire.", needs: "met_tomas", next: "found", set: "met_ilse"},
        {text: "What is in your bag?", next: "gift", set: "met_ilse"}, {text: "I am only passing.", end: true, set: "met_ilse"}]},
      notes: {say: ["He wrote 'bring the good socks'. I did. They are in my bag.", "I am sitting because the socks have waited longer than I have."], choices: [
        {text: "I could carry a message.", next: "found"}]},
      found: {say: ["You found him? Is he warm? Is he wearing a hat?", "Tell him I have the socks, and soup. I am not angry. A little angry."], choices: [
        {text: "I will tell him.", next: "gift"}]},
      gift: {say: ["Two sweet things from my bag. He would want me to say they were his idea."], choices: [
        {text: "Thank you, Ilse.", give: ["jelly_pop", 2], set: "ilse_gift", end: true}]},
      again: {say: ["Still waiting. Everything lost ends up by water sooner or later."], choices: [bye("Goodbye, Ilse.")]},
    },
  },

  marit: {
    name: "Marit",
    entry: [{needs: "marit_gift", node: "again"}, {node: "first"}],
    nodes: {
      first: {say: ["Easy. Slowly. The bees like you, or have not decided yet.", "Forty thousand of them. My closest friends."], choices: [
        {text: "Do they ever sting you?", next: "sting"}, {text: "What do you tell them?", next: "tell"}, {text: "Is that honey?", next: "gift"}, bye("I will not disturb them.")]},
      sting: {say: ["Once or twice a year, always when I hurry. The bees have firm opinions about hurrying."], choices: [
        {text: "What do you tell them?", next: "tell"}]},
      tell: {say: ["Everything. When my husband died, I told them before the family.", "They said nothing. They hummed a bit lower for a week. I know that is silly."], choices: [
        {text: "It does not sound silly.", next: "gift"}]},
      gift: {say: ["Take bread with the dark honey. It is from the last hive, the one that breaks my rules."], choices: [
        {text: "Thank you, Marit.", give: ["trail_loaf", 2], set: "marit_gift", end: true}]},
      again: {say: ["Hello again. They have been telling me about you. Humming, really."], choices: [bye("Goodbye, Marit.")]},
    },
  },

  joss: {
    name: "Joss",
    entry: [{needs: "joss_letter", node: "again"}, {node: "first"}],
    nodes: {
      first: {say: ["Are you the person at the end of the road?", "I have carried this letter eleven days. I only want it to land somewhere."], choices: [
        {text: "I might be. Who is it from?", next: "from"}, {text: "I am only a visitor.", next: "visitor"}, {text: "Give it to me.", next: "letter"}]},
      visitor: {say: ["Everyone is, at first. Hold out your hand anyway. Some letters know who they are for."], choices: [{text: "Hold out a hand.", next: "letter"}]},
      from: {say: ["It does not say. The handwriting looks kind, if handwriting can. Here."], choices: [{text: "Take it.", next: "letter"}]},
      letter: {say: ["(Joss hands you the envelope. It is soft from being carried.)"], choices: [
        {text: "Open it.", set: "joss_letter", give: ["gnome_coin", 2], end: true, note: {key: "joss_letter_text", title: "The letter",
          text: "To you, who are reading this out here with nobody watching.\n\nI do not know who you are. I know you walked a long way for a piece of paper, and I am grateful for that.\n\nIf today was hard, I hope this softens one corner of it. If today was good, I hope it makes it a little better.\n\nEither way, you are standing on the same ground as the rest of us, and we are glad of you.\n\nWith care,\nSomeone who also walks"}}]},
      again: {say: ["Delivered. I feel lighter, which is wrong; it weighed nothing."], choices: [bye("Goodbye, Joss.")]},
    },
  },

  dorrit: {
    name: "Dorrit",
    entry: [{needs: "dorrit_gift", node: "again"}, {node: "first"}],
    nodes: {
      first: {say: ["Do not step on the corner, that is the sea.", "I draw things bigger than me and smaller than they are."], choices: [
        {text: "What is a map for?", next: "purpose"}, {text: "Is this map accurate?", next: "accurate"}, {text: "I followed your benches.", needs: "read:dorrit:2", next: "benches"}, {text: "May I have a map?", next: "gift"}]},
      purpose: {say: ["A map lets you be in two places: on the hill, with your head in the valley.", "It is the closest thing to flying I own."], choices: [
        {text: "May I have one?", next: "gift"}]},
      accurate: {say: ["No. Accurate enough to get you home, which is all a map promises.", "The coast cheats. I cut off a bay so the paper fits."], choices: [
        {text: "What is a map for, then?", next: "purpose"}]},
      benches: {say: ["You found the x's. Good. Hardly anyone sits on benches now.", "Sit on one whenever you can, and make an x."], choices: [
        {text: "What is a map for?", next: "purpose"}]},
      gift: {say: ["Take a folded one. The edges are lies. The middle is right."], choices: [
        {text: "Thank you, Dorrit.", give: ["wayfarer_map", 1], set: "dorrit_gift", end: true}]},
      again: {say: ["Back again. Sit, but not on the northern sea."], choices: [bye("Goodbye, Dorrit.")]},
    },
  },

  lucan: {
    name: "Lucan",
    entry: [{needs: "lucan_gift", node: "again"}, {needs: "night", node: "night"}, {node: "day"}],
    nodes: {
      day: {say: ["Daytime. Awful time for it. All that light and nothing to see.", "Come at night. I will have the telescope out, and explain it worse."], choices: [
        {text: "How does the telescope work?", next: "how"}, {text: "What do you look at?", next: "look"}, {text: "Could I look?", next: "gift"}, bye("Goodbye.")]},
      how: {say: ["Two lenses. One gathers far light into a small place; the second lets your eye stand there.", "Oldest trick there is. It still frightens me a little."], choices: [
        {text: "What do you look at?", next: "look"}]},
      look: {say: ["Planets, mostly. They wander, and I like that. Last winter Jupiter kept company with four moons for three weeks.", "Like watching a family have dinner."], choices: [
        {text: "Could I look?", next: "gift"}]},
      night: {say: ["Come here. Do not touch the glass. Put your eye to it."], choices: [{text: "Look.", next: "night_look"}]},
      night_look: {say: ["(A bright disc, and four points in a line beside it. Very still. Very far.)", "They are there when nobody looks. I find that comforting and odd."], choices: [
        {text: "Thank you.", next: "gift"}]},
      gift: {say: ["A lens fragment from my first telescope. I dropped it on purpose, to see how it broke."], choices: [
        {text: "Thank you, Lucan.", give: ["lens_fragment", 1], set: "lucan_gift", end: true}]},
      again: {say: ["You came back. The sky is still there. I check every night."], choices: [bye("Goodnight, Lucan.")]},
    },
  },
};
