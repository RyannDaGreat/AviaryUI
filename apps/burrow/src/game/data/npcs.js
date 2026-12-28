/**
 * Town NPCs (data only). Who they are, what they say and how they fight back. When they move in and what they sell is in data/shops.js.
 *
 * Entry fields: title, names (personal names, one is drawn when the NPC first arrives), w, h (hit box px), size (sprite px), hp, defense (at tier 1; both grow with the tier),
 * speed (px/s), attack ({kind: "melee", dmg, reach (px), cooldown} or {kind: "shoot", proj, dmg, range (px), speed, cooldown}), anim (frame counts), frames and sprite (atlas keys),
 * dialogue (lines per mood: greet, day, night, hurt, danger, bought, broke), service ("heal" for the nurse).
 * Moods: greet (first time you talk after they arrive), day and night (by the hour), hurt (under half health), danger (a boss or an event is on), bought and broke (after a purchase / when you cannot pay).
 */
/** Growth of NPC hit points and attack damage per tier above the first. */
export const NPC_TIER_GROWTH = 0.25;

const ANIM = {idle: 2, walk: 4};

/** Pure function. Atlas keys of an NPC's frames. @example npcFrames("tinker").idle // ["npc:tinker:idle_0", "npc:tinker:idle_1"] */
export const npcFrames = key => Object.fromEntries(Object.entries(ANIM).map(([name, n]) => [name, Array.from({length: n}, (_, i) => `npc:${key}:${name}_${i}`)]));

/** Pure function. One NPC row with defaults and its frame keys. @example npcRow("tinker", {title: "Tinker"}).sprite // "npc:tinker:idle_0" */
const npcRow = (key, o) => {
  const frames = npcFrames(key);
  return {key, w: 14, h: 26, size: [22, 30], hp: 100, defense: 2, speed: 60, anim: ANIM, frames, sprite: frames.idle[0], service: null, ...o};
};

