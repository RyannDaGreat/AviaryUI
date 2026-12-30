/**
 * The Frontier runtime (an Age runtime, ages/manager.js): runs the Frontier economy sim next to the world you walk in. The sim lives in a
 * Web Worker (simclient.js); this class keeps its newest state, advances it with game time (one Frontier day is one game day, at the
 * speed the panel sets), and hands the state to the parts that draw it: the corner panel (hud.js).
 *
 * Glossary: sim day = whole days the sim has run since the first camp (the pre-sim ends at day DEMO.years * 12); clock = fractional days
 * since the world opened, the one number time of day and the sim's step requests come from; state = the worker's {snap, people, events}.
 * Not saved: the world comes back from the demo's seed and plan, and the sim starts again from its pre-sim (a demo is a fresh visit).
 */
import {AgeRuntime} from "../../ages/mech/base.js";
import {SimClient} from "./simclient.js";
import {FrontierHud} from "./hud.js";
import {calendar, dateText, yearText, timeOfDay, nextDawn} from "./calendar.js";
import {DEMO, foundedOf} from "./age.js";
import {thoughtOf, addLives} from "./thoughts.js";
import {worldPlan, withGravestones, homeSig} from "./layout.js";
import {LiveWorld} from "./live.js";
import {Avatars} from "./life.js";
import {townSignLines, stockSignLines, priceRatios} from "./diagnose.js";
import {boardLines} from "./paint.js";
import {JOB_GOOD} from "./goods.js";
import {Player} from "./player.js";
import {graveItems} from "./graves.js";
import {Bandits, campStory, banditLine} from "./camps.js";
import {Wayfarers} from "./wayfarers.js";
import {Scenes} from "./scenes/stage.js";
import {Racks} from "./scenes/racks.js";
import {Raids} from "./scenes/raids.js";
import {Births} from "./scenes/births.js";
import {Honours} from "./scenes/honours.js";
import {RoadCrews} from "./roadcrews.js";
import {Chat} from "./chat.js";
import {FrontierPanel} from "./panel.js";
import {GOD_TOOLS, aimText} from "./godtools.js";
import {StoryDesk} from "./storydesk.js";
import {bindingLabel} from "../../input.js";
import {nearestToAim, AIM_TOLERANCE} from "./aim.js";
import {Mender} from "./mend.js";
import {ActorWork} from "./actorwork.js";
import {SiteCrews} from "./crew.js";
import {squareSpots, spotY, pileHeight, levelOf, levelLots} from "./paint.js";
import {Works} from "./works.js";
import {stickWalls} from "./wallstick.js";
import {DAY_SECONDS} from "../../weather/model.js";
import {fishSite} from "./sites.js";
import {pileSpot} from "./marketcarry.js";
import {FishLife} from "./fishlife.js";
import {fieldItems} from "./fieldpaint.js";
import {GoodsShow} from "./goodsshow.js";
import {FarmFx} from "./farmfx.js";
import {WorkView} from "./workview.js";
import {RigStage} from "./rigstage.js";
import {runSteps} from "./systems.js";

/** Longest animation step (seconds): the quickest stroke (mining, 0.9 s a swing) must still show four frames, or a big step skips it and the tool jumps instead of moving. */
const ANIM_STEP_MAX = 0.25;
/** Seconds between looks for who has seen a hole in a building or the wall (mend.js notice). Invented, not approved by owner. */
const MEND_NOTICE_SECONDS = 1;
/** Days in a year when the sim has not spoken yet (v3..v7 all have 12). */
const FALLBACK_DAYS_PER_YEAR = 12;
/** Blocks from the player within which a resident has a figure to aim at (the same number as life.js HIDE_RADIUS: a resident past it is not drawn); the range of aimedResident. */
const FIGURE_RANGE = 110;
/** The picture of the prompt over a resident the crosshair is on. */
const MEET_PICTURE = "mdi:account";
/** No weather: what a look at it gives while the game's weather is off. */
const DRY = {rain: 0, snow: 0};
// Play-god weather (spawnWeather): the game's kind word each spell forces, and how many game days it lasts. Invented, not approved by owner.
const SPELL_KINDS = {rain: "rain", blizzard: "blizzard", hurricane: "heavy"}; // the game has no hurricane: it is a long heavy-rain spell
const SPELL_DAYS = {rain: 0.5, blizzard: 0.5, hurricane: 1.5};
const STORM_DISC = 600; // blocks round a plains town where the game lets the sim's tornado stand: wide enough for a funnel to be seen for its WORTH_SEEING seconds (storms.js). Invented, not approved by owner.
const FUNNEL_FROM_YAW = Math.PI / 3; // the heading a staged funnel comes from (any one will do; fixed so the same event looks the same). Invented, not approved by owner.
const HAZARD_KINDS = ["tornado", "storm"]; // go through the sim's own hazard path, in the biome the sim allows

