/**
 * Online play: one `Net` per game (`game.net`). Online there is ONE shared world, "Penguin Commons" (a fixed seed), and no server.
 * Every player keeps their own copy of its changes (log.js, kept in IndexedDB by store.js) and swaps what is missing with whoever they meet
 * (online.js). The `Net` opens the local copy, connects to the room of the player's region (transport.js), and ties the session to the game.
 *
 * Playing offline is the game as it always was; `role` is "solo" then. Online in Penguin Commons the role is "online".
 * Hosted worlds (invite.js): "host" is a player's own game opened to friends by a link (`startHosting`); "guest" is a player who opened such a link
 * (`join`) and plays the host's world. A hosted world has its own room (`host-v1-<worldId>`), no regions, and the host's time and weather (sky.js).
 *
 * Everything that changes the world goes through a few small calls, so later systems (machines, light parts) can sync the same way:
 *  - `world.onEdit(x, y, z, id)` fires for every recorded block change; `Online.localEdit` writes it to the log and sends it;
 *  - `net.applyRemote(x, y, z, id)` applies a change that came over the network without sending it back;
 *  - `net.send(type, payload, target?)` plus a `case` in `Online.handle` carry any new message type;
 *  - `net.sound(name, x, y, z)` shares a sound effect; `net.owns(x, z)` says whether this player runs the simulation at a place.
 */
import {connect, relayBlocker} from "./transport.js";
import {cleanName, FLAG, encodePose, roomName, nextRegion, regionOf, connectionText, syncText, clockTimeOfDay} from "./codec.js";
import {newWorldId, isWorldId, hostRoomName, inviteLink} from "./invite.js";
import {Joiner} from "./joiner.js";
import {ChangeLog} from "./log.js";
import {Avatars} from "./avatar.js";
import {NetStats, messageBytes} from "./stats.js";
import {Online} from "./online.js";
import {OnlineStore, newAuthor} from "./store.js";
import {registerNetCommands} from "./commands.js";
import {Bring} from "../warp/bring.js";
import {fromSaveObject, toSaveObject} from "../save.js";
import {SAMPLE_SEED} from "../demos.js";
import {blocks} from "../blocks.js";
import {soundOf} from "../combat.js";
import {GEN_MIN_H, MAX_Y} from "../constants.js";

/** The one shared world: its name and seed (the sample world, so the demo places exist in it) and what a new online player starts with. */
export const ONLINE_NAME = "Penguin Commons", ONLINE_SEED = SAMPLE_SEED;
const ONLINE_KIT = [["copper_pickaxe", 1], ["copper_hatchet", 1], ["torch", 16], ["trail_loaf", 6]];
/** Seconds between saves of the change log to IndexedDB, and between saves of the player's own state (pack, position, atlas). */
const SAVE_LOG_PERIOD_S = 5, SAVE_PROFILE_PERIOD_S = 30;
/** Seconds between checks whether the player has crossed into another region. */
const REGION_CHECK_S = 1;
/** Blocks beside a player where /tp and the Go button put you. */
const TELEPORT_OFFSET = 1.5;
/** Seconds between refreshes of the status text (it shows "last sync 2 min ago"). */
const STATUS_TICK_S = 1;

/** Name of the author of the records that were already in a world when it was opened to friends: empty and clock 0, so any later edit of a guest wins a tie. */
const SEED_AUTHOR = "";
/** Prefix of the database a guest keeps the changes of one hosted world in (store.js `OnlineStore.open(name)`). */
const GUEST_DATABASE = "penguin-voxel-guest-";

/**
 * Pure function. The name of the IndexedDB database of one hosted world on a guest's computer.
 * @example guestDatabase("AAAAAAAAAAAAAAAAAAAAAA") // "penguin-voxel-guest-AAAAAAAAAAAAAAAAAAAAAA"
 */
export const guestDatabase = id => `${GUEST_DATABASE}${id}`;

/**
 * Near-pure function (builds a new log, reads the maps). The change log of a world that is being opened to friends: every edited cell and every chest the world
 * holds, as records of clock 0 and no author.
 *
 * @param {Map<number, Map<number, number>>} edits - the world's edits: column key -> cell index -> block id
 * @param {Map<string, Array>} containers - chest name ("x,y,z") -> slots
 * @returns {ChangeLog}
 *
 * @example (() => { const log = seedLog(new Map([[5, new Map([[10, 3]])]]), new Map([["1,2,3", []]])); return [log.cellCount, log.crates.size, log.clock]; })() // [1, 1, 0]
 */
