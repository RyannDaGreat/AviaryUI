/**
 * The words of the villager talks: a table of line templates. Data only. The facts a line may use are listed in talk/facts.js (every one is real state of the world or
 * of the person: no line may claim something the game does not have, so there is nothing here about sleep or hunger beyond the "eating" act some villagers really do;
 * a later daily-life system adds its own facts and rows).
 * Row format and slot syntax: talk/picker.js.
 *
 * Voice and rule (owner: "Keep conversations with NPC's short and meaningful and not meandering"; the numbers are in talk/style.js, tests/talkshort.mjs checks them):
 * one line says ONE thing that matters, in at most LINE_WORDS words, with a concrete detail. No hello, no goodbye, no joke chains. Nothing here is a line from any game or book.
 *
 * Two kinds of table:
 *   REMARK_TIERS   what a person says the moment the talk opens: the FIRST tier that has a fresh line fitting the facts wins (a meteor storm before the weather, the weather
 *                  before the job), so the opening is always the most relevant thing and never a greeting
 *   TEMPLATES      the answers to the topics the player can ask about; each topic keeps unconditional rows so that it can always answer
 * `{where}` is a short direction ("north-east, about 120 steps", 5 words) and `{place}` is the landmark's name (at most PLACE_WORDS words).
 */
import {compile} from "./picker.js";

/** The topics a player can ask about, in the order they are offered, with the ways the question is worded (one is picked each time). */
export const ASKS = {
  work: ["What do you do here?", "Tell me about your work.", "How is the work?"],
  town: ["Tell me about the town.", "What is this place like?", "How are things here?"],
  weather: ["What is the sky doing?", "Any weather coming?", "What do you make of the weather?"],
  rumour: ["Heard anything lately?", "Any news?", "What is the talk around here?"],
  where: ["Is there anything worth seeing?", "Where should I go from here?", "Know any good places?"],
};
export const TRADE_ASKS = ["Let's trade.", "What do you sell?", "Can I buy something?"];
export const BYE_ASKS = ["Goodbye.", "I have to go.", "See you around."];
/** The words for what a topic was about, for "last time we talked about ...". */
export const ABOUT = {work: "your work", town: "the town", weather: "the weather", rumour: "the news", where: "places to see"};
/** The most words a landmark name may have (it fills `{place}`; tests/talkshort.mjs checks it). */
export const PLACE_WORDS = 4;

