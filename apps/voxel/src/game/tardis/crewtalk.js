/**
 * What the people of the Tardis say. All lines are original (nothing is quoted from any show) and short enough for a child to read.
 *
 *   DOCTOR_TALK / TEACHER_TALK   dialogue trees in the format of stories/dialogue.js, merged into stories/talk.js DIALOGUES: `crew_doctor`, `crew_doctor_follow` (the Doctor
 *                                while he comes along: the invite line becomes "Stay here"), `crew_teacher`, `crew_teacher_follow`
 *   CREW_SPELLS                  the "Come with me" and "Stay here" answers; stories/spells.js merges them into SPELLS (a spell is a function of the game that returns what is said)
 *   AMBIENT, K9_LINES            the little remarks they make while you stand near, and K9's report lines
 *
 * The Doctor is grumpy, grand, forgetful and kind; he calls the player "young person" and gets a name wrong now and then. The Schoolteacher is practical, curious and warm.
 */
import {inviteCrew} from "./crew.js";

/** A choice that ends the talk. */
const bye = text => ({text, end: true});

/**
 * Pure function. A dialogue tree from a character sheet: a first meeting, a menu of topics, one follow-up line per topic, a goodbye, and the invite (Come with me) or dismiss (Stay here).
 *
 * @param {object} c
 * @param {string} c.name - what the UI calls the speaker
 * @param {string[]} c.first - the first meeting
 * @param {string} c.menu - the line over the menu on later visits
 * @param {{id: string, ask: string, say: string[], more: string[]}[]} c.topics
 * @param {string[]} c.bye - what is said when the player says goodbye
 * @param {string} c.who - the crew key used in the spell names ("doctor", "teacher")
 * @param {boolean} c.following - true when the character is already coming along: the menu offers "Stay here" instead of "Come with me"
 * @returns {object} tree
 *
 * @example crewTree({name: "A", first: ["Hi."], menu: "Yes?", topics: [{id: "t", ask: "Why?", say: ["Because."], more: ["Really."]}], bye: ["Bye."], who: "doctor", following: false}).nodes.menu.choices.map(x => x.text) // ["Why?", "Come with me", "Goodbye"]
 * @example crewTree({name: "A", first: ["Hi."], menu: "Yes?", topics: [], bye: ["Bye."], who: "doctor", following: true}).nodes.menu.choices[0].spell // "crew_stay_doctor"
 */
export function crewTree({name, first, menu, topics, bye: goodbye, who, following}) {
  const nodes = {
    first: {say: first, choices: [{text: "Hello.", next: "menu", set: `${who}_met`}]},
    menu: {say: [menu], choices: [
      ...topics.map(t => ({text: t.ask, next: t.id})),
      following ? {text: "Stay here", spell: `crew_stay_${who}`} : {text: "Come with me", spell: `crew_come_${who}`},
      {text: "Goodbye", next: "bye"},
    ]},
    bye: {say: goodbye, choices: [bye("Goodbye.")]},
  };
  for (const t of topics) {
    nodes[t.id] = {say: t.say, choices: [{text: "Tell me more.", next: `${t.id}_more`}, {text: "Something else.", next: "menu"}]};
    nodes[`${t.id}_more`] = {say: t.more, choices: [{text: "Something else.", next: "menu"}, bye("Goodbye.")]};
  }
  const entry = [{needs: `${who}_met`, node: "menu"}, {node: "first"}];
  return {name, entry, nodes};
}

/** The Doctor's character sheet. */
const DOCTOR = {
  name: "Doctor", who: "doctor",
  first: ["Hm? Oh. A visitor, young person.", "Do not touch that. Or that. Well, that one is fine."],
  menu: "Yes, yes. What is it, young person?",
  topics: [
    {id: "ship", ask: "The Tardis", say: ["This is the Tardis. It is bigger inside than out.", "Do not make that face. Everybody makes that face."],
      more: ["It goes anywhere, and anywhen, when it is in a good mood.", "I built it. Or I borrowed it. Or it borrowed me."]},
    {id: "go", ask: "Where should I go?", say: ["Everywhere, young person! The ship picks. It has opinions.", "Look at the sky, the caves, the old places. Nobody does."],
      more: ["And take a lamp. A good traveller always takes a lamp.", "Also a sandwich. Not for me. I am not hungry. Am I?"]},
    {id: "self", ask: "Who are you?", say: ["A traveller. An old, cross, busy one.", "The schoolteacher says I am kind. I tell her to hush."],
      more: ["Many names. Doctor... Mister... Professor Something. It will come to me.", "Your name again? Pam? Pip? No matter. Young person will do."]},
    {id: "dog", ask: "Who is the dog?", say: ["That box on wheels? Not mine. He just follows me about.", "He is a good listener. He never says what I want, though."],
      more: ["His nose is not for smelling. Keep clear of the front end."]},
  ],
  bye: ["Off you go, then. Mind the doors.", "Do not touch the console. Yes, I saw you looking."],
};