export class FrontierRuntime extends AgeRuntime {
  /** @param {object} game */
  /** @param {object} game @param {object|null} saved - toJSON of an earlier visit (the player's standing, jobs and earnings) */
  constructor(game, saved) {
    super(game);
    this.player = new Player(this, saved?.player);
    this.base = game.world.terrain.frontierPlan; // the plan the world was drawn from (its own sim's year-100 state); the sim to run is that plan's
    this.site = game.world.terrain.frontierSite; // layout.js worldPlan's ground hook (undefined on the plain Frontier)
    this.simId = this.base.sim;
    this.signs = new Map(); // "x,y,z" of every sign and board of every town -> {town id, tab the panel opens on} (useBlock)
    for (const t of this.base.towns) { const s = squareSpots(t, Object.keys(t.stock)); for (const [at, tab] of [[s.sign, "town"], [s.board, "board"], ...s.piles.map(p => [p.sign, "store"])]) this.signs.set(spotY(at, levelOf(t) + 1).join(","), {town: t.id, tab}); }
    this.hud = new FrontierHud(game);
    this.ground = game.world.terrain.frontierGround;
    this.goods = Object.keys(this.base.towns[0].stock); this.plan = this.base; this.planSig = null; this.ledgers = new Map(); // town id -> its lot ledger (lotledger.js): which parcel each building stands on, so no building ever moves
    this.failedSystems = new Set(); // causes of failed systems already reported (systems.js runSteps)
    this.siteCache = new Map(); // town id -> outdoor sites (sites.js), found once: the ground does not change
    this.live = new LiveWorld(game, this.ground, this.goods, this.base, foundedOf(location.search));
    this.farm = new FarmFx(this); // the day's field work acted out cell by cell (farmfx.js)
    this.rig = new RigStage(this); // the things of the rig acts (rigstage.js)
    this.work = new WorkView(this); // the woods and workings follow the sim's amounts (workview.js)
    this.scenes = new Scenes(this); // the sim's events acted out near the player (scenes/stage.js); before the avatars, which ask it where the victims and guards are
    this.raids = new Raids(this); // the raids on caravans (scenes/raids.js)
    this.births = new Births(this); // the births of the sim acted at the mother's door by day (scenes/births.js); before the avatars, which ask it where the household is
    this.honours = new Honours(this); // a person reaching master rank acted at their workplace (scenes/honours.js)
    this.racks = new Racks(this); // where the guards keep their spears and torches (scenes/racks.js)
    this.avatars = new Avatars(this);
    this.works = new Works(this); this.live.works = this.works; this.wallDesigns = new Map(); // the builders' works: lots and wall under way, changes of houses (works.js); the wall designs held (wallstick.js)
    this.actors = new ActorWork(this); // villagers as actors: the player's verbs on the real world, errands on the frame clock (actorwork.js)
    this.mender = new Mender(this); // real block loss in a building becomes sim damage; mended blocks come back (mend.js)
    this.fishLife = new FishLife(this); this.goodsShow = new GoodsShow(this);
    this.bandits = new Bandits(this);
    this.wayfarers = new Wayfarers(this);
    this.roadcrews = new RoadCrews(this);
    this.sitecrews = new SiteCrews(this); // builders who fetch, carry and set the blocks of a mend (crew.js)
    this.live.onRoadDamaged = (ri, si) => this.roadDamaged(ri, si);
    this.chat = new Chat(this);
    this.panel = new FrontierPanel(this);
    this.story = new StoryDesk(this); // what the story UI (ui/FrontierDock.svelte) reads: town cards, stories
    this.clock = 0; this.asked = 0; this.speed = 1; this.state = null; this.ready = false; this.events = []; this.lives = new Map(); this.presimMs = null;
    this.armed = null; // the Play god tool (godtools.js) the next right click uses, or null
    this.sites = new Map(); this.lastForced = null; this.forcedSince = 0;
    this.sim = new SimClient({
      onProgress: (year, years) => this.hud.progress(year, years),
      onState: s => this.take(s),
      onError: text => { this.failed = text; this.hud.fail(text); console.error("frontier sim:", text); },
    });
    this.sim.start(this.simId, DEMO.seed, DEMO.years, this.base.simOptions).then(s => { // simOptions: the varied land plan carries the sites its sim stands on
      this.presimMs = s.presimMs;
      this.check(s.snap);
      this.ready = true; this.hud.ready(); this.g.emit("frontier-ui", true);
      console.log(`frontier: sim ${this.simId}, pre-sim of ${DEMO.years} years took ${Math.round(s.presimMs)} ms`);
    });
    this.onSleep = () => { this.clock = nextDawn(this.clock); this.say("You sleep until the next dawn"); };
    (game.listeners.sleep ??= []).push(this.onSleep);
  }