/** What a person says when the talk opens, best reason first. One list of rows per tier. */
const REMARKS = [
  // 1. the sky is falling: nothing else matters now
  [
    ["Rocks are falling from the sky. Stay clear of the hills.", {meteor: "falling"}],
    ["Shooting stars soon. Keep off open ground.", {meteor: "warning"}],
    ["My knees say rocks are coming. Meteors.", {meteor: "warning", age: "elder"}],
    ["The meteors are done. The craters stay hot. Mind your boots.", {meteor: "over"}],
  ],
  // 2. what you did to the town
  [
    ["I know what you did. I am watching you.", {mood: "wary"}],
    ["You are not welcome here. Walk softly.", {unwelcome: true}],
    ["You took a job from the board. Finish it.", {jobTaken: true}],
    ["The town speaks well of you. People nod as you pass.", {mood: "glad"}],
  ],
  // 3. what the town lacks (a thing the player can fix)
  [
    ["We are short of {lowGood}. Bring some; we pay well.", {lowGood: true}],
  ],
  // 4. the weather, when it is bad
  [
    ["Thunder. Stay off the hilltops.", {weather: "storm"}],
    ["Blizzard. Stay near a roof.", {weather: "blizzard"}],
    ["Pouring. Even the ducks are cross.", {weather: "heavy"}],
    ["Rain does the watering for me today.", {weather: ["rain", "drizzle"], job: ["gardener", "farmer"]}],
    ["Rain. Good for the beds, bad for the boots.", {weather: ["rain", "drizzle"]}],
    ["Fog. I can hear the road but not see it.", {weather: "fog"}],
    ["Sand in my teeth. Keep your mouth shut.", {weather: "sand"}],
    ["Snow again. My toes have given up.", {weather: "snow"}],
  ],
  // 5. the hour, at the edges of the day
  [
    // the gnome's own day first (alive/life.js): it says what it is doing before it says what hour it is
    ["Off to bed. Early start tomorrow.", {life: "toBed"}],
    ["Off to eat. Walk with me? No? Fine.", {life: "toMeal"}],
    ["Waiting for my bowl. Do not tell the cook it is slow.", {life: "queue"}],
    ["Soup. Eating it. Talk later.", {life: "eat"}],
    ["Stirring. Do not ask me to taste it. I have tasted it.", {life: "cook"}],
    ["Mm? Five more minutes. Oh. You woke me.", {woken: true}],
    ["Smells like soup. Someone has the pot on.", {cooking: true}],
    ["Just me and my kit: a bedroll, a pot, a spoon.", {lone: true}],
    ["Dark out. Keep to the lamps.", {phase: "night"}],
    ["Late. The roads are kinder by day.", {phase: "night"}],
    ["Dusk. Light a lamp before it gets dark.", {phase: "dusk"}],
    ["Dawn. My favourite hour, and nobody is up.", {phase: "dawn"}],
  ],
  // 6. what the person is doing this minute
  [
    ["Eating. Give me a minute.", {eating: true}],
    ["{stock} loaves on the oven. Buy one at the stall.", {job: "baker", stock: true}],
    ["{stock} tools on the bench, if you need one.", {job: "smith", stock: true}],
    ["{made} books written so far. The hat one is best.", {job: "scribe", made: true}],
    ["I am {doing} right now.", {doing: true}],
  ],
  // 7. the person: the job, the manner, the look (one line, picked among all that fit)
  [
    // a person with a household (mobs.js `household`, from the spawn point): said plainly, with the weight of any gnome's spouse, no label (gaylife295 report ideas 2, 5, 7, 9)
    ["My partner went ahead. I have the lantern.", {household: "partner"}],
    ["Partner is on the soup tonight. I do the dishes.", {household: "partner"}],
    ["We climb up every dusk. It keeps the knees honest.", {household: "partner"}],
    ["Somebody forgot the chickens. It was not me, this time.", {household: "partner"}],
    ["My companion and I have walked here for forty years.", {household: "partner", age: "elder"}],
    ["We go up after the crowd thins. Quieter that way.", {household: "quiet"}],
    ["I write books about a hat. Tell nobody.", {job: "scribe"}],
    ["I grow bluebells. Step on one and I will know.", {job: "gardener"}],
    ["Dough in, bread out. The oven eats wood.", {job: "baker"}],
    ["Copper bends. Iron argues. Bring me something broken.", {job: "smith"}],
    ["I fish. The whole trick is being quiet.", {job: "fisher"}],
    ["The fields grow back overnight. I do not ask how.", {job: "farmer"}],
    ["Letters from town to town. Mind the satchel.", {job: "courier"}],
    ["One lamp at a time. That is the job.", {job: "lamplighter"}],
    ["Wares to the next town, coins back. A long road.", {job: "caravan"}],
    ["I keep the peace. There is little to keep.", {job: "soldier"}],
    ["I watch the road. So far it behaves.", {job: "soldier", mood: ["plain", "glad"]}],
    ["The {shop} sells {sells} and more. Come look.", {shop: true, sells: true}],
    ["No trade. I am in charge of being a neighbour.", {job: "resident"}],
    ["Work? I am a kid. My job is being underfoot.", {age: "child"}],
    ["I did my share. Now I tell the young how.", {age: "elder"}],
    ["Shout if you need me. Loudly!", {personality: "bold"}],
    ["Um. Hello. Sorry. I am not good at talking.", {personality: "shy"}],
    ["Mind the mud. It never ends.", {personality: "fussy"}],
    ["I lost a hat in a well once. Best hat.", {personality: "scruffy"}],
    ["Like the hat? Took me a week to choose.", {personality: "flashy"}],
    ["Plain and useful, like me.", {personality: "practical"}],
    ["The pipe never lights. I just like holding it.", {quirk: "pipe"}],
    ["This watch is always right. Give or take an hour.", {quirk: "pocket_watch"}],
    ["Ink on my hands means hard work. Or mess.", {quirk: "ink_fingers"}],
    ["Mind the scar. I tell the story differently each time.", {quirk: "scar"}],
    ["Yes, it is a tiny cup. It holds enough.", {quirk: "tiny_cup"}],
    ["Speak up. My ear trumpet is at home.", {quirk: "ear_trumpet"}],
    ["Wooden leg. It does not hurt. It creaks.", {quirk: "wooden_leg"}],
    ["One freckle for every sunny day. Allegedly.", {quirk: "freckles"}],
    ["My feather came from a bird I was kind to.", {quirk: "feather_in_hat"}],
    ["Mended this knee patch myself. Badly.", {quirk: "knee_patch"}],
    ["Sailors say the sea is moody. People are moodier.", {outfit: "sailor"}],
    ["Scholar's life: read a lot, say little, lose spectacles.", {outfit: "scholar"}],
    ["Same robe every day. Less to decide.", {outfit: "monk"}],
    ["Noble? No. It is just a good coat.", {outfit: "noble"}],
    ["Ask me about the town, or what is nearby.", {}],
  ],
];