/** The Schoolteacher's character sheet. */
const TEACHER = {
  name: "Schoolteacher", who: "teacher",
  first: ["Oh! Hello. Sorry, I am still learning the doors.", "I am a schoolteacher, really. This was not my plan."],
  menu: "Hello again. What can I do for you?",
  topics: [
    {id: "ship", ask: "The Tardis", say: ["I counted the rooms yesterday. Today the number changed.", "The Tardis hums when it is happy. I think it likes you."],
      more: ["Mind the console room floor. I have slipped twice.", "The Doctor says gleaming. I say slippery."]},
    {id: "go", ask: "Where should I go?", say: ["Go somewhere high. Then ask why the land is shaped that way.", "Look first, then ask questions. The questions are the best part."],
      more: ["Take food and a map. Take a friend, if you can.", "And write things down. You will forget. I always do."]},
    {id: "self", ask: "Who are you?", say: ["I teach history and a little science. Mostly I ask questions.", "It gets me into trouble. The good kind, so far."],
      more: ["The Doctor is cross with everything, but kind to people.", "Watch what he does, not what he says."]},
    {id: "dog", ask: "What about the dog?", say: ["The robot? A dear. He scans ahead and says what is safe.", "He does not like stairs. Nobody has asked him why."],
      more: ["If he is hurt, he needs iron or copper, not a bandage."]},
  ],
  bye: ["Take care out there. Come back. The Tardis is quiet without company."],
};

export const DOCTOR_TALK = {crew_doctor: crewTree({...DOCTOR, following: false}), crew_doctor_follow: crewTree({...DOCTOR, following: true})};
export const TEACHER_TALK = {crew_teacher: crewTree({...TEACHER, following: false}), crew_teacher_follow: crewTree({...TEACHER, following: true})};

/** What each person says when the player asks them to come along or stay (the spell's return value is shown as the answer). */
const ANSWERS = {
  doctor: {come: "Come with you? Hm. I could do with some air. Keep up, young person.", stay: "Stay here? Yes. Someone must mind the ship. Do not be long."},
  teacher: {come: "Come with you? Yes, please! I would love to see more. Lead on.", stay: "I will wait here. Come back and tell me everything."},
};

/**
 * The dialogue spells for "Come with me" and "Stay here" (stories/spells.js merges this table into SPELLS). Commands: each makes the nearest Doctor or Schoolteacher follow the
 * player or stay put (crew.js `inviteCrew`) and returns what the person answers.
 */
export const CREW_SPELLS = Object.fromEntries(["doctor", "teacher"].flatMap(who => [
  [`crew_come_${who}`, g => { inviteCrew(g, who, true); return ANSWERS[who].come; }],
  [`crew_stay_${who}`, g => { inviteCrew(g, who, false); return ANSWERS[who].stay; }],
]));

/** Short remarks made now and then while the player stands near (said as "Speaker: line"). */
export const AMBIENT = {
  doctor: ["Hmm. Who moved my... no, never mind.", "Do not lean on that.", "I am certain I left it here. Whatever it was.", "Young person, mind your feet. The ship is old and sulks.", "Splendid. Or is it dreadful? I cannot tell."],
  teacher: ["I should write that down.", "Is it just me, or is the floor humming?", "Somebody should invent a ship that makes tea.", "I wonder how many rooms there are today.", "Mind the step. There is always a step."],
};

/** K9's report lines, by what happens. A robot: short, flat and polite. */
export const K9_LINES = {
  joined: ["Understood. I will follow you.", "Joining you. All systems working."],
  idle: ["Scanning. Nothing dangerous. Nothing interesting, either.", "Battery fine. Wheels fine. Ears fine. Mood: unknown.", "Question: are we going somewhere?", "Report: the ground is flat. The sky is up.", "I am listening. I hear nothing important."],
  alert: ["Hostile creature near. Weapon ready.", "Danger. Stay behind me.", "Target found. Stand clear."],
  fire: ["Firing."],
  hurt: ["Damage taken. Systems low."],
  down: ["Power low. I need repair. Iron or copper, please."],
  repaired: ["Repair complete. Thank you, friend.", "Systems working again. Good as new."],
  sit: ["Holding position."],
  follow: ["Following."],
};

/**
 * Pure function. A line picked from a list by a number (any integer: a phase, a counter).
 *
 * @param {string[]} lines
 * @param {number} n
 * @returns {string}
 * @example lineOf(["a", "b", "c"], 4) // "b"
 * @example lineOf(["a", "b", "c"], -1) // "c"
 */
export const lineOf = (lines, n) => lines[((Math.floor(n) % lines.length) + lines.length) % lines.length];