export const NPCS = {
  tinker: npcRow("tinker", {
    title: "Tinker", names: ["Pim", "Wick", "Dobbin", "Nib", "Tuck", "Fenwick", "Spool", "Hatch"],
    attack: {kind: "melee", dmg: 6, reach: 22, cooldown: 0.9},
    dialogue: {
      greet: ["Hello. I fix things and sell the things I could not fix.", "A house with a table. Good. I can work with a table.", "Rope, torches, bombs. Please do not stand near the bombs."],
      day: ["Pick still sharp? Mine never are.", "A strong back beats a good pick. A good pick helps too."],
      night: ["It is dark. I like it. Fewer customers talk.", "Hear that? That is the night noticing us."],
      hurt: ["Ow. I only fix things, I do not get fixed.", "Something bit my elbow."],
      danger: ["Everyone inside. Close the door. Please.", "That sound is not a good sound."],
      bought: ["Good choice. Mind the fuse.", "Thank you. Do bring the pick back if it breaks."],
      broke: ["Not enough coins. I would give you a discount, but I have already tried it on myself.", "Come back with more. I will be here."],
    },
  }),
  herbalist: npcRow("herbalist", {
    title: "Herbalist", names: ["Tansy", "Bryony", "Hyssop", "Yarrow", "Sorrel", "Mallow", "Teasel", "Clary"],
    attack: {kind: "shoot", proj: "bolt_emerald", dmg: 7, range: 170, speed: 360, cooldown: 1.2},
    dialogue: {
      greet: ["You carry a plant. Good. I can tell what it is by the smell.", "I would like a house with a window. And a door that shuts.", "Everything here is a medicine if you use little enough."],
      day: ["Sunpetals open at noon. Watch them.", "The meadow is kind this week."],
      night: ["Moonbloom opens now. I will be quiet, so it does not close.", "Night is when the roots talk."],
      hurt: ["That one was not on the herb list.", "I need a leaf. Several leaves."],
      danger: ["I will hide among the pots. Do not tell them.", "No gathering today."],
      bought: ["Take it with water. Or without. Mostly with.", "May it taste better than it smells."],
      broke: ["The plants do not take credit, and neither do I.", "A few more coins and it is yours."],
    },
  }),
  smith: npcRow("smith", {
    title: "Smith", names: ["Brannoch", "Grist", "Hobb", "Ansel", "Rudd", "Garrick", "Odo", "Burl"],
    hp: 130, attack: {kind: "melee", dmg: 10, reach: 24, cooldown: 1.1},
    dialogue: {
      greet: ["Ferrite. I can feel it in your pack. Show me.", "A house, an anvil and a quiet evening. That is all I ask.", "Steel does not care how you feel. I like that about it."],
      day: ["Sun on the anvil, hammer in the hand.", "A blade should be earned, not bought. But I take coins."],
      night: ["Sparks look better in the dark.", "Night shift. The metal does not sleep."],
      hurt: ["I have been hit by worse. Mostly myself.", "That left a mark. On my apron."],
      danger: ["Stay behind me. Actually, stay behind the anvil.", "I will hold the door."],
      bought: ["Good steel. Do not use it as a lever.", "That one rings true."],
      broke: ["Metal costs. So does my time.", "Come back with the full price."],
    },
  }),
  nurse: npcRow("nurse", {
    title: "Nurse", names: ["Linnet", "Wren", "Dilly", "Posy", "Ottoline", "Pell", "Sedge", "Marrow"],
    service: "heal", attack: {kind: "melee", dmg: 4, reach: 20, cooldown: 1},
    dialogue: {
      greet: ["You are bigger than you were. Healthier, I mean. Sit.", "Heal for coins, as long as you leave the bandages alone.", "I do not ask how it happened. I ask where it hurts."],
      day: ["Drink water. Rest. Both are free.", "A good day is one where nobody needs me. Today is not that."],
      night: ["Night patients are the loud ones.", "Keep the lamp lit. I read better that way."],
      hurt: ["Physician, heal thyself. I am trying.", "I have a spare bandage. For me, this time."],
      danger: ["Come inside. I will see to you there.", "If it bleeds, bring it to me."],
      bought: ["Better? Good. Try not to undo my work.", "There. Good as most things."],
      broke: ["I do not heal on credit.", "You are short on coins. I can still tell you to sit down."],
    },
  }),
  trader: npcRow("trader", {
    title: "Trader", names: ["Quill", "Barnaby", "Tobin", "Mercer", "Cobb", "Lazlo", "Nettle", "Hollis"],
    attack: {kind: "shoot", proj: "knife", dmg: 8, range: 150, speed: 420, cooldown: 1.4},
    dialogue: {
      greet: ["Four of you in one town. A market, then. Let me set up.", "Blocks, lamps, furniture. If it holds a roof, I have it.", "I buy low, sell low, and it still works out. Do not ask."],
      day: ["Fine weather for walls.", "A town without a market is a camp."],
      night: ["I keep the lamp on. It sells things.", "Night customers are the best customers."],
      hurt: ["I am not insured for this.", "Please do not damage the goods. Or me."],
      danger: ["Close early today.", "Everything must go. Into the cellar."],
      bought: ["A pleasure. Do come again.", "Good. Hammer is in the back if you need it."],
      broke: ["I do not do free. I do reasonable.", "Just a few more coins."],
    },
  }),
  wanderer: npcRow("wanderer", {
    title: "Wanderer", names: ["Odalys", "Rook", "Sable", "Kestrel", "Vesper", "Thrush", "Marlow", "Drift"],
    attack: {kind: "melee", dmg: 8, reach: 26, cooldown: 1},
    dialogue: {
      greet: ["I saw the great eye close. I heard you did that. I came to meet you.", "Wings and hooks. I find them. I sell them. I leave.", "I do not stay anywhere. This house is an exception."],
      day: ["Wind from the east. Good for gliding.", "I have been to the sky islands. They are lonely."],
      night: ["The stars are closer from the roof.", "I walk better at night. Fewer people to apologise to."],
      hurt: ["I am fast. Usually.", "That was a good hit. I will remember it."],
      danger: ["I have seen worse. I did not like it either.", "Stay low."],
      bought: ["Fly well.", "It is lighter than it looks."],
      broke: ["I cannot give this away. Wings cost.", "Save up. I will be here. Probably."],
    },
  }),
  gunner: npcRow("gunner", {
    title: "Gunner", names: ["Flint", "Ryker", "Calloway", "Dutch", "Bram", "Sloane", "Harker", "Tuck"],
    attack: {kind: "shoot", proj: "bullet_ferrite", dmg: 12, range: 260, speed: 620, cooldown: 0.8},
    dialogue: {
      greet: ["The big worm is dead. Good. Now I can sell in peace.", "Guns, powder and shot. Do not run with any of it.", "A house with thick walls, please. And a lock."],
      day: ["Quiet day. I distrust quiet days.", "Cleaning the barrel. It never stays clean."],
      night: ["Eyes up. Things move at night.", "I sleep with one eye open and one on the window."],
      hurt: ["You should see the other one.", "That stung. The next one will not."],
      danger: ["Get down. Let me work.", "Stay behind the barrel."],
      bought: ["Aim true. Count your shots.", "She is loaded. Do not look down the end."],
      broke: ["Ammo costs money. So does everything.", "Come back flush."],
    },
  }),
  wizard: npcRow("wizard", {
    title: "Wizard", names: ["Aldous", "Ysmay", "Thessaly", "Orlo", "Fennimore", "Zephra", "Quillon", "Perdita"],
    attack: {kind: "shoot", proj: "bolt_amethyst", dmg: 12, range: 230, speed: 460, cooldown: 1},
    dialogue: {
      greet: ["The queen is gone. The hive hums differently. I came to listen.", "Staffs and books. Mind the books. They bite.", "A tower would be better. A house will do."],
      day: ["Magic is just very patient arithmetic.", "I lost my hat. It is on my head."],
      night: ["The stars are in a good position. I do not know why that matters. It sounds right.", "Do not whistle near the wand shelf."],
      hurt: ["Ouch. That was rude.", "I did not plan for this. I planned for everything else."],
      danger: ["I will cast something. Possibly helpful.", "Back. I am about to be very busy."],
      bought: ["Handle with respect and a steady hand.", "It will want to hum. Let it."],
      broke: ["Spells cost mana, staffs cost coins.", "A few more coins and it is yours."],
    },
  }),
  mechanic: npcRow("mechanic", {
    title: "Mechanic", names: ["Sprocket", "Tolliver", "Gimbal", "Rivet", "Lathe", "Pawl", "Shim", "Axel"],
    attack: {kind: "shoot", proj: "spark_cog", dmg: 14, range: 210, speed: 520, cooldown: 0.9},
    dialogue: {
      greet: ["I heard the big machine stop. It was a good machine. Mostly.", "Cogs, springs and things that spin. Sit, I will explain.", "A house with a bench. I will bring the rest."],
      day: ["Everything is a lever if you are brave enough.", "I oiled the door. It still squeaks. It has opinions."],
      night: ["Gears are quiet at night. I like it that way.", "Do not touch the red switch. It is nothing. It is red."],
      hurt: ["My spring is out of place.", "Not on the gears. Please not on the gears."],
      danger: ["Wind the door. Wind it tight.", "I have a plan. It involves running."],
      bought: ["Wind it, then wait. That is the whole trick.", "Keep it dry."],
      broke: ["Parts cost. Labour is free. Coins are not.", "Come back with a few more."],
    },
  }),
  brewer: npcRow("brewer", {
    title: "Brewer", names: ["Hopkin", "Malt", "Stoup", "Tamsin", "Brindle", "Tun", "Mash", "Gill"],
    attack: {kind: "shoot", proj: "ember", dmg: 15, range: 190, speed: 380, cooldown: 1.3},
    dialogue: {
      greet: ["The warden is gone. The air smells of ash and old iron. I came with kettles.", "Potions, strong ones. Take half and wait a minute.", "A house with a stove. Please, a stove."],
      day: ["Best brews are slow brews.", "I tasted a mushroom. Mistake. Interesting mistake."],
      night: ["Steam is nicer in the dark.", "The cauldron hums. I do not know why. I am not complaining."],
      hurt: ["That spilled the good batch.", "I am more spill than person now."],
      danger: ["Keep the kettle on. We might need it.", "Close the lid. Close the door. Close everything."],
      bought: ["Drink slow. It is stronger than it looks.", "Cheers. Do not lose the cork."],
      broke: ["The good stuff costs the good coins.", "Bring more and we will talk."],
    },
  }),
};