/** What do you do here? Tell me about your work. */
const WORK = [
  ["Odd jobs and errands. Someone has to do them.", {}],
  ["I work at the {workplace}. Come and watch.", {workplace: true}],
  ["Right now: {doing}. That is most of the job.", {doing: true, atWork: true}],
  // scribe
  ["Two pages a morning, four if the hat story goes well.", {job: "scribe"}],
  ["The stall sells my books. Some people prop doors with them.", {job: "scribe"}],
  ["{made} books so far. Ink on the fingers is the whole job.", {job: "scribe", made: true}],
  // gardener
  ["I plant and water the beds. The flowers go to the stall.", {job: "gardener"}],
  ["Water at dawn and dusk. Talk to them in between.", {job: "gardener"}],
  ["Rain is free watering. I still come out to see it.", {job: "gardener", wet: true}],
  // baker
  ["I start before the sun does. You get used to it.", {job: "baker"}],
  ["The oven loves wood more than it loves me.", {job: "baker"}],
  ["Loaves go to the stall. Bread is best warm.", {job: "baker"}],
  ["{stock} loaves on the oven now, if you are asking.", {job: "baker", stock: true}],
  // smith
  ["Copper bends, iron argues. Spades are my best work.", {job: "smith"}],
  ["Ring, ring, ring. That is a spade being born.", {job: "smith"}],
  ["Bring me something broken. I like a puzzle.", {job: "smith"}],
  ["{stock} tools made and waiting on the bench.", {job: "smith", stock: true}],
  // fisher
  ["Fish go to the stall. Salt the rest for winter.", {job: "fisher"}],
  ["Nothing yet. Something soon. That is the other trick.", {job: "fisher"}],
  // shopkeeper
  ["The {shop} sells {sells}. We lack {lowGood}.", {shop: true, sells: true, lowGood: true}],
  ["I stock the {shop} and count the coins. Mostly I count.", {shop: true}],
  ["People look at everything and buy one thing. I like it.", {shop: true}],
  // resident, soldier, figures
  ["No trade. I look after the house.", {job: "resident"}],
  ["I guard the road. Nothing has happened. Good.", {job: "soldier"}],
  ["I stand here and look serious. It is harder than it looks.", {job: "soldier"}],
  ["The fields grow back overnight. I do not ask how.", {job: "farmer"}],
  ["Letters from one town to the next.", {job: "courier"}],
  ["One lamp at a time. At dusk, all of them.", {job: "lamplighter"}],
  ["Wares to the next town, coins back. A long road.", {job: "caravan"}],
  ["Work? I am a kid. My job is being underfoot.", {age: "child"}],
  ["I did my share. Now I tell the young how.", {age: "elder"}],
];