export function seedLog(edits, containers) {
  const log = new ChangeLog({author: newAuthor()});
  for (const [key, column] of edits) for (const [index, id] of column) log.merge(key, index, id, 0, SEED_AUTHOR);
  for (const [name, slots] of containers) log.mergeCrate(name, slots, 0, SEED_AUTHOR);
  log.dirty.clear(); log.dirtyCrates.clear(); // nothing is stored: the world's own save is the host's copy
  return log;
}

/** Pure function. The error of a join that the player cancelled (the UI does not show it as a failure). */
const cancelled = () => Object.assign(new Error("Joining was cancelled."), {cancelled: true});

/** Pure function. The pose bit flags of a player. */
export function poseFlags(player, hand, ridesCart = false, seated = false) {
  const b = player.body;
  return (player.sneaking ? FLAG.sneak : 0) | (player.sprinting ? FLAG.sprint : 0) | ((player.inWater || player.inLava) ? FLAG.swim : 0) | (player.flying ? FLAG.fly : 0)
    | (b.onGround ? FLAG.ground : 0) | (hand.swing > 0 ? FLAG.swing : 0) | (player.dead ? FLAG.dead : 0) | (player.gliding ? FLAG.glide : 0) | (hand.eat > 0 ? FLAG.eat : 0) | (player.mode === "spectator" ? FLAG.spectator : 0) | (player.boat ? FLAG.boat : 0) | (player.gliding && player.wing === "hang" ? FLAG.hang : 0) | (ridesCart ? FLAG.cart : 0) | (seated ? FLAG.seated : 0);
}

export class Net {
  /**
   * @param {import("../game.js").Game} game
   * @param {number} dayLength - seconds of one day, so the time of day can follow the clock
   */
  constructor(game, dayLength) {
    this.g = game; this.dayLength = dayLength;
    const params = new URLSearchParams(location.search);
    this.kind = params.get("transport") === "local" ? "local" : "relay"; // "local" is for tests: tabs of one browser
    this.relayUrls = params.get("relays")?.split(",") ?? undefined;
    this.roomTag = params.get("room") ?? ""; // for tests: a private set of rooms, so strangers and the leftovers of earlier runs do not join
    this.role = "solo"; // "solo" | "online" (Penguin Commons) | "host" | "guest"
    this.worldId = null; this.onInvite = null; this.joiner = null; this.hostName = ""; this.appVersion = "0.0.0"; // appVersion: set by the page (version.js VERSION); "0.0.0" is unknown
    this.transport = null; this.online = null; this.avatars = null; this.store = null; this.log = null; this.stats = new NetStats();
    this.selfId = null; this.region = null; this.connectId = 0; this.pending = false; this.applying = false;
    this.me = {name: "", display: "", color: "#4a78e8"};
    this.timers = []; this.regionAcc = 0; this.logAcc = 0; this.profileAcc = 0;
    this.listeners = new Set();
    this.bring = new Bring(this); // players pulling each other (warp/bring.js)
    this.state = {phase: "idle", role: "solo", text: "Not online", sync: "", error: "", relays: 0, peers: 0, synced: 0, region: "", players: [], cells: 0, link: "", hostName: "", hostHere: false};
    this.registerOnce();
    addEventListener("pagehide", () => { if (this.active && this.store) this.save(true).catch(err => this.report(err, "saving on exit")); });
  }

  /** Query. Whether this game is in any online session: Penguin Commons, hosting, or a guest. */
  get active() { return this.role !== "solo"; }
  /** Query. Whether this game is in Penguin Commons (the shared world with region rooms). */
  get commons() { return this.role === "online"; }
  /** Query. Whether this game is the host of a hosted world. */
  get hosting() { return this.role === "host"; }
  /** Query. Whether this game is a guest in someone else's world. */
  get guest() { return this.role === "guest"; }
  /** Query. Whether the time of day is not this player's to set: it follows the wall clock (Commons) or the host (guest). The host of a hosted world sets its own. */
  get timeLocked() { return this.commons || this.guest; }
  /** Query. Whether sleeping skips the night: not in a shared sky. A host with guests present cannot either (the owner picks the rule later: not approved). */
  get sleepSkips() { return !this.timeLocked && !(this.hosting && (this.online?.hiPeers().length ?? 0) > 0); }
  /** Query. The invite link of the world this game hosts, or "" when it is not hosting. */
  get link() { return this.hosting && this.worldId ? inviteLink(this.worldId) : ""; }
  /** Query. Whether the world keeps running while the local player has a menu open: online and someone else is here. */
  get running() { return this.active && (this.online?.hiPeers().length ?? 0) > 0; }