  /** Query. Throws unless the sim's towns at the start are exactly the towns the world was drawn with, by id and name (plan.js is stale: run tests/frontier_world.mjs --write). */
  check(snap) {
    const mine = this.base.towns.map(t => `${t.id}:${t.name}`), theirs = snap.towns.filter(t => t.alive !== false && t.pop > 0).map(t => `${t.id}:${t.name}`);
    if (mine.join() !== theirs.join()) throw new Error(`frontier: the world was drawn from ${mine.join()} but sim ${this.simId} has ${theirs.join()} (run tests/frontier_world.mjs --write)`);
  }

  /** Command. Takes a new state from the worker: the live plan, the repaints and the sign texts that follow from it. */
  take(s) {
    s.snap.towns = withGravestones(s.snap.towns, this.base.towns); // before anyone indexes towns by id
    this.state = s;
    for (const e of s.events) this.events.push(e); // not push(...s.events): a long jump brings more events than the call stack can take as arguments
    if (s.lives) this.lives = s.lives; else addLives(this.lives, s.events); // the first state brings every person's story so far
    const planned = worldPlan(s.snap, this.base.paths, this.site, this.ledgers), stuck = stickWalls(this.wallDesigns, planned.towns, id => s.snap.towns[id]?.buildings.rings ?? 0, this.base.towns); // the varied land's routed road paths (undefined on the plain Frontier); a wall keeps the size and gates it was drawn with
    this.wallDesigns = stuck.held; this.plan = {...planned, towns: stuck.towns};
    if (this.ground.land) levelLots(this.plan, this.ground); // the new plan stands on the land at its own levels, as the base plan does
    this.works.sync(this.plan, s.snap); // before the repaints: a lot or the wall under way is drawn as the builders have laid it
    if (this.ready) for (const e of s.events) if (e.kind === "hazard") { try { this.showHazard(e); } catch (err) { console.error("frontier: no funnel for " + e.text + ": " + err.message); } } // reported, and the town's update goes on: the game's storm rule may say no room // only the hazards that happen while the player watches (not the 100 pre-simmed years)
    // the plan signature holds where each lot stands, so avatars re-read their walkable cells when a lot is laid elsewhere (lots no longer move: lotledger.js; this keeps the cache honest if one ever does)
    const sig = JSON.stringify([this.plan.towns.map(t => [t.id, t.lots.map(l => `${l.kind}@${l.x0},${l.z0}${l.home ? homeSig(l.home) : ""}`), t.wall, t.wallUnderway, t.wallPct, Object.values(t.stock).map(pileHeight)]), this.plan.roads.map(r => r.segs.map(g => g.built).join(""))]);
    if (sig !== this.planSig) { this.planSig = sig; this.avatars.planChanged(); this.live.setPlan(this.plan); }
    if (s.events.some(e => e.kind === "died") || !this.gravesDrawn) { this.gravesDrawn = true; this.live.setGraves(graveItems(this.plan, this.events, this.ground)); } // a headstone for every death the sim logged
    this.work.take(s.snap);
    this.live.setFields(fieldItems(this.plan, s.snap, s.people, this.farm.overridesFor(s.snap.day))); // the crop cycle of every field for this sim day (farming.js, fieldpaint.js)
    this.bandits.setSnapshot(s.snap, this.live);
    this.wayfarers.take(s);
    this.roadcrews.take(s);
    this.mender.refresh(this.plan, s.snap);
    this.live.setSigns(this.plan, t => this.signTexts(t, s.snap));
  }

