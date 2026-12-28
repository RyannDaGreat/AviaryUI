/**
 * Search tags of the Warp list (owner msgs 299, 300: "the common names for these things, people are going to search them": "backrooms", not "yellow room"; "linking book",
 * not "book with special pictures"). One data table: rules that add words to the rows and demos they match. The words are what a player would type: plurals,
 * synonyms, misspellings, the community's name for the thing, and category words ("ride", "shoot", "scary", "relax").
 *
 * A rule is `[test, words]`. `test` is a RegExp over the normalized text `"<id> <label> <group> <section>"` of a row or demo (rank.js `normalize`: lower case, words split on anything
 * but letters and digits), so a new row whose name holds the word is tagged without an edit here. Every matching rule adds its words. rank.js scores a tag below a name hit
 * and above the id, the group and the description. tests/warp_keywords.mjs runs a list of keywords through the real search and fails on a miss.
 */
import {normalize} from "./text.js";

/** Words that go with every row of a group (the `group` of places.js rows, and the section of a demo). Every group must have a rule: tests/warp_keywords.mjs fails on a row with no tag at all. */
const GROUP_RULES = [
  [/\bquiet scenes\b/, "relax chill cozy calm peaceful quiet scenery view photo sit rest"],
  [/\bsecrets\b/, "secret secrets hidden easter egg mystery small detail discover"],
  [/\bstories\b/, "story stories note notes trail quest lore clue mystery read letters"],
  [/\bwizards\b/, "wizard wizards magic mage witch spell spells sorcerer tower"],
  [/\bwonders\b/, "wonder wonders landmark sight scenic natural explore view big"],
  [/\bvaults\b/, "vault ruin ruins old explore loot treasure"],
  [/\bworking places\b/, "work working farm machine machines factory gnome job production craft"],
  [/\bwild places\b/, "wild nature outdoors wilderness explore hike camp"],
  [/\btest chambers\b/, "test chamber chambers puzzle puzzles portal portals science lab glados cube co-op coop"],
  [/\bages\b/, "age ages myst linking book books link book puzzle puzzles world dimension travel riven"],
  [/\bamateria\b/, "amateria island pagoda pagodas red pagoda dusk sea puzzle puzzles machine machines tower glass orb far light lighthouse switchboard dials world dimension"],
  [/\bfunfairs?\b/, "funfair fair fairground amusement park theme park rides ride drop tower swing ship ferris wheel carousel bumper cars go karts go-karts karting kart games"],
  [/funfair midway|midway/, "midway carnival fairground fair games red"],
  [/funfair haunted|haunted park/, "haunted park haunted house ghost train ghost graveyard maze spooky scary horror halloween ghosts bats lift dark ride"],
  [/funfair water|water park/, "water park waterpark wave pool lazy river water slide water slides slide slides log flume flume splash pad beach swim swimming tubes tube raft summer"],
  [/funfair medieval|medieval fair/, "medieval fair renaissance faire castle drop jousting joust knights tavern market carousel castle ride"],
  [/funfair space|space park/, "space park space theme park rocket drop rocket orbit ride flying saucer ufo star tunnel go karts moon buggies sci fi futuristic"],
  [/funfair farm|harvest fair/, "harvest fair farm fair county fair hay maze hay bale tractor ride tractor petting zoo animals scarecrow ferris wheel autumn fall"],
  [/funfair carnival|\bcarnival\b/, "carnival circus big top clown clowns funhouse mirror maze trapeze flying chairs teacups bumper cars clown cars pirate ship go karts stilts"],
  [/\bundermere\b/,"ancient city lost city underground city huge structure explore"],
  [/\bdownhold\b/, "silo underground city bunker huge structure explore"],
  [/\bstarship hesper\b/, "spaceship starship ship space station huge structure explore"],
  [/\bthe tardis\b/, "tardis police box doctor who dr who time machine timelord time lord police telephone box phone box blue box bigger on the inside time travel console room"],
  [/\bliminal places\b/, "backrooms back rooms liminal space liminal spaces creepy scary horror weird eerie spooky uncanny levels level"],
  [/\bland of giants\b/, "giants giant huge big beanstalk clouds"],
  [/\bdungeons\b/, "dungeon dungeons boss bosses loot fight monsters trap traps treasure explore adventure scary temple tomb"],
  [/\blow tide\b/, "low tide sea drained ocean sea floor boat wreck adventure"],
  [/\bthe front\b/, "war military campaign mission missions soldiers soldier enemies battle fight combat guns shooter fps army story"],
  [/\barenas\b/, "arena arenas shoot shooting range fight pvp duel guns deathmatch waves practice combat"],
  [/\bcinderlands\b/, "nether hell fire lava dimension realm cinder ember dark world portal"],
  [/\bspace\b/, "space cosmos stars planet planets moon rocket spaceship orbit astronaut sky galaxy"],
  [/\bdanger zones?\b/, "danger fight monsters enemies hunt scary combat"],
  [/\bdoors\b/, "door doors gate gates entrance"],
  [/\bmilitary\b/, "military army war guns weapons soldiers base shoot fight loot"],
  [/\blandmarks\b/, "landmark landmarks scenery explore sight"],
  [/\bbiomes\b/, "biome biomes nature explore"],
  [/\bcaves\b/, "cave caves cavern underground dark mining crystals explore spelunk"],
  [/\bthe deep\b/, "deep underground cave caves cavern dark explore mining spelunk biome"],
  [/\bweather\b/, "weather storm rain snow fog wind"],
  [/\bpoints of interest\b/, "explore"],
  [/\breturn\b/, "home back spawn"],
  [/\bplaces to visit\b/, "place visit explore"],
  [/\batlas\b/, "place visit explore home world"],
  // demo sections (demos.js DEMO_GROUPS)
  [/\bmain world\b|\bthe lantern lands\b/, "demo demos home world"],
  [/\bbig structures\b/, "demo demos huge structure explore"],
  [/\bbackrooms and other levels\b/, "demo demos backrooms back rooms liminal levels level creepy scary horror"],
  [/\bdanger zones and dungeons\b/, "demo demos danger dungeon monsters fight scary boss"],
  [/\badventure worlds\b/, "demo demos adventure dimension world"],
  [/\bbuddies and the arena\b/, "demo demos buddies pets capture battle fight arena"],
  [/\bvillages\b/, "village villages town houses gnomes trade shops"],
  [/\bunderground\b/, "underground cave caves cavern dark explore biome spelunk"],
  [/\bmagic\b/, "demo demos magic spell spells wand staff mana wizard practice"],
];