  /** Command. Calls fn(state) whenever the state changes. Returns the function that stops listening. */
  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  /** Command. Merges changes into the public state and tells the listeners (the UI). */
  set(patch) {
    Object.assign(this.state, patch);
    const o = this.online, s = this.state;
    s.role = this.role; s.link = this.link; s.hostName = this.hostName;
    s.hostHere = this.guest ? (o?.hiPeers().some(p => p.host) ?? false) : this.hosting;
    s.peers = o ? o.hiPeers().length : 0; s.synced = o ? o.synced.size : 0;
    s.players = this.players(); s.cells = this.log?.cellCount ?? 0;
    s.stats = this.statsOn() ? this.stats.rates(this.clock()) : null;
    if (!s.stats) this.stats.clear(); // the setting went off: forget what was counted
    s.text = connectionText({phase: s.phase, relays: s.relays, peers: s.peers});
    s.sync = this.active ? syncText({peers: s.peers, synced: s.synced, lastSync: o?.lastSync ?? null, now: Date.now()}) : "";
    for (const fn of this.listeners) fn(s);
  }

  /** Command. Tells the listeners something changed. */
  refresh() { this.set({}); }

  /** Command. Records a connection failure: the phase becomes "error" with the message. The world stays playable and keeps its changes; `retry` connects again. */
  fail(message) {
    console.error(`online: ${message}`);
    this.closeTransport();
    this.set({phase: "error", error: message, relays: 0});
  }

  /** Command. Reports a problem in the console and in the chat, so it is never silent. */
  report(err, context) {
    console.error(`online: problem in ${context}:`, err);
    this.say(`Online problem in ${context}: ${err.message}`, "error");
  }

  /** Command. Writes a line in the chat. System lines have no sender. */
  say(text, kind = "info") { this.g.chat.post(text, {kind}); }

  /** Command. Registers the online chat commands (once per game). */
  registerOnce() {
    if (this.commandsRegistered) return;
    this.commandsRegistered = true;
    registerNetCommands(this.g.chat.commands);
  }

  /* ---------------- starting and stopping ---------------- */

  /**
   * Command. Opens this computer's copy of the online world and returns the spec to start it with. The UI starts the world with it; the
   * session (room, avatars, sharing) begins when the game reports that the world has started. Throws, with the reason, when the copy cannot be opened.
   *
   * @param {{name: string, color: string}} player
   * @returns {Promise<object>} a Game.start spec (with `online: true`)
   */
  async prepare({name, color}) {
    if (this.active) throw new Error("already playing online");
    const cleaned = cleanName(name) || "Penguin";
    this.me = {name: cleaned, display: cleaned, color};
    this.role = "online"; this.pending = true;
    this.set({phase: "opening", error: ""});
    try {
      this.store = await OnlineStore.open();
      const {log, profile} = await this.store.load();
      this.log = log;
      const base = profile ? fromSaveObject(profile) : {mode: "survival", give: ONLINE_KIT};
      return {...base, name: ONLINE_NAME, seed: ONLINE_SEED, extras: [], edits: log.toEdits(), containers: log.toContainers(), time: clockTimeOfDay(Date.now(), this.dayLength), online: true};
    } catch (err) {
      this.role = "solo"; this.pending = false; this.store = null; this.log = null;
      this.set({phase: "error", error: err.message});
      throw err;
    }
  }