  /** Query. The texts of a town's signs from the snapshot: its sign (with the diagnosis), its board, and one stock sign per good. */
  signTexts(planTown, snap) {
    const t = snap.towns[planTown.id], ratio = priceRatios(t, snap.towns);
    return {sign: townSignLines(t, snap), board: boardLines(t.bounties),
      piles: Object.fromEntries(this.goods.map(g => [g, stockSignLines(g, t.stock[g], t.price[g], ratio[g])]))};
  }

  /** Query. The outdoor work sites of a town (sites.js), found in the ground once and kept. @param {{id: number, cx: number, cz: number}} town @returns {{fish: object|null}} */
  sitesOf(town) {
    if (!this.siteCache.has(town.id)) this.siteCache.set(town.id, {fish: fishSite(town, this.ground), wood: this.work.woodSite(town.id), pit: {view: this.work.pits, town: town.id}, shop: {view: this.work.shops, town: town.id}, fisher: {view: this.work.fishers, town: town.id}, grain: pileSpot(town, "grain"), build: personId => this.sitecrews.siteFor(town, personId)});
    return this.siteCache.get(town.id);
  }

  /** Query. What a resident of the Frontier says when spoken to (null when the creature is not one of ours). */
  speech(mob) {
    const f = mob.frontier, snap = this.state?.snap;
    if (!f || !snap) return null;
    const person = this.state.people[f.town]?.find(p => p.id === f.id);
    return person ? {name: person.name, job: person.job, line: thoughtOf(person, {town: snap.towns[f.town], snap, events: this.events, jobGood: JOB_GOOD, lives: this.lives, folk: this.state.people[f.town], doing: mob.doing}), heard: this.avatars.entries.get(f.id)?.heard ?? null, doing: mob.doing} : null;
  }

  /** Command. Right click on a block: a sign or board of a town opens its panel. Returns whether it did. */
  useBlock(t, held, sneaking) {
    const sign = t ? this.signs.get(`${t.x},${t.y},${t.z}`) : undefined;
    if (this.armedTool()?.aim === "block" && t) { this.useGod(this.armedTool(), t); return true; }
    if (!sign && t && this.ready && held?.kind !== "block" && this.story.pickBuilding(t.x, t.z, t.id)) return true; // an empty hand on a house or workshop wall: its card, with the reason for each way it is built (housecard.js)
    if (!sign || (sneaking && held) || !this.ready) return false;
    this.g.emit("frontier-town", sign);
    return true;
  }

  /** Query. What is saved with the world: the player's standing, jobs and earnings. The sim is not saved (a visit starts from the pre-sim). */
  toJSON() { return {player: this.player.toJSON()}; }

  /** Command. Right click on a creature: a resident says their line, and what they heard lately from someone else (chat.js). Returns whether it was one of ours. */
  talk(mob) {
    if (mob.frontierCamp !== undefined) { // a bandit: the story of its camp from the sim's events
      const snap = this.state.snap, member = snap.camps.find(c => c.edge === mob.frontierCamp)?.members?.find(x => x.id === mob.frontierMember);
      if (member) { this.g.say(banditLine(member, snap.towns[member.fromTown].name)); return true; }
      const story = campStory(mob.frontierCamp, this.events, snap.daysPerYear, snap.camps.find(c => c.edge === mob.frontierCamp)?.strength);
      this.g.say(story ?? "A bandit of a camp whose beginning the sim did not record.");
      return true;
    }
    const card = this.wayfarers.cardOf(mob) ?? this.roadcrews.cardOf(mob) ?? this.sitecrews.cardOf(mob); // a traveller on the road: who, from where to where, carrying what, why
    if (card) { this.g.say(`${card.lines[0]}. ${card.lines.slice(1).join(" ")}`); return true; }
    if (this.armedTool()?.aim === "person" && mob.frontier) { this.useGod(this.armedTool(), mob); return true; }
    if (mob.frontier && this.state) return this.pick(mob); // the same card as the left click (storydesk.js)
    return this.speakTo(mob);
  }