/** What is this place like? Tell me about the town. */
const TOWN = [
  ["It is home. That is all I can say without sounding fancy.", {}],
  ["This is {town}. Small, but ours.", {town: true, bigTown: false}],
  ["{town} has {shopsCount} shops. Start with the {shopName}.", {town: true, shopsCount: true, shopName: true}],
  ["{town} is big. I get lost on the way to the baker.", {town: true, bigTown: true}],
  ["A village. We know each other by our boots.", {town: false}],
  ["A hamlet. Everyone knows what everyone said.", {hamlet: true}],
  ["We are a harbour. The sea decides most things.", {harbour: true}],
  ["Cold up here, so the soup is good.", {cold: true}],
  ["Dry and dusty. We pretend we do not mind.", {dry: true}],
  ["This is {region}. Good people, steep hills.", {region: true}],
  ["The shops are short of {lowGood}. Bring some.", {lowGood: true}],
  ["We have plenty of {plentyGood}. It is cheap here.", {plentyGood: true}],
  ["Prices follow the stock. Short goods cost more.", {lowGood: true}],
  ["The town hall board shows what we lack.", {town: true}],
  ["The town hall board has jobs. Take one.", {town: true, jobTaken: false}],
  ["The town sees a stranger. Trade and help to change that.", {level: "Stranger"}],
  ["People nod when you pass. I have noticed.", {known: true}],
  ["You have been good to us. We will not forget.", {level: ["Trusted", "Friend of the Town"]}],
  ["There was a death here. Tread carefully.", {mood: "wary"}],
  ["{neighbour} the {neighbourJob} lives close. Good sort.", {neighbour: true, neighbourJob: true}],
  ["Come back in {season}. This place looks different.", {season: true}],
];

/** What do you make of the weather? What is the sky doing? */
const WEATHER = [
  ["I check the sky before anything else. Habit.", {}],
  ["Looks {weatherWord} to me. I am usually right.", {weatherWord: true}],
  ["Not a cloud. Good day for a walk.", {weather: "clear", phase: "day"}],
  ["Clear night. Every star is out.", {weather: "clear", phase: "night"}],
  ["Cloudy. It might do something. Clouds will not say.", {weather: "cloudy"}],
  ["Drizzle. Rain that cannot make up its mind.", {weather: "drizzle"}],
  ["Rain. Good for the beds, bad for the boots.", {weather: "rain"}],
  ["Pouring. Even the ducks are annoyed.", {weather: "heavy"}],
  ["Thunder shook my hat off. Stay off tall things.", {weather: "storm"}],
  ["Snow. Lovely to look at, needles to feel.", {weather: "snow"}],
  ["Blizzard. Go out only if you must.", {weather: "blizzard"}],
  ["Fog. I hear things I cannot see. Not a fan.", {weather: "fog"}],
  ["Sand in the air. Eyes down, mouth shut.", {weather: "sand"}],
  ["{Season} is the best time of year. I say so every {season}.", {season: true}],
  ["Spring: everything is new and wet.", {season: "spring"}],
  ["Summer: long days. I cannot sit still in them.", {season: "summer"}],
  ["Fall: leaves everywhere. My broom hates it.", {season: "fall"}],
  ["Winter: short days and long socks.", {season: "winter"}],
  ["Dawn is coming. Best part of the day.", {phase: "dawn"}],
  ["Dusk. The sky does its best work now.", {phase: "dusk"}],
  ["Dark. Not much weather to see. You will feel it.", {phase: "night"}],
  ["The sky fell out there not long ago.", {meteor: ["falling", "over"]}],
  ["Shooting stars any minute. Look up. I mean it.", {meteor: "warning"}],
  ["Rain: a day off for the fields, a day on for me.", {wet: true, job: ["farmer", "gardener"]}],
  ["Fishing is better after rain. Do not tell everyone.", {wet: true, job: "fisher"}],
  ["The weather does not scare me. It scares the others.", {personality: "bold"}],
  ["Weather ruins a good hat. It has done so since forever.", {personality: ["flashy", "fussy"]}],
];