  /**
   * Command. Opens this game's world to friends: the running offline world becomes the host's world, with a link. Nothing about the world restarts. The change log is
   * seeded from what the world already holds (clock 0, no author, so every guest edit wins a tie), the session starts, and the room of the world is joined.
   * Throws, with the reason, when the world cannot be hosted (no world yet, or a world of its own such as an Age or a cube world).
   *
   * @param {{name: string, color: string, inviteId?: string}} player - inviteId: the id of this world's link from an earlier time (worlds/store.js keeps it with the world), so the same link opens it again; a new one is made when absent. The id is also the room's name and secret.
   */
  startHosting({name, color, inviteId}) {
    if (this.active) throw new Error("This game is already online.");
    const g = this.g;
    if (!g.world || g.backdrop) throw new Error("Start or open a world first, then open it to friends.");
    if (g.world.terrain?.age?.id) throw new Error("Only the main world can be opened to friends. Go back to the main world first."); // hard reason: the log holds the main world's edits only
    const cleaned = cleanName(name) || "Penguin";
    this.me = {name: cleaned, display: cleaned, color};
    if (inviteId !== undefined && !isWorldId(inviteId)) throw new Error("This world's saved link id is damaged.");
    this.role = "host"; this.worldId = inviteId ?? newWorldId(); this.hostName = cleaned;
    this.onInvite?.(this.worldId);
    this.log = seedLog(g.world.edits, g.containers);
    this.online = new Online(this, this.log);
    this.beginSession();
    this.say("Your world is open to friends. Share the link from the Online menu. Keep this page open: the world stops when it closes.");
    this.connectRoom(this.hostRoom());
  }

  /**
   * Command. Joins the hosted world of an invite link: opens this computer's copy of that world's changes, joins the host's room, waits for the host's `welcome`, and
   * returns the spec to start the world with (the UI starts it; the session goes on when the game reports the world has started). Throws with the reason when the
   * world cannot be joined (cancelled, relays out of reach, a newer host version). While it waits, `state.phase` is "joining": the host may not be online yet.
   *
   * @param {{id: string, name: string, color: string}} options - id: the world id of the link
   * @returns {Promise<object>} a Game.start spec (with `online: true`)
   */
  async join({id, name, color}) {
    if (this.active) throw new Error("already playing online");
    const blocked = this.kind === "relay" ? relayBlocker() : "";
    if (blocked) throw new Error(blocked);
    const cleaned = cleanName(name) || "Penguin";
    this.me = {name: cleaned, display: cleaned, color};
    this.role = "guest"; this.pending = true; this.worldId = id; this.hostName = "";
    this.set({phase: "opening", error: ""});
    const connectId = ++this.connectId;
    try {
      this.store = await OnlineStore.open(guestDatabase(id)); // one database per hosted world: the changes of two worlds must never mix
      const {log, profile} = await this.store.load();
      this.log = log;
      this.joiner = new Joiner(this);
      this.set({phase: "joining"});
      const transport = await connect({kind: this.kind, room: this.hostRoom(), relayUrls: this.relayUrls, handlers: this.handlers(connectId)});
      if (connectId !== this.connectId || !this.active) { transport.leave(); throw cancelled(); }
      this.transport = transport; this.selfId = transport.selfId;
      const {welcome} = await this.joiner.done;
      this.hostName = welcome.host;
      const base = profile ? fromSaveObject(profile) : {mode: welcome.mode, give: ONLINE_KIT}; // the guest's own pack and position come first (open question 2)
      return {...base, name: welcome.name, seed: welcome.seed, era: welcome.era, extras: welcome.extras, time: welcome.tod, edits: log.toEdits(), containers: log.toContainers(), online: true};
    } catch (err) {
      if (connectId === this.connectId && this.active) this.leave(); // a cancel has already left
      if (!err.cancelled) this.set({phase: "error", error: err.message});
      throw err;
    }
  }

  /** Query. The room of this game's hosted world. */
  hostRoom() { return hostRoomName(this.worldId, this.roomTag); }

  /** Command. Makes a new link for the world this game hosts: a new room, so the old link stops working and everyone must open the new one. The way to remove someone who has the link. */
  newLink() {
    if (!this.hosting) throw new Error("This game is not open to friends.");
    this.worldId = newWorldId();
    this.onInvite?.(this.worldId);
    this.say("New link made. The old link no longer works; everyone has to use the new one.");
    this.rejoin();
  }

  /** Command. Called by the game when a world has started: for an online world, begins the session. */
  worldStarted() {
    if (!this.active || !this.pending) return;
    this.pending = false;
    this.online = new Online(this, this.log);
    this.beginSession();
    if (this.guest) {
      this.say(`Joined ${this.hostName}'s world. The world fills in as the host's changes arrive.`);
      const joiner = this.joiner; this.joiner = null;
      for (const id of this.transport.peerIds()) this.online.peerJoin(id); // the players already in the room get our hi
      joiner.replay(this.online); // and we get theirs, which came before this Online existed
      this.set({phase: "live", relays: this.transport.relays()});
      return;
    }
    const b = this.g.player.body;
    this.say(`Online in ${ONLINE_NAME}. Your changes stay on this computer and spread to every player you meet.`);
    this.connectRegion(nextRegion(null, b.x, b.z));
  }