  /**
   * Query. The resident of the Frontier the crosshair is on, however far (a block in front hides them; a creature of another kind in front too), or null. The arm's-length reach of a fist
   * would make a villager impossible to meet from across a street. The only range is the one a resident's figure exists in (life.js HIDE_RADIUS: past it they are not drawn).
   * @param {number[]} eye - [x, y, z] @param {number[]} dir - unit vector @returns {object|null} the creature
   */
  aimedResident(eye, dir) {
    if (!this.state || this.armedTool()) return null;
    const hit = this.g.mobs.rayHit(eye, dir, FIGURE_RANGE);
    if (hit) return hit.mob.frontier && !this.g.world.raycast(eye, dir, hit.t, false) ? hit.mob : null;
    const mobs = [...this.avatars.entries.values()].map(e => e.mob).filter(m => m?.frontier && Math.hypot(m.body.x - eye[0], m.body.z - eye[2]) <= FIGURE_RANGE); // the crosshair is a hair off a figure: the nearest one within AIM_TOLERANCE is meant
    const middles = mobs.map(m => [m.body.x, m.body.y + m.body.h / 2, m.body.z]), i = nearestToAim(eye, dir, middles, AIM_TOLERANCE);
    if (i < 0) return null;
    const to = [middles[i][0] - eye[0], middles[i][1] - eye[1], middles[i][2] - eye[2]], len = Math.hypot(...to);
    return this.g.world.raycast(eye, to.map(v => v / len), len, false) ? null : mobs[i];
  }

  /** Command. A click (left button went down): meets the resident under the crosshair, near or far. Returns whether there was one. @param {object|undefined} near - the creature in arm's reach, if any */
  pickAimed(near) {
    const mob = near ? (near.frontier ? near : null) : this.aimedResident(this.g.player.eye, this.g.player.dir);
    return !!mob && this.pick(mob);
  }

  /** Command. One frame: tells the interface who a click would meet (the prompt "Meet Name" over the crosshair), only when it changes. */
  updateMeetHint() {
    const near = this.g.interact?.mobTarget?.mob, mob = this.story.follow.active ? null : near?.frontier ? near : !near && this.state && this.armedTool() === undefined ? this.aimedResident(this.g.player.eye, this.g.player.dir) : null;
    const id = mob ? mob.frontier.id : null;
    if (id === this.meetId) return;
    this.meetId = id;
    this.g.emit("meet-hint", id === null ? null : {picture: MEET_PICTURE, word: `Meet ${this.story.find(id)?.person.name ?? "them"}`, key: bindingLabel("Mouse0")});
  }

  /** Command. A plain click (left button) on a creature: a resident's card goes up (storydesk.js pick). Returns whether it was one of ours, so the click does not strike them. @param {object} mob */
  pick(mob) { return !!this.state && !this.armedTool() && this.story.pick(mob); }

  /** Command. A resident says their line (the menu's Talk): what their town's numbers say, and what they heard lately from someone else (chat.js). Returns whether it was one of ours. @param {object} mob */
  speakTo(mob) {
    const s = this.speech(mob);
    if (!s) return false;
    this.g.say(`${s.name}, ${s.job}: "${s.line}"${s.heard ? ` ${s.heard.from} told them: "${s.heard.text}"` : ""}`);
    return true;
  }

  /** Query. The armed Play god tool, or undefined. */
  armedTool() { return GOD_TOOLS.find(t => t.id === this.armed); }

  /** Query. The Play god tools as the time control shows them: id, label, icon, why not (or null) and whether armed. */
  godList() { return GOD_TOOLS.map(t => ({id: t.id, label: t.label, icon: t.icon, hint: t.hint, reason: t.reason(this), armed: this.armed === t.id})); }