/** Heard anything lately? What is the talk? */
const RUMOUR = [
  ["Nothing new. My rumours are stale.", {}],
  ["Nothing strange. I keep an eye out.", {}],
  ["{neighbour} the {neighbourJob} never leaves the {neighbourWork}.", {neighbour: true, neighbourJob: true, neighbourWork: true}],
  ["{neighbour} the scribe has a book going. About a hat.", {neighbour: true, nJob: "scribe"}],
  ["A rock fell from the sky. The crater is still warm.", {meteor: "over"}],
  ["Meteors are coming. Stay clear of craters; the rock stays hot.", {meteor: ["warning", "falling"]}],
  ["A storm is blowing. Stay off the hills.", {weather: ["storm", "blizzard"]}],
  ["The shops are short of {lowGood}. Bring some and be loved.", {lowGood: true}],
  ["Word is you trade a lot. People notice.", {known: true}],
  ["Word is you hurt one of ours. People remember.", {mood: "wary"}],
  ["Word is the board has a job. Go before someone else does.", {town: true, jobTaken: false}],
  ["You are doing a job from the board. Good luck.", {jobTaken: true}],
  ["The town says you have done right by us. I agree.", {helped: true}],
  ["Nobody knows what to do with all the {plentyGood}.", {plentyGood: true}],
  ["{Place}, {where}. Worth a look.", {where: true, place: true}],
  ["Traveller's tale: {place}, {where}.", {where: true, place: true}],
];

/** Is there anything worth seeing nearby? Where should I go? */
const WHERE = [
  ["{Place}, {where}. Worth the walk.", {where: true, place: true}],
  ["Try {place}: {where}.", {where: true, place: true}],
  ["Nothing close that I know of.", {where: false}],
  ["Nothing nearby. You would have to go further than I have.", {where: false}],
];

/**
 * Landmarks a villager can point at, each a Places kind (places.js) with how a villager names it (`name`, with its article, at most PLACE_WORDS words), what the villagers
 * of the `jobs` care about it most (the Find system is asked for the nearest one of those first), and the lines about it. `{where}` is "north-east, about 120 steps"
 * (stories/compass.js, from the real nearest one); `{place}` is `name`. Every kind id exists in the Places list (tests/talk.mjs checks).
 */