  /** Command. The parts of starting a session that every role shares: the chat name, the game patches, the world hook, the avatars and the status timer. `this.online` must exist. */
  beginSession() {
    this.g.chat.playerName = this.me.display;
    this.online.patchGame();
    this.hookWorld();
    this.ensureAvatars();
    this.timers.push(setInterval(() => this.set({relays: this.transport?.relays() ?? 0}), STATUS_TICK_S * 1000));
  }

  /** Command. Called by the game before a world is stopped. */
  worldStopped() {
    this.avatars?.clear();
    this.online?.worldStopped();
  }

  /**
   * Command. Leaves online play: saves, disconnects, and the world stays in the game as an ordinary world (the UI then starts another one).
   */
  leave() {
    if (!this.active) return;
    const store = this.store, save = store && !this.pending ? this.save(true) : Promise.resolve(); // a guest still waiting for the host has no world to save
    save.catch(err => this.report(err, "saving when leaving")).finally(() => store?.close());
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
    this.connectId++;
    this.closeTransport();
    if (this.joiner && !this.joiner.finished) this.joiner.fail(cancelled());
    this.joiner = null;
    this.online?.cleanup();
    this.unhookWorld();
    this.avatars?.clear();
    this.online = null; this.store = null; this.log = null; this.pending = false; this.role = "solo"; this.region = null; this.worldId = null; this.hostName = "";
    this.set({phase: "idle", error: "", relays: 0});
  }

  /** Command. Closes the transport if there is one. */
  closeTransport() { this.transport?.leave(); this.transport = null; }

  /** Command. Connects to the room of a region and starts swapping with whoever is there. A failure becomes the "error" phase; the world plays on. */
  connectRegion(region) {
    this.region = region;
    this.set({region});
    return this.connectRoom(roomName(region, this.roomTag));
  }

  /** Command. Connects to a room and starts swapping with whoever is there (a region room in Penguin Commons, the room of a hosted world for its host). A failure becomes the "error" phase; the world plays on. */
  async connectRoom(room) {
    const blocked = this.kind === "relay" ? relayBlocker() : "";
    if (blocked) { this.fail(blocked); return; }
    const id = ++this.connectId;
    this.set({phase: "connecting", error: ""});
    try {
      const transport = await connect({kind: this.kind, room, relayUrls: this.relayUrls, handlers: this.handlers(id)});
      if (id !== this.connectId || !this.active) { transport.leave(); return; } // left or moved on while connecting
      this.transport = transport; this.selfId = transport.selfId;
      this.set({phase: "live", relays: transport.relays()});
    } catch (err) { if (id === this.connectId) this.fail(`Could not reach the relays: ${err.message}`); else throw err; }
  }

  /**
   * Command. Joins the room again from scratch (after an error, or a dropped connection): the players are forgotten and met again, so the block changes
   * made while apart, the things, drops and creatures are swapped anew (`peerReady`). Everything this player has stays: the changes are kept locally.
   */
  retry() {
    if (!this.active || !this.online) return;
    this.say("Connecting again.");
    this.rejoin(this.commons ? this.region ?? regionOf(this.g.player.body.x, this.g.player.body.z) : undefined);
  }

  /** Command. The player has walked into another region: leave this room, join that one. */
  switchRegion(region) {
    this.say(`Entering region ${region}.`);
    this.rejoin(region);
  }

  /** Command. Leaves the room (and forgets its players), then joins the room of a region, or in a hosted world its own room again (`region` is only for Commons). */
  rejoin(region) {
    this.connectId++;
    this.closeTransport();
    this.online.forgetPeers();
    if (this.commons) this.connectRegion(region); else this.connectRoom(this.hostRoom());
  }

  /** Query. The handlers the transport calls; events of an older connection (one id behind) are ignored. Before the world has started a guest's messages go to the joiner. */
  handlers(id) {
    const current = () => id === this.connectId ? this.online ?? this.joiner : null;
    return {
      peerJoin: peer => current()?.peerJoin(peer),
      peerLeave: peer => current()?.peerLeave(peer),
      message: (peer, type, payload) => current()?.message(peer, type, payload),
      error: text => { console.error(`online: ${text}`); this.say(text, "error"); },
    };
  }