  /** Command. The player picked a tool: one that needs no aim acts now; the others are armed (or put down when already armed). Throws for an unavailable tool. @param {string} id */
  pickGod(id) {
    const tool = GOD_TOOLS.find(t => t.id === id), reason = tool.reason(this);
    if (reason) throw new Error(`${tool.label}: ${reason}`);
    if (tool.aim === "none") { this.useGod(tool, null); return; }
    this.armed = this.armed === id ? null : id;
    this.g.say(this.armed ? aimText(tool) : `${tool.label} put down.`);
  }

  /** Command. Uses a tool on a target and tells the player the outcome; a failure is told and logged (never silent). */
  async useGod(tool, target) {
    try { this.g.say(await tool.use(this, target)); }
    catch (e) { this.g.say(`${tool.label} did not work: ${e.message.split("\n")[0].replace(/^(Error: )+/, "")}`); console.error("frontier play god:", e); }
  }

  /** Command. Opens or closes the debug panel (panel.js). */
  togglePanel() { this.panel.toggle(); }

  /**
   * Query. How many seconds the walk and work animations advance this frame: real seconds times the one speed, capped (the walk cycle and tool swings are
   * stepped per frame: one step beyond ANIM_STEP_MAX seconds would skip whole strokes and look like jitter, not motion).
   * @param {number} dt - real seconds @returns {number}
   */
  animStep(dt) { return Math.min(dt * this.speed, ANIM_STEP_MAX); }

  /** Command. Sets the clock speed (game days per day of play; 0 pauses). @param {number} speed */
  setSpeed(speed) { this.speed = speed; }

  /** Command. Lets years pass at once: the clock moves on and the worker is asked for the days. @param {number} years whole years, 0 or more */
  jump(years) {
    const days = Math.floor(years) * this.state.snap.daysPerYear;
    if (!(days > 0)) return;
    this.clock += days; this.asked += days; this.sim.step(days);
  }

  /** Query. How far through the Frontier's year it is, 0..1 (0 = first day of spring; the pre-sim is whole years), for the game's season clock (seasonclock.js): winter snows, spring and autumn are wetter. */
  /**
   * Command. Play-god weather: forces a spell of "rain", "blizzard" or "hurricane" (a long heavy-rain spell) over the whole world (the game's forced kind is world-wide, so x and z only
   * pick the town for hazards), or sends a "tornado"/"storm" hazard at the town nearest (x, z) through the sim's own hazard command (which throws outside the biome that allows it).
   * Residents answer from the same weather the sky shows (weatherAt), or from the sim's hazard event (alarmOf). The spell ends after SPELL_DAYS game days.
   * @param {string} kind - rain | blizzard | hurricane | tornado | storm
   * @param {number} x @param {number} z - world position; the nearest town takes a hazard
   * @returns {Promise<any>|void}
   */
  spawnWeather(kind, x, z) {
    if (HAZARD_KINDS.includes(kind)) {
      const town = this.plan.towns.reduce((a, b) => Math.hypot(a.cx - x, a.cz - z) <= Math.hypot(b.cx - x, b.cz - z) ? a : b);
      return this.sim.command({kind: "hazard", hazard: kind, town: town.id}); // the funnel follows from the sim's hazard event (showHazard in take)
    }
    if (!(kind in SPELL_KINDS)) throw new Error("spawnWeather: unknown kind \"" + kind + "\" (use " + [...Object.keys(SPELL_KINDS), ...HAZARD_KINDS].join(", ") + ")");
    this.g.weather.set(SPELL_KINDS[kind]);
    this.spellEnds = this.clock + SPELL_DAYS[kind];
  }

  /**
   * Command. Shows a sim tornado as the game's own funnel passing the town the sim says it hit (one source of truth: the sim's hazard event). The game keeps severe storms in storm country, so this
   * throws (the sim only allows tornadoes in plains towns) when the world under the town is not. A storm hazard has no sky of its own: the rain of the weather already runs.
   * @param {{kind: string, town: number, data?: {hazard?: string}}} event - a sim "hazard" event
   */
  showHazard(event) {
    if (event.data?.hazard !== "tornado") return;
    const town = this.plan.towns.find(t => t.id === event.town);
    this.g.weather.stormCountry = this.stormCountryAt;
    this.g.weather.storms.stageAt("tornado", town.cx, town.cz, FUNNEL_FROM_YAW);
  }