/** Query. The NPC data row for a key; throws for an unknown key. @example npcDef("tinker").title // "Tinker" */
export function npcDef(key) {
  const d = NPCS[key];
  if (!d) throw new Error(`unknown npc "${key}"`);
  return d;
}

/**
 * Pure function. Plain-language list of what an NPC still needs before moving in, from a shops.js arrival rule. Used by the housing panel.
 *
 * @param {{tier?: number, coins?: number, carry?: string[], maxHp?: number, npcs?: number, flag?: string}} rule
 * @param {(itemKey: string) => string} [itemName] item key -> display name
 * @returns {string[]}
 *
 * @example arrivalNeeds({tier: 1, coins: 50}) // ["Reach tier 1", "Carry 50 coins"]
 */
export function arrivalNeeds(rule, itemName = k => k) {
  const out = [];
  if (rule.tier) out.push(`Reach tier ${rule.tier}`);
  if (rule.flag) out.push(`Beat ${rule.flag.replace(/^beat_/, "").replace(/_/g, " ")}`);
  if (rule.coins) out.push(`Carry ${rule.coins} coins`);
  if (rule.carry) out.push(`Carry one of: ${rule.carry.map(itemName).join(", ")}`);
  if (rule.maxHp) out.push(`Have ${rule.maxHp} maximum health`);
  if (rule.npcs) out.push(`${rule.npcs} townspeople living in town`);
  return out;
}
