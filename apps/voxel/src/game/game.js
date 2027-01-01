/**
 * The game: owns the world, the player, creatures, shots, drops, sound and the main loop. The Svelte UI talks to it
 * through `game.hud` (a snapshot sent 10 times a second), `game.on(type, fn)` events and plain methods (clickSlot, craft, ...).
 *
 * Coordinates: x east, y up, z south. Yaw 0 looks toward -z. Positions in blocks. Time of day runs 0..1 (see render.js).
 */
import {setSmartEnemies} from "./smart/brain.js";
import {rideExtraSeconds} from "./rails/pace.js";
import {putBlob, solidTopOf} from "./shaders/blob.js";
import {requireFinite} from "./finite.js";
import "./summon/register.js"; // the spawn eggs: items made from the registries, registered after items.js and before anything reads the item list (summon/register.js)
import {Summoner} from "./summon/runtime.js";
import {dropsOfBlock, spillSlots, stationsNear, CONTAINER_SLOTS} from "./blockwork.js";
import {World, worldWorkers} from "./world.js";
import {beginSession, endSession, killedText} from "./crashguard.js";
import {reportFault} from "./health.js";
import {logError, errorText} from "./errorlog.js";
import {mark, event, frameStart, pauseWatch} from "./hangwatch/index.js";
import {PHASE} from "./hangwatch/phases.js";
import {eraOf} from "./world/era.js";
import {findOpenGround, findSpawnSpot} from "./spawn.js";
import {Renderer, skyState, setMoonLight, MAX_DYNAMIC_LIGHTS} from "./render.js";
import {setMinLight, minLightScale} from "./brightness.js";
import {moonLight} from "./skyevents.js";
import {Sim} from "./sim.js";
import {Player, PLAYER} from "./player.js";
import {HANG_LAUNCH_SPEED} from "./glide.js";
import {PHYS} from "./rails/cart.js";
import {topSpeedOf} from "./world/designahead.js";
/** The top speed (blocks per second) of each way the player moves: a sprint on foot, a sprint in flight, the hang glider's launch speed, a cart at its spline cap plus a booster (rails/runtime.js FASTEST). Where the Underworld designs reach (world/designahead.js). */
const TRAVEL_SPEEDS = {walk: PLAYER.sprint, fly: PLAYER.flySprint, glide: HANG_LAUNCH_SPEED, ride: PHYS.maxSpline + PHYS.boost};
import {savedSaturation} from "./saturation.js";
import {Inventory, HOTBAR_SLOTS, TOTAL_SLOTS, ARMOR_SLOTS, newStack} from "./inventory.js";
import {Trash, trashFrom} from "./trash.js";
import {WorldScope} from "./scope.js";
import {freeSkinGeometries} from "./skins/index.js";
import {shortText} from "./tradetext.js";
import {fitsAfter} from "./exchange.js";
import {armorDamage, wearArmor} from "./armor/wear.js";
import {wornLook, sleeveOf} from "./armor/look.js";
import {Input} from "./input.js";
import {controlContext} from "./touch/pads.js";
import {GamepadInput} from "./gamepad.js";
import {AutoQuality} from "./autoquality.js";
import {MemoryGovernor} from "./budget/governor.js"; // the memory ledger and the tiers it steps down through (budget/)
import {takeAllFrom} from "./shortcuts.js";
import {Particles, Drops} from "./effects.js";
import {throwOf} from "./droplist.js";
import {Mobs, causeName, angleDiff} from "./mobs.js";
import {Projectiles, explodeAt, soundOf, BLAST_DROP_CHANCE} from "./combat.js";
import {blastAssemblies, rayShot, VEHICLE_BLAST_SCALE} from "./assembly/damage.js";
import {hitVehicle} from "./vehicles/armor.js";
import {handHitCraft} from "./hijack/hand.js";
import {Hand} from "./hand.js";
import {Chat} from "./chat.js";
import {Net, poseFlags} from "./net/net.js";
import {thermalAt, thermalFade} from "./glide.js";
import {seedToInt} from "./noise.js";
import {Tomes} from "./tomes/runtime.js";
import {Magic} from "./magic/runtime.js";
import {Avatars} from "./net/avatar.js";
import {loadPlayerPrefs} from "./net/prefs.js";
import {CAMERA_MODES, CAMERA_DISTANCE, nextCameraMode, thirdPersonView, clearDistance, easeDistance} from "./camera.js";
import {strokeEffects} from "./swim.js";
import {registerGameCommands} from "./chatcommands.js";
import {registerPlacesMenuCommands} from "./places.js";
import {registerWarpCommands} from "./warp/commands.js";
import {registerLocateCommands} from "./locate/commands.js";
import {Locator} from "./locate/index.js"; // guides on foot to any place, biome or creature home (locate/)
import {buildIconSheet, useBaseTiles} from "./icons.js";
import {paintTileArrayInWorker} from "./textures/background.js";
import {createAudio} from "./audio.js";
import {landingDust, throwChips} from "./effects/chips.js";
import {stepSound, jumpSound} from "./sound/footsteps.js";
/** Ground materials with no puddle on top: liquids (they have their own splash) and leaf blocks (the shader leaves both out too, weather/wet.js). */
const NO_PUDDLE = new Set(["water", "liquid", "lava", "leaves"]);
/** A fall into a puddle of more than PUDDLE_BIG_FALL blocks splashes like a sprinting step; the sound volume of the landing splash. */
const PUDDLE_BIG_FALL = 2, PUDDLE_LAND_VOLUME = 0.6;
import {materialOfDef} from "./sfx/materials.js";
import {hurtSound} from "./sfx/bodykinds.js";
import {Interact} from "./interact.js";
import {Portals} from "./portals.js";
import {PortalGun} from "./portalgun/gun.js";
import {Gaps} from "./gaps/index.js";
import {addLightFind} from "./flashlights/loot.js";
import {Flashlights} from "./flashlights/index.js"; // the directional lights: flashlights, lamps, their tanks and beams (flashlights/)
import {Shops} from "./shops/runtime.js"; // shop stock, prices, keepers, carriers, potions (shops/)
import {Throwables} from "./throwables/runtime.js";
import {blocks} from "./blocks.js";
import {shelfTableAt} from "./shelves/tables.js";
import {fitsAt, boxesIn, moveAxis} from "./physics.js";
import {items, ITEM} from "./items.js";
import {BIOMES} from "./biomes.js";
import {lootFor} from "./loot.js";
import {loadSettings, saveSettings} from "./settings.js";
import {CS} from "./constants.js";
import {deepFogAt, deepShare} from "./deep/layers.js";
import {DeepBiomeProbe} from "./deep/biomes/probe.js";
import {Cold} from "./deep/biomes/cold.js";
import {layerAt} from "./deep/index.js";
import {CrustWatch} from "./deep/biomes/crust.js";
import {SapWatch} from "./deep/biomes/root_watch.js";
import {LodeWatch} from "./deep/biomes/lode_watch.js";
import {OssuaryWake} from "./deep/biomes/ossuary_wake.js";
import {HallWatch} from "./deep/biomes/hall_watch.js";
import {Eruption} from "./deep/biomes/eruption.js";
import {Vents, FISSURES, GEYSERS} from "./deep/biomes/vents.js";
import {Heartbeat} from "./deep/biomes/heartbeat.js";
import {Updrafts} from "./deep/biomes/updraft.js";
import {AshStorm} from "./deep/biomes/ash_storm.js";
import {HotWater} from "./deep/biomes/hot_water.js";
import {Ferry} from "./deep/biomes/ferry.js";
import {Clockworks} from "./clockwork/runtime.js";
import {SilkWatch} from "./deep/biomes/silk_watch.js";
import {GeodeRing} from "./deep/biomes/geode_ring.js";
import {GeodeCrack} from "./deep/biomes/geode_crack.js";
import {Felling} from "./nature/fellrun.js";
import {GlowWatch} from "./deep/biomes/glow_watch.js";
import {SporeWatch} from "./deep/biomes/spore_watch.js";
import {CapWatch} from "./deep/biomes/caps_watch.js";
import {MoonWatch} from "./deep/biomes/moon_watch.js";
import {SPECTATOR, SPECTATOR_MUTED, NOWHERE, nextSpectatorSpeed, modeMessage} from "./spectator.js";
import {isTargetable, mobPlayerView} from "./targeting.js";
import {standUp} from "./furniture/sit.js";
import {LOAD_RADIUS, worldLoadPhases} from "./loadphases.js";
import {memoryLines} from "./memory.js";
import {PerfPanel, DEBUG_OFF, DEBUG_LINE} from "./perf/index.js";
import {Photo} from "./photo/index.js";
import {universeExtras, ownExtras} from "./universe/index.js";
import {skyNotice} from "./skyevents.js";
import {MeteorStorms, registerMeteorCommands} from "./meteors/runtime.js"; // meteor storms (meteors/)
import {protection as plagueProtection} from "./plague/gear.js";
import {PLAYER as PLAGUE_PLAYER} from "./plague/rules.js";
import {Vampirism} from "./vampire/curse.js"; // the vampire's curse on the player (vampire/curse.js)
import {Blight} from "./plague/blight.js"; // blight patches that an Antidote cleanses (plague/)
import {Outbreak} from "./plague/outbreak.js"; // a rare outbreak in a village: sick gnomes, a warning, a quarantine (plague/)
import {SeasonClock} from "./seasonclock.js";
import {frontTable} from "./front/crates.js";
import {seatTableAt} from "./giantseats/trail.js"; // the chests of the giants' seats (an era 10 world)
import {wildTableAt, wildTypeAt} from "./wild/loot.js"; // the chests of wild places hold tables of their own
import {allows, worldIdOf, profileOf, HOME} from "./universe/profiles.js"; // the World Profile: which loot a world holds (universe/profiles.js)
import {viewWaterKind} from "./waters/kinds.js"; // the kind of water under the eye: the underwater fog
import {Alive} from "./alive/runtime.js";
import {cameraMedium} from "./waterline.js";
import {Boats} from "./boats/index.js";
import {Performers} from "./performers/runtime.js"; // gnomes who sing and play, with the song heard at the stage (performers/)
import {Sleds} from "./sleds/index.js";
import {petAction} from "./pets/actions.js"; // the pet menu (pets/)
import {BossBars, CUES as BOSS_CUES, CUE_VOLUME as BOSS_CUE_VOLUME} from "./enemies/bossbar.js"; // the boss bar model (enemies/bossbar.js, ui/BossBar.svelte)

/** The engaged-boss list before the first creature step (enemies/index.js `enemyFrame` makes the real one). */
const NO_BOSSES = [];
/** The least light on a dropped item, as the share of full (it was always 0.15; Settings Minimum light scales it (brightness.js), so a drop in a pitch dark cave is dark too). */
const DROP_MIN_LIGHT = 0.15;

// Runtime subsystems: chunks of their own, fetched in parallel once the main bundle runs. `createGame` waits for them,
// so every use below (constructor, start, update) sees them loaded.
let FarTerrain, Effects, Nature, registerNatureCommands, Weather, registerWeatherCommands, Ambient, LandmarkWeather, Inspect, registerInspectCommands, Director, Music, Soundscape, SfxWire, Ages, Atlas, Finds, Vignettes, Talks, TestLab, Light, Signals, SignReader, Assemblies, Elevators, SkyIslands, MultiBlocks, buildAirship, Military, Rails, ThemeParks, Vast, Space;
let Leisure; // leisure/runtime.js, fetched with the subsystems below
let LibraryStairs; // library/stairs.js: the moving stairs of the Sunken Library, fetched with the subsystems below
let Sundries; // sundries/runtime.js, fetched with the subsystems below
let Gates; // gates/runtime.js, fetched with the subsystems below
let Tardis; // tardis/manager.js, fetched with the subsystems below
let CinderGates; // worlds/cinder/gate.js, fetched with the subsystems below
let Arsenal; // arsenal/runtime.js, fetched with the subsystems below
let Flags; // flags/runtime.js, fetched with the subsystems below
let Bestiary; // bestiary/runtime.js, fetched with the subsystems below
let TankArena; // tankarena/runtime.js, fetched with the subsystems below
let Fleet; // fleet/runtime.js, fetched with the subsystems below
let Farm; // farm/runtime.js, fetched with the subsystems below
/** How many subsystem chunks have loaded, of how many: the first loading bar counts them (ui/App.svelte). */
export const subsystemProgress = {done: 0, total: 0};
/** Command. Counts one subsystem chunk when it has loaded. */
const countPart = loaded => { subsystemProgress.total++; return loaded.then(() => { subsystemProgress.done++; }); };
let Buddies; // buddies/runtime.js, fetched with the subsystems below
const subsystems = Promise.all([
  import("./effects/index.js").then(m => ({Effects} = m)),
  import("./nature/runtime.js").then(m => ({Nature, registerNatureCommands} = m)),
  import("./weather/index.js").then(m => ({Weather} = m)),
  import("./weather/commands.js").then(m => ({registerWeatherCommands} = m)),
  import("./biomes2/ambient.js").then(m => ({Ambient} = m)),
  import("./landmarks/weather.js").then(m => ({LandmarkWeather} = m)),
  import("./inspect/index.js").then(m => ({Inspect, registerInspectCommands} = m)),
  import("./director.js").then(m => ({Director} = m)),
  import("./music/index.js").then(m => ({Music} = m)),
  import("./sound/index.js").then(m => ({Soundscape} = m)),
  import("./sfx/wire.js").then(m => ({SfxWire} = m)),
  import("./ages/manager.js").then(m => ({Ages} = m)),
  import("./atlas.js").then(m => ({Atlas} = m)),
  import("./finds/index.js").then(m => ({Finds} = m)),
  import("./vignettes/runtime.js").then(m => ({Vignettes} = m)),
  import("./talk/runtime.js").then(m => ({Talks} = m)),
  import("./testlab/runtime.js").then(m => ({TestLab} = m)),
  import("./light/index.js").then(m => ({Light} = m)),
  import("./signals/runtime.js").then(m => ({Signals} = m)),
  import("./signs/runtime.js").then(m => ({SignReader} = m)),
  import("./flags/runtime.js").then(m => ({Flags} = m)),
  import("./assembly/index.js").then(m => ({Assemblies} = m)),
  import("./elevator/runtime.js").then(m => ({Elevators} = m)),
  import("./library/stairs.js").then(m => ({LibraryStairs} = m)),
  import("./gates/runtime.js").then(m => ({Gates} = m)),
  import("./tardis/manager.js").then(m => ({Tardis} = m)),
  import("./worlds/cinder/gate.js").then(m => ({CinderGates} = m)),
  import("./skyisland/index.js").then(m => ({SkyIslands} = m)),
  import("./multiblock/manager.js").then(m => ({MultiBlocks} = m)),
  import("./assembly/airship.js").then(m => ({buildAirship} = m)),
  import("./military/index.js").then(m => ({Military} = m)),
  import("./arsenal/runtime.js").then(m => ({Arsenal} = m)),
  import("./rails/runtime.js").then(m => ({Rails} = m)),
  import("./themepark/runtime.js").then(m => ({ThemeParks} = m)),
  import("./leisure/runtime.js").then(m => ({Leisure} = m)),
  import("./bestiary/runtime.js").then(m => ({Bestiary} = m)),
  import("./tankarena/runtime.js").then(m => ({TankArena} = m)),
  import("./fleet/runtime.js").then(m => ({Fleet} = m)),
  import("./vast/runtime.js").then(m => ({Vast} = m)),
  import("./buddies/runtime.js").then(m => ({Buddies} = m)),
  import("./lod/index.js").then(m => ({FarTerrain} = m)),
  import("./space/index.js").then(m => ({Space} = m)),
  import("./sundries/runtime.js").then(m => ({Sundries} = m)),
  import("./farm/runtime.js").then(m => ({Farm} = m)),
].map(countPart));

/**
 * Command (fetches the subsystem chunks, then creates the game). The way to make a Game: the constructor needs the
 * subsystems that load on demand.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {object} handlers - see Game
 * @returns {Promise<Game>}
 */