  /**
   * Query. Whether a point is where the sim lets a tornado happen: near one of the plains towns (the sim only sends tornadoes to plains towns). The game's storm rule reads it (Weather.stormCountry).
   * @param {number} x @param {number} z @returns {boolean}
   */
  stormCountryAt = (x, z) => this.plan.towns.some(p => this.state.snap.towns[p.id].biome === "plains" && Math.hypot(p.cx - x, p.cz - z) < STORM_DISC);

  seasonPhase() { return (this.clock / (this.state?.snap.daysPerYear ?? FALLBACK_DAYS_PER_YEAR)) % 1; }

  /**
   * Query. The weather fields (rain, snow, ...) at a town at a clock time, from the game's own weather model: the weather's clock is this runtime's clock (update), so any time, past or future, can be asked and
   * the answer is the same at every speed. A forced kind (/weather, a Play-god tool) holds from the moment it was forced. Dry when weather is off.
   * @param {{id: number, cx: number, cz: number}} town @param {number} clock - game days since the world opened @returns {{rain: number, snow: number}}
   */
  weatherAt(town, clock) {
    const w = this.g.weather;
    if (!w?.active || this.weatherT0 === undefined) return DRY;
    const key = `${town.id}|${Math.floor(this.clock)}`;
    if (!this.sites.has(key)) { this.sites.set(key, w.siteAt(town.cx, town.cz, null)); if (this.sites.size > this.plan.towns.length * 4) this.sites.delete(this.sites.keys().next().value); } // 4 days of sites kept: a memo, not a limit on anything shown
    const site = this.sites.get(key);
    return w.forced ? (clock >= this.forcedSince ? w.fieldsAt(town.cx, town.cz, site) : DRY) : w.model.sample(town.cx, town.cz, {t: this.weatherT0 + clock * DAY_SECONDS, tod: timeOfDay(clock)}, site);
  }

  /** Query. The sim day the clock is at (whole days). */
  get day() { return (this.state?.snap.day ?? DEMO.years * 12); }

  /** Query. The town the player stands in or nearest to, and whether the player is inside its reach. */
  townHere() {
    const b = this.g.player.body, {town, out} = this.ground.nearTown(b.x, b.z);
    return {town, inside: out <= 0, out};
  }

  /** Query. The corner panel line (the town the player is in; the date and speed are the time control's, timeView). */
  lines() {
    const s = this.state?.snap;
    if (!s) return {where: ""};
    const {town, inside, out} = this.townHere(), t = s.towns[town.id];
    return {where: inside ? `${t.name}: ${t.stage}, ${t.pop} people` : `On the road, ${Math.round(out)} blocks from ${t.name}`};
  }

  /**
   * Query. What the time control (ui/FrontierTime.svelte) shows: the date, the speed and whether the sim is ready; null while the sim has not opened.
   * @returns {{date: string, speed: string, paused: boolean, rate: number, tod: number, year: string, god: object[]}|null}
   */
  timeView() {
    const s = this.state?.snap;
    return s ? {...dateText(calendar(s.day, s.daysPerYear), this.speed), paused: this.speed === 0, rate: this.speed, tod: this.timeOfDay(), year: yearText(this.speed, s.daysPerYear, this.g.ages.daySeconds), god: this.godList()} : null;
  }