/**
 * Words by what the row or demo is called or holds. Many rules may match one row. Keep a rule to one idea; the words are what players type.
 * Write a test with a word boundary (`\b`) when the root is short ("ice", "car", "rail", "cure"): it would sit inside other words ("police", "carpet", "trail", "secure").
 */
const NAME_RULES = [
  // ---- rides, parks, games ----
  [/coaster/, "roller coaster rollercoaster rollercoasters coasters ride rides thrill track loop drop lift hill tall big massive huge long great amusement"],
  [/coaster (sky|wild)|sky (island )?coaster/, "sky coaster flying between islands extreme crazy tall"],
  [/coaster wooden|wooden coaster/, "wooden coaster wood timber classic old twister airtime hills trestle rollercoaster roller coaster no loops"],
  [/coaster inverted|inverted coaster/, "inverted coaster hanging suspended upside down loops corkscrew zero g roll rollercoaster roller coaster"],
  [/coaster launch|launch coaster/, "launch coaster launched catapult magnets magnetic fast speed top hat rollercoaster roller coaster no chain"],
  [/coaster ridge|great coaster/, "great coaster mountains tunnels valley posts rollercoaster massive longest"],
  [/theme ?park|coaster park|ferris/, "theme park amusement park funfair fair fairground carnival ferris wheel carousel bumper cars rides games fun park"],
  [/arcade|cabinet/, "arcade arcades games game video games cabinets cabinet pinball retro play fun"],
  [/aquarium/, "aquarium fish tank tanks sea life jellyfish squid coral kelp glass underwater animals zoo"],
  [/\bbowl(ing)?\b|pin deck/, "bowling alley lanes lane pins strike ten pin"],
  [/bowling pool|pool and arcade/, "bowling alley lanes pins strike pool table billiards snooker cue pool hall arcade games"],
  [/billiard|pool table|snooker/, "pool table billiards snooker cue pool hall"],
  [/\b(kyoto|tokyo)\b/, "japan japanese"],
  [/\btokyo\b/, "tokyo shibuya shinjuku neon city night city skyscrapers skyscraper crossing scramble crossing crosswalk crowd crowds konbini convenience store vending machine vending machines train station subway railway rail line izakaya bar alley golden gai lattice tower tokyo tower red tower"],
  [/\bswing/, "swing swings playground sit relax"],
  [/\bbench/, "bench sit relax"],
  [/\bfestiv|firework/, "festival fireworks party celebration lights night fair"],
  [/\bcircus|carnival/, "circus carnival fair"],
  // ---- vehicles ----
  [/\btank/, "tank tanks armored armoured vehicle vehicles drive driving cannon war shoot fight ride"],
  [/airbase|carrier|kestrel|airfield|airport|hangar|\bplanes?\b|\bjet\b/, "airport airfield airbase plane planes airplane airplanes aeroplane aircraft jet jets fighter helicopter helicopters heli bomber fly flying pilot runway hangar air force"],
  [/carrier/, "aircraft carrier navy warship sea ship ships deck armada fleet submarine submarines sub subs depth charge hunt mission"],
  [/submarine|\bsub\b|depth charge/, "submarine submarines sub subs underwater dive depth charge navy hunt"],
  [/airship|zeppelin|sky traffic|balloon/, "airship airships zeppelin blimp balloon balloons fly flying sky ship"],
  [/\bjeep|\bcars?\b|traffic|taxi|motor pool|\bvan\b|\btruck/, "car cars jeep vehicle vehicles drive driving taxi traffic road truck"],
  [/\brails?\b|railway|rail line|minecart|mine cart|mine line|hoist/, "rail rails railway train trains minecart minecarts mine cart carts track ride rides"],
  [/boat|harbou?r|\bpier\b|\bdock\b|ferry|\bmoored|\brow(boat)?\b/, "boat boats rowboat sail sailing ship harbor harbour dock pier fish water"],
  [/glider|launch ramp/, "glider gliders hang glider glide fly flying jump"],
  [/\bsled|toboggan/, "sled sledge toboggan snow ride"],
  // ---- creatures ----
  [/dino|jurassic|raptor/, "dino dinos dinosaur dinosaurs jurassic park jurassic raptor raptors trex t rex tyrannosaurus triceratops prehistoric capture mount ride valley"],
  [/fossil|skeleton|museum/, "fossil fossils bones skeleton skeletons museum dig dig site excavation dinosaur dinosaurs dinosaur skeleton paleontology paleontologist archaeology amber brush"],
  [/zombie|fallen village|blight|plague|rotted/, "zombie zombies undead infected infection virus plague disease outbreak apocalypse survival horror scary clinic cure blight corruption"],
  [/clinic|doctor|hazmat|antidote|\bcure\b/, "clinic hospital doctor medic plague cure antidote medicine"],
  [/^(?!.*funfair).*(vampire|crypt|catacomb|\bghost|haunt)/, "vampire vampires dracula castlevania haunted ghost ghosts spooky scary horror undead coffin crypt"],
  [/\bcats?\b|kitten|lynx|ocelot|leopard/, "cat cats kitten kittens kitty pet pets tame"],
  [/\bdog|wolf|wolves|\bpup/, "dog dogs puppy wolf wolves pet pets tame"],
  [/horse|stable|\bmounts?\b/, "horse horses mount mounts riding ride stable saddle"],
  [/sheep|shepherd|\bfold\b|\bcow|\bpig|chicken|animal/, "sheep farm animals livestock animal animals shepherd"],
  [/safari/, "safari animals zoo lions elephants wildlife hunt savanna"],
  [/dragon/, "dragon dragons fire boss fight crag"],
  [/pirate|\bcove\b|wreck/, "pirate pirates cove treasure ship ships shipwreck wreck beach sea"],
  [/bandit|outlaw/, "bandit bandits outlaw outlaws camp fight loot enemies"],
  [/alien|moon man|moon men|\bufo\b|crashed ship/, "alien aliens moon man moon men ufo saucer extraterrestrial space"],
  [/\bgnome|crossing|colony/, "gnome gnomes village folk npc trade"],
  [/\bgiant|colossus|beanstalk/, "giant giants huge colossus beanstalk jack tall"],
  [/buddy|buddies|\bgym\b|duel pad|buddyball|\bdex\b/, "buddy buddies pokemon creatures pets capture catch battle fight gym trainer monster monsters collect"],
  [/cave folk|folk camp|deep camp/, "camp camps folk people trade traders cave people campfire"],
  // ---- space and sky ----
  [/\bthe moon\b|\bmoon (flight|lander|dishes|flare|dish|probe|rover)|lunar|shackleton|dish array|solar field|derelict probe|landed probe|sample capsule|\brover\b/, "moon lunar moon base lander rover buggy crater space astronaut outpost alien aliens"],
  [/orbital station|space station|\bhesper\b|launch yard|spaceship launch|docking|starship|rocket/, "space station orbit orbital spaceship starship rocket rockets launch pad dock docking shuttle space ship"],
  [/meteor|asteroid|crater|shooting star/, "meteor meteors meteorite meteorites asteroid asteroids shooting star shooting stars comet crater space rock storm shower moon man moon men aliens ore"],
  [/\bcube\b|world pillar|cube edge|over the edge/, "cube world cube worlds planet small planet edge pillar dimension alien aliens"],
  [/sky island|floating|skyraft|skyisland|\bisland|\bmast\b/, "sky island sky islands floating island floating islands sky chain chains sail island cloud"],
  [/whale/, "whale whales sky whale huge bones"],
  [/ring gate|gate ruin|gate site|gate dialer/, "ring gate stargate gate ring portal dial teleport"],
  [/portal|\brift\b|\bwarp\b/, "portal portals teleport teleporter gate dimension rift"],
  [/test facility|testlab|old annex|test descent|\bchamber \d/, "portal portals test lab laboratory science glados chambers puzzle cube cubes co-op"],
  // ---- places and buildings ----
  [/castle|\bkeep\b(?! the)|citadel|fortress|bastion|ironhold|redoubt/, "castle castles fortress keep citadel stronghold fort walls towers"],
  [/librar|the stacks|\bbooks?\b|bookshop|bookstore|lectern/, "library libraries books book bookshelf bookshelves reading read shelves"],
  [/linking|\bages?\b|library of ages|kettle|greatbough|noonwatch|gloam|tallow|kilnglass|hushbell|ropeway|mirrormere|saltcellar/, "linking book link book linking books myst age ages dni puzzle riven uru world portal book"],
  [/maze|labyrinth|hedge|spore maze|archipelago/, "maze mazes labyrinth hedge maze corn maze lost puzzle"],
  [/the backrooms|first room|yellowrooms arrival|yellow wall/, "level 0 level zero yellow rooms yellow room wallpaper carpet start noclip"],
  [/\bmall\b|galleria|superstore|shop district|supermarket|nookery/, "mall shopping shop shops store stores supermarket market buy sell department store"],
  [/superstore|nookery/, "ikea furniture store furniture showroom showrooms flat pack flatpack flat-pack home store homeware sofa sofas bed beds"],
  [/market|\bstall|bazaar|night market|\bshops\b/, "market markets shop shops stall stalls buy sell trade trading merchant bazaar"],
  [/\bcity\b|skyscraper/, "city cities town skyscraper skyscrapers downtown buildings glass big city traffic taxi taxis cars car pedestrians sidewalk streets"],
  [/\btowers?\b|watch ?tower|lookout/, "tower towers lookout watchtower tall climb"],
  [/\bvillage|hamlet|terrace|burrow|stilt|tangle|homestead/, "village villages hamlet town homes houses gnomes cat cats kitten dog dogs pets"],
  [/\bfarm|windmill|orchard|plowland|countryside/, "farm farms farming crops field fields windmill orchard country horse horses cow cows sheep dog dogs animals"],
  [/\bmines?\b|mine shaft|colony|minecart|mining|quarry|headframe|brightpick|lost mine|abandoned mine|drowned mine|deep mine|coal mine/, "mine mines mining miner miners quarry shaft cave ore dig underground tunnels minecart minecarts mine shaft colony gnome gnomes deep mine coal mine levels depth cage lift elevator incline slope ventilation"],
  [/underworld/, "underworld nether hell lava dark bottom of the world"],
  [/vein terraces|gold mine|\bore pit/, "gold mine goldmine gold ore motherlode mother lode nugget nuggets gold nugget giant nugget copper silver iron ore veins pit open pit scaffold scaffolds excavation dig site ladder catwalk treasure rockjaw"],
  [/lodestone|magnet cave/, "magnet magnets magnetic magnetite lodestone loadstone iron pull pulls magnet cave floating rock needles filings hoard chest"],
  [/lava|magma|\bember|cinder|slag|volcano/, "lava magma volcano fire hot dark"],
  [/magma chamber/, "magma chamber volcano volcano heart caldera crater eruption erupt lava lake lava fall lava falls obsidian bridge forge blacksmith smith dome dragon fire elemental"],
  [/ash plains/, "ash plains plain grey plains flat petrified forest stone trees trunk trunks battlefield war ruins rust rusted iron colossus giant robot automaton siege tower tank catapult skulls stakes wraith ghost ghosts haunted treasure chest"],
  [/ash dunes/, "ash dunes dune dunes desert sand sandworm sand worm dune worm giant skeleton skeleton bones ruins gate tower statue head ash storm sandstorm storm haze fossil treasure chest"],
  [/ember orchard/, "ember orchard orchard burning tree burning trees fire tree mother tree ember fruit fruit tree grove jam fire keeper gnome stall elk moth lily"],
  [/cinder shoals/, "cinder shoals dunes dune black sand cinder cone geyser geysers great geyser vent vents ember vent steam fire column volcano lava troughs hopper salamander"],
  [/magma cave/, "magma cave field plain fissure fissures crack cracks rift canyon bridge crust lava crust eruption erupt vent crawler crust crawler slab"],
  [/lava lakes/, "lava lakes lake sea lighthouse ferry raft rafts dock docks obsidian island islet islets skate lava skate hoard chest tower"],
  [/lava delta/, "lava delta river rivers braided channels crust lava crust mound volcano head plain eel magma eel fire minnow school"],
  [/sinter|hot spring/, "hot spring hot springs hot tub thermal bath baths bathhouse spa onsen pamukkale travertine terraces terrace pools pool geyser old gusher grand prismatic spring rainbow rings colours steam sulphur warm water heal healing scald scalding cave keeper"],
  [/glass hollow|lightning glass/, "glass desert glass fulgurite lightning storm bolt prism rainbow rainbows harp glass harp music instrument spires bridges moat scorpion skink cave cavern underground"],
  [/glass spire/, "glass spires spire needles needle rainbow stripes coloured glass underworld lava island islands"],
  [/rib hall/, "rib halls rib ribs ribcage rib cage skeleton giant skeleton huge skeleton bones bone beast dead beast monster corpse whale heart heartbeat beating heart warden boss sinew skull spine road underworld lava"],
  [/obsidian spire/, "obsidian spires black glass spires spire forest forest of spires red bands underworld lava"],
  [/ember spire/, "ember spires spire spires spire city city fire city fire folk fire-folk tower black glass obsidian great spire deck forge smithy smith anvil updraft updrafts vent vents rope bridge rope bridges bridge bridges hang glider glider gliding causeway cinder bat bats crown lamps slag steel underworld lava"],
  [/crystal|geode/, "crystal crystals geode geodes gems gem glowing cave"],
  [/mushroom|glowcap|fungal|spore|fungus|\bhollow/, "mushroom mushrooms fungus fungi glowing glowshroom forest cave"],
  [/hanging caps|upside.?down|canopy/, "upside down inverted canopy roof walk hanging ceiling caps climb rope strand swing leap"],
  [/column hall|giant pillar|hypostyle|karnak|pillar temple/, "column columns pillar pillars temple hall hypostyle karnak egypt egyptian tomb sarcophagus mummy pharaoh statue statues guardian guardians puzzle glyph hieroglyph hieroglyphs treasure underground"],
  [/glowworm|firefl/, "glowworm glow worm glowworms fireflies glowing lights cave dark waitomo boat ride river cave rowboat queen"],
  [/waterfall|\bfalls\b|cascade|rapids|plunge|ribbon fall/, "waterfall waterfalls falls river rapids water"],
  [/\blake|\bsea\b|ocean|tide pool|rock pool|\breef|coral|kelp|drowned|flooded|sunken|sea cave|sea stacks|beach|\bshore|low tide/, "water lake lakes sea ocean swim underwater beach shore coast tide pool"],
  [/lighthouse|buoy/, "lighthouse lighthouses beacon coast sea"],
  [/frost|\bice\b|icefall|snow|blizzard|glacier|\brink\b|rime/, "ice snow frozen cold winter glacier blizzard frost"],
  [/salt mine|salt cathedral|wieliczka/, "salt mine salt mines cathedral wieliczka chapel golem miners tunnels rails carts chandelier brine lake underground cave"],
  [/desert|\bsand\b|oasis|dunes|salt|\bmesa\b|hoodoo/, "desert sand dunes oasis hot dry"],
  [/jungle|\bvine|rainforest|bamboo|elder grove|\bgrove\b/, "jungle forest rainforest vines trees bamboo"],
  [/landmark house|landmark occupied/, "haunted house haunted ghost ghosts spooky ghost town mansion"],
  [/cable car/, "zip line zipline cable ride rope"],
  [/summit/, "hang glider glider gliders glide launch ramp glider rack"],
  [/blizzard|frostbite/, "wolf wolves pack tame snow sled toboggan"],
  [/shop district|fallen village/, "clinic hospital doctor medic plague cure antidote medicine"],
  [/launch yard|spaceship launch/, "jetpack rocket boots outfitter space pirates"],
  [/mountain|\bpeak\b|summit|everest|alpine|cable car|monastery|\bcrag\b/, "mountain mountains peak summit climb everest alpine high"],
  [/canyon|chasm|cliff|gorge/, "canyon cliff cliffs gorge drop chasm"],
  [/\bruins?\b|temple|tomb|shrine|\bvault|foundations|colonnade|gatehouse|sewer|bastion/, "ruins ruin temple temples tomb tombs shrine shrines old ancient lost explore loot treasure"],
  [/treasure|\bloot|\bchest|\bcrates?\b|armoury|armory|stash/, "treasure loot chest chests crates gold items reward"],
  [/sewer/, "sewer sewers underground tunnels dark"],
  [/\blab\b|laboratory|workshop|factory|steam|\bbeams?\b|signal|\bmill\b|watermill|millyard|waterworks|\bforge\b/, "lab workshop factory machines machine redstone circuit circuits engineering power gears steam work build"],
  [/observatory|telescope|orrery|stargaz/, "stars astronomy telescope observatory stargazing"],
  [/music|\bsongs?\b|\bbeats\b|piano|concert/, "music songs song instrument concert piano band"],
  [/\bfish|\bpier\b|fishing/, "fish fishing rod fisher catch pond pier"],
  [/garden|sundial|flower/, "garden gardens flowers plants park relax"],
  [/\bhotel|ballroom|atrium|lobby/, "hotel lobby ballroom atrium big rooms"],
  [/police|prison|\bjail|\bcells?\b|evidence/, "police jail prison cells cops law"],
  [/\barmy\b|military|barracks|checkpoint|gun shop|armou?ry/, "army military base soldiers guns weapons shoot loot war camp"],
  [/\bgun|weapon|combat range|arsenal|\brange\b|shooting/, "gun guns weapon weapons shoot shooting range firearms rifle pistol shotgun sniper grenade grenades rocket launcher bow sword fight"],
  [/combat range|grenade|\bburst\b/, "grenade grenades sticky bouncy explosive explosives bomb bombs rocket launcher"],
  [/\bskates?\b|\brink\b/, "ice skates skate skating ice rink skater"],
  [/\bmechs?\b|mecha/, "mech mechs mecha robot robots suit giant robot walker"],
  [/glados|test chamber/, "robot robots ai glados"],
  [/bridge|trestle|viaduct/, "bridge bridges rope bridge crossing"],
  [/elevator|\blift\b|escalator/, "elevator elevators lift escalator"],
  [/\bstairs?\b|stairway/, "stair stairs stairway staircase steps"],
  [/\bspawn|\bstart\b|fresh start|wanderer/, "start spawn beginning tutorial first begin new"],
  [/castle builder|\bcreative\b|door hall|showroom/, "build builder creative building blocks sandbox doors"],
  [/\bzip|\brope\b|grapple/, "zipline zip line rope grapple hook"],
  [/spider|\bsilk\b|warren|cave crawler|\bnest\b/, "spider spiders webs silk warren bugs"],
  [/flooded caves|drowned galler/, "cave diving scuba dive diver diving bell shipwreck sunken ship wreck underwater eel eels moray anglerfish angler air pocket rope line treasure vault"],
  [/root caverns|world tree|root cave|tree roots/, "root roots cave cavern world tree giant roots great roots sap heartwood ent treant druid heart of the tree climb pillars underground"],
  [/clockwork|\bclocks?\b|\bgears?\b/, "clock clocks clockwork gear gears pendulum clock tower automaton robot robots puzzle vault lock"],
  [/\bbats?\b|ossuary|\bskulls?\b|\bbones?\b/, "bones skeleton skeletons ossuary skull skulls bat bats catacomb catacombs maze labyrinth necromancer bone throne undead tomb"],
  [/secret|hidden|fairy|\bhatch\b|door in|door to/, "secret hidden hatch door easter egg"],
  [/journal|\bregister\b|\bnotes?\b/, "book books notes reading"],
];