export const LANDMARKS = [
  {kind: "wild:meteor_fall", name: "a meteor crater", jobs: [], says: ["Crater, {where}. Stay off the hot rock.", "Fresh crater {where}. The rock stays hot."]},
  {kind: "works:windmill_farm", name: "a windmill farm", jobs: ["baker"], says: ["Windmills, {where}. The sails are worth seeing.", "Flour country, {where}. Windmills everywhere."]},
  {kind: "works:watermill", name: "a watermill", jobs: ["baker"], says: ["A watermill, {where}. The wheel turns all day."]},
  {kind: "works:quarry", name: "a stone quarry", jobs: ["smith"], says: ["Quarry, {where}. The cutting carries far."]},
  {kind: "works:harbour", name: "a boat pond", jobs: ["fisher"], says: ["Boat pond, {where}. Good for a quiet row."]},
  {kind: "vignette:fishing_spot", name: "a fishing spot", jobs: ["fisher"], says: ["Good fishing, {where}. Somebody keeps a tally."]},
  {kind: "vignette:dock", name: "a little dock", jobs: ["fisher"], says: ["Little dock, {where}. Bring a rod; nobody hurries."]},
  {kind: "wild:lighthouse", name: "a lighthouse", jobs: ["fisher"], says: ["Lighthouse, {where}. The view pays for the stairs."]},
  {kind: "wonder:lighthouse", name: "a lone lighthouse", jobs: ["fisher"], says: ["Lone lighthouse, {where}. Go in fair weather."]},
  {kind: "vignette:wishing_well", name: "a wishing well", jobs: [], says: ["Wishing well, {where}. My coin is still waiting."]},
  {kind: "vignette:telescope", name: "a hilltop telescope", jobs: ["scribe"], says: ["Telescope on a hill, {where}. Stars look close."]},
  {kind: "wonder:standing_stones", name: "standing stones", jobs: ["scribe"], says: ["Standing stones, {where}. Nobody knows who raised them."]},
  {kind: "wild:monastery", name: "a mountain monastery", jobs: ["scribe"], says: ["Mountain monastery, {where}. The monks keep fine books."]},
  {kind: "vignette:honesty_stall", name: "an empty stall", jobs: [], says: ["Unmanned stall, {where}. You pay what you owe."]},
  {kind: "wild:waystation", name: "a pilgrims' waystation", jobs: [], says: ["Pilgrim waystation, {where}. Pilgrims swap stories there."]},
  {kind: "wild:hermit_hut", name: "a hermit's hut", jobs: [], says: ["Hermit's hut, {where}. Says little, brews good tea."]},
  {kind: "vignette:hermit_tea", name: "a pot of tea", jobs: [], says: ["Tea left brewing, {where}. Nobody claims it."]},
  {kind: "wild:beekeeper_hut", name: "a beekeeper's hut", jobs: ["gardener"], says: ["Beekeeper's hut, {where}. The honey is something else."]},
  {kind: "wild:orchard_keeper_hut", name: "an orchard keeper's hut", jobs: ["gardener"], says: ["Orchard keeper, {where}. Best apples around, they say."]},
  {kind: "wild:sheep_fold", name: "a sheep fold", jobs: [], says: ["Sheep fold, {where}. Polite sheep, rude wind."]},
  {kind: "vault:mine", name: "an old mine", jobs: ["smith"], says: ["Old mine, {where}. Take a lamp and company."]},
  {kind: "wild:abandoned_mine", name: "an abandoned mine", jobs: ["smith"], says: ["Closed mine, {where}. Not shut tight."]},
  {kind: "wild:crossroads_hamlet", name: "a crossroads hamlet", jobs: [], says: ["Crossroads hamlet, {where}. Good for a rest."]},
  {kind: "vignette:campfire_logs", name: "a campfire", jobs: [], says: ["Campfire, {where}. Log seats and everything."]},
  {kind: "wonder:giants_chair", name: "a giant's chair", jobs: [], says: ["Giant's chair, {where}. Wrong size for everyone."]},
  {kind: "wonder:sky_whale", name: "a beached sky whale", jobs: [], says: ["Beached sky whale, {where}. Whale-shaped, anyway."]},
  {kind: "vignette:stone_circle", name: "a stone circle", jobs: [], says: ["Stone circle, {where}. It glows at night."]},
  {kind: "wild:crashed_ship", name: "a crashed ship", jobs: [], says: ["Crashed ship, {where}. Nobody I know has looked."]},
  {kind: "vignette:swing_cliff", name: "a cliff swing", jobs: [], says: ["Cliff swing, {where}. I would only watch."]},
];

/** The tiers of opening remarks, compiled (see REMARKS). Picked by `pickByTier` in picker.js. */
export const REMARK_TIERS = REMARKS.map(rows => compile("remark", rows));

export const TEMPLATES = {
  remark: REMARK_TIERS.flat(),
  work: compile("work", WORK), town: compile("town", TOWN), weather: compile("weather", WEATHER), rumour: compile("rumour", RUMOUR), where: compile("where", WHERE),
};
/** The topics a player can pick, in the order they are offered. */
export const TOPICS = Object.keys(ASKS);