  /** Command. Advances the clock by game time and asks the worker for the whole days that passed. */
  update(dt) {
    this.tickTimers(dt);
    if (!this.ready) return;
    this.clock += dt * this.speed / this.g.ages.daySeconds;
    if (this.g.weather.forced !== this.lastForced) { this.lastForced = this.g.weather.forced; this.forcedSince = this.clock; } // when a weather was forced, so residents answer from then, not from the look-back
    if (this.g.weather.running) { this.weatherT0 ??= this.g.weather.t - this.clock * DAY_SECONDS; this.g.weather.t = this.weatherT0 + this.clock * DAY_SECONDS; } // the weather runs on the world's clock, so a jump or a faster clock carries it along
    if (this.spellEnds !== undefined && this.clock >= this.spellEnds) { this.spellEnds = undefined; this.g.weather.set("auto"); }
    const due = Math.floor(this.clock) - this.asked; // whole days the worker has not been asked for yet
    if (due > 0) { this.asked += due; this.sim.step(due); }
    runSteps([ // one system throwing must not stop the ones after it: each failure is reported once (systems.js), the frame goes on
      ["scenes", () => this.scenes.update(dt)],
      ["births", () => this.births.update()],
      ["honours", () => this.honours.update()],
      ["racks", () => this.racks.update()],
      ["avatars", () => this.avatars.update(dt)],
      ["fishLife", () => this.fishLife.update(dt)], ["goodsShow", () => this.goodsShow.update(dt)], ["work", () => { this.work.update(dt); this.work.crew.draw(); this.work.shops.draw(); this.work.farmers.draw(); this.work.pits.crew.draw(); this.work.fishers.draw(); this.rig.sweep(); }],
      ["bandits", () => this.bandits.update()],
      ["raids", () => this.raids.update(dt)], // before the wayfarers (a journey of theirs that cannot be drawn throws; a failure no longer stops the frame, but order is kept)
      ["wayfarers", () => this.wayfarers.update(dt)],
      ["roadcrews", () => this.roadcrews.update(dt)],
      ["chat", () => this.chat.update(dt)],
      ["meet", () => this.updateMeetHint()],
      ["live", () => this.live.update()],
      ["actors", () => this.actors.update(dt)],
      ["mender", () => this.noticeMends(dt)],
      ["sitecrews", () => { if (this.state) this.sitecrews.update(dt); }],
      ["hud", () => this.hud.update(dt, this.lines())],
      ["panel", () => this.panel.update(dt)],
      ["story", () => this.story.update(dt)],
    ], this.failedSystems);
  }

  /** Command. Counts the time since the last look at the world's damage and starts the next look when it is due (mender.js). @param {number} dt real seconds */
  noticeMends(dt) {
    this.mendT = (this.mendT ?? 0) + dt;
    if (this.mendT >= MEND_NOTICE_SECONDS && this.state && !this.noticing) { this.mendT = 0; this.noticing = true; this.mender.notice().catch(e => { throw e; }).finally(() => { this.noticing = false; }); } // rethrown: a failed look is an unhandled rejection, never silent
  }

  /**
   * Command. Real blocks of a built road stretch were dug up or blown away (live.js blockChanged): tells the sim, which sets the stretch back to unbuilt, and its own road building lays it again
   * (the road crew then lays the missing blocks as that work goes). Nobody in the sim decides this; it is the road project seeing an unbuilt stretch.
   * @param {number} ri - plan road index @param {number} si - stretch index
   */
  roadDamaged(ri, si) {
    const base = this.base.roads[ri], edge = this.state.snap.edges.find(e => e.a === base.a && e.b === base.b);
    this.sim.command({kind: "damage_road", edge: edge.id, segments: [si]}).catch(err => console.error("frontier damage_road:", err));
  }

  /** Query. Time of day the sky follows (the Age manager reads it each step). */
  timeOfDay() { return timeOfDay(this.clock); }

  /**
   * Query. The dynamic lights of the Frontier: the scenes and racks (torches the guards carry, torches burning on their racks) and the flashes of festival fireworks bursts: [[x, y, z, level]], the format of game.dynamicLights.
   * @param {number[]} eye - [x, y, z] of the camera @returns {number[][]}
   */
  lights(eye) { return [...this.scenes.lights(), ...this.racks.lights(eye), ...this.avatars.sky.lights()]; }

  /** Command. Stops the worker and removes the panel. */
  dispose() {
    this.scenes.clear(); this.racks.clear(); this.raids.clear(); this.avatars.clear(); this.work.dispose(); this.rig.dispose(); this.fishLife.clear(); this.goodsShow.clear(); this.bandits.clear(); this.wayfarers.clear(); this.roadcrews.clear(); this.sitecrews.clear(); this.chat.dispose(); this.sim.dispose(); this.hud.dispose(); this.panel.dispose(); this.story.dispose();
    this.g.emit("frontier-ui", false);
    this.g.listeners.sleep = this.g.listeners.sleep.filter(f => f !== this.onSleep);
  }
}