export async function createGame(canvas, handlers) {
  const tiles = paintTileArrayInWorker(); // the block art is painted on a worker while the chunks below load
  await subsystems;
  await handlers.beforeStart?.();  // lets the page draw "Starting the game" before the constructor holds the thread
  return new Game(canvas, {...handlers, tiles: await tiles});
}

/** Length of a full day in seconds. */
export const DAY_SECONDS = 720;
/** Seconds between HUD snapshots sent to the UI. */
const HUD_PERIOD = 0.1;
/** Hunger points (of 20) the player has again after dying. */
const RESPAWN_HUNGER = 10;
/** The memory readout of the debug line walks every column, so it is worked out at most this often (milliseconds). */
const MEMORY_READOUT_MS = 1000;
/** Longest frame step simulated (a slow frame never explodes physics). */
const MAX_FRAME = 0.05;
/** Seconds under which what is left of a frame is not stepped: subtracting MAX_FRAME again and again from a frame that is a whole number of them leaves a float remainder (about 7e-17), and a step that short runs every system for no time (a body's displacement over it is lost in the float, so it read as standing). No frame is a nanosecond long. */
const LEFTOVER_EPSILON = 1e-9;
/** Most game time one drawn frame may catch up, in seconds. Slow frames run the world in steps of MAX_FRAME (so the game keeps real time); past this many seconds it slows down instead, since a machine that is already behind would fall further behind with every extra step. */
const MAX_CATCH_UP = 0.5;
/** Steam where water hardens lava (quench): colour, particle count, spread speed (blocks/s), size (blocks), life (s) and rise (negative gravity). */
const STEAM_RGB = [0.86, 0.88, 0.9], STEAM_PUFF = 10, STEAM_SPEED = 0.9, STEAM_SIZE = 0.2, STEAM_LIFE = 1.1, STEAM_LIFT = -0.8;
/** Title-screen backdrop camera: time of day (0..1), height in blocks, circle radius in blocks, radians per second, pitch in radians (negative looks down). */
const BACKDROP_TIME = 0.2, BACKDROP_HEIGHT = 92, BACKDROP_RADIUS = 60, BACKDROP_TURN_RATE = 0.04, BACKDROP_PITCH = -0.22;
/** Extra field of view (degrees) while sprinting, and at full glide speed. Gliding adds it in proportion to speed, up to GLIDE_FOV_SPEED blocks/s. */
const SPRINT_FOV = 6, GLIDE_FOV = 10, GLIDE_FOV_SPEED = 40;
/** A third-person camera closer than this to the eye (blocks) is inside the penguin's head: the model is not drawn then, as in first person. */
const CAMERA_INSIDE_MODEL = 0.8;
/** Glider bank: camera roll (radians) per radian/second of turning, the most it rolls, and how fast it follows (1/s). A left turn rolls the view left. */
const BANK_PER_TURN_RATE = 0.12, BANK_MAX = 0.3, BANK_RATE = 5;
/** How far the view has turned over (0..1) when the mouse and the strafe keys swap sides in a room of flipped gravity: halfway. */
const FLIP_LOOK_FROM = 0.5;

/** Sprint look: blend speed (1/s), minimum speed (blocks/s) that counts as sprinting on screen, and how much faster and bigger the bob gets at full blend. */
/** Hit feel when a blow lands on a creature: the world freezes this many seconds (a few frames), the view nudges by these radians and settles at this rate per second. */
const HIT_PAUSE = 0.06, KICK_PITCH = 0.016, KICK_YAW = 0.014, KICK_DECAY = 14;
/** Blast shake: the largest swing of the view (radians), how fast it dies down (per second) and how fast it trembles (Hz). */
const SHAKE_ANGLE = 0.03, SHAKE_DECAY = 5, SHAKE_HZ = 17;
/** A kick of the field of view (a portal, a launch pad, `kickFov`) eases back at this rate (per second). */
const FOV_KICK_DECAY = 7;
const SPRINT_BLEND_RATE = 8, SPRINT_SHOW_SPEED = 3, SPRINT_BOB_FASTER = 0.45, SPRINT_BOB_BIGGER = 0.8;
/** Camera bob: phase per block walked, height (blocks), and the speed (blocks/s) at which the bob reaches full height. */
const BOB_RATE = 3, BOB_HEIGHT = 0.02, BOB_FULL_SPEED = 4;
/** Crafting sound of each station (a recipe by hand makes `craft`), and the number of items crafted at once that gives the biggest flourish. */
const CRAFT_SOUND = {bench: "craft_bench", forge: "craft_forge", kiln: "craft_kiln", loom: "craft_loom", saw: "craft_saw", grind: "craft_grind", tinker: "craft_tinker", fletch: "craft_fletch", cauldron: "craft_cauldron", maps: "page_flip", compost: "place_dirt"}, CRAFT_FULL_COUNT = 4;
/** A landed falling block: sound volume, number of chips and their speed (a little less than a placed block). */
const LANDED_VOLUME = 0.8, LANDED_CHIPS = 4, LANDED_CHIP_SPEED = 1.6;
/** Volume of the click of a quick move (shift-click) between pack and crate. */
const SLOT_MOVE_VOLUME = 0.5;
/** Landing sound: the fall in blocks that counts as a full-strength landing, and the level of the grunt added to a hard fall. */
const LAND_FULL_FALL = 8, LAND_GRUNT_VOLUME = 0.7;
/** Seconds the HUD shows where the last hit came from (an arrow round the crosshair that fades out). */
const HIT_DIR_SECONDS = 1.2;
/** Colour of block chips when a tile colour is missing. */
const CHIP_GREY = [0.6, 0.6, 0.6];

/** Pure function. Speed of a body in blocks per second. @example speed3({vx: 3, vy: 0, vz: 4}) // 5 */
const speed3 = b => Math.hypot(b.vx, b.vy, b.vz);