  /* ---------------- world hooks ---------------- */

  /** Command. Block changes in the world go to the log and the other players. */
  hookWorld() { this.g.world.onEdit = (x, y, z, id) => { if (!this.applying) this.online.localEdit(x, y, z, id); }; }

  /** Command. Undoes `hookWorld`. */
  unhookWorld() { if (this.g.world) this.g.world.onEdit = null; }

  /**
   * Command. Applies a block change that came over the network. Does not send it on. A column that is not loaded yet keeps it in the
   * edit list, so it shows when the column is generated. Runs the block simulation from there (the sim only schedules where this player is nearest).
   *
   * @param {number} x @param {number} y @param {number} z
   * @param {number} id - block id
   * @returns {number} the previous block id, or -1 when the column is not loaded
   */
  applyRemote(x, y, z, id) {
    if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z) || y < this.g.world.minY || y >= MAX_Y) throw new Error(`bad edit position ${x},${y},${z}`);
    if (!Number.isInteger(id) || id < 0 || id >= blocks.length) throw new Error(`bad block id ${id} in an edit at ${x},${y},${z}`);
    const w = this.g.world;
    this.applying = true;
    try {
      if (w.column(x >> 4, z >> 4)?.ready) return this.g.sim.set(x, y, z, id);
      const key = (x >> 4) * 65536 + (z >> 4), index = (y * 16 + (z & 15)) * 16 + (x & 15);
      if (!w.edits.has(key)) w.edits.set(key, new Map());
      w.edits.get(key).set(index, id);
      return -1;
    } finally { this.applying = false; }
  }

  /** Command. Plays the sound of a remote block change (breaking or placing) when it is near the player. Returns whether one played. */
  editSound(x, y, z, id, old, range) {
    const b = this.g.player.body;
    if (Math.hypot(x - b.x, z - b.z) > range || old < 0 || old === id) return false;
    if (id === 0 && old > 0) this.g.sound(`break_${soundOf(old)}`, x + 0.5, y + 0.5, z + 0.5, {volume: 0.6});
    else if (id > 0 && old === 0) this.g.sound(`place_${soundOf(id)}`, x + 0.5, y + 0.5, z + 0.5, {volume: 0.6});
    else return false;
    return true;
  }

  /* ---------------- messages ---------------- */

  /** Command. Sends a message to one player (by transport id), or to everyone in the room when no target is given. */
  send(type, payload, target) {
    if (this.statsOn()) this.stats.add("up", type, messageBytes(type, payload) * (target ? 1 : this.online?.hiPeers().length ?? 0), this.clock());
    this.transport?.send(type, payload, target);
  }

  /** Query. Whether the network readout is on (Settings), so messages are counted. */
  statsOn() { return !!this.g.settings?.netStats; }

  /** Query. Seconds, for the readout. */
  clock() { return performance.now() / 1000; }

  /** Command. Called by `Game.sound`: shares creature, gun and explosion sounds. */
  sound(name, x, y, z) { if (this.online && this.transport && x !== undefined) this.online.shareSound(name, x, y, z); }

  /** Query. Whether this player runs the simulation at a place (the nearest player does). Always true offline. */
  owns(x, z) { return this.online ? this.online.owns(x, z) : true; }

  /** Query. The local pose, ready to send. */
  localPose() {
    const g = this.g, p = g.player, b = p.body;
    const cart = g.rails?.cartFrame() ?? null; // the frame of the rail cart the player rides, so the others can draw it (rails/runtime.js)
    return encodePose({x: b.x, y: b.y, z: b.z, yaw: p.yaw, pitch: p.pitch, flags: poseFlags(p, g.hand, Boolean(cart), Boolean(p.seat || g.sleds?.riding || g.assemblies?.helm)), item: g.inventory.held?.id ?? 0, boatYaw: cart ? undefined : g.boats?.riding?.state.yaw, cart: cart ?? undefined});
  }

  /** Command. A chat line from another player: `from` is their record. */
  chatLine(from, text, kind) { this.g.chat.receive({from: from.display, text: kind === "whisper" ? `(whisper) ${text}` : text}); }

  /** Query. The avatar set, made on first use. */
  ensureAvatars() { return this.avatars ??= new Avatars(this.g); }

  /* ---------------- players ---------------- */

  /**
   * Query. Everyone online now (this player first) with the distance from here: [{id, name, color, ping, self, x, y, z, distance}] (ping in ms, null until measured).
   * A player whose position has not arrived yet has no x, y, z and a null distance.
   */
  players() {
    if (!this.active) return [];
    const b = this.g.player?.body, list = [{id: "me", name: this.me.display, color: this.me.color, self: true, x: b?.x, y: b?.y, z: b?.z, distance: 0}];
    for (const p of this.online?.hiPeers() ?? []) {
      const pose = p.pose;
      list.push({id: p.id, name: p.display, color: p.color, ping: p.ping ?? null, self: false, x: pose?.x, y: pose?.y, z: pose?.z, distance: pose && b ? Math.hypot(pose.x - b.x, pose.z - b.z) : null});
    }
    return list;
  }

  /** Query. A player by name (without case), or undefined. */
  playerByName(name) { return this.players().find(p => !p.self && p.name.toLowerCase() === name.toLowerCase()); }

  /**
   * Command. Moves the local player next to another one. Throws when the position of that player is not known yet.
   *
   * @param {{x: number, y: number, z: number, name: string}} player - from `players()`
   */
  teleportTo(player) {
    if (player.x === undefined) throw new Error(`${player.name} has not sent a position yet`);
    this.moveTo(player.x + TELEPORT_OFFSET, player.y, player.z);
  }

  /** Command. Moves the local player to a spot (standing up from a seat first); the world around the new place loads before play goes on. */
  moveTo(x, y, z) {
    const g = this.g;
    if (g.vignettes.seat) g.vignettes.stand(false);
    g.player.teleport(x, y, z);
    g.loading = true;
  }

  /**
   * Command. Moves the local player to a demo's place in the shared world. Only demos of the shared world's seed have a place here.
   *
   * @param {{seed: string, player?: {x: number, y?: number, z: number, yaw?: number, pitch?: number}}} spec - a demo spec
   */
  goToPlace(spec) {
    if (spec.seed !== (this.commons ? ONLINE_SEED : this.g.seed) || !spec.player) throw new Error("This demo is a world of its own, so it has no place online. Leave online to play it.");
    const g = this.g, p = spec.player;
    g.player.teleport(p.x, p.y ?? GEN_MIN_H - 1 /* no height given: the game settles the player on open ground */, p.z);
    g.player.yaw = p.yaw ?? g.player.yaw; g.player.pitch = p.pitch ?? g.player.pitch;
    g.needsGround = p.y === undefined; // the game finds open ground at that spot
    g.loading = true;
  }

  /* ---------------- saving ---------------- */

  /** Command. Writes the change log (and, when asked, the player's own state) to IndexedDB. */
  async save(withProfile) {
    const profile = withProfile ? toSaveObject({...this.g.snapshot(), edits: new Map(), containers: []}) : null;
    await this.store.save(this.log, profile);
  }

  /* ---------------- every frame ---------------- */

  /** Command. One frame of online work: the clock, avatars, messages, the region check and saving. */
  update(dt) {
    if (!this.active || !this.online) return;
    const g = this.g;
    if (this.commons) g.timeOfDay = clockTimeOfDay(Date.now(), this.dayLength); // every player's day is the same day; in a hosted world the host's clock rules (sky.js)
    this.ensureAvatars().update(dt);
    this.bring.update(dt);
    if (this.transport) this.online.update(dt);
    if (!this.store) return; // a host keeps nothing here: its world is saved as an ordinary world
    this.regionAcc += dt; this.logAcc += dt; this.profileAcc += dt;
    if (this.commons && this.regionAcc >= REGION_CHECK_S) {
      this.regionAcc = 0;
      const b = g.player.body, next = nextRegion(this.region, b.x, b.z);
      if (this.transport && next !== this.region) this.switchRegion(next);
    }
    if (this.profileAcc >= SAVE_PROFILE_PERIOD_S) { this.profileAcc = 0; this.logAcc = 0; this.save(true).catch(err => this.report(err, "saving your online state")); }
    else if (this.logAcc >= SAVE_LOG_PERIOD_S) { this.logAcc = 0; if (this.log.dirty.size || this.log.dirtyCrates.size) this.save(false).catch(err => this.report(err, "saving the online world")); }
  }
}