/**
 * The old in-universe names, kept as search aliases (owner msg 300: titles say what a thing is, "Las Vegas" not "Lucky Mile", "IKEA" not "Nookery", "Backrooms" not "Yellow Rooms").
 * A player who remembers the old name still finds the place. tests/names295.mjs searches each of these words and fails on a miss. The test of a rule reads the id as well as the label.
 */
const ALIAS_RULES = [
  [/\bvegas\b|lucky mile|luckymile/, "las vegas vegas lucky mile luckymile grand tick casino gambling gamble slots slot machines strip neon resort hotel"],
  [/superstore|\bikea\b/, "nookery the nookery ikea superstore"],
  [/\bbig city\b/, "lantern city the lantern city great lantern"],
  [/\bkeep\b(?! the)/, "vesper keep vesper"],
  [/\blattice\b/, "halcyon lattice halcyon underground station subway metro"],
  [/\bmilitary airbase\b/, "highfield highfield airbase"],
  [/skyraft|floating island with waterfall/, "skyraft sky raft"],
  [/\bmain world\b/, "the lantern lands lantern lands"],
  [/backrooms|yellowrooms|yellow rooms|fieldstair|deadmall|dead mall/, "backrooms back rooms the backrooms yellow rooms liminal"],
  [/\bcinder\b/, "nether"],
];

/** Pure function. The normalized text a rule's test runs over. @example ruleText({id: "coaster:ridge", label: "Great coaster", group: "Places to visit"}) // "coaster ridge great coaster places to visit" */
export const ruleText = target => normalize(`${target.id ?? ""} ${target.label} ${target.group ?? ""} ${target.section ?? ""}`);

/**
 * Pure function. The search tags of a row or demo: the words of every rule (group rules and name rules) that matches it, as one text. A rule's words stay in their order, so
 * a phrase in a rule ("linking book") can be found as a phrase.
 *
 * @param {{id?: string, label: string, group?: string, section?: string}} target
 * @returns {string}
 *
 * @example tagsOf({id: "coaster:ridge", label: "Great coaster", group: "Places to visit"}).includes("rollercoaster") // true
 * @example tagsOf({id: "ages:library", label: "Library of Ages", group: "Places to visit"}).includes("linking book") // true
 * @example tagsOf({id: "x", label: "Nothing", group: "Nowhere"}) // ""
 */
export const tagsOf = target => {
  const text = ruleText(target);
  return [...GROUP_RULES, ...NAME_RULES, ...ALIAS_RULES].filter(([test]) => test.test(text)).map(([, words]) => words).join(" ");
};