export class Game {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} handlers
   * @param {(hud: object) => void} handlers.onHud
   * @param {{data: Uint8Array, layout: object, materials: Uint8Array}} handlers.tiles - the painted tile array (createGame paints it on a worker)
   */
  constructor(canvas, {onHud, tiles}) {
    this.canvas = canvas; this.onHud = onHud;
    this.trash = new Trash(); // the pack's trash slot keeps the last deleted stack (trash.js)
    this.settings = loadSettings();
    this.autoQuality = new AutoQuality(); // Settings "Auto resolution": the drawing buffer shrinks while frames run slow (autoquality.js)
    this.renderer = new Renderer(canvas, {pixelRatio: this.pixelRatio(), quality: this.settings.graphics, tiles});
    this.scope = new WorldScope(this.renderer.scene, {keep: () => this.renderer.keptTextures(), forget: o => this.renderer.forget(o)}); // what a world adds to the scene is freed when it stops (scope.js)
    this.particles = new Particles(this.renderer.scene, this.renderer.motion, this.renderer);
    this.renderer.late(this.particles.points);
    this.fx = new Effects(this);
    this.farTerrain = new FarTerrain(this); // far land beyond the loaded columns (lod/)
    this.seasons = new SeasonClock(this); // the year turns the temperate regions (seasonclock.js, seasons.js)
    this.nature = new Nature(this); // weather, snow build-up and footprints (nature/runtime.js)
    this.ambient = new Ambient(this); // spore and glint motes of the glowing places (biomes2/ambient.js)
    this.landmarkWeather = new LandmarkWeather(this); // rain over the harbour landmark (landmarks/weather.js)
    this.weather = new Weather(this); // the weather map: rain, snow, storms, wind, fog, wet ground (weather/)
    useBaseTiles(this.renderer.paintedTiles);
    this.sheet = buildIconSheet(32);
    this.hand = new Hand(this.renderer.handScene, this.renderer.tileData);
    this.chat = new Chat(); registerGameCommands(this.chat.commands); registerNatureCommands(this.chat.commands); registerWeatherCommands(this.chat.commands); registerPlacesMenuCommands(this.chat.commands); registerWarpCommands(this.chat.commands); registerLocateCommands(this.chat.commands); registerInspectCommands(this.chat.commands); registerMeteorCommands(this.chat.commands);
    this.net = new Net(this, DAY_SECONDS); // multiplayer (net/): solo until the player hosts or joins a room
    this.audio = createAudio();
    this.memory = new MemoryGovernor(this); // the memory ledger, its budget and the tiers (budget/governor.js); reads the renderer, so after it
    this.director = new Director(this);
    this.bossBars = new BossBars(); // the bars of the awake bosses in range: names, health, phases (enemies/bossbar.js)
    this.music = new Music(this); // adaptive music: scene -> priority list -> theme (music/index.js)
    this.performers = null; // gnome singers and musicians, made with the world (performers/runtime.js)
    this.deepBiome = new DeepBiomeProbe(); // the underground biome the player is in, read four times a second: fog tint, ambience bed (deep/biomes/probe.js)
    this.glow = new GlowWatch(this); // the Glowworm Cave's snare lines: they brake a boat and ring the queen (deep/biomes/glow_watch.js)
    this.moon = new MoonWatch(this); // the Moon Meadow's flowers open after dusk (deep/biomes/moon_watch.js)
    this.silk = new SilkWatch(this); // the Silk Warren's web: a touch sends a tremor to the spiders, an egg sac hatches (deep/biomes/silk_watch.js)
    this.spores = new SporeWatch(this); // the Spore Maze's haze: standing in it or taking the keeper's spores makes the view sway (deep/biomes/spore_watch.js)
    this.strands = new CapWatch(this); // the Hanging Caps' glow strands: Sprint on one leaps off along the view (deep/biomes/caps_watch.js)
    this.cold = new Cold(this); // the cold of the ice caves: drains health without warm clothes or a fire (deep/biomes/cold.js)
    this.crust = new CrustWatch(this); // the Salt Bed's thin crust: holds one step, falls on the second (deep/biomes/crust.js)
    this.lode = new LodeWatch(this); // the Lodestone Mass pulls iron (deep/biomes/lode_watch.js)
    this.sap = new SapWatch(this); // the Root Caverns' sap: standing in it closes cuts (deep/biomes/root_watch.js)
    this.soundscape = new Soundscape(this); // dynamic reverb, occlusion, biome ambience (sound/index.js)
    this.sfxWire = new SfxWire(this); // creature footsteps, glider wind, thunder and firework helpers (sfx/wire.js)
    this.interact = new Interact(this);
    this.portals = new Portals(this);
    this.ages = new Ages(this, DAY_SECONDS); // linked worlds (ages/manager.js)
    this.portals.onChange = list => this.renderer.portalViews.setPortals(list);
    this.portalGun = new PortalGun(this); // shots, bolts, sounds and the shared pair of the Portal Gun (portalgun/gun.js)
    this.shops = new Shops(this);
    this.flashlights = new Flashlights(this);
    this.gaps = new Gaps(this); // hand tools and the other item gaps: hoe, clock, spyglass, mirror ... (gaps/)
    this.throwables = new Throwables(this); // snowballs: throwing, scooping snow, hits, other players' throws (throwables/)
    this.finds = new Finds(this, DAY_SECONDS);
    this.talks = new Talks(this); // short talks with villagers made from real state (talk/)
    this.vignettes = new Vignettes(this); // quiet scenes, secrets, story notes and people, the Places menu (vignettes/, stories/, places.js)
    this.testlab = new TestLab(this); // the Larkspur Deep Annex: the Portal Gun's panel rule, cubes, lifts, bridges, SADOS (testlab/)
    this.vast = new Vast(this); // the big structures: Undermere's wells and lamps, the silo's residents, the starship's crew and beam (vast/)
    this.space = new Space(this); // spaceships, space flight, the cube worlds of the belt (space/)
    this.sundries = new Sundries(this); // bells, the anvil, aging copper, Skybeams, Tide Hearts, trophies (sundries/runtime.js)
    this.tomes = new Tomes(this); // books taken from shelves, and read (tomes/runtime.js)
    this.magic = new Magic(this); // Mana, spells, wands and staffs (magic/)
    this.inspect = new Inspect(this); // right click an empty hand on things: short narrations (inspect/)
    this.listeners = {};
    this.on("trade", t => { if (t.shop) this.sundries.guide.noteShop(t.shop); }); // a shop met: a mark in the Field Guide (guide/marks.js)
    this.on("crate-take", crate => this.hallWatch?.take(crate)); // the stone guardians of the Column Hall wake when the sarcophagus is emptied (deep/biomes/hall_watch.js)
    this.on("crate-take", crate => this.ossuaryWake?.take(crate)); // the bones of the Ossuary wake when loot leaves a hoard chest (deep/biomes/ossuary_wake.js)
    this.uiOpen = false; this.locked = false;
    this.input = new Input(canvas, {canCapture: () => !this.uiOpen && !!this.world && !this.loading && !this.backdrop, onLockChange: l => this.lockChanged(l)});
    this.gamepad = new GamepadInput(this, device => this.emit("device", device)); // a connected game pad (gamepad.js); the UI hears "device" and hides the touch pads
    const game = this;
    this.padApp = {get menuOpen() { return game.uiOpen; }, pause: () => game.input.release(), places: () => game.emit("open-warp")};
    this.applySettings();
    this.world = null; this.player = null; this.inventory = null;
    this.timeOfDay = 0.12; this.hudTimer = 0; this.fps = 0; this.frames = 0; this.fpsTimer = 0;
    this.sprintBlend = 0; this.bobPhase = 0;
    this.selfView = null; this.cameraDistance = CAMERA_DISTANCE; this.glideRoll = 0; this.glideBlend = 0; this.turned = 0; this.turnedTime = 0; this.cameraBoxes = [];
    this.hitWait = 0; this.hitPause = 0; this.kick = {pitch: 0, yaw: 0}; this.kickYaw = 0;
    this.photo = new Photo(this); // F2: no interface, a lens that blurs what is out of focus, and a key that saves a PNG (photo/)
    this.perf = new PerfPanel(this); // the debug key (F3) steps through its levels; the panel times every system only while it is open (perf/)
    this.memoryAt = -Infinity; this.memoryText = ""; this.hurtFlash = 0; this.flash = 0; this.flashAt = [0, 0, 0]; this.flashRadius = 0;
    this.hitBy = null; this.killedBy = null; this.hitFrom = [0, 0]; this.hitDirTimer = 0; // what hurt the player last, where from, and what killed them (HUD, death card)
    this.slowTimer = 0; this.toast = null; this.containers = new Map(); this.zips = [];
    this.stationCache = {t: -1, set: new Set()};
    this.last = performance.now();
    this.manualClock = false; // tests: frames draw but do not move the world; `advance` does
    this.running = true;
    this.resize();
    addEventListener("resize", () => this.resize());
    this.canvasWatch = new ResizeObserver(() => this.resize()); // the canvas also changes size when the bars around it come and go (photo mode)
    this.canvasWatch.observe(canvas);
    requestAnimationFrame(t => this.frame(t));
  }

  /** Query. Pixel ratio of the drawing buffer: the device's pixel ratio times the Resolution setting (no clamp: the browser already shrinks a drawing buffer larger than the GPU allows). @example // devicePixelRatio 2, quality 0.75 -> 1.5 */
  pixelRatio() { return Math.min((devicePixelRatio || 1) * (this.settings?.quality ?? 1) * (this.settings?.autoQuality ? this.autoQuality.scale : 1), this.memory?.pixelRatioLimit() ?? Infinity); } // the memory governor caps the pixels (budget/governor.js)

  /** Command. Registers an event listener: "toast", "die", "open-pack", "open-station", "open-crate", "trade", "lock", "ready", "sleep", "mode". */
  on(type, fn) { (this.listeners[type] ??= []).push(fn); }

  /** Command. Calls the listeners of an event. */
  emit(type, data) { for (const fn of this.listeners[type] ?? []) fn(data); }

  /** Command. Shows a short message in the HUD. */
  say(text) { this.toast = {text, t: 3}; this.emit("toast", text); }

  /** Query. View distance in columns: the setting, or the Age's own when that reaches further (a level built on a huge scale, `age.viewDistance`). */
  viewColumns() {
    const columns = Math.min(Math.max(this.settings.viewDistance, this.ages?.age?.viewDistance ?? 0), this.memory?.caps.view ?? Infinity); // the memory governor caps the view (budget/tiers.js)
    requireFinite("view distance", columns); // world.update loops over every column within it
    return columns;
  }

  /** Command. Applies the settings to the renderer, input and audio. */
  applySettings() {
    const s = this.memory ? this.memory.effective(this.settings) : this.settings; // what the memory governor allows; this.settings (what the player chose) is what is saved
    if (!s.autoQuality) this.autoQuality.reset();
    this.renderer.setPixelRatio(this.pixelRatio());
    const columns = this.viewColumns();
    if (this.world) { this.world.viewDistance = columns; }
    this.renderer.setViewDistance(columns);
    this.farTerrain.setDistance(s.farDistance);
    this.renderer.setQuality(s.graphics, {shadows: s.shadows, rays: s.rays, reflections: s.reflections, softEdges: s.softEdges, surfaceDetail: s.surfaceDetail, volumetricClouds: s.volumetricClouds});
    this.renderer.setDetailStrength(s.detailStrength);
    this.renderer.setVariety(s.blockVariety);
    this.renderer.warp.setOptions(s.warp);
    this.input.sensitivity = 0.0024 * s.sensitivity; this.input.invertY = s.invertY;
    this.input.bindings = {...s.bindings};
    this.audio.setVolumes({master: s.master, sfx: s.sfx, music: s.music, ambience: s.ambience, voice: s.robotVoice, wind: s.wind, whoosh: s.whoosh});
    this.audio.setDynamicReverb(s.dynamicReverb);
    this.music.setFrequency(s.musicFrequency);
    this.particles.points.visible = s.particles;
    saveSettings(this.settings);
  }

  /** Command. The next camera view: first person, third person behind, third person in front. */
  cycleCamera() {
    const next = nextCameraMode(this.settings.camera);
    this.setSettings({camera: next});
    this.say(CAMERA_MODES[next].label);
  }

  /** Query. Whether a leaf glider is worn (chest slot). */
  wearingGlider() { const s = this.inventory.armor.chest; return !!s && items[s.id].key === "leaf_glider"; }

  /**
   * Query. Blocks per second the air rises at a body: a thermal (glide.js `thermalAt`), only in a world with air, by day, fading with the height above the ground.
   * Called every frame while hang gliding, so it asks the cheap question first.
   */
  hangRise(b) {
    if (!profileOf(worldIdOf(this.world)).flags.atmosphere) return 0;
    const rise = thermalAt(b.x, b.z, this.player.time, 1, seedToInt(this.seed));
    if (rise === 0) return 0;
    return rise * skyState(this.timeOfDay).day * thermalFade(b.y - Math.max(0, this.world.topY(Math.floor(b.x), Math.floor(b.z))));
  }

  /** Query. The worn armour as the penguin model shows it (armor/look.js). */
  wornLook() { const a = this.inventory.armor; return wornLook(Object.fromEntries(ARMOR_SLOTS.map(k => [k, a[k] ? items[a[k].id] : null]))); }

  /** Query. Whether a ball at a point touches a solid block (the third-person camera's wall test). */
  ballBlocked(point, radius) {
    const lo = point.map(c => c - radius), hi = point.map(c => c + radius);
    return boxesIn(this.world, lo, hi, this.cameraBoxes).some(b => b[0] < hi[0] && b[3] > lo[0] && b[1] < hi[1] && b[4] > lo[1] && b[2] < hi[2] && b[5] > lo[2]);
  }

  /** Command. Changes one or more settings. */
  setSettings(patch) { this.settings = {...this.settings, ...patch}; this.applySettings(); this.emit("settings", this.settings); }

  /** Command. Resizes to the canvas element's current size. */
  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.resize(w, h);
    this.particles.setScale(h * this.renderer.gl.getPixelRatio());
    this.fx.setScale(h * this.renderer.gl.getPixelRatio());
  }

  /**
   * Command. Feeds one frame time to the automatic resolution; when the scale changes the drawing buffer is resized (renderer pixel ratio and particle scale).
   * @param {number} real - the frame's real time, seconds
   */
  tuneResolution(real) {
    const base = (devicePixelRatio || 1) * this.settings.quality;
    const floor = 1 / (base * Math.max(this.canvas.clientWidth, this.canvas.clientHeight, 1)); // a drawing buffer needs at least one pixel (three.js throws on a zero-size target)
    if (this.autoQuality.update(real, floor)) { this.renderer.setPixelRatio(this.pixelRatio()); this.resize(); }
  }

  /** Command. A pointer lock change: tells the UI. */
  lockChanged(locked) { this.locked = locked; this.emit("lock", locked); }

  /** Command. The UI has a dialog open (true) or not (false): input is released while one is open. */
  setUiOpen(open) { this.uiOpen = open; if (open) this.input.release(); }

  /** Command. Starts capturing the mouse (call from a click). Also starts the sound. */
  resume() { this.audio.startContext(); this.input.capture(); }

  /* ---------------- world lifecycle ---------------- */

  /**
   * Command. Starts (or restarts) a world.
   * @param {object} spec
   * @param {string|number} spec.seed
   * @param {object[]} [spec.extras] - structure requests
   * @param {Map<number, Map<number, number>>} [spec.edits]
   * @param {string} [spec.mode] - survival or creative
   * @param {object} [spec.player] - {x, y, z, yaw, pitch, health, hunger, spawn}
   * @param {object} [spec.inventory] - Inventory.toJSON output
   * @param {Array} [spec.give] - [itemKey, count] pairs for a new inventory
   * @param {number} [spec.time]
   * @param {Array} [spec.containers] - [key, slots] pairs
   * @param {Array} [spec.zips]
   * @param {Array} [spec.friends] - [{kind, name, color, sit}] friend animals
   * @param {Array} [spec.atlas] - charted regions [{id, name, biome, x, z}]
   * @param {string} [spec.name]
   */
  start(spec) {
    spec = {...spec, extras: universeExtras(spec.seed, spec.extras ?? [])}; // a world of the universe seed holds every fixed site (universe/index.js)
    this.stopWorld();
    event(`world start: ${spec.name ?? "New world"} (seed ${spec.seed})`);
    this.scope.begin();
    this.portals.clear();
    this.backdrop = false;
    this.spec = spec;
    this.name = spec.name ?? "New world";
    this.seed = spec.seed;
    const edits = spec.edits ?? new Map();
    const session = beginSession(sessionStorage, Math.min(worldWorkers(navigator.hardwareConcurrency), this.memory.caps.workers)); // a session the browser killed last time (crashguard.js) starts with fewer workers, and says so
    if (session.killed !== null) reportFault("error", killedText(session.killed, session.workers));
    this.world = new World({seed: spec.seed, era: eraOf(spec), extras: spec.extras ?? [], edits, workers: session.workers, onSpawns: (s, col) => this.mobs.addSpawnPoints(this.finds.takeProps(this.sundries.takeStalls(this.bestiary?.takeSites(s) ?? s), col))});
    this.world.viewDistance = this.viewColumns();
    this.world.streamAt = (x, y, z) => this.deepBiome.streamAt(x, y, z); // physics.js: the current of the Flooded Caves' tubes
    this.renderer.cull.attach(this.world); // cave culling of the chunk sections (cull.js)
    this.farTerrain.start(this.world);
    this.world.on("mesh", (col, r) => { this.renderer.setColumnMeshes(col, r); this.fx.onMesh(col, r); });
    this.world.on("deep", (col, y0, y1) => this.moon.onDeep(col, y0, y1));
    this.world.on("block", (x, y, z) => this.portals.blockChanged(x, y, z)); // a portal closes when the wall it is on breaks (portals.js)
    this.world.on("unload", col => { this.renderer.removeColumn(col); this.finds.columnUnloaded(col); this.fx.onUnload(col); this.mobs.dropSpawnPoints(col); this.moon.onUnload(col); });
    this.sim = new Sim(this.world, {onBreak: (x, y, z, id) => this.dropBlock(x, y, z, id), sound: (n, x, y, z) => this.sound(n, x, y, z), quench: (x, y, z) => this.quench(x, y, z), landed: (x, y, z, id) => this.blockLanded(x, y, z, id)});
    this.sim.registerFromEdits(edits);
    this.drops = new Drops(this.renderer.scene, this.world, this.renderer.tileData, this.renderer); // block drops are built from the tiles (itemmesh.js)
    const blobTop = solidTopOf(this.world);
    this.mobs = new Mobs(this.renderer.scene, this.world, {
      blob: (owner, feet, size, sky) => putBlob(owner, feet, size, blobTop, sky), unblob: owner => this.renderer.blobs.drop(owner), // the blob shadow under a creature (shaders/blob.js)
      shake: s => this.shakeView(s), // a giant's footsteps (giants/creatures.js)
      standing: (x, z, m) => m?.folk ? this.shops.folk.standing(m.folk.id) : this.shops.settlementAt(x, z)?.civic.standing ?? 0, // the player's points with the settlement at a spot (0 where there is none): Unwelcome sends its soldier gnomes after the player (alive/soldiers.js)
      sound: (n, x, y, z, o) => this.sound(n, x, y, z, o), drop: (k, n, x, y, z) => this.drop(k, n, x, y, z), particles: this.particles,
      petMenu: m => this.emit("pet-menu", {mob: m}), hardcorePets: () => this.settings.hardcorePets, // right click on a pet; the Hardcore pets setting lets pets die (pets/)
      talk: e => this.vignettes.talk(e), // a person who talks when right clicked (the Tardis crew: tardis/crewkinds.js) opens a dialogue (vignettes/runtime.js `talk`)
      drops: this.drops, say: text => this.say(text), keepPose: (m, P, set) => this.shops.keepPose(m, P, set), consumeHeld: () => { if (this.player.mode === "survival") this.inventory.takeOne(this.inventory.selected); },
      research: {get: () => this.sundries.guide.research, set: map => { this.sundries.guide.research = map; }}, // the clinic's research progress, saved with the Field Guide (plague/clinic.js)
      plagueGuard: () => plagueProtection(ARMOR_SLOTS.map(k => this.inventory.armor[k] ? items[this.inventory.armor[k].id] : null)), // the hazmat share of the chance to catch the plague (plague/gear.js)
      sicken: () => { if (this.player.mode !== "survival" || this.slowTimer > 0) return; this.slowTimer = PLAGUE_PLAYER.seconds; this.player.speedBoost = PLAGUE_PLAYER.speedPenalty; this.say("You caught the plague: you are slow. Drink an Antidote or use a Plague Cure."); }, // plague/infection.js
      owns: (x, z) => this.net.owns(x, z), pushPlayer: (dx, dz) => { moveAxis(this.world, this.player.body, 0, dx); moveAxis(this.world, this.player.body, 2, dz); }, hurtPlayer: (a, fx, fz, k, tag) => this.hurtPlayer(a, fx, fz, k, tag), shoot: s => this.projectiles.fire({pos: [s.x, s.y, s.z], vel: [s.vx, s.vy, s.vz], gravity: s.gravity ?? 9, damage: s.damage, owner: "mob", look: s.kind, by: s.by, extra: s.extra ?? (s.blast ? {blast: s.blast} : undefined)}),
      rayShot: (o, d, l) => this.rayShot(o, d, l), hitAssembly: (hit, damage, point) => this.hitAssembly(hit, damage, point), // enemy bullets stop on vehicles and harm them (bestiary/outlaws.js fireGun)
    });
    this.projectiles = new Projectiles(this.renderer.scene, this);
    this.player = new Player();
    this.player.mode = spec.mode ?? "survival";
    this.inventory = new Inventory();
    if (spec.inventory) this.inventory.fromJSON(spec.inventory);
    else for (const [key, n] of spec.give ?? []) this.inventory.add(ITEM[key], n);
    if (spec.select !== undefined) this.inventory.selected = spec.select; // the hotbar slot the hand starts on (a demo may start with an empty hand)
    for (const key of spec.wear ?? []) this.inventory.armor[items[ITEM[key]].slot] = newStack(ITEM[key], 1);
    const p = spec.player ?? {};
    const spawn = p.spawn ?? this.findSpawn();
    this.player.spawn = spawn;
    this.player.yaw = p.yaw ?? 0; this.player.pitch = p.pitch ?? 0;
    if (p.health !== undefined) { this.player.health = p.health; this.player.hunger = p.hunger ?? 20; this.player.saturation = savedSaturation(p.saturation, this.player.hunger); }
    this.player.flying = !!p.flying;
    if (p.spectatorSpeed) this.player.spectatorSpeed = p.spectatorSpeed;
    this.applyMode();
    this.needsGround = p.y === undefined;
    this.player.teleport(p.x ?? spawn[0], p.y ?? spawn[1], p.z ?? spawn[2]);
    this.timeOfDay = spec.time ?? 0.12;
    this.containers = new Map((spec.containers ?? []).map(([k, v]) => [k, v]));
    this.zips = (spec.zips ?? []).map(z => ({...z}));
    this.atlas = new Atlas(this.world.terrain, spec.atlas);
    this.soundscape.attach(this.world);
    this.music.attach();
    this.finds.start(spec.finds);
    this.alive?.dispose(); // the last world's grave hats
    this.alive = new Alive(this, spec.memory); // the living world: what this world remembers (alive/)
    this.shops.start(spec.shops);
    this.sundries.start(spec.sundries); // Field Guide sightings, the day count, herds, night stalls (sundries/runtime.js)
    this.vignettes.start(spec.vignettes); this.inspect.reset();
    this.locator?.dispose(); this.locator = new Locator(this, spec.locate); // the guide and your markers (locate/)
    this.boats = new Boats(this, spec.boats); // rowboats: found at the shore, rowed with W S A D, Shift gets out (boats/)
    this.sleds = new Sleds(this, spec.sleds); // sleds put on the ground, ridden down slopes (sleds/)
    this.testlab.start(spec);
    this.light = new Light(this, {districts: spec.districts, build: spec.build});
    this.vast.start(spec);
    this.light.fromJSON(spec.light);
    this.magic.start(spec.magic); // the saved Mana, known spells and motes, or a fresh start
    this.signals = new Signals(this, spec.signals); // signal parts talk to the game through it; sign text, banners, frames, pots (signals/)
    this.signReader = new SignReader(this); // what the crosshair reads: the prompt and the reading view of signs, plaques, people and named vehicles (signs/)
    this.flags = new Flags(this); // flags on poles: the cloth of every flag block, streaming with the wind (flags/)
    this.assemblies = new Assemblies(this); // moving block assemblies, tethered sky islands, airships (assembly/, skyisland/)
    this.memory.worldStarted(); // gives the new world's workers, planner and caches the tier's caps; says once that the last run was killed
    this.military = new Military(this, spec.military); // guns, locked crates, drivable vehicles; makes the vehicle kinds known before saved assemblies load (military/)
    this.buddies = new Buddies(this); // Buddyballs: catching creatures, the Buddy that is out, its fights (buddies/)
    this.arsenal = new Arsenal(this); // the bow that pins, seeker, mortar, beam, lance, gauntlet, grenades (arsenal/)
    this.skyislands = new SkyIslands(this, {enabled: spec.skyislands !== false});
    this.assemblies.fromJSON(spec.assemblies);
    this.elevators = new Elevators(this); // player-built lifts: call, ride, doors, ding (elevator/runtime.js); after the saved assemblies so a lift mid-trip carries on
    this.elevators.adopt();
    this.gates = new Gates(this, spec); // ring gates: the dialer, dialling, the horizon (gates/runtime.js); the gate book travels between worlds
    this.tardis = new Tardis(this, spec.tardis); // the Tardis boxes of this world and their insides, which lie in a far region of the same world (tardis/manager.js)
    this.cinder = new CinderGates(this, spec); // Cinder Gates: strike a frame with Flint and Steel, stand in the light, cross (worlds/cinder/gate.js)
    this.meteors = new MeteorStorms(this); // rare night storms of falling rock, craters, asteroid chunks, Moon Men (meteors/runtime.js)
    this.vampirism = new Vampirism(this); // a vampire's bite may turn the player (vampire/curse.js)
    this.blight = new Blight(this); // rare, bounded patches of sick soil round a Blight Heart (plague/blight.js)
    this.outbreak = new Outbreak(this); // a rare outbreak in a village, with a warning and a quarantine (plague/outbreak.js)
    this.rails = new Rails(this); // the rail network, the player's cart, switches (rails/runtime.js)
    this.farm = new Farm(this, spec.farm); // the info card of a creature, riding, shears, milk, breeding, leads, name tags, eggs (farm/)
    this.bestiary = new Bestiary(this); // danger zones: the banner on the way in, the signposts, wild herds (bestiary/runtime.js)
    this.hallWatch = new HallWatch(this); // the glyph plinths and the guardians of the Column Hall (deep/biomes/hall_watch.js)
    this.ossuaryWake = new OssuaryWake(this); // skeletons rise when a hoard chest of the Ossuary is emptied (deep/biomes/ossuary_wake.js)
    this.eruption = new Eruption(this); // the Magma Chamber's crater erupts: rumble, lava fountain, lava bombs with ground markers (deep/biomes/eruption.js)
    this.fissures = new Vents(this, undefined, FISSURES); // the Magma Cave's fissures: a seep smokes, then a fountain of lava rains down (same class, other field)
    this.ashStorm = new AshStorm(this); // the Ash Dunes' storms: thick haze, a gale downwind, gusts (deep/biomes/ash_storm.js)
    this.gushers = new Vents(this, undefined, GEYSERS); // the Old Gusher of the Sinter Terraces: a long rumble, then a column of scalding water (same class, other field)
    this.hotWater = new HotWater(this); // warm pools heal and hot ones scald, by the colour of the sinter on the bed (deep/biomes/hot_water.js)
    this.vents = new Vents(this); // the Cinder Shoals geysers: steam, then a column of fire that burns and throws (deep/biomes/vents.js)
    this.heartbeat = new Heartbeat(this); // the heart of the Great Beast thumps in the Rib Halls (deep/biomes/heartbeat.js)
    this.updrafts = new Updrafts(this); // the three updrafts of every spire city lift the player to the deck (deep/biomes/updraft.js)
    this.geode = new GeodeRing(this); // the Crystal Geode Hall: crystals ring their notes, the heart sings, the song opens the vault (deep/biomes/geode_ring.js)
    this.cracks = new GeodeCrack(this); // the Geode Field: tap a geode and listen, crack it with a pick, rich ones hum (deep/biomes/geode_crack.js)
    this.felling = new Felling(this); // a log cut with an axe severs its tree, which tips over and lands as items (nature/fellrun.js)
    this.clockwork = new Clockworks(this); // the Clockwork Ruins: turning gears, the pendulum, steam, the vault lock (clockwork/runtime.js)
    this.park = new ThemeParks(this); // the rides and games of the theme parks near the player (themepark/runtime.js)
    this.performers = new Performers(this); // after Alive (it lends gnomes through alive.jobs) and Music (it ducks the ambient music)
    this.leisure = new Leisure(this, spec.leisure); // bowling lanes and pool tables near the player, the Rec Halls of the world and their people (leisure/runtime.js)
    this.libraryStairs = new LibraryStairs(this); // the swinging flights of the Sunken Library's well, made while the player is near it (library/stairs.js)
    this.ferry = new Ferry(this); // the obsidian rafts of the Lava Lakes, made while the player is near a lake (deep/biomes/ferry.js)
    this.mb = new MultiBlocks(this); // multi-cell blocks: doors that swing and slide, gates, garage doors, revolving doors (multiblock/, doors/)
    if (spec.airship) this.assemblies.add(buildAirship(this, spec.airship));
    this.pendingFriends = spec.friends ?? []; // friend animals, spawned next to the player once the world is running
    this.interact.reset(this.zips);
    this.loading = !spec.soft; // spec.soft: a ship comes down into this world from far above (space/index.js travel): the land streams in under the descent, with no loading screen
    this.hurtFlash = 0; this.hitDirTimer = 0; this.killedBy = null; this.toast = null; this.playTime = 0;
    this.tankArena = new TankArena(this); // the Tank Arena: turn-based tank matches against bots in its valley (tankarena/)
    this.fleet = new Fleet(this, spec.crew); // the carrier's planes on its deck, the mouse as the stick of the plane you fly (fleet/runtime.js)
    this.summon = new Summoner(this); // /summon and the spawn eggs: any creature, vehicle, aircraft, ship or boat, alone or in a formation (summon/)
    this.world.update(this.player.body.x, this.player.body.y, this.player.body.z);
    this.emit("mode", this.player.mode);
    this.net.worldStarted();
    this.weather.start(spec.weather);
    this.nature.fromJSON(spec.nature); // saved footprints
    this.portalGun.restore(spec.portals); // the saved portal pair
    this.ages.onStart(spec);
    this.world.viewDistance = this.viewColumns(); this.renderer.setViewDistance(this.world.viewDistance); // the Age may set its own view distance
    this.space.start(spec); // after the Ages know which world this is: the cube world chart, a ship the spec brings
  }

  /**
   * Command. Starts the title-screen backdrop: a world seen from a camera that circles slowly high above the ground. Nobody plays it;
   * `start()` of a real world replaces it.
   * @param {string} seed
   */
  startBackdrop(seed) {
    this.start({name: "Backdrop", seed, mode: "creative", time: BACKDROP_TIME, player: {x: 0.5, y: BACKDROP_HEIGHT, z: 0.5, flying: true}});
    this.backdrop = true;
  }

  /** Command. Moves the backdrop camera one step along its circle, looking toward the middle and slightly down. */
  orbit(dt) {
    this.orbitAngle = (this.orbitAngle ?? 0) + dt * BACKDROP_TURN_RATE;
    const a = this.orbitAngle, p = this.player;
    p.teleport(Math.sin(a) * BACKDROP_RADIUS, BACKDROP_HEIGHT, -Math.cos(a) * BACKDROP_RADIUS);
    p.yaw = a + Math.PI; p.pitch = BACKDROP_PITCH;
  }

  /** Command. Frees the current world (workers, meshes, creatures). */
  stopWorld() {
    if (!this.world) return;
    this.ages.onStop();
    this.space.stop();
    this.net.worldStopped();
    this.soundscape.detach();
    this.music.detach();
    this.sfxWire.hush();
    for (const col of this.world.columns.values()) this.renderer.removeColumn(col);
    this.renderer.cull.detach();
    this.farTerrain.stop();
    this.finds.stop();
    this.performers?.dispose(); this.performers = null; // before alive: the lent gnomes get their jobs back
    this.alive = null;
    this.vignettes.stop(); this.talks.clear();
    this.boats?.stop(); this.boats = null;
    this.sleds?.stop(); this.sleds = null;
    this.testlab.stop(); // before the assemblies it made
    this.portalGun.stop();
    this.signReader?.clear(); this.signReader = null;
    this.signals?.dispose(); this.signals = null;
    this.flags?.dispose(); this.flags = null;
    this.light?.dispose(); this.light = null;
    this.magic.stop();
    this.vast.stop();
    this.tankArena?.clear(); this.tankArena = null; // before the vehicles and assemblies its tanks belong to
    this.summon?.clear(); this.summon = null;
    this.fleet?.stop(); this.fleet = null;
    this.military?.stop(); this.military = null;
    this.buddies?.clear(); this.buddies = null;
    this.farm?.clear(); this.farm = null;
    this.arsenal?.clear(); this.arsenal = null;
    this.bestiary?.stop(); this.bestiary = null;
    this.hallWatch = null;
    this.ossuaryWake = null;
    this.eruption = null;
    this.vents = null; this.ashStorm = null; this.fissures = null; this.gushers = null; this.hotWater = null; this.heartbeat = null; this.updrafts = null;
    this.geode = null; this.cracks = null;
    this.felling?.dispose(); this.felling = null; // lands the trees still tipping, while the world is still there
    this.lode?.clear();
    this.moon.clear();
    this.clockwork?.stop(); this.clockwork = null; // before the assemblies it built on
    this.park?.stop(); this.park = null; // before the assemblies and rails it built on
    this.leisure?.stop(); this.leisure = null;
    this.libraryStairs?.stop(); this.libraryStairs = null; // before the assemblies it made
    this.ferry?.stop(); this.ferry = null; // before the assemblies it made
    this.elevators?.dispose(); this.elevators = null;
    this.locator?.dispose(); this.locator = null;
    this.gates = null; this.tardis = null; this.cinder = null; this.meteors = null; this.blight = null; this.outbreak = null;
    this.assemblies?.dispose(); this.assemblies = null; this.skyislands = null;
    this.mb?.dispose(); this.mb = null;
    this.rails?.dispose(); this.rails = null;
    this.selfView?.dispose(); this.selfView = null;
    this.nature.reset();
    this.seasons.reset();
    this.weather.stop();
    this.fx.reset();
    const stopped = this.world;
    stopped.dispose(); this.mobs.clear(); this.projectiles.clear(); this.drops.clear(); this.interact.clear(); this.gaps.clear(); this.shops.clear();
    this.world = null;
    endSession(sessionStorage);
    this.hand.setItem(0);
    this.scope.end(); // last: every system has stopped; what they left in the scene is removed and freed (scope.js)
    freeSkinGeometries(); // the creature skin cache outlives worlds: its GPU buffers do not
    stopped.release(); // last: a system that still points at the stopped world (cold.js) keeps no columns alive
  }

  /** Query. A dry land position [x, y, z] near the origin on solid ground (y is a guess; fixed when the column loads). */
  findSpawn() { return findSpawnSpot(this.world.terrain); }

  /**
   * Command. Sets the player's feet on open ground once the column under them exists: the nearest spot (spiral outward) where the
   * highest block is the terrain surface itself and the view is open, so nobody starts inside a tree or on a roof (spawn.js).
   * @returns {boolean} true when placed, false while the column is still loading
   */
  settleOnGround() {
    const b = this.player.body, spot = findOpenGround(this.world, Math.floor(b.x), Math.floor(b.z));
    if (!spot) return false;
    this.player.teleport(...spot); this.needsGround = false;
    return true;
  }

  /** Command. Moves the player to the nearest free spot above (or else below) when they stand inside blocks (a saved game made by building around yourself, a changed world, a start in deep rock). Says so when it does. */
  liftOutOfBlocks() {
    const w = this.world, b = this.player.body, x = Math.floor(b.x), y0 = Math.floor(b.y), z = Math.floor(b.z), col = w.column(x >> 4, z >> 4);
    if (fitsAt(w, b, 0, 0, 0)) return;
    // up first (above the column's highest block there is always room), then down; only through loaded cells (an unloaded deep slab reads -1 and ends the search)
    for (let up = 1; y0 + up <= col.top + 2 && w.getBlock(x, y0 + up, z) >= 0; up++) if (fitsAt(w, b, 0, up, 0)) { b.y += up; this.say("You were inside blocks: moved up to open air"); return; }
    for (let down = 1; y0 - down > w.minY && w.getBlock(x, y0 - down, z) >= 0; down++) if (fitsAt(w, b, 0, -down, 0)) { b.y -= down; this.say("You were inside blocks: moved down to open air"); return; }
    throw new Error(`no open space above or below the player at ${x}, ${y0}, ${z} in the loaded blocks`);
  }

  /** Query. Whether the columns around the player are meshed enough to start: generated and meshed, the blocks around the feet loaded and meshed (deep slabs too), and the launch yard found when the player is to face it. */
  loadedEnough() {
    const {cx, cz} = this.world.center, b = this.player.body;
    for (let dz = -LOAD_RADIUS; dz <= LOAD_RADIUS; dz++) for (let dx = -LOAD_RADIUS; dx <= LOAD_RADIUS; dx++) {
      const c = this.world.column(cx + dx, cz + dz);
      if (!c || !c.meshed) return false;
    }
    return this.world.readyAt(Math.floor(b.x), Math.floor(b.y), Math.floor(b.z)) && !this.space.yardPending;
  }

  /* ---------------- main loop ---------------- */

  frame(now) {
    if (!this.running) { pauseWatch(true); return; }
    try { this.runFrame(now); }
    catch (err) { this.frameFailed(err); throw err; } // loud: the browser prints the error too
    finally { requestAnimationFrame(t => this.frame(t)); } // before this, one error in any system ended the loop for good: a frozen picture that never came back
  }

  /** Command. One frame failed: tells the player (banner and console) and adds the error to the watchdog's events (hangwatch/). @param {Error} err */
  frameFailed(err) {
    event(`frame error: ${err.message}`);
    const entry = logError(err); // saved with its stack: the banner's Copy report and the Freeze report still have it after a reload
    reportFault("error", `The game hit an error (${err.message}) and went on to the next frame. If the picture is stuck, reload and send the error text.`, errorText(entry));
  }

  /** Command. The work of one frame (`frame` wraps it so the loop survives an error). @param {number} now - frame time in ms */
  runFrame(now) {
    frameStart(now, () => this.hangContext());
    const real = Math.max(0, (now - this.last) / 1000), dt = Math.min(MAX_CATCH_UP, real); this.last = now; // max 0: the frame timestamp can be older than the performance.now() the loop started with, and a negative dt makes timers grow (hand.update then reads the eat animation of a pose that has none)
    this.rideExtra = this.manualClock ? 0 : rideExtraSeconds(real, dt, !!this.settings.slowRides); // a ride keeps real time in a frame longer than MAX_CATCH_UP (rails/pace.js)
    this.frames++; this.fpsTimer += real;
    if (this.fpsTimer >= 1) { this.fps = this.frames / this.fpsTimer; this.frames = 0; this.fpsTimer = 0; }
    if (this.settings.autoQuality && this.world && !this.loading) this.tuneResolution(real);
    this.memory.update(real);
    if (this.hitWait > 0 && (this.hitWait -= dt) <= 0) this.landHit();
    if (this.world) { if (!this.manualClock) this.step(dt); mark(PHASE.view); this.draw(dt); } // a hit pause freezes the world, not the hand
    else this.renderer.gl.clear();
    mark(PHASE.music);
    this.performers?.update(dt); // gnome singers: the schedule, the crowd, the song at the stage (performers/runtime.js)
    this.music.update(dt); // with or without a world: the title theme plays in the menu
    this.input.endFrame();
    mark(PHASE.idle);
  }

  /**
   * Command. The source guard of every NaN: a body whose position or speed is not a finite number (a huge /speed, a bad impulse) poisons every loop that walks from the player
   * (rays, view, streaming: a NaN there never ends). Puts the body back at the last good place with no speed and says so, loudly (banner and console).
   * @param {object} p - the player (body: x y z vx vy vz)
   */
  guardPlayerFinite(p) {
    const b = p.body, now = [b.x, b.y, b.z, b.vx, b.vy, b.vz];
    if (now.every(Number.isFinite)) { this.lastFinite = now.slice(0, 3); return; }
    if (!this.lastFinite) throw new RangeError(`the player started at a place that is not a number: ${now.join(", ")}`);
    [b.x, b.y, b.z] = this.lastFinite; b.vx = b.vy = b.vz = 0;
    event(`player position was not a number (${now.join(", ")})`);
    reportFault("error", `The player's position or speed became not a number (${now.join(", ")}). It was put back where it last was and stopped.`);
  }

  /** Query. Where the player is, for the hang watchdog's report (hangwatch/): world, seed, position, age, mode. */
  hangContext() {
    const b = this.player?.body;
    return {world: this.world ? this.name : null, seed: this.seed ?? null, pos: b ? [b.x, b.y, b.z].map(v => Math.round(v * 10) / 10) : null, age: this.ages?.id ?? null, mode: this.player?.mode ?? null, loading: !!this.loading, fps: Math.round(this.fps ?? 0)};
  }

  /**
   * Command. A swing has hit a creature: when the blow lands (`hand.contactDelay()` from now) the world pauses a few frames and the view nudges.
   * @param {number} sideways - yaw of the nudge in the direction of the cut: 1 for a slash from right to left, 0 for none
   */
  hitFeel(sideways = 0) { this.hitWait = this.hand.contactDelay() || Number.EPSILON; this.kickYaw = sideways; }

  /** Command. The blow lands: starts the pause and the view nudge (decays in `draw`). */
  /** Command. Widens the view by `degrees` for a moment (a portal, a launch pad); it eases back on its own. Off with the Screen shake setting. */
  kickFov(degrees) { if (this.settings.screenShake) this.fovKickDegrees = (this.fovKickDegrees ?? 0) + degrees; }

  /** Command. Shakes the view: `strength` 0..1 (an explosion by how close it is); the shake dies down on its own and a bigger one replaces a smaller. */
  shakeView(strength) { if (this.settings.screenShake) this.shake = Math.max(this.shake ?? 0, Math.min(1, strength)); } // the Screen shake setting turns every shake off

  landHit() { this.hitPause = HIT_PAUSE; this.kick = {pitch: -KICK_PITCH, yaw: KICK_YAW * this.kickYaw}; }

  /**
   * Command. Runs the world for `dt` seconds in steps of at most MAX_FRAME. Only the first step sees the key presses and mouse movement of the frame.
   * @param {number} dt - seconds
   */
  step(dt) {
    for (let left = dt; left > LEFTOVER_EPSILON; left -= MAX_FRAME) {
      const slice = Math.min(left, MAX_FRAME);
      if (this.hitPause > 0) this.hitPause -= slice; else this.update(slice);
      this.input.endFrame();
    }
  }

  /**
   * Command (for tests). Moves the world `seconds` of game time right now, in the same steps a frame uses. With
   * `manualClock` set, drawn frames stop moving the world and only this does, so a scripted run is the same on a slow
   * software renderer as on a fast machine (a slow frame otherwise runs up to MAX_CATCH_UP seconds at once, which
   * stretches every timing a script makes, such as a double tap).
   * @param {number} seconds
   */
  advance(seconds) { this.step(seconds); }

  /** Query. Whether the game world is running (not paused by a menu or loading). */
  get live() { return !!this.world && !this.loading && !this.uiOpen && this.input.active(); }

  /** Query. How far the player's eye is in the deep band, 0..1 (deep/layers.js deepShare; 0 in an Age): at 1 the sky and the weather are out of sight. */
  get deepShare() { return this.ages?.id || !this.player ? 0 : deepShare(this.player.eye[1]); }

  /** Command. One step of everything that moves. */
  update(dt) {
    const w = this.world, p = this.player;
    mark(PHASE.world);
    w.topSpeed = topSpeedOf({flying: p.flying, gliding: p.gliding, riding: !!this.rails?.riding, scale: (1 + p.speedBoost) * p.speedScale}, TRAVEL_SPEEDS); // how far ahead the Underworld courses are designed (planner.js designAhead)
    w.update(p.body.x, p.body.y, p.body.z);
    mark(PHASE.audio);
    this.audio.setListener({x: p.body.x, y: p.body.y + 1.6, z: p.body.z, yaw: p.yaw});
    mark(PHASE.biomes);
    this.deepBiome.update(dt, w.terrain, p.eye);
    this.silk.update(dt, !p.dead && p.mode !== "spectator" ? p.body : null);
    this.glow.update(dt, !p.dead && p.mode !== "spectator" ? p.body : null);
    this.spores.update(dt, !p.dead && p.mode !== "spectator" ? p.body : null);
    this.strands.update(!p.dead && p.mode !== "spectator" ? p.body : null);
    this.moon.update(dt);
    this.cold.update(dt);
    this.crust.update(dt, !p.dead && p.mode !== "spectator" && !p.flying && p.body.onGround ? p.body : null);
    this.sap.update(dt, !p.dead && p.mode !== "spectator" ? p.body : null);
    this.soundscape.update(dt);
    mark(PHASE.audio);
    this.audio.update(dt);
    mark(PHASE.loading);
    if (this.loading) {
      const spawn = this.player.body; this.testlab.askCards(spawn.x, spawn.z); this.military.vehicles.askCards(); // the planner worker plans the spawn area's lab and vehicle cards during the loading screen, not after it (a card is asked once; asking again is a lookup)
      if (this.needsGround) this.settleOnGround();
      if (!this.needsGround && this.loadedEnough()) { if (this.player.mode !== SPECTATOR) this.liftOutOfBlocks(); this.loading = false; this.emit("ready"); }
      this.hudTimer += dt; this.sendHud();  // the loading bar follows the work (the HUD carries its phases)
      return;
    }
    if (this.backdrop) { this.orbit(dt); this.finds.update(dt, true); this.vignettes.update(dt, true); this.light.update(dt); return; }
    if (this.pendingFriends?.length) { this.mobs.restoreFriends(this.pendingFriends, p.body); this.pendingFriends = null; }
    this.gamepad.update(dt, this.padApp); // a connected game pad walks, looks and presses (gamepad.js)
    this.hudTimer += dt;
    if (this.toast) { this.toast.t -= dt; if (this.toast.t <= 0) this.toast = null; }
    this.hurtFlash = Math.max(0, this.hurtFlash - dt); this.flash = Math.max(0, this.flash - dt); this.hitDirTimer = Math.max(0, this.hitDirTimer - dt);
    if (!this.live && !this.net.running) { this.sfxWire.hush(); this.sendHud(); return; } // online the world keeps running while a menu is open
    if (this.live) this.playTime += dt;
    const before = this.timeOfDay;
    this.timeOfDay = (this.timeOfDay + dt / DAY_SECONDS) % 1;
    this.noteSky(before);
    mark(PHASE.player);
    const look = this.input.takeLook();
    this.turned += look.yaw; this.turnedTime += dt;
    p.yaw += look.yaw; p.pitch = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, p.pitch + look.pitch));
    this.slowTimer = Math.max(0, this.slowTimer - dt);
    this.vampirism.update(dt, skyState(this.timeOfDay).day); // the curse: its clock, the night speed, the burn in the sun (vampire/curse.js)
    if (this.slowTimer === 0 && p.speedBoost < 0) p.speedBoost = 0;
    this.hotbarInput();
    const held = this.inventory.held;
    mark(PHASE.mechanisms);
    this.mb.update(dt, this.ages.run?.speed ?? 1); // door motions (on game time, the clock villagers walk on), automatic doors, revolving doors
    this.park.update(dt); // the bumper car arena, the games (themepark/runtime.js)
    this.leisure.update(dt); // the pins and balls of the lanes and tables near the player (leisure/runtime.js)
    this.libraryStairs.update(dt); // wakes the library's flights near the player; they follow the clock (library/stairs.js)
    this.ferry.update(dt); // wakes the lake's rafts near the player; they follow the clock (deep/biomes/ferry.js)
    this.elevators.update(dt); // trips in progress; nothing runs while no lift is called (elevator/runtime.js)
    const playerInput = this.assemblies.update(dt, this.input); // steps assemblies; neutral input while the player holds an airship helm
    this.rails.update(dt, look, this.input); // a ride in a cart pins the body and sets the view (rails/runtime.js)
    this.farm.update(dt); // riding an animal pins the body to its saddle; the info card fades; owned animals are kept (farm/runtime.js)
    mark(PHASE.player);
    p.gear = this.magic.wornGear(this.gaps.gear(this.inventory.worn, held ? items[held.id] : null)); // what the armour does (breath, falls, swimming, heat: armor/catalog.js) and what movement gear worn or held does (gaps/movegear/)
    this.hand.setSleeve(sleeveOf(this.inventory.armor.chest ? items[this.inventory.armor.chest.id] : null)); // the bare arm wears the chest piece's sleeve
    p.flipC = w.terrain?.flipAt?.(p.body.x, p.body.y + p.body.h / 2, p.body.z) ?? null; // inside a room of flipped gravity (gravity/flip.js)
    this.input.flipLook = p.flipBlend > FLIP_LOOK_FROM;
    this.guardPlayerFinite(p); // before: a speed that is already not a number would make the move below walk for ever
    p.update(dt, w, playerInput, {glider: this.wearingGlider(), hangHeld: !!held && items[held.id].key === "hang_glider", rise: b => this.hangRise(b), emit: (type, data) => this.playerEvent(type, data)});
    this.guardPlayerFinite(p);
    mark(PHASE.weapons);
    this.interact.update(dt);
    this.flashlights.update(dt); // tanks, the beam's wall, the spots the renderer lights with (after the interaction: it may have switched a light)
    this.signReader.update(); // after the aim of the interaction code
    this.military.update(dt); // guns (fire, reload, recoil), projectiles, vehicles (military/)
    this.arsenal.update(dt, this.interact.held); // the arsenal weapon in hand, shots in flight, pinned creatures (arsenal/)
    this.shops.update(dt); // stock, carriers, potion timers (shops/runtime.js)
    this.gaps.update(dt); // spyglass zoom, mirror glow (gaps/)
    mark(PHASE.portals);
    this.portalGun.update(dt); // bolts land and open portals before the player can walk into them
    this.portals.update(dt, this.input);
    this.locator.update(dt); // arrival at the guided-to target (locate/)
    this.tardis.update(dt); // a Tardis door wakes when the player walks up to it (tardis/manager.js)
    this.gates.update(dt); // chevrons lock, a dialled horizon opens, an open one the player left closes (gates/runtime.js)
    this.cinder.update(dt); // time in the light of a lit Cinder Gate, the crossing (worlds/cinder/gate.js)
    this.meteors.update(dt); // meteor storms: warning, falling streaks, craters (meteors/runtime.js)
    this.blight.update(dt); // blight patches: wake, grow, wither, spores (plague/blight.js)
    this.outbreak.update(dt); // outbreaks: the sick gnomes of a village, the quarantine (plague/outbreak.js)
    this.testlab.update(dt); // after the portals moved the player
    this.ages.update(dt);
    this.sundries.update(dt); // after the player moved: the scan round the player, Skybeam healing, Tide Heart breath, bell marks
    mark(PHASE.space);
    this.space.update(dt); // after the player moved: re-centres a cube world, flies ships between air and space
    this.net.update(dt);
    this.sim.update(dt);
    setMinLight(this.settings.minLight);
    setMoonLight(moonLight(this.sundries.days)); // the night's light follows the moon's phase (render.js skyState)
    this.mobs.setSkyScale(0.15 + 0.85 * skyState(this.timeOfDay).day);
    this.finds.update(dt);
    this.alive.update(dt); // daily routines: herds drink at dusk and bed down (alive/)
    this.vignettes.update(dt);
    this.boats?.update(dt); // after the vignette scan: it puts the rowboats of loaded scenes on the water
    this.sleds?.update(dt);
    this.signals.update(dt); // bodies the signal parts look at, decor pictures (before the light engine ticks the parts)
    this.flags.update(dt); // which flags near the player get cloth, and their light
    this.tankArena.update(dt); // the Tank Arena: its parked tanks, the match, its shells (tankarena/runtime.js)
    this.fleet.update(dt);
    this.summon.update(dt); // queued summons, within a time budget (summon/queue.js)
    mark(PHASE.light);
    this.light.update(dt);
    this.magic.update(dt); // Mana comes back, spell waits run down, motes twinkle (magic/runtime.js)
    mark(PHASE.creatures);
    setSmartEnemies(this.settings.smartEnemies !== false); // the Smart enemies setting (smart/brain.js)
    this.mobs.update(dt, {player: mobPlayerView(p), timeOfDay: this.timeOfDay, season: this.seasons.here, day: skyState(this.timeOfDay).day, lamp: Math.max(this.interact.lampLevel(), this.flashlights.level()), heldKey: held ? items[held.id].key : null, spawning: p.mode === "survival" && !this.space.inSpace});
    for (const cue of this.bossBars.update(this.mobs.bossList ?? NO_BOSSES, dt)) this.audio.play(BOSS_CUES[cue], {volume: BOSS_CUE_VOLUME}); // the title card and phase sounds of the boss bar; nothing happens when no boss is near
    this.buddies.update(dt); // thrown balls, the Buddy's target, resting Buddies (after the creature step: it scales the Buddy as it pops out)
    mark(PHASE.biomes);
    this.bestiary.update(dt); // the danger zone banner, signposts, wild herds (bestiary/runtime.js)
    this.hallWatch.update(dt); // the guardians step off their plinths (deep/biomes/hall_watch.js)
    this.ossuaryWake.update(dt); // the warning, then the rising skeletons of a woken chest (deep/biomes/ossuary_wake.js)
    this.eruption.update(dt); // the Magma Chamber's rumble, fountain and lava bombs; nothing outside it (deep/biomes/eruption.js)
    this.fissures.update(dt);
    this.ashStorm.update(dt); // storms in the Ash Dunes; nothing outside them (deep/biomes/ash_storm.js)
    this.gushers.update(dt); this.hotWater.update(dt); // the Sinter Terraces (deep/biomes/vents.js, hot_water.js); nothing outside them
    this.vents.update(dt); // the Cinder Shoals geysers; nothing outside them (deep/biomes/vents.js)
    this.heartbeat.update(dt); // the heart of the Rib Halls; nothing outside them
    this.updrafts.update(dt); // the updrafts of the Ember Spires; nothing outside them
    this.geode.update(dt); // the heart's hum and its song; nothing outside the hall (deep/biomes/geode_ring.js)
    this.felling.update(dt); // trees tipping over after a cut (nature/fellrun.js)
    this.cracks.update(dt); // rich geodes hum near the player; nothing outside a Geode Field (deep/biomes/geode_crack.js)
    this.clockwork.update(dt); // gears, pendulum and steam of a Clockwork Ruin near the player (clockwork/runtime.js)
    this.sfxWire.update(dt);
    this.projectiles.update(dt);
    this.vast.update(dt); // after the creature step: walkers of the big structures are placed on their paths (vast/residents.js)
    this.lode.update(dt); // before the drops move: it cancels their gravity in its field
    this.drops.update(dt, p.mode === SPECTATOR ? NOWHERE : [p.body.x, p.body.y, p.body.z], s => this.inventory.add(s.id, s.n, s.dur), s => { this.sound("pickup"); this.pickupToast(s); }, (x, y, z) => this.lightAt(x, y, z), dt * (this.ages.run?.speed ?? 1)); // drops age on game time, the clock villagers act on (a pickup delay is the same at every Frontier speed)
    this.portals.carry(dt); // creatures and dropped items that went into an open portal come out of the other one (portals.js)
    mark(PHASE.nature);
    this.particles.update(dt);
    this.fx.update(dt);
    this.seasons.update(dt);
    this.nature.update(dt);
    this.weather.update(dt);
    this.ambient.update(dt);
    this.landmarkWeather.update(dt);
    this.director.update(dt);
    this.photo.update(dt);
    mark(PHASE.hud);
    this.sendHud();
  }

  /** Command. Hotbar selection from keys and the wheel; drop and pack keys. */
  hotbarInput() {
    const inv = this.inventory, input = this.input;
    for (let i = 0; i < HOTBAR_SLOTS; i++) if (input.wasPressed(`slot${i + 1}`)) { inv.selected = i; this.sound("equip", undefined, undefined, undefined, {volume: 0.3}); }
    const wheel = input.takeWheel();
    if (wheel && this.player.mode === SPECTATOR) this.player.spectatorSpeed = nextSpectatorSpeed(this.player.spectatorSpeed, -wheel);  // wheel up: faster
    else if (wheel) { inv.selected = (inv.selected + wheel + HOTBAR_SLOTS) % HOTBAR_SLOTS; this.sound("equip", undefined, undefined, undefined, {volume: 0.3}); }
    if (input.wasPressed("inventory")) this.emit("open-pack");
    const dropStack = input.wasPressed("drop", "Ctrl");  // Q drops one, Ctrl+Q the whole stack (its own chord: input.js)
    if ((input.wasPressed("drop") || dropStack) && !this.testlab.dropCube()) this.dropHeld(dropStack);
    if (input.wasPressed("mode")) this.setMode(this.player.mode === "creative" ? "survival" : "creative");
    if (input.wasPressed("spectator")) this.setMode(this.player.mode === SPECTATOR ? this.modeBeforeSpectator ?? "creative" : SPECTATOR);
    if (input.wasPressed("debug")) this.perf.cycle();
    if (input.wasPressed("perfReport")) this.copyPerfReport();
    if (input.wasPressed("photo")) this.photo.toggle();
    if (input.wasPressed("photoSnap")) this.photo.snap();
    if (input.wasPressed("photoBlurLess")) this.photo.changeBlur(-1);
    if (input.wasPressed("photoBlurMore")) this.photo.changeBlur(1);
    if (input.wasPressed("camera") || input.wasPressed("camera2")) this.cycleCamera();
  }

  /** Command. Switches game mode. */
  setMode(mode) {
    const p = this.player, was = p.mode;
    if (mode === SPECTATOR && was !== SPECTATOR) { this.modeBeforeSpectator = was; if (p.seat) standUp(p); }
    p.mode = mode; this.applyMode();
    if (mode === "survival") p.flying = false;  // from spectator to creative you keep flying
    if (was === SPECTATOR && mode !== SPECTATOR) { p.body.vx = p.body.vy = p.body.vz = 0; this.liftOutOfBlocks(); }  // the body comes back where it fits
    this.say(modeMessage(mode, this.input.bindings)); this.emit("mode", mode);
  }

  /** Command. Makes the input fit the mode: spectator mode mutes every action that touches the world (spectator.js SPECTATOR_MUTED). */
  applyMode() { this.input.muted = new Set(this.player.mode === SPECTATOR ? SPECTATOR_MUTED : []); }

  /** Command. Player events from the movement code: sounds and damage feedback. */
  playerEvent(type, data) {
    const p = this.player, b = p.body;
    switch (type) {
      case "step": { // a footstep by surface, louder sprinting, softer sneaking (sound/footsteps.js)
        const mat = data.def ? materialOfDef(data.def) : data.material, how = {sprint: this.player.sprinting, sneak: this.player.sneaking};
        const puddle = !NO_PUDDLE.has(mat) && this.weather.puddleAt(b.x, b.y, b.z); // rain puddle under the foot (weather/puddles.js: the same places the shader draws)
        const splashes = this.fx.splashes, wading = !puddle && splashes.surfaceAt(b.x, b.y, b.z) !== null; // feet in shallow water (a block of water over the floor)
        const s = stepSound(puddle ? "puddle" : wading ? "water" : mat, {...how, foot: this.stepCount = (this.stepCount ?? 0) + 1, u: Math.random()});
        this.sound(s.name, b.x, b.y, b.z, {volume: s.volume, pitch: s.pitch});
        if (puddle || wading) splashes.footfall(b.x, b.y, b.z, how, puddle); // droplets and a ring in a puddle or in shallow water (effects/splashes.js)
        else this.fx.footprints.step([b.x, b.y, b.z], p.yaw, mat, this.stepCount % 2 === 0, this.fx.tint(b.x, b.y + 0.2, b.z), splashes.feetWet || this.weather.dampAt(b.x, b.y, b.z)); // a print in soft ground, a dark one from a wet foot or on damp ground (effects/footprints.js)
        break;
      }
      case "land": { // land_<material> by how far the player fell (sfx/materials.js); a hard fall adds the grunt of land_hard
        const mat = data.def ? materialOfDef(data.def) : data.material ?? "stone";
        if (data.def?.steamLift) this.sound("vent_whoosh", b.x, b.y, b.z); // a steam vent throws the player up (ages/blocks.js)
        else if (data.bounce) this.sound("bounce");
        else { this.sound(`land_${mat}`, b.x, b.y, b.z, {intensity: Math.min(1, (data.fall ?? 3) / LAND_FULL_FALL)}); if (data.hard) this.sound("land_hard", undefined, undefined, undefined, {volume: LAND_GRUNT_VOLUME}); }
        const intoPuddle = !data.bounce && !NO_PUDDLE.has(mat) && this.weather.puddleAt(b.x, b.y, b.z);
        if (intoPuddle) { this.sound("splash_plop", b.x, b.y, b.z, {volume: PUDDLE_LAND_VOLUME}); this.fx.splashes.footfall(b.x, b.y, b.z, {sprint: (data.fall ?? 0) > PUDDLE_BIG_FALL, sneak: false}, true); } // a jump into a puddle splashes
        if (!data.bounce && !intoPuddle) landingDust(this.particles, b.x, b.y, b.z, data.def ? this.interact.chipColor(data.def) : CHIP_GREY, mat, data.fall ?? 0); break; // a dust ring by material and fall (effects/chips.js)
      }
      case "jump": { const s = jumpSound(data?.material, {foot: this.stepCount = (this.stepCount ?? 0) + 1, u: Math.random()}); this.sound(s.name, b.x, b.y, b.z, {volume: s.volume, pitch: s.pitch}); break; } // the push of the feet on the surface it leaves, never a voice (sound/footsteps.js)
      case "glide_open": this.sound("glider_open"); break;
      case "glide_close": this.sound("glider_close"); break; // the wings fold
      case "hurt": this.sound(hurtSound(data)); this.hurtFlash = 0.4; break; // the cause picks the voice: a hit, a big hit, a fall, drowning, fire (sfx/bodykinds.js)
      case "die": this.sound("die"); this.hurtFlash = 1; this.killedBy = causeName(this.hitBy ?? data?.cause); this.rails?.dismount(false); this.emit("die"); break; // a hit names its creature or projectile, else the death names a fall, drowning or burning
      case "splash": this.fx.splashes.playerEnters(data); break; // sound and picture scale with the speed of the entry (effects/splashes.js)
      case "leave_water": this.fx.splashes.playerLeaves(data); break; // the water pours off; the drips follow (player.dripTime)
      case "swim_stroke": strokeEffects(this, data); break; // a stroke of fast swimming: its sound, bubbles under water (swim.js)
      case "lava": this.sound("lava_bubble"); break;
      case "tired": this.say("Too hungry to sprint"); break;
      case "crawl_gap": this.say("A gap one block high: hold Sneak to crawl in"); break; // swim.js: walked up to a low gap
      default: break;
    }
    if (type === "land" && data.hard) this.hurtFlash = 0.25;
  }

  /** Command. A falling block (sand, gravel) came to rest (sim.js): the thud of its material and a puff of dust and chips. */
  blockLanded(x, y, z, id) {
    const material = soundOf(id);
    this.sound(`place_${material}`, x + 0.5, y + 0.5, z + 0.5, {volume: LANDED_VOLUME});
    throwChips(this.particles, x, y, z, this.interact.chipColor(blocks[id]), material, LANDED_CHIPS, LANDED_CHIP_SPEED);
  }

  /** Command. Water hardened lava at a cell (sim.js): a hiss and a puff of steam rising off it. */
  quench(x, y, z) {
    this.sound("steam_hiss", x + 0.5, y + 0.5, z + 0.5);
    this.particles.burst([x + 0.5, y + 1, z + 0.5], STEAM_RGB, STEAM_PUFF, STEAM_SPEED, STEAM_SIZE, STEAM_LIFE, STEAM_LIFT);
  }

  /** Command. Plays a sound (positional when x is given). A null name is no sound: the voice of a creature kind that has none (animals.js: fish, butterflies, fireflies). */
  sound(name, x, y, z, opts = {}) {
    if (name === null) return;
    this.soundsPlayed = (this.soundsPlayed ?? 0) + 1; // the interface asks whether a click's own action made a sound (ui/App.svelte uiClick)
    if (this.mobs) { const b = this.player.body; this.mobs.hearSound(name, x ?? b.x, y ?? b.y, z ?? b.z); } // creatures hear loud sounds (alive/reactions.js)
    this.audio.play(name, x === undefined ? opts : {x, y, z, ...opts}); this.net.sound(name, x, y, z); }

  /** Query (memoised per block cell). The kind of water the camera is in (waters/kinds.js viewWaterKind), for the underwater fog. */
  cameraWaterKind(position) {
    const key = `${Math.floor(position[0])},${Math.floor(position[1])},${Math.floor(position[2])}`;
    if (this.waterKindMemo?.key !== key) {
      const w = this.world;
      const kind = viewWaterKind(w.terrain, (x, y, z) => blocks[w.getBlock(x, y, z)].liquid === "water", (x, y, z) => blocks[w.getBlock(x, y, z)].opaque, position[0], position[1], position[2]);
      this.waterKindMemo = {key, kind};
    }
    return this.waterKindMemo.kind;
  }

  /** Command. Damages the player after armour; pushes away from (fx, fz). `tag` names the cause (a creature kind, a projectile look or "blast"): the death card says it, and the HUD points toward (fx, fz). */
  hurtPlayer(amount, fx, fz, knock, tag) {
    const p = this.player;
    if (!isTargetable(p)) return false; // creative and spectator are never hurt, and nothing aims at them (targeting.js)
    const guarded = this.military?.guard.absorb(amount, fx, fz, knock); // a raised shield cuts a hit from the front (weapons/shield.js)
    if (guarded) { if (guarded.amount <= 0) return false; ({amount, knock} = guarded); }
    const dealt = armorDamage(this.inventory, amount, tag); // armour points, and heat armour against fire and blasts (armor/)
    this.hitBy = tag; // a death inside p.hurt names this as the cause (playerEvent "die")
    const took = p.hurt(dealt, (t, d) => this.playerEvent(t, d));
    this.hitBy = null;
    if (!took) return false;
    this.vampirism.bitten(tag); // a vampire's bite may leave the curse (vampire/curse.js)
    this.cold.struck(tag); // an ice creature's bite leaves a chill (deep/biomes/cold.js)
    this.hitFrom = [fx, fz]; this.hitDirTimer = HIT_DIR_SECONDS; // the HUD points to where the hit came from
    wearArmor(this, amount);
    const dx = p.body.x - fx, dz = p.body.z - fz, d = Math.hypot(dx, dz) || 1;
    p.push(dx / d * knock, knock > 0 ? 3.5 : 0, dz / d * knock);
    void tag;
    return true;
  }

  /**
   * Command. A creature hurts a player: the local player directly, a remote player through the host's message.
   * @param {{id: number}|undefined} target - the player the creature was thinking about (`mobs.ctx.player`; id 0 is the local player)
   */
  /** Command. Damages a creature (shots, blasts). */
  damageMob(mob, amount, from, knock, cause = null) { this.mobs.hurt(mob, amount, from[0], from[2], knock, cause); }

  /** Command. A pet menu action (Sit or Follow, Feed, Heal, Say goodbye; pets/actions.js). */
  petAction(mob, action) { petAction(this, mob, action); }

  /** Command. The player died and now respawns at the spawn point (called by the UI). */
  respawn() { this.player.respawn(); this.player.hunger = RESPAWN_HUNGER; this.killedBy = null; this.say("Back at your spawn point"); }

  /* ---------------- lights and rendering ---------------- */

  /** Query. Brightness [r, g, b] (0..1) at a world point, for drops: the sky light, or each block light channel where it is brighter. */
  lightAt(x, y, z) {
    const l = this.world.getLight(Math.floor(x), Math.floor(y), Math.floor(z));
    const day = skyState(this.timeOfDay).day, sky = Math.max(DROP_MIN_LIGHT * minLightScale(), l.sky / 15 * (0.2 + 0.8 * day));
    return [Math.max(sky, l.r / 15), Math.max(sky, l.g / 15), Math.max(sky, l.b / 15)];
  }

  /** Query. Dynamic lights for the shader: held lantern, head lamp, glowing things, flashes. */
  dynamicLights() {
    const p = this.player, eye = p.eye, out = [];
    const lamp = this.interact.lampLevel();
    if (lamp) out.push([eye[0], eye[1], eye[2], lamp]);
    if (this.interact.muzzle > 0) out.push([eye[0] + p.dir[0] * 1.5, eye[1] + p.dir[1] * 1.5, eye[2] + p.dir[2] * 1.5, 9]);
    if (this.flash > 0) out.push([...this.flashAt, this.flashRadius * Math.min(1, this.flash * 4)]);
    for (const l of this.projectiles.lights()) out.push(l);
    for (const l of this.portalGun.lights()) out.push(l); // Portal Gun bolts and the flare of a portal opening
    for (const l of this.gates.lights()) out.push(l); // open gate horizons
    for (const l of this.military.lights()) out.push(l); // flares, rockets, sirens
    for (const l of this.arsenal.lights()) out.push(l); // lance bolts, seeker rockets, the beam
    for (const l of this.light.lights(eye)) out.push(l);
    for (const l of this.magic.lights(eye)) out.push(l); // the motes of the Light spell
    for (const l of this.finds.people.lights(eye)) out.push(l); // road lamps the lamplighter lit (finds/people.js)
    for (const l of this.ages.lights(eye)) out.push(l); // the Frontier: torches of the guards and their racks (frontier/world/scenes)
    for (const l of this.mobs.lights(eye, MAX_DYNAMIC_LIGHTS)) out.push(l);
    for (const l of this.weather.lights(eye)) out.push(l);
    for (const l of this.fx.lights()) out.push(l); // fireflies: only the slots left over
    return out.slice(0, MAX_DYNAMIC_LIGHTS);
  }

  /** Command. Tells the player once when a meteor shower night or an eclipse begins (skyevents.js skyNotice); `before` is the time of day of the last frame. */
  noteSky(before) {
    const id = worldIdOf(this.world), note = skyNotice(this.sundries.days, before, this.timeOfDay, {meteors: allows(id, "sky:meteors"), eclipse: allows(id, "sky:eclipse")});
    if (note && !this.space.inSpace) this.say(note);
  }

  /** Command. Draws the frame. */
  draw(dt) {
    const p = this.player, eye = p.eye, speed = Math.hypot(p.body.vx, p.body.vz);
    // sprint eases in and out: the view widens a little and the walking bob gets quicker and bigger
    const sprintTarget = p.sprinting && speed > SPRINT_SHOW_SPEED ? 1 : 0;
    this.sprintBlend += (sprintTarget - this.sprintBlend) * Math.min(1, dt * SPRINT_BLEND_RATE);
    this.bobPhase += speed * dt * BOB_RATE * (1 + SPRINT_BOB_FASTER * this.sprintBlend);
    const bobY = this.settings.bobbing && p.body.onGround ? Math.sin(this.bobPhase) * BOB_HEIGHT * (1 + SPRINT_BOB_BIGGER * this.sprintBlend) * Math.min(1, speed / BOB_FULL_SPEED) : 0;
    const glideTarget = p.gliding ? Math.min(1, speed3(p.body) / GLIDE_FOV_SPEED) : 0;
    this.glideBlend += (glideTarget - this.glideBlend) * Math.min(1, dt * SPRINT_BLEND_RATE);
    const sprintFov = SPRINT_FOV * this.sprintBlend, glideFov = GLIDE_FOV * this.glideBlend;
    // gliding banks the view into a turn
    const turnRate = this.turnedTime > 0 ? this.turned / this.turnedTime : 0; this.turned = 0; this.turnedTime = 0; // per second of game time: a slowed or test-stepped world banks like a live one
    const bank = p.gliding ? Math.max(-BANK_MAX, Math.min(BANK_MAX, turnRate * BANK_PER_TURN_RATE)) : this.fleet?.feel?.bank ?? 0; // a flown plane banks the view too (fleet/feel.js)
    this.glideRoll += (bank - this.glideRoll) * Math.min(1, dt * BANK_RATE);
    const view = this.cameraView(eye, bobY, dt), ride = this.rails?.view(); // the rider's eye, upside down in a loop
    const arenaView = this.tankArena?.view(dt); // a Tank Arena match: the camera orbits your tank and follows the shells (tankarena/camera.js)
    if (arenaView) Object.assign(view, arenaView);
    if (ride && !view.third) view.position = ride.position;
    this.rails?.draw(); this.park?.draw();
    this.light.draw(dt);
    this.assemblies.draw(dt);
    this.mb.draw();
    this.farTerrain.update(view.position);
    this.space.draw(view); // the belt in the sky; in space the land gives way to the drawn cube (after the far land, which sets its own visibility)
    this.ages.drawPreview(dt); // the live panel of an open linking book: drawn into a corner of the canvas, then painted over by the frame below
    this.ages.drawBooks(dt); // the books on their pedestals: they face you, open and close (ages/bookstands.js)
    const medium = cameraMedium(this.world, view.position); // the view is under water when the CAMERA is under the drawn surface (waterline.js), not when the head block holds water
    const held = (p.seat || p.locked) && p.underwater && !medium; // a held player's flag is set by hand (the Kettle's sub), not by the world
    const settle = Math.exp(-KICK_DECAY * dt);
    this.kick = {pitch: this.kick.pitch * settle, yaw: this.kick.yaw * settle};
    this.shake = (this.shake ?? 0) * Math.exp(-SHAKE_DECAY * dt);
    this.fovKickDegrees = (this.fovKickDegrees ?? 0) * Math.exp(-FOV_KICK_DECAY * dt);
    const tremble = this.shake * SHAKE_ANGLE, phase = performance.now() / 1000 * SHAKE_HZ * 2 * Math.PI;
    this.weather.field.advance(dt); // gusts, clouds and flag ripples move on in render time, like the sway (wind/index.js)
    this.renderer.clouds.setWeather(this.weather.active ? {map: this.weather.map, stormDark: this.weather.local.charge, flash: this.weather.bolts.flash, flashDir: this.weather.bolts.flashDir} : null);
    const worldId = worldIdOf(this.world); // the sky events (skyevents.js) are a World Profile kind
    const worldSky = this.ages.skyArgs(); // the Age's own sky; the weather darkens it (weather/world.js underWorld)
    mark(PHASE.render);
    this.renderer.render({
      position: view.position, yaw: view.yaw + this.kick.yaw + tremble * Math.sin(phase), pitch: view.pitch + this.kick.pitch + tremble * Math.cos(phase * 1.3), roll: this.glideRoll + (ride?.roll ?? 0) + p.flipBlend * Math.PI, fov: (this.settings.fov + sprintFov + glideFov + (this.fleet?.feel?.fov ?? 0) + (this.fovKickDegrees ?? 0)) * this.vignettes.zoom * (this.military?.zoom ?? 1) * this.interact.zoom * (this.arsenal?.zoom ?? 1), timeOfDay: this.timeOfDay, day: this.sundries.days, meteors: allows(worldId, "sky:meteors"), storm: this.meteors?.skyActive() ?? false, eclipse: allows(worldId, "sky:eclipse"), cold: this.nature.here, seasonLook: this.seasons.look, ...worldSky, ...(this.ages.id || this.deepShare >= 1 ? {} : this.landmarkWeather.skyArgs(this.timeOfDay)),
      deep: !this.ages.id && view.position[1] < 0 ? {share: deepShare(view.position[1]), fog: this.deepBiome.fog(deepFogAt(view.position[1])), ambient: this.deepBiome.ambient(), flicker: this.deepBiome.flicker(this.playTime), heat: this.deepBiome.heat(), haze: this.deepBiome.haze() * (this.ashStorm?.fogFactor() ?? 1)} : null,
      spots: this.loading ? [] : this.flashlights.spots(), dof: this.photo.dof(), underwater: medium === "water" || held && !p.inLava, seaStyle: medium === "water" ? this.cameraWaterKind(view.position) : 0, underLava: medium === "lava" || held && p.inLava, dt, lights: this.loading ? [] : this.dynamicLights(), brightness: this.settings.brightness, minLight: this.settings.minLight, clouds: worldSky.clouds === false ? false : this.settings.clouds, // an Age under a roof has no clouds (ages/skyflags.js)
      ...(this.tardis?.interior ? {} : this.weather.renderArgs(this.timeOfDay, this.settings.brightness, worldSky)), // inside a Tardis (a roofed room of this world): no storm gloom, no lightning flash
      ...this.alive.placeFog.renderArgs(), // fog by place (alive/placefog.js)
      ...this.space.renderArgs(this.timeOfDay), // the sky darkens to space with height (space/sky.js)
      onCamera: cam => {
        if (!view.third && p.mode !== SPECTATOR) this.finds.drawHand(cam, dt, this.handLight(), speed); // first: while the map is held it empties the ordinary hand
        this.hand.update(cam, dt, {speed, sprint: this.sprintBlend, grounded: p.body.onGround, using: this.input.isDown("use"), light: this.handLight(), dirt: this.space.dust.dirt, skin: this.military?.guns.handSkin(this.interact.held), visible: !this.backdrop && !this.loading && !this.finds.mapHeld && !view.third && !this.military?.hideHand && p.mode !== SPECTATOR});
      },
    });
  }

  /**
   * Command. The camera for this frame, and (third person) the player's own penguin posed in the world. The third-person camera sits
   * behind or in front of the eye and is pulled in so it stops short of walls. Updates `cameraDistance` and the self avatar.
   *
   * @param {number[]} eye - first-person eye [x, y, z]
   * @param {number} bobY - walking bob (first person only)
   * @param {number} dt - seconds
   * @returns {{position: number[], yaw: number, pitch: number, third: boolean}}
   */
  cameraView(eye, bobY, dt) {
    const p = this.player, mode = this.settings.camera, third = mode > 0 && !this.backdrop && !this.loading && p.mode !== SPECTATOR;  // a spectator has no body to look at
    if (!this.selfView && third) { this.selfView = new Avatars(this); this.selfColor = loadPlayerPrefs().color; }
    const b = p.body;
    const {away, yaw, pitch} = thirdPersonView(mode, p.yaw, p.pitch);
    if (third) this.cameraDistance = easeDistance(this.cameraDistance, clearDistance((point, radius) => this.ballBlocked(point, radius), eye, away, CAMERA_DISTANCE), dt);
    this.selfView?.updateSelf(third && this.cameraDistance > CAMERA_INSIDE_MODEL ? {x: b.x, y: b.y, z: b.z, yaw: p.yaw, pitch: p.pitch, flags: poseFlags(p, this.hand), item: this.inventory.held?.id ?? 0, speed: Math.hypot(b.vx, b.vz), glider: this.wearingGlider(), color: this.selfColor, armor: this.wornLook(), rig: this.hand.rigNow?.itemId === (this.inventory.held?.id ?? 0) ? this.hand.rigNow : null} : null, dt);
    if (!third) { this.cameraDistance = CAMERA_DISTANCE; return {position: [eye[0], eye[1] + bobY, eye[2]], yaw: p.yaw, pitch: p.pitch, third}; }
    return {position: eye.map((c, i) => c + away[i] * this.cameraDistance), yaw, pitch, third};
  }

  /** Query. How bright the held item looks (0..1), from the light at the player. */
  handLight() {
    const b = this.player.body, l = this.world.getLight(Math.floor(b.x), Math.floor(b.y + 1.2), Math.floor(b.z));
    const day = skyState(this.timeOfDay).day;
    return Math.min(1, Math.max(0.35, l.sky / 15 * (0.3 + 0.7 * day), l.block / 15 + (this.interact.lampLevel() || this.flashlights.level() ? 0.5 : 0)));
  }

  /* ---------------- items, drops, containers ---------------- */

  /** Command. Spawns an item drop by item key. */
  drop(key, n, x, y, z) { this.drops.spawn(newStack(ITEM[key], n), [x, y, z]); }

  /** Command. Throws the selected stack's single item (or the whole stack with n = all). */
  dropHeld(all = false) {
    const s = this.inventory.held;
    if (!s) return;
    const n = all ? s.n : 1, {pos, vel} = throwOf(this.player.eye, this.player.dir); // droplist.js: the actor's drop is the same throw
    this.drops.spawn({...s, n}, pos, vel);
    this.sound("drop_item");
    s.n -= n; if (s.n <= 0) this.inventory.slots[this.inventory.selected] = null;
  }

  /** Command. Spawns what a broken block drops (blockwork.js `dropsOfBlock` says what). */
  dropBlock(x, y, z, id, canHarvest = true) {
    for (const d of dropsOfBlock(blocks[id], canHarvest, Math.random)) this.drop(d.key, d.n, x + 0.5, y + d.dy, z + 0.5);
  }

  /** Command. A shot dents a block: chips only. */
  dentBlock(hit) { void hit; }

  /** Command. Explosion at a point (see combat.js). */
  explode(x, y, z, r, o) { explodeAt(this, x, y, z, r, o); blastAssemblies(this, x, y, z, r, BLAST_DROP_CHANCE, (o?.damage ?? 8) * VEHICLE_BLAST_SCALE); } // the blocks of moving assemblies break too (assembly/damage.js)

  /** Query. The first block a shot meets on a ray, of the world or of an assembly: a world hit record, `asm` set for an assembly (assembly/damage.js). */
  rayShot(origin, dir, len) { return rayShot(this, origin, dir, len); }

  /** Command. A bullet or bolt landed on an assembly's block (a `rayShot` hit with `asm`): a vehicle takes harm after armour and its glass cracks (vehicles/armor.js); other assemblies take none. */
  hitAssembly(hit, damage, point, owner) {
    if (hit.asm?.vehicle) { if (owner !== "player" || hit.asm.controller.crew) hitVehicle(this, hit.asm, hit, damage, point); } // the player's bullets harm only a vehicle somebody drives against him
    else if (owner === "player" && hit.asm?.kind === "traffic_car") { const car = this.military.vehicles.scareDriver(hit.asm); if (car) hitVehicle(this, car, hit, damage, point); } // shots at a street car: the driver jumps out, the car takes the hit
    else if (owner === "player") handHitCraft(this, hit.asm, damage, point); // a hostile plane or ship takes the player's bullets, and a bullet at the pilot drives the crew off (hijack/index.js)
  }

  /** Query. Slots of a crate at a position, generating loot for generated crates on first open. */
  crateSlots(x, y, z) {
    const key = `${x},${y},${z}`;
    if (!this.containers.has(key)) this.containers.set(key, this.lootSlots(x, y, z));
    return this.containers.get(key);
  }

  /** Query. The contents a generated container holds before anyone touches it: its table's loot, plus the light find of worlds that have them (flashlights/loot.js, era 16). */
  lootSlots(x, y, z) {
    const table = this.lootTable(x, y, z), terrain = this.world.terrain;
    return addLightFind(lootFor(this.seed, x, y, z, table), {seed: this.seed, terrain, table, place: wildTypeAt(terrain, x, z), x, y, z});
  }

  /** Query. The loot table of the container block at a position: the `loot` field of the block (vault chests, urns), or the plain crate; "none" (an empty crate) when the world's profile does not hold that table. */
  lootTable(x, y, z) {
    const def = blocks[this.world.getBlock(x, y, z)];
    if (def?.loot === "shelf") return shelfTableAt(this.world, x, y, z, def.key); // a shelf holds books in every world, by the place it stands in (shelves/place.js)
    const block = def?.loot ?? "crate", own = block === "vault" ? seatTableAt(this.world.terrain, x, z) ?? wildTableAt(this.world.terrain, x, z) ?? this.world.terrain.liminal?.finds?.tableAt(x, z) ?? block : block, table = this.world.terrain.frontMission?.(x, z) != null ? frontTable(own, this.world.terrain.frontMission(x, z)) : own; // the Front swaps the military crates' tables for its own (front/crates.js)
    return allows(worldIdOf(this.world), `loot:${table}`) ? table : "none";
  }

  /** Command. A destroyed crate throws its contents out. */
  spillCrate(x, y, z) {
    const key = `${x},${y},${z}`;
    const slots = this.containers.get(key) ?? this.lootSlots(x, y, z);
    spillSlots(this.drops, slots, x, y, z);
    this.containers.set(key, Array(CONTAINER_SLOTS).fill(null));
  }

  /** Command. A pickup message. */
  pickupToast(s) { this.pickup = {text: `${items[s.id].name} x${s.n}`, t: 1.6}; }

  /* ---------------- inventory UI actions ---------------- */

  /** Query. The array behind an inventory area: "pack" (hotbar then pack), "crate". */
  area(kind) { return kind === "crate" ? this.openCrate.slots : this.inventory.slots; }

  /**
   * Command. A click on a slot with the cursor stack (like most block games): left swaps/merges the whole stack, right moves half or one.
   * @param {"pack"|"crate"|"head"|"chest"|"feet"} kind
   * @param {number} index
   * @param {boolean} right
   */
  clickSlot(kind, index, right) {
    const cursor = this.cursor ?? null;
    const isArmor = ARMOR_SLOTS.includes(kind);
    const list = isArmor ? this.inventory.armor : this.area(kind), key = isArmor ? kind : index;
    const slot = list[key];
    const fits = s => !isArmor || items[s.id].slot === kind;
    const max = id => items[id].stack;
    if (!cursor) {
      if (!slot) return;
      if (right && slot.n > 1) { const take = Math.ceil(slot.n / 2); this.cursor = {...slot, n: take}; slot.n -= take; }
      else { this.cursor = slot; list[key] = null; }
      if (kind === "crate") this.emit("crate-take", this.openCrate); // an item left the crate (deep/biomes/ossuary_wake.js)
    } else if (!slot) {
      if (!fits(cursor)) return;
      if (right && cursor.n > 1) { list[key] = {...cursor, n: 1}; cursor.n--; }
      else { list[key] = cursor; this.cursor = null; }
    } else if (slot.id === cursor.id && max(slot.id) > 1) {
      const move = right ? 1 : Math.min(cursor.n, max(slot.id) - slot.n);
      const take = Math.min(move, max(slot.id) - slot.n);
      slot.n += take; cursor.n -= take; if (cursor.n <= 0) this.cursor = null;
    } else if (fits(cursor)) { list[key] = cursor; this.cursor = slot; }
    this.sound("ui_click", undefined, undefined, undefined, {volume: 0.4});
  }

  /** Command. Deletes the stack on the cursor into the trash slot (it can come back with `untrash`). Returns whether there was one. */
  trashCursor() {
    const c = this.cursor;
    if (!c) return false;
    this.trash.discard(c); this.cursor = null;
    this.sound("trash_crumple", undefined, undefined, undefined, {volume: 0.5});
    return true;
  }

  /** Command. Deletes the stack of a slot (pack, crate or armour) into the trash slot. Returns whether there was one. */
  trashSlot(kind, index) {
    const isArmor = ARMOR_SLOTS.includes(kind);
    const done = isArmor ? trashFrom(this.trash, this.inventory.armor, kind) : trashFrom(this.trash, this.area(kind), index);
    if (done) this.sound("trash_crumple", undefined, undefined, undefined, {volume: 0.5});
    return done;
  }

  /** Command. Gives the last deleted stack back to the pack. What does not fit stays in the trash. Returns whether anything came back. */
  untrash() {
    if (!this.trash.last) return false;
    const back = this.trash.restoreInto(this.inventory);
    if (back > 0) this.sound("slot_move", undefined, undefined, undefined, {volume: SLOT_MOVE_VOLUME}); else this.say("Pack is full");
    return back > 0;
  }

  /** Command. Merges, sorts or groups the pack (inventory.js `arrange`) and plays the slot sound. A stack held on the cursor is not part of the pack and stays on the cursor. */
  arrangePack(mode) {
    this.inventory.arrange(mode);
    this.sound("slot_move", undefined, undefined, undefined, {volume: SLOT_MOVE_VOLUME});
  }

  /**
   * Command. Take all: moves every stack of the open crate into the pack (shortcuts.js takeAllFrom), stops when the pack is full and says so.
   * Changes the crate and the pack; emits "crate-take" once if anything moved. Returns {moved: stacks (even partly) moved, full: whether the pack ran out of room}.
   */
  takeAllCrate() {
    const crate = this.openCrate;
    if (!crate) return {moved: 0, full: false};
    const {moved, full} = takeAllFrom(crate.slots, this.inventory);
    if (moved) { this.sound("slot_move", undefined, undefined, undefined, {volume: SLOT_MOVE_VOLUME}); this.emit("crate-take", crate); }
    if (full) this.say("The pack is full");
    return {moved, full};
  }

  /** Command. Quick-moves a slot: pack <-> hotbar, crate <-> pack, armour from the pack. */
  quickMove(kind, index) {
    const inv = this.inventory;
    this.sound("slot_move", undefined, undefined, undefined, {volume: SLOT_MOVE_VOLUME});
    if (ARMOR_SLOTS.includes(kind)) { const s = inv.armor[kind]; if (s) { s.n = inv.add(s.id, s.n, s.dur); if (s.n <= 0) inv.armor[kind] = null; } return; }
    const list = this.area(kind), s = list[index];
    if (!s) return;
    if (kind === "crate") { const was = s.n; s.n = inv.add(s.id, s.n, s.dur); if (s.n <= 0) list[index] = null; else this.say("Pack is full"); if (s.n < was) this.emit("crate-take", this.openCrate); return; }  // add() returns what did not fit; the rest stays in the crate (it used to be copied again)
    if (this.openCrate) {
      const crate = this.openCrate.slots;
      const into = crate.findIndex(c => c && c.id === s.id && items[s.id].stack > 1 && c.n < items[s.id].stack);
      const free = into >= 0 ? into : crate.findIndex(c => !c);
      if (free >= 0) { if (crate[free]) { const put = Math.min(s.n, items[s.id].stack - crate[free].n); crate[free].n += put; s.n -= put; if (s.n <= 0) list[index] = null; } else { crate[free] = s; list[index] = null; } }
      return;
    }
    const def = items[s.id];
    if (def.kind === "armor" && !inv.armor[def.slot]) { inv.armor[def.slot] = s; list[index] = null; return; }
    const target = index < HOTBAR_SLOTS ? [HOTBAR_SLOTS, TOTAL_SLOTS] : [0, HOTBAR_SLOTS];
    for (let i = target[0]; i < target[1] && s.n > 0; i++) {
      const o = list[i];
      if (o && o.id === s.id && items[s.id].stack > 1) { const put = Math.min(s.n, items[s.id].stack - o.n); o.n += put; s.n -= put; }
    }
    for (let i = target[0]; i < target[1] && s.n > 0; i++) if (!list[i]) { list[i] = {...s}; s.n = 0; }
    if (s.n <= 0) list[index] = null;
  }

  /** Command. Returns the cursor stack to the pack (when a dialog closes) or drops it. */
  returnCursor() {
    const c = this.cursor;
    if (!c) return;
    const left = this.inventory.add(c.id, c.n, c.dur);
    if (left > 0) this.drops.spawn({...c, n: left}, this.player.eye);
    this.cursor = null;
  }

  /** Command. Creative: a full stack of an item into the cursor. */
  takeCreative(itemId) { this.returnCursor(); this.cursor = newStack(itemId, items[itemId].stack); this.sound("ui_click", undefined, undefined, undefined, {volume: 0.4}); }

  /** Query. The crafting stations within reach of the player ("bench", "kiln", "forge"). */
  stations() {
    if (this.stationCache.t === this.playTime) return this.stationCache.set;
    const b = this.player.body, set = stationsNear((x, y, z) => this.world.getBlock(x, y, z), [b.x, b.y, b.z]);
    this.stationCache = {t: this.playTime, set};
    return set;
  }

  /**
   * Command. Crafts a recipe once, or as many times as possible.
   * @param {object} recipe
   * @param {boolean} [all]
   * @returns {number} how many times it was crafted
   */
  craft(recipe, all = false) {
    const st = this.stations();
    let n = 0;
    while (this.inventory.canCraft(recipe, st) && (n === 0 || all)) {
      const left = this.inventory.craft(recipe);
      if (left > 0) this.drops.spawn(newStack(ITEM[recipe.out], left), this.player.eye);
      n++;
    }
    if (n) this.sound(CRAFT_SOUND[recipe.station] ?? "craft", undefined, undefined, undefined, {intensity: Math.min(1, n / CRAFT_FULL_COUNT)}); // a voice per station (sfx/ui.js)
    return n;
  }

  /**
   * Query. Why a trade cannot be done now ("" when it can): not enough to pay, or no room for the goods. The payment is taken out before the
   * room is checked, so a trade that frees the slot it needs is allowed.
   * @param {{give: [string, number], get: [string, number]}} offer
   * @returns {string}
   */
  tradeProblem(offer) {
    const inv = this.inventory, [giveKey, giveN] = offer.give, [getKey, getN] = offer.get;
    if (inv.count(giveKey) < giveN) return shortText(giveKey, giveN, inv.count(giveKey));
    const blocked = offer.blocked?.(); // a shop can be sold out (shops/runtime.js)
    if (blocked) return blocked;
    return fitsAfter(inv, giveKey, giveN, getKey, getN) ? "" : "Pack is full";
  }

  /** Command. Does a gnome trade (see trades.js). Returns false when the player cannot pay or has no room. */
  trade(offer) {
    const inv = this.inventory;
    const problem = this.tradeProblem(offer);
    if (problem) { this.say(problem); return false; }
    inv.remove(offer.give[0], offer.give[1]);
    inv.add(ITEM[offer.get[0]], offer.get[1]);
    offer.done?.(); // an offer may say what else the trade does (an astronaut keeps the coins: space/crew/index.js)
    this.sound("gnome_trade");
    return true;
  }

  /* ---------------- saving ---------------- */

  /** Query. Everything needed to restore this world (see save.js for the file format). */
  snapshot() { return this.ages.wrap(this.rawSnapshot()); }

  /** Query. Snapshot of the current world alone (the Ages manager joins the worlds, see ages/manager.js). */
  rawSnapshot() {
    const p = this.player, b = this.space?.saveBody() ?? p.body; // on a paid ride in the yard's ship the save puts you on the pad: the ship is not saved (space/crew/ride.js)
    return {
      name: this.name, seed: this.seed, era: this.world.era, extras: ownExtras(this.seed, this.spec.extras ?? []), mode: p.mode, time: this.timeOfDay,
      player: {x: b.x, y: b.y, z: b.z, yaw: p.yaw, pitch: p.pitch, health: p.health, hunger: p.hunger, saturation: p.saturation, spawn: p.spawn, flying: p.flying, spectatorSpeed: p.spectatorSpeed},
      finds: this.finds.snapshot(), vignettes: this.vignettes.snapshot(), boats: this.boats.toJSON(), sleds: this.sleds.toJSON(), light: this.light.toJSON(), magic: this.magic.toJSON(), signals: this.signals.toJSON(), assemblies: this.assemblies.toJSON(), military: this.military.toJSON(), front: this.vast.front.toJSON(), inventory: this.inventory.toJSON(), edits: this.world.edits, containers: [...this.containers], zips: this.zips, friends: this.mobs.friendsJson(), atlas: this.atlas.toJSON(), weather: this.weather.toJSON(), nature: this.nature.toJSON(), portals: this.portalGun.toJSON(),
      memory: this.alive.toJSON(), // the world's memory (alive/memory.js)
      shops: this.shops.toJSON(), // the stock of the towns the player has met (shops/runtime.js)
      sundries: this.sundries.toJSON(), // Field Guide sightings and the day count (sundries/runtime.js)
      farm: this.farm.toJSON(), // saddled and named animals (farm/runtime.js)
      crew: this.fleet.toJSON(), // the squad of marines (fleet/marines.js)
      locate: this.locator.toJSON(), // your markers and the target (locate/)
      leisure: this.leisure.toJSON(), // the Rec Halls (visits, best game, perfect games) and the patrons' games on their lanes (leisure/runtime.js)
      tardis: this.tardis.toJSON(), // which interior each box has, and the state of the insides (tardis/registry.js, interior.js)
      gates: this.gates.toJSON(), // the gates of the home world the player has used (gates/book.js)
    };
  }

  /** Command. Right click on a Lantern Shrine: a dark one is relit and charts its region, a lit one repeats the region name. */
  useShrine(t) {
    const def = blocks[t.id];
    if (def.shrine === "lit") { this.say(`${this.atlas.regionOf(t.x, t.z).name} is charted`); return; }
    const r = this.atlas.light(this.world, t.x, t.y, t.z);
    this.say(r.fresh ? `${r.name} charted (${r.count} in your atlas)` : `${r.name} is already charted`);
    if (r.fresh) this.music.stinger("chart");
    this.sound("ui_open", t.x, t.y, t.z);
  }

  /* ---------------- HUD ---------------- */

  /**
   * Query. The underground place a body is in, for the HUD's place line: the deep biome there (deep/biomes/probe.js), else the deep layer. Null above y 0, in an Age
   * and in any world but the home world (the deep band is the home world's).
   *
   * @param {{x: number, y: number, z: number}} b - the player's body
   * @returns {{name: string}|null} a record of BIOMES (deep/biomes) or LAYERS (deep/layers.js)
   */
  deepPlace(b) {
    if (this.ages.id || b.y >= 0 || worldIdOf(this.world) !== HOME) return null;
    return this.deepBiome.hit?.biome ?? layerAt(this.world.terrain.seed, Math.floor(b.x), Math.floor(b.y), Math.floor(b.z));
  }

  /** Query. The biome of the surface column the player is over (the debug readout shows it). */
  biome() {
    const b = this.player.body, col = this.world.column(Math.floor(b.x) >> 4, Math.floor(b.z) >> 4);
    return col?.biomes ? BIOMES[col.biomes[(Math.floor(b.z) & 15) * CS + (Math.floor(b.x) & 15)]] : null;
  }

  /**
   * Query (walks every column: the HUD asks once a second, and only while the debug readout is on). Memory of the typed arrays the game holds
   * on the page and in its workers (bytes), and the JS heap where the browser says it (Chrome only; null elsewhere).
   * @returns {object} see memory.js memoryLines
   */
  memoryReport() {
    const w = this.world.memory(), a = this.assemblies.mesher.memory(), far = this.farTerrain.stats();
    return {columns: w.columns, blocks: w.blocks, light: w.light, layers: w.layers, sites: w.sites, world: w.workers, assembly: {held: a.held, queued: a.queued, count: a.workers},
      far: far.bufferBytes + far.maskBytes, heap: performance.memory?.usedJSHeapSize ?? null};
  }

  /** Command. Builds the HUD snapshot and gives it to the UI at HUD_PERIOD. */
  sendHud() {
    if (this.hudTimer < HUD_PERIOD && this.hudSent) return;
    this.hudTimer = 0; this.hudSent = true;
    const p = this.player, b = p.body, inv = this.inventory, held = inv.held;
    const biome = this.biome(), deep = this.deepPlace(b);
    const t = this.interact.target;
    if (this.debug && performance.now() - this.memoryAt > MEMORY_READOUT_MS) { this.memoryAt = performance.now(); this.memoryText = memoryLines(this.memoryReport()) + "\n" + this.memory.line(); }
    this.hud = {
      loading: this.loading, quiet: this.loading && this.quietLoad, progress: this.world.progress(), load: this.loading ? worldLoadPhases(this) : null, health: p.health, maxHealth: PLAYER.maxHealth, hunger: p.hunger, saturation: p.saturation, maxHunger: PLAYER.maxHunger,
      breath: p.breath, maxBreath: PLAYER.maxBreath, underwater: p.underwater, mode: p.mode, flying: p.flying, spectatorSpeed: p.spectatorSpeed, dead: p.dead, defense: inv.defense,
      hitDir: this.hitDirTimer > 0 ? angleDiff(Math.atan2(-(this.hitFrom[0] - b.x), -(this.hitFrom[1] - b.z)), p.yaw) : null, hitFade: this.hitDirTimer / HIT_DIR_SECONDS, // where the last hit came from: radians from straight ahead, positive to the left
      lockNote: this.input.lockFailed, memory: this.debug ? this.memoryText : "", perf: this.perf.panel(), selected: inv.selected, slots: inv.slots.slice(0, HOTBAR_SLOTS).map(s => s && {...s}), heldName: held ? items[held.id].name : "",
      photo: this.photo.hud(), toast: this.toast?.text ?? "", pickup: this.pickup && this.pickup.t > 0 ? this.pickup.text : "", hurt: this.hurtFlash, locked: this.locked || this.input.scripted,
      biome: biome?.name ?? "", region: deep?.name ?? this.atlas.regionOf(b.x, b.z).name, season: deep ? "" : this.seasons.hereName() || this.atlas.regionOf(b.x, b.z).season, regionCharted: this.atlas.charted(b.x, b.z), chartedCount: this.atlas.entries.length, time: this.timeOfDay, fps: this.fps, debug: this.debug,
      pos: [b.x, b.y, b.z], eyeLight: this.debug ? this.world.getLight(Math.floor(b.x), Math.floor(b.y + p.eyeHeight), Math.floor(b.z)) : null, yaw: p.yaw, pitch: p.pitch, target: t ? blocks[t.id].name : "", mining: this.interact.mining?.progress ?? 0,
      pointer: this.interact.pointerInfo(), locate: this.locator.info(), readout: this.gaps.readout(), speed: Math.hypot(b.vx, b.vz), gliding: p.gliding, sprinting: p.sprinting, hook: !!this.interact.hook, riding: !!p.locked, ride: this.rails?.hud() ?? null,
      ammo: this.interact.ammoInfo(), vehicle: this.military.vehicles.info(), cursor: this.cursor ?? null, calls: this.renderer.gl.info.render.calls, tris: this.renderer.gl.info.render.triangles, mobs: this.mobs.list.length,
      quality: this.world.stats, radiation: this.space.radiation.hud(), cold: this.cold.hud(), dust: this.space.dust.hud(), heat: this.meteors?.heat.hud() ?? null, light: this.light.hud(), magic: this.magic.hud(), bosses: this.bossBars.view(this.settings.damageNumbers), dungeon: this.vast.dungeons.delve.hud(), zone: this.bestiary.hud(), farm: this.farm.hud(), tanks: this.tankArena.hud(), wheel: this.military.wheel.hud(), arena: this.military.arena.hud(), hitNumbers: this.military.guns.feed.numbers(), buddy: this.buddies.hud(), touch: this.touchState(),
    };
    if (this.pickup) this.pickup.t -= HUD_PERIOD;
    this.onHud(this.hud);
  }

  /** Query. What the touch pads need to know about the player (touch/pads.js): the control situation, creative mode, flying, a gun in hand, photo mode. */
  touchState() {
    const p = this.player;
    const context = controlContext({helmKind: this.assemblies.helm?.kind ?? null, driving: !!this.military.vehicles.driven, ride: this.rails?.hud() ?? null, seated: !!p.seat, riding: !!p.locked, boating: !!this.boats?.riding});
    return {context, creative: p.mode === "creative", flying: p.flying, ammo: !!this.interact.ammoInfo(), photo: !!this.photo.hud()};
  }

  /** Query. Whether the debug line is on (F3 once or twice; `perf` holds the level). */
  get debug() { return this.perf.level !== DEBUG_OFF; }

  /** Command. Turns the debug line on or off (tests); off also closes the performance panel. */
  set debug(on) { this.perf.setLevel(on ? DEBUG_LINE : DEBUG_OFF); }

  /** Command. Copies the performance report to the clipboard (or, where the clipboard is refused, saves it as a file) and says so (perf/index.js). The Copy report button, F4 and /perfreport call it. */
  copyPerfReport() { this.reportDone(this.perf.copy()); }

  /** Command. Saves the performance report as a text file and says so. The Save report button and `/perfreport save` call it. */
  savePerfReport() { this.reportDone(this.perf.save()); }

  /** Command. Says what a report promise ended with: its message, or the error (said here, then thrown so it reaches the console). */
  reportDone(promise) { promise.then(text => this.say(text), err => { this.say(`No report: ${err.message}`); throw err; }); }

  /** Command. Stops the loop and frees everything (tests and hot reload). */
  dispose() {
    this.running = false;
    this.canvasWatch.disconnect();
    this.perf.setLevel(DEBUG_OFF);
    this.stopWorld();
    this.finds.dispose();
    this.space.dispose();
    this.sundries.dispose();
    this.input.dispose();
    this.renderer.dispose();
  }
}
