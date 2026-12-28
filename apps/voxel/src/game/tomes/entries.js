/**
 * The short entries of the tip books and the lore books: one data table, one entry per page. `topic` says which book an entry goes in
 * (catalog.js); the order in the table is the order of the pages. Tips state real mechanics of the game (the Help window and the item and
 * block tables are the source: if a rule changes, change its tip). Lore is invented: it says what the world is like, never a rule.
 * Plain data only: the main bundle and node tests import it.
 */

/** @type {{topic: string, title: string, text: string}[]} */
export const ENTRIES = [
  // ---- tips_basics: A Digger's First Week
  {topic: "tips_basics", title: "Digging", text: "Hold the mine button on a block. Each tool digs faster than the last, and the ores need a stronger pickaxe than the one you start with."},
  {topic: "tips_basics", title: "Crafting", text: "Open the pack and use Craft. Benches, furnaces and forges only work when you stand near them, so build them where you work."},
  {topic: "tips_basics", title: "Sprinting", text: "Tap W twice and hold it, or hold R. You stop sprinting when you let go of W, hit a wall or get too hungry."},
  {topic: "tips_basics", title: "Hotbar and pack", text: "Keys 1 to 9 and the mouse wheel pick a hotbar slot. E opens the pack. Q drops one item; hold Ctrl with Q to drop the whole stack."},
  {topic: "tips_basics", title: "Pick block", text: "The middle mouse button picks the block you aim at. Use it to find out what a block is, or to copy it into your hand."},
  {topic: "tips_basics", title: "Seeing yourself", text: "F5 or V cycles the camera: behind you, in front of you, then back to your own eyes. The camera stops at walls."},
  {topic: "tips_basics", title: "Creative and survival", text: "G switches between creative and survival. In creative mode, tap Space twice to fly, and Shift flies you down."},
  {topic: "tips_basics", title: "Spectator", text: "N turns you into a ghost that flies through blocks. Nothing can hurt you and creatures do not notice you. Press N again to come back."},
  {topic: "tips_basics", title: "Torches", text: "A torch is one Stick and one Coal, and the recipe makes four. Carry a few before you go down."},
  {topic: "tips_basics", title: "Hand light", text: "L is the hand light key. It lights the way without placing a block."},

  // ---- tips_travel: Wings and Keels
  {topic: "tips_travel", title: "Leaf glider", text: "Wear the Leaf Glider in the chest slot. Press Space again while you fall and the wings open. Look down to speed up, look up to climb and slow down."},
  {topic: "tips_travel", title: "Ending a glide", text: "Landing, water, a ladder, a wall or Shift folds the wings. A Firework Rocket used while gliding gives a boost."},
  {topic: "tips_travel", title: "Hang glider", text: "A stiff wing made at the bench from planks, sticks, fluff and rope. Right click with it in hand, then step off a ramp or a cliff. Go too slow, or look too high, and it stalls."},
  {topic: "tips_travel", title: "Submarine", text: "Hold the Submarine, aim at deep water about six blocks away and right click. Right click the hull to climb in. W and S drive, A and D turn, Space rises, Shift dives."},
  {topic: "tips_travel", title: "Under water", text: "The submarine's air tank lasts five minutes under water. You see out through its glass."},
  {topic: "tips_travel", title: "Toboggan", text: "A long sled with two seats, made from planks, sticks and rope. A dog or a tamed wolf that follows you will hop on behind."},
  {topic: "tips_travel", title: "Warp", text: "Press J or type /warp. One search finds every place in the world: cities, towns, castles, caves, sky islands, and online, every player."},
  {topic: "tips_travel", title: "Going home", text: "The home book at your arrival returns you. A linking book in the pack opens the same way: touch the picture to step through."},

  // ---- tips_gear: Small Gadgets
  {topic: "tips_gear", title: "Reel Hook", text: "Aim at a block and use it: the hook pulls you there. It wears out with use."},
  {topic: "tips_gear", title: "Zip Handle", text: "A Zip Handle links two Zip Posts, so you can ride a line from one to the other."},
  {topic: "tips_gear", title: "Bridge Roll", text: "A Bridge Roll lays a bridge across a gap ahead of you. Twelve bridge planks and four rope make one at the bench."},
  {topic: "tips_gear", title: "Guns", text: "Guns fire with the mine button and take their ammo from your pack. X reloads. Sneak and X picks the next kind of ammo."},
  {topic: "tips_gear", title: "Weapon wheel", text: "Hold Y, move the mouse toward a weapon and let go. A quick tap on Y swaps back to the last weapon you held."},
  {topic: "tips_gear", title: "Inspecting", text: "H inspects the weapon in your hand."},
  {topic: "tips_gear", title: "Pails", text: "An empty Pail scoops water or lava. A full pail pours it out again. Lava burns, so keep a water pail next to it."},

  // ---- tips_world: The Guide, the Passport and the Rest
  {topic: "tips_world", title: "Field Guide", text: "The pack has a Field Guide. Creatures and plants you see, weapons you carry, places you enter and books you find are added to it as you go."},
  {topic: "tips_world", title: "Passport", text: "Every region you walk into gets a stamp with its name, its biome and the day. Regions of every size count, from a huge one down to a small glade."},
  {topic: "tips_world", title: "Music box", text: "A Music Box records the music of the place where you use it and plays it on repeat. Right click it again to wipe it."},
  {topic: "tips_world", title: "Photo mode", text: "F2 hides the interface and lets you fly. The background blurs; the crosshair says what stays sharp. [ and ] change the blur. Enter saves the picture."},
  {topic: "tips_world", title: "Chat commands", text: "Press T or / to type. A line starting with / is a command, such as /time set noon, /tp x y z or /give item count. /help lists them all."},
  {topic: "tips_world", title: "Playing together", text: "Play online puts you in one world with everyone else who plays it. There is no server: your browser keeps its own changes and swaps them with the players you meet."},
  {topic: "tips_world", title: "Shelves", text: "Right click a bookshelf to open it. Houses keep a few books, libraries and studies keep many. Take what you like, or put your own back. A shelf you break drops its books."},

  // ---- tips_company: Buddies and Gnomes
  {topic: "tips_company", title: "Gnome money", text: "Gnomes trade in brass coins. Right click a gnome to see what it sells and what it buys."},
  {topic: "tips_company", title: "Buddy jobs", text: "Right click your Buddy with an empty hand to give it a job: Haul, Guard, Farm or Fetch. Its card shows what it is doing."},
  {topic: "tips_company", title: "Haul", text: "A Buddy on Haul carries the items lying near its post to a crate."},
  {topic: "tips_company", title: "Guard and Farm", text: "A Buddy on Guard keeps watch and fights what comes near. On Farm it picks ripe crops and plants them again."},
  {topic: "tips_company", title: "Waiting", text: "Sneak and right click your Buddy to make it wait. Do it again and it follows."},

  // ---- lore_gnomes: Ledger of the Gnomes
  {topic: "lore_gnomes", title: "Who counts the coins", text: "Every gnome keeps a ledger, and no two ledgers agree. The brass coin is worth whatever the last three gnomes you asked say it is."},
  {topic: "lore_gnomes", title: "Hats", text: "A gnome's hat is its address. Take the hat off a gnome and it will walk in circles until someone tells it where it lives."},
  {topic: "lore_gnomes", title: "Lamps in the deep", text: "The cave folk say a lamp that burns for a whole night earns its keeper a name. The best names are long and mostly about soup."},
  {topic: "lore_gnomes", title: "Mole miners", text: "A mole miner never digs straight. It digs toward the sound of its own dinner bell, and so every old mine is a spiral."},
  {topic: "lore_gnomes", title: "The tuner's note", text: "Crystal tuners tap a vein and listen. A vein that answers a low note is rich. A vein that answers nothing is somebody's roof."},
  {topic: "lore_gnomes", title: "Fossil hunters", text: "The fossil hunters hold that every bone is a letter. They have been reading one very long sentence for three hundred years."},
  {topic: "lore_gnomes", title: "Trade rules", text: "Never haggle before breakfast. Never haggle after supper. In between, a gnome will take your coat for a good price and give it back when you leave."},

  // ---- lore_ages: On Linking
  {topic: "lore_ages", title: "What a linking book is", text: "A linking book is a window you can step through. The picture on the right page is the place itself, a moment old. Touch it and you stand there."},
  {topic: "lore_ages", title: "Writers and Ages", text: "Nobody is sure who wrote the first Age. The books only agree that it was written carefully, because a careless Age falls apart at the edges."},
  {topic: "lore_ages", title: "Copies", text: "A copy of a book opens the same door as the book it was copied from. A lectern keeps its own copy, so taking one never closes a way."},
  {topic: "lore_ages", title: "Kettle Isles", text: "Steam, brass and a bridge that waits for the pressure to drop. The people who built it were patient, and wrote their puzzles for the patient."},
  {topic: "lore_ages", title: "Greatbough", text: "A village grown inside one tree, wired with sap. If the wheels turn, the lift runs. If the lift runs, you will see the crown."},
  {topic: "lore_ages", title: "Noonwatch", text: "A dial of white marble and a sun you can steer. The shadows are the lock and the hour is the key."},
  {topic: "lore_ages", title: "The Library of Ages", text: "A long hall of lecterns, one book for each way out. It is kept by no one. The lamps are always lit, and no one has ever seen who lights them."},
  {topic: "lore_ages", title: "Reading a closed book", text: "A closed book rests, an open book breathes. Old readers say a book left open too long begins to remember the place it shows."},
  {topic: "lore_ages", title: "Leaving a message", text: "Journal stands hold the pages of those who linked before you. Most are about the weather. A few are about what they found."},

  // ---- lore_deep: Under the Roots
  {topic: "lore_deep", title: "The first cave", text: "The first cave was a pocket of air the size of a bread loaf. The rest was dug out by people who thought it would be a good place to keep things."},
  {topic: "lore_deep", title: "Glow", text: "Light underground does not travel far, so the deep things grew their own. Moths, caps and worms all shine a little, and none of them is sure why."},
  {topic: "lore_deep", title: "Deep water", text: "Some cave pools are older than the surface rivers. The fish in them have forgotten eyes and kept manners."},
  {topic: "lore_deep", title: "Salt and brine", text: "Where an old sea dried, the salt stayed. Miners say a vein of salt remembers the tide and swells a little at every full moon."},
  {topic: "lore_deep", title: "Roots", text: "The roots of the great trees reach further down than any stair. Where they meet the stone, the gnomes leave small gifts of copper."},
  {topic: "lore_deep", title: "Echoes", text: "Shout in a deep hall and you will hear your voice come back a little kinder. The old miners say the stone is shy."},

  // ---- lore_sky: Notes from the High Places
  {topic: "lore_sky", title: "Islands on chains", text: "A sky island hangs from its chains and sways in the wind. The flowers on it have learned to bend with it, and the gnomes have not."},
  {topic: "lore_sky", title: "Clouds", text: "A cloud is a building that has not been finished. The wind keeps rearranging the rooms."},
  {topic: "lore_sky", title: "Falling", text: "Everyone who has fallen from a great height agrees on one thing: the ground arrives sooner than it should. Bring a glider."},
  {topic: "lore_sky", title: "The moon", text: "The moon keeps its own hours and its own gravity. Things thrown there come down slowly, as if they were thinking it over."},
  {topic: "lore_sky", title: "Shooting stars", text: "Old sailors make a wish on a shooting star. Old miners pick up the ones that land and use them for doorstops."},

  // ---- lore_towns: A Traveller's Ear
  {topic: "lore_towns", title: "Market days", text: "On market day the gnomes carry their stalls out before dawn and argue about the places until the first customer comes."},
  {topic: "lore_towns", title: "The scribe's desk", text: "Every town keeps a scribe, and every scribe keeps a stack of books nobody has opened. Ask nicely and the scribe will tell you which one is dullest."},
  {topic: "lore_towns", title: "Keeps and castles", text: "A keep is built to be hard to enter. A castle is built to be hard to leave. The old ones are both, and have a very good cellar."},
  {topic: "lore_towns", title: "Lanterns", text: "On festival nights the towns hang lanterns in every window. The lanterns do not light the street. They are there so the street knows it is wanted."},
  {topic: "lore_towns", title: "Dungeon manners", text: "Whoever built a dungeon built it to keep something in or something out, and left the sign off on purpose. Knock before you open."},
  {topic: "lore_towns", title: "Shelves", text: "A shelf holds more than its books. It holds the shape of everyone who ever reached for a particular one."},

  // ---- bookshelf295: the books of houses, schools and studies. Original text, flavour only (never a rule); not approved by the owner.
  // home_hearth: Hearth and Kettle
  {topic: "home_hearth", title: "The first pot", text: "A good pot is older than the house it hangs in. Scrub it, never scour it, and it will outlast the people who argue about the soup."},
  {topic: "home_hearth", title: "Bread", text: "Bread wants patience and a warm corner. If it sulks, talk to it. Nobody knows why this works, but nobody has stopped doing it."},
  {topic: "home_hearth", title: "Winter stores", text: "Count the jars in autumn and again at the first frost. The number is allowed to be a surprise only once."},
  {topic: "home_hearth", title: "Guests", text: "Set one more bowl than you need. Either someone comes, or you have breakfast ready."},
  {topic: "home_hearth", title: "Salt", text: "Salt is added twice: once when the cook is brave, once when the cook is honest."},

  // school_reader: First Reader
  {topic: "school_reader", title: "A is for acorn", text: "A is for acorn. B is for bridge. C is for candle, which is also for D, if you are small and the dark is large."},
  {topic: "school_reader", title: "Short words", text: "Cat. Hat. Pot. Lamp. A short word is a small door. Open it and say what is behind."},
  {topic: "school_reader", title: "Reading aloud", text: "Read aloud, slowly. Books like to be heard. They have been quiet on a shelf for a long time."},
  {topic: "school_reader", title: "The last letter", text: "Z is the last letter, and it is tired. It would like you to finish your page and go home."},

  // school_counting: Counting Primer
  {topic: "school_counting", title: "One to five", text: "One acorn. Two boots. Three lamps. Four wheels on a cart. Five fingers, if you have been careful."},
  {topic: "school_counting", title: "Adding", text: "Three coins and four coins make seven coins, and a promise to spend fewer."},
  {topic: "school_counting", title: "Taking away", text: "If you have ten apples and give away four, you have six apples and a friend."},
  {topic: "school_counting", title: "Doubling", text: "Double a number by counting it twice. Double a secret and it stops being one."},
  {topic: "school_counting", title: "Zero", text: "Zero is the number of dragons in the classroom. Check, then count again."},

  // school_hills: Hills and Rivers
  {topic: "school_hills", title: "Rivers", text: "Every river starts small and ends in something bigger. Ask a river where it is going and it will only say downhill."},
  {topic: "school_hills", title: "Hills", text: "A hill is a field that stood up. From the top you can see which of your roads are shortcuts and which are habits."},
  {topic: "school_hills", title: "Maps", text: "A map shows where things are. It cannot show how long the walk feels, so draw the hills with extra care."},
  {topic: "school_hills", title: "The sea", text: "The sea is the only place that is the same all the way across, and still no two sailors describe it alike."},

  // study_margins: A Mage's Margins
  {topic: "study_margins", title: "On reading", text: "Read the margin before the page. The margin is where the last reader lost an argument with the author."},
  {topic: "study_margins", title: "On candles", text: "A study with two candles gets twice the reading and four times the wax. Plan the wax."},
  {topic: "study_margins", title: "On cats", text: "Cats do not read, but they rank books by warmth. The warmest shelf is usually the most useful."},
  {topic: "study_margins", title: "On being stuck", text: "When a spell will not work, put down the wand and tidy the desk. Half of all magic is finding the other glove."},
  {topic: "study_margins", title: "On endings", text: "A good book ends where its reader begins. A bad one ends in the middle of a sentence. Both are worth keeping."},

  // study_glass: Lamp and Glass
  {topic: "study_glass", title: "Why glass glows", text: "Glass does not make light. It makes light change its mind, and a lamp behind it is only a very patient suggestion."},
  {topic: "study_glass", title: "Shadows", text: "A shadow is light that stopped to think. Move the lamp and the shadow moves too, quickly, to cover for it."},
  {topic: "study_glass", title: "Colours", text: "Coloured glass keeps what it likes and lets the rest through. It is the politest of all materials."},
  {topic: "study_glass", title: "Mirrors", text: "A mirror shows you everything backwards and still gets the credit. Hang one where the room needs more of itself."},
];
