<!-- Penguin Voxel: top bar, game canvas, overlays, dialogs, shortcut bar. -->
<script>
  import {onMount} from "svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import ShortcutBar from "../aviary/svelte/ShortcutBar.svelte";
  import CommandPalette from "../aviary/svelte/CommandPalette.svelte";
  import Ask from "../aviary/svelte/Ask.svelte";
  import {createRegistry} from "../aviary/javascript/commands.js";
  import {escapeLayer, escapeStack, escapeClosingNow, lockLost, startEscapeGuard, onEscapeFault, BACK, CARD, PAUSE, BLOCKER} from "../aviary/javascript/escape.js";
  import {ask} from "../aviary/javascript/ask.svelte.js";
  import {squares} from "../aviary/bar/squares.js";
  import {createGame, subsystemProgress} from "../game/game.js";
  import {endSession} from "../game/crashguard.js";
  import {Autosave, adoptLegacyAutosave} from "../game/budget/autosave.js";
  import {WorldStore, idbBackend} from "../game/worlds/store.js";
  import {continueLabel} from "../game/worlds/record.js";
  import {loadPlayerPrefs} from "../game/net/prefs.js";
  import {WORLD_PHASES} from "../game/loadphases.js";
  import LoadBar from "./LoadBar.svelte";
  import AgeTitle from "./AgeTitle.svelte";
  import {followLoad, BOOT_PHASES} from "./loadbar.js";
  import {DEMOS, DEMO_GROUPS} from "../game/demos.js";
  import Waypoint from "./Waypoint.svelte";
  import {menuRows, searchRows, loadDemoOrder, saveDemoOrder, loadRecentDemos, pushRecent, saveRecentDemos, ORDER_ROW} from "../game/demomenu.js";
  import SearchableDropdown from "../aviary/svelte/SearchableDropdown.svelte";
  import {rankTargets} from "../game/warp/rank.js";
  import {demoTargets} from "../game/warp/demos.js";
  import * as universeModule from "../game/universe/index.js";
  import * as multiblockModule from "../game/multiblock/define.js";
  import {toSaveObject, fromSaveObject} from "../game/save.js";
  import {VERSION} from "../version.js";
  import {parseInvite, newWorldId} from "../game/net/invite.js";
  import {saveText, openText} from "./files.js";
  import {health, onFault, startHealthWatch, reportLoadFailure, reportFault} from "../game/health.js";
  import FaultBanner from "./FaultBanner.svelte";
  import {loadErrors, errorsReport} from "../game/errorlog.js";
  import {lastReport, reportSeen} from "../game/hangwatch/index.js";
  import {headline, reportText} from "../game/hangwatch/report.js";
  import {bindingLabel, chordOf} from "../game/input.js";
  import Hud from "./Hud.svelte";
  import FrontierTime from "./FrontierTime.svelte"; // the Frontier's date, speed and time buttons (game/frontier/world/)
  import ItemTip from "./ItemTip.svelte";
  import {lookup, closeLookup} from "./itemtip.svelte.js";
  import {showInGuide, showJournal} from "./guidenav.svelte.js";
  import {planView, closePlan} from "./planview.svelte.js";
  import VgHint from "./VgHint.svelte";
  import SignHint from "./SignHint.svelte";
  import LeaveAsk from "./LeaveAsk.svelte";
  import FrontierDock from "./FrontierDock.svelte"; // the Frontier demo's name plate and story buttons (game/frontier/world/storydesk.js)
  import Captions from "./Captions.svelte"; // the overseer of the test facility (game/testlab/)
  import WeaponWheel from "./WeaponWheel.svelte";
  import ArenaBoard from "./ArenaBoard.svelte";
  import Chat from "./Chat.svelte";
  import TouchPads from "./TouchPads.svelte";
  import {DeviceWatch, padsShown} from "../game/touch/mode.js";
  import {blockPageGestures, unlockAudioOnTouch, keepAwake, releaseWhenHidden, canFullscreen, lockLandscape} from "../game/touch/session.js";
  import * as blocksModule from "../game/blocks.js";
  import * as itemsModule from "../game/items.js";
  import * as mobsModule from "../game/mobs.js";
  import * as combatModule from "../game/combat.js";
  import * as handModule from "../game/hand.js";
  import * as arrivalModule from "../game/arrival.js";
  import * as tradesModule from "../game/trades.js";
  import * as plagueModule from "../game/plague/infection.js";
  import * as audioModule from "../game/audio.js";
  const {ID} = blocksModule;
  import NetOverlay from "./NetOverlay.svelte";
  import Title from "./Title.svelte";
  import {skyLabel} from "./labels.js";
  import {uiScale} from "./scale.svelte.js";
  import {hiddenControls, squaresAcross, CORE_SQUARES, DEMOS_SQUEEZE} from "./barfit.js";

  const FAMILIES = ["loam", "nocturne", "whiteboard", "graphite", "tide", "sandstone"];
  /** The game modes in the order the top bar's mode button steps through them, with their names. */
  const MODES = [["survival", "Survival"], ["creative", "Creative"], ["spectator", "Spectator"]];
  /** Pure function. The mode after this one on the mode button. @example nextMode("creative") // "spectator" */
  const nextMode = mode => MODES[(MODES.findIndex(([id]) => id === mode) + 1) % MODES.length][0];
  /** Times of day offered in the Time menu: [label, time of day 0..1]. */
  const TIMES = [["Sunrise", 0.01], ["Noon", 0.25], ["Sunset", 0.485], ["Dusk", 0.53], ["Midnight", 0.75]];
  const params = new URLSearchParams(location.search);
  /** The world drawn behind the start screen. */
  const BACKDROP_SEED = "penguin";

  let canvas;
  let game = $state(null);
  let hud = $state(null);
  let sheet = $state(null);
  let theme = $state(params.get("theme") ?? "dark");
  let family = $state(params.get("family") ?? "loam");
  let playing = $state(false);
  let frontierOn = $state(false); // a Frontier demo is running (its runtime tells: game/frontier/world/runtime.js); the story window and its key exist only then
  /** Sound a dialog makes when it opens (null = none: the thing that opened it already made one); the others make `ui_open`. */
  const DIALOG_SOUND = {pack: "pack_open", book: "book_open", note: "page_flip", crate: null, trade: null, townboard: null, frontiertown: null, frontierstories: null, frontierperson: null, frontierstall: null, frontiersell: null, gatedial: null, elevator: null, talk: null};
  const DIALOG_SOUND_VOLUME = 0.5;
  /** Volume of the click of a button. */
  const CLICK_VOLUME = 0.5;
  /**
   * Command. The click sound of the interface: any button of the title card or a panel (not the game's canvas) ticks. A button with a pressed or checked state
   * says on or off (`ui_toggle_on`, `ui_toggle_off`: the state it is leaving decides); radio buttons and the rest tick. A button with `data-silent` makes no sound,
   * and none plays when the button's own handler made a sound. Reads the state in the capture phase, before the button's handler runs, so it is the state being left.
   */
  function uiClick(e) {
    const button = game && e.target.closest?.("button");
    if (!button || button.dataset.silent !== undefined || button.disabled) return;
    const state = button.getAttribute("role") === "radio" ? null : button.getAttribute("aria-pressed") ?? button.getAttribute("aria-checked");
    const name = state === null ? "ui_click" : state === "true" ? "ui_toggle_off" : "ui_toggle_on", heard = game.soundsPlayed;
    game.audio.startContext(); // a click is a user gesture: the first one may be the one that unlocks the sound
    setTimeout(() => { if (game.soundsPlayed === heard) game.sound(name, undefined, undefined, undefined, {volume: CLICK_VOLUME}); }, 0); // after the button's own handler: a button whose action has its own sound (slot, craft, trade, equip) keeps just that
  }
  let dialog = $state(null);          // pack | crate | settings | help | trade | online
  let talk = $state.raw(null), vgHint = $state(""), vgSearching = $state(null), signHint = $state.raw(null), leaveAsk = $state(false), meetHint = $state.raw(null);
  let palWorkRef = $state(null);
  let nameAnimalRef = $state(null), petMenuRef = $state(null), signRef = $state(null), readSignRef = $state(null), townBoardRef = $state(null), gateDialRef = $state(null), elevatorRef = $state(null), cabinetRef = $state(null), noteRef = $state(null), talkRef = $state(null), placesRef = $state(null);
  let dialogData = $state.raw({});  // raw: the crate object inside is the game's own, changed behind Svelte's back; a $state proxy would keep showing stale slots
  let dead = $state(false);
  let killedBy = $state(null);  // what killed the player (game.killedBy), for the death card
  let ready = $state(false);          // the world is loaded and waits for a click to take the mouse
  let fileError = $state("");
  /** Every world on this device (worlds/store.js), the most recently played first. The title screen's Continue opens the first. */
  const worlds = new WorldStore(idbBackend());
  let worldList = $state.raw([]);
  /** The id of the world being played in the store. null: nothing is stored for it (a guest's copy, a demo or a test link until the player changes something in it). */
  let worldId = $state(null);
  let worldsOpen = $state(false);
  /** Command. Reads the list again. */
  const loadWorlds = () => worlds.list().then(list => { worldList = list; });
  /** Command. Reports a failure of the store where the player sees it, and in the console. */
  function storeFailed(err) { fileError = err.message; game?.say(err.message); console.error(err); }
  /**
   * Command. Starts the world of a record: the game's spec from the store, the list's name.
   * @param {string} id
   * @param {boolean} [host] - open it to friends as soon as it is ready
   */
  async function playWorld(id, host = false) {
    try { const {spec} = await worlds.spec(id); worldsOpen = false; hostOnReady = host; startWorld(spec, {id}); }
    catch (err) { storeFailed(err); }
  }
  /** Set when a world was started from the list with "Open to friends": it is opened to friends once it is ready. */
  let hostOnReady = false;
  /** Command. Continue: the most recently played world. */
  const continueWorld = () => worldList[0] ? playWorld(worldList[0].id) : storeFailed(new Error("There is no saved world any more."));
  let fault = $state(null); // the update / error banner (game/health.js)
  let paletteOpen = $state(false);
  let chatOpen = $state(false), chatInitial = $state("");
  let warpOn = $state(false); // the warped-noise view (P), game/warpnoise/
  /** The settings, as a reactive copy (game.settings is a plain object): the touch pads read it. */
  let settingsView = $state.raw(null);
  /** The device in use (game/touch/mode.js): the touch pads show while it is the touch screen. */
  let device = $state("mouse");
  let stopTouch = null;
  const touchOn = $derived(!!settingsView && padsShown(settingsView.touchControls, device));
  /** A menu was closed and the game is back, waiting for a click to take the mouse again: a small "Click to resume" over the world, not the pause card. Why: a menu closed with Escape cannot lock the pointer again (Escape is not a user activation), and the pause card there read as "Escape took me back to the home menu". Cleared when the mouse is locked again, and by Escape in gameplay (which opens the pause card). */
  let backToGame = $state(false);
  /** A menu was opened from the pause card: closing it goes back to the pause card (the card is still there, under the menu), not to the game. */
  let menuFromPause = false;
  /** The pointer is locked (or drag-look is on), from the game's lock event at once. The HUD snapshot's `locked` comes up to HUD_PERIOD later, or stays stale while a menu stops the world: it flashed the pause card when the lock came back, and hid "Click to resume" after a menu closed. */
  let pointerLocked = $state(false);
  /** The cursor is free while the game runs (Tab in the Frontier, and while following a villager: game/input.js setFreeCursor): the menu commands apply as they do with the pause card. */
  let cursorFree = $state(false);
  let packRef = $state(null), crateRef = $state(null), settingsRef = $state(null), helpRef = $state(null), tradeRef = $state(null), onlineRef = $state(null), bookRef = $state(null);
  let ageTitle = $state(null); // {name, blurb, trim, key}: the card is up while this is set; the card clears it when its animation ends
  let fade = $state({on: false, seconds: 0.5, color: null}); // the cover over the view while the player links to another world (ages/manager.js); color null is the usual dark one
  /** A quiet load (the Tardis door: ages/manager.js link) shows no bar until it has taken this long (milliseconds): a world that comes up faster is only a flash. */
  const QUIET_BAR_MS = 1000;
  let quietBarDue = $state(false);
  /** The page's first bar (the files were index.html's part of it) and the bar of a world that is loading: fraction 0..1 and what loads now. */
  let boot = $state({fraction: 0, label: "Loading the game parts"}), worldLoad = $state({fraction: 0, label: "Starting the world"});
  let worldTracker = null;  // follows the world load in progress (ui/loadbar.js followLoad), null when none
  let netState = $state({phase: "idle", role: "solo", players: [], text: "", sync: "", error: "", relays: 0, peers: 0, synced: 0, region: "", cells: 0, link: "", hostName: "", hostHere: false});

  $effect(() => { Object.assign(document.documentElement.dataset, {theme, family, uiScale: String(uiScale.value)}); });

  const bindings = $derived(game ? game.settings.bindings : {});
  let windowWidth = $state(innerWidth), windowHeight = $state(innerHeight);
  /** A phone held upright (narrower than a tablet) while playing with touch: a hint to turn it sideways, until dismissed. */
  const PHONE_MAX_WIDTH = 600;  // CSS px: the widest portrait phones (the iPad portrait is 768 and up)
  let rotateHintDismissed = $state(false);
  /** The pad layout editor is on (Settings or the More sheet, "Move buttons"): the pads can be dragged and press nothing. */
  let padEdit = $state(false);
  const rotateHint = $derived(touchOn && playing && windowHeight > windowWidth && windowWidth < PHONE_MAX_WIDTH && !rotateHintDismissed);
  /** Optional top-bar controls: [name, squares], dropped in this order when the bar is wider than the window (large Interface size). */
  const optionalControls = $derived([...(hud && playing ? [["readout", 3], ["mode", 3]] : []), ["time", 3], ["family", 4], ["palette", 1], ["help", 1], ["theme", 1], ["brand", 5], ...(online ? [["online", 3]] : []), ...(hud && playing ? [["find", 3], ["warp", 3]] : [])]);  // Find and Warp go last: a phone has them in the More sheet
  const barSquares = $derived(squaresAcross(windowWidth, uiScale.value));
  /** A touch screen too narrow for the hotbar between the two thumbs' areas (sideways phone): the hotbar moves to the corner away from the buttons. Squares: the hotbar is about HOTBAR_SQUARES wide, a button block PAD_BLOCK_UNITS touch units. */
  const HOTBAR_SQUARES = 10, PAD_BLOCK_UNITS = 5;
  const hudTight = $derived(touchOn && windowWidth > windowHeight && barSquares < HOTBAR_SQUARES + 2 * PAD_BLOCK_UNITS * (settingsView?.touchSize ?? 1));
  const demosSqueezed = $derived(barSquares < CORE_SQUARES);
  const hideControl = $derived(hiddenControls(optionalControls, barSquares, demosSqueezed ? CORE_SQUARES - DEMOS_SQUEEZE : CORE_SQUARES));
  const online = $derived(netState.role !== "solo");
  const unlockedInGame = $derived(playing && hud && !hud.loading && !pointerLocked && !game.input.scripted && !dialog && !dead && !chatOpen);  // scripted (tests): input is always live; read again with each HUD
  const paused = $derived(unlockedInGame && !backToGame);
  // The modal stack (aviary/javascript/escape.js): every surface over the game is a layer, and one Escape closes only the top one. Dialogs (Modal), dropdowns and the
  // palette add their own; these are the surfaces App itself owns. A new surface must add one too (Modal does it for you); the guard started in gameLoaded reports one that did not.
  const loadingShown = $derived(playing && (!hud || hud.loading));
  const quietLoad = $derived(!!hud?.quiet);
  $effect(() => {
    if (!quietLoad) { quietBarDue = false; return; }
    const timer = setTimeout(() => { quietBarDue = true; }, QUIET_BAR_MS);
    return () => clearTimeout(timer);
  });
  const creatureCardShown = $derived(!!hud?.farm?.card);
  $effect(() => { if (chatOpen) return escapeLayer(closeChat, "chat line"); });
  $effect(() => {  // the palette holds the pointer like any menu: one Escape closes it, and its rows can be clicked
    if (!paletteOpen || !game) return;
    game.setUiOpen(true);
    return () => { if (!dialog && !chatOpen) { game.setUiOpen(false); backToGameAfterMenu(); } };  // a command that opened a dialog keeps the pointer released
  });
  $effect(() => { if (paused) return escapeLayer(backToGameAfterMenu, "pause card", PAUSE); });  // Escape on the pause card goes back to the game
  $effect(() => { if (loadingShown) return escapeLayer(null, "loading screen", BLOCKER); });  // nothing to close: Escape does nothing
  $effect(() => { if (dead) return escapeLayer(null, "death card", BLOCKER); });
  $effect(() => { if (creatureCardShown) return escapeLayer(() => { if (game.farm) game.farm.shown = null; }, "creature card", CARD); });
  // The error banner is not a layer: Escape does not close it (the owner could not read the text before it went away). Only its Close button does.

  /**
   * Command. Starts a world from a spec and shows the loading screen.
   * @param {object} spec - a Game.start spec
   * @param {{id?: string|null}} [store] - the world's id in the store; undefined: a new world, stored under a new id; null: not stored until the player changes something in it (demos and test links: nobody wants a world in the list for each demo looked at)
   */
  function startWorld(spec, {id} = {}) {
    if (!game) throw new Error("The game is still loading: start the world once it has loaded");
    if (game.net.active && !spec.online) game.net.leave(); // loading another world ends online play
    fileError = ""; dead = false; ready = false; dialog = null; chatOpen = false; backToGame = false; game.input.enabled = true;
    hud = null; worldTracker = null;  // the last HUD is the old world's: the loading bar waits for the new world's first one
    game.setUiOpen(false); // a death card or dialog of the old world sets uiOpen; without this reset the new world never goes live
    worldId = spec.online ? null : id === undefined ? newWorldId() : id;
    game.start(spec);
    playing = true;
  }

  /** Command. Opens a dialog and tells the game to release the mouse. */
  function openDialog(name, data = {}) {
    if (!playing && (name === "pack" || name === "crate" || name === "trade" || name === "townboard" || name === "gatedial" || name === "elevator" || name === "note" || name === "talk" || name === "places" || name === "locate")) return;
    if (!dialog && !chatOpen) menuFromPause = paused;
    dialogData = data; dialog = name; chatOpen = false; game.input.enabled = true; game.setUiOpen(true);
    if (menuFromPause) backToGame = false;  // setUiOpen's release told us "lock lost" while the pause card was still up: the card is what closing this menu goes back to
    const opening = name in DIALOG_SOUND ? DIALOG_SOUND[name] : "ui_open";
    if (opening) game.sound(opening, undefined, undefined, undefined, {volume: DIALOG_SOUND_VOLUME});
  }
  /** Command. The note dialog closed: if an answer of a talk opened it, the talk shows again. */
  function noteClosed() { closed(); if (game.vignettes.dialogue) game.vignettes.emitTalk(); }
  /** Command. The talk dialog closed: the talk is over. */
  function talkClosed() { game.vignettes.endTalk(); game.talks.abandon(); closed(); }
  /** Command. Opens the Places menu; with no world yet, starts the Wanderer demo (a world made for walking to places). */
  function openPlaces() { if (playing) openDialog("places"); else playDemo(DEMOS.find(d => d.id === "wanderer")); }
  /** Command. Called when a dialog has closed. */
  function closed() {
    if (dialog) game.sound(dialog === "pack" ? "pack_close" : dialog === "crate" ? "chest_close" : "ui_close", undefined, undefined, undefined, {volume: DIALOG_SOUND_VOLUME});
    dialog = null; closeLookup(); closePlan(); game.setUiOpen(false);
    if (menuFromPause) { menuFromPause = false; return; }  // opened from the pause card: the card shows again
    backToGameAfterMenu();
  }
  /** Command. Opens the chat input (T, or the slash key with a slash already typed) and releases the mouse while you type. */
  function openChat(initial) {
    chatInitial = initial; chatOpen = true; game.input.enabled = false; game.setUiOpen(true);
  }
  /** Command. Closes the chat input and gives the mouse back to the game. */
  function closeChat() {
    chatOpen = false; game.input.enabled = true; game.setUiOpen(false);
    backToGameAfterMenu();
  }
  /**
   * Command. A menu or the chat closed: back to the game. Closed by a click, the pointer is taken again at once. Closed by Escape it is not:
   * the browser uses that same Escape to give the pointer back, so a lock taken now is lost again a moment later, and that loss used to open
   * the pause screen (owner, msg 179). Then the game waits with "Click to resume".
   */
  function backToGameAfterMenu() {
    if (!playing || dead) return;
    backToGame = true;
    game.resume();  // refused during an Escape press (see gameLoaded)
  }
  /**
   * Command. The pointer lock changed. Gained: back in the game. Lost: what it means is the modal stack's to say (escape.js lockLost): while a menu is
   * open, or by the Escape press that closed one, or by the browser's Escape that closed a card: back in the game, "Click to resume". Only a loss in
   * gameplay with nothing open shows the pause screen.
   */
  function lockChanged(locked) {
    pointerLocked = locked; cursorFree = game.input.free;
    if (locked) { if (!escapeClosingNow() || game.input.free) backToGame = false; } // a free cursor (following, or Tab) needs no click to resume: nothing to wait for
    else if (lockLost() === BACK) backToGame = true;
  }
  /** Command. The dialogs are chunks of their own (the markup at the bottom loads each on first use, so the first page load does not carry them). Fetches the four used most once the world is playable, so their first opening is as quick as the next. */
  const warmDialogs = () => Promise.all([import("./Pack.svelte"), import("./Crate.svelte"), import("./Settings.svelte"), import("./Help.svelte")]);
  const closeDialog = () => { (crateRef ?? packRef ?? settingsRef ?? helpRef ?? tradeRef ?? townBoardRef ?? gateDialRef ?? elevatorRef ?? cabinetRef ?? onlineRef ?? bookRef ?? signRef ?? readSignRef ?? nameAnimalRef ?? petMenuRef ?? palWorkRef ?? noteRef ?? talkRef ?? placesRef)?.close?.(); };

  async function saveFile() {
    if (!playing) return;
    const obj = toSaveObject(game.snapshot());
    const name = `${obj.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.voxel.json`;
    const saved = await saveText(JSON.stringify(obj), name);
    if (saved) game.say(`Saved ${saved}`);
  }

  /**
   * Command. Saves the world before the page is told it is out of date (health.onStale): online play writes its own copy, a solo
   * world goes to a file by download (no picker: an automatic save has no click). Resolves to whether anything was saved.
   */
  async function saveBeforeReload() {
    if (!playing || !game?.world) return false;
    if (game.net.store) { await game.net.save(true); return true; }
    const obj = toSaveObject(game.snapshot());
    await saveText(JSON.stringify(obj), `${obj.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.voxel.json`, {picker: false});
    return true;
  }

  /**
   * Command. Opens the running world to friends. The world is stored first (it gets its place in the list), and the link id the world had is used again, so the link stays
   * with the world: it survives a reload of this page, and a fork or a copy of the world gets its own.
   * @param {{name: string, color: string}} player
   */
  async function hostWorld(player) {
    worldId ??= newWorldId();
    if (!(await game.autosave.now("host"))) throw new Error("This world cannot be stored yet. Wait for it to finish loading.");
    const {meta} = await worlds.get(worldId), id = worldId;
    game.net.onInvite = inviteId => worlds.setInvite(id, inviteId).catch(storeFailed);
    game.net.startHosting({...player, inviteId: meta.inviteId});
  }

  async function openFile() {
    fileError = "";
    const text = await openText();
    if (text === null) return;
    try { startWorld(fromSaveObject(JSON.parse(text))); }
    catch (err) { fileError = err.message; console.error(err); }
  }

  /** Command. Leaves the current world and shows the start screen. */
  function newWorld() { game.autosave.now("leave").then(loadWorlds, storeFailed); game.net.leave(); playing = false; dialog = null; chatOpen = false; backToGame = false; game.input.enabled = true; game.setUiOpen(false); hud = null; game.startBackdrop(BACKDROP_SEED); }

  function setTime(t) { if (playing) game.timeOfDay = t; }

  /** Command. Turns the warped-noise view on or off (P). A browser without float render targets is told so in the game, and the error is thrown. */
  function toggleWarp() {
    try { game.renderer.warp.setOn(!game.renderer.warp.on); } catch (err) { game.say(err.message); throw err; }  // the renderer holds the truth (tests and the panel may switch it too)
    warpOn = game.renderer.warp.on;
    game.say(warpOn ? "Warped noise on. Shift+P: options" : "Warped noise off");
  }

  /**
   * Command. Starts playing online: opens this computer's copy of the shared world, then starts it. Throws (the dialog shows why) when the copy cannot be opened.
   * @param {{name: string, color: string}} player
   */
  async function playOnline(player) {
    const spec = await game.net.prepare(player);
    game.setUiOpen(false);
    startWorld(spec);
  }

  /** The world id of the invite link this page was opened with (`#join=<id>`), or null; the Join card shows while it is set. */
  let joinId = $state(null);

  /**
   * Command. Joins the host's world of the invite link: waits for the host, then starts the world. Throws (the card shows why) when it cannot be joined.
   * @param {{name: string, color: string}} player
   */
  async function joinHosted(player) {
    const spec = await game.net.join({id: joinId, ...player});
    game.setUiOpen(false);
    joinId = null;
    history.replaceState(null, "", location.pathname + location.search); // the link is used up: a reload opens the title screen, not the join card again
    startWorld(spec);
  }

  /** Command. The Join card was closed without joining (or after joining): stops waiting for the host. */
  function cancelJoin() {
    if (!joinId) return;
    joinId = null;
    game.net.leave();
    history.replaceState(null, "", location.pathname + location.search);
  }

  /** Command. A demo: in a world of the universe it takes you to its place there (universe/index.js); otherwise offline it starts that world; online it moves you to the place in the shared world (the Warp dialog, J, reaches every place and player). */
  function playDemo(demo) {
    if (playing && !game.net.active && universeModule.placeOfDemo(demo) && universeModule.inUniverse(game)) { closed(); universeModule.playHere(game, demo).catch(err => { game.say(err.message); throw err; }); return; }
    const place = universeModule.placeOfDemo(demo);
    if (playing && game.net.active && place && universeModule.inUniverse(game) && universeModule.placeById(place).body === "home") { closed(); universeModule.goTo(game, place).then(text => game.say(text)); return; } // online: the demo's place in the shared world (no kit, no mode change)
    if (!game.net.active) { startWorld(demo.spec, {id: null}); return; }
    try { game.net.goToPlace(demo.spec); } catch (err) { game.say(err.message); }
  }

  const commands = createRegistry();
  commands.register(
    {id: "pack", label: "Pack and crafting", group: "Game", icon: "mdi:bag-personal", keys: ["E"], native: true, when: ctx => !ctx.spectator},
    {id: "items", label: "Item list", group: "Game", icon: "mdi:view-grid", keys: ["I"], run: () => openDialog("items"), enabled: ctx => ctx.playing, when: ctx => !ctx.spectator},  // every item and block, its recipes (ui/ItemList.svelte)
    {id: "warp", label: "Warped noise view", hint: "Noise", group: "View", icon: "mdi:blur", keys: ["P"], state: () => warpOn, run: toggleWarp, enabled: ctx => ctx.playing},  // the owner's noise warping on the game's motion (game/warpnoise/)
    {id: "warp-options", label: "Warped noise options", hint: false, group: "View", icon: "mdi:tune", keys: ["Shift", "P"], run: () => openDialog("warp"), enabled: ctx => ctx.playing},  // ui/WarpPanel.svelte
    {id: "mine", label: "Mine or attack", keys: ["Click"], native: true, when: ctx => !ctx.spectator},  // a spectator touches nothing (spectator.js)
    {id: "move", label: "Move", keys: ["W"], native: true},
    {id: "jump", label: "Jump", keys: ["Space"], native: true},
    {id: "fullscreen", label: "Fullscreen", keys: ["F"], native: true},
    {id: "camera", label: "Camera view", keys: ["F5"], native: true},
    {id: "photo", label: "Photo mode", keys: ["F2"], native: true},
    {id: "spectator", label: "Spectator mode", keys: ["N"], native: true},
    {id: "new", label: "New world", group: "World", icon: "mdi:earth-plus", run: () => newWorld()},
    {id: "open", label: "Open world file", group: "World", icon: "mdi:folder-open", keys: ["Mod", "O"], run: openFile, when: ctx => !ctx.locked},
    {id: "save", label: "Save world to file", group: "World", icon: "mdi:content-save", keys: ["Mod", "S"], enabled: ctx => ctx.playing, run: saveFile, when: ctx => !ctx.locked},
    {id: "frontier-stories", label: "Frontier: towns and stories", hint: "Stories", group: "World", icon: "mdi:book-open-page-variant", keys: ["Shift", "J"], run: () => openDialog("frontierstories", {tab: "towns"}), enabled: ctx => ctx.playing && frontierOn, palette: true},  // ui/FrontierStories.svelte
    {id: "frontier-cursor", label: "Frontier: free the cursor to click the panels, press again to aim", hint: "Cursor", group: "View", icon: "mdi:cursor-default", keys: ["Tab"], run: toggleCursor, enabled: ctx => ctx.playing && frontierOn, palette: true},  // game/input.js setFreeCursor
    {id: "frontier-slower", label: "Frontier: slower time (one step down the speeds, then pause)", hint: "Slower", group: "World", icon: "mdi:rewind", keys: [","], run: () => game.ages.run.stepSpeed(-1), enabled: ctx => ctx.playing && frontierOn, palette: true},  // game/frontier/world/runtime.js stepSpeed: the same steps as the time control's buttons, which cannot be clicked while the pointer is locked
    {id: "frontier-faster", label: "Frontier: faster time (one step up the speeds)", hint: "Faster", group: "World", icon: "mdi:fast-forward", keys: ["."], run: () => game.ages.run.stepSpeed(1), enabled: ctx => ctx.playing && frontierOn, palette: true},
    {id: "frontier-notes", label: "Frontier: show or hide the town name tags and the live log", hint: "Notes", group: "World", icon: "mdi:tag-off-outline", keys: ["Shift", "L"], run: () => game.ages.run.story.toggleNotes(), enabled: ctx => ctx.playing && frontierOn, palette: true},  // game/frontier/world/storydesk.js
    {id: "locate", label: "Find: guide me to a place", hint: "Find", group: "World", icon: "mdi:map-search", keys: ["O"], run: () => { if (playing) openDialog("locate"); }, enabled: ctx => ctx.playing, palette: true},
    {id: "places", label: "Warp: teleport to any place or player", hint: "Warp", group: "World", icon: "mdi:map-marker-star", keys: ["J"], run: openPlaces, palette: true},
    {id: "online", label: "Play online", group: "World", icon: "mdi:account-multiple", run: () => openDialog("online"), when: ctx => !ctx.locked},
    {id: "undermere-log", label: "Undermere: what you have found", group: "World", icon: "mdi:pencil-outline", enabled: ctx => ctx.playing, run: () => game.vast.parts.find(p => p.log).log(), palette: true}, // the discovery log (vast/undermere/runtime.js)
    {id: "settings", label: "Settings", group: "View", icon: "mdi:cog", keys: ["Mod", ","], run: () => openDialog("settings"), when: ctx => !ctx.locked},
    {id: "freeze-report", label: "Freeze report: where the game froze last time", hint: "Freeze", group: "View", icon: "mdi:snowflake-alert", run: () => showFreezeReport(true), palette: true},
    {id: "help", label: "Help and controls", group: "View", icon: "mdi:help-circle-outline", keys: ["F1"], run: () => openDialog("help"), when: ctx => !ctx.locked},
    {id: "theme", label: "Toggle light or dark", group: "View", icon: "mdi:theme-light-dark", keys: ["Mod", "Shift", "L"], state: () => theme === "dark" ? "Dark" : "Light", run: () => { theme = theme === "dark" ? "light" : "dark"; }, when: ctx => !ctx.locked},
    ...TIMES.map(([label, t]) => ({id: `time-${label}`, label: `Time: ${label}`, group: "World", icon: "mdi:weather-sunset", enabled: ctx => ctx.playing, run: () => setTime(t), palette: true})),
    ...DEMOS.map(d => ({id: `demo-${d.id}`, label: d.name, group: "Demo", icon: d.icon, run: () => playDemo(d)})),
  );
  /**
   * Command (IndexedDB, shows the banner). The report of the last freeze that the hang watchdog worker saved (hangwatch/). At start (`asked` false) it comes only for a freeze that never recovered and
   * that the player has not seen; asked for (palette "Freeze report"), it comes for any saved report, or says there is none.
   * @param {boolean} asked
   */
  async function showFreezeReport(asked) {
    const r = await lastReport();
    const errors = errorsReport(loadErrors());
    if (!r) {
      if (asked && errors) reportFault("info", "No freeze is saved in this browser. The errors the game hit are saved: copy the report and send it with your message.", errors);
      else if (asked) reportFault("info", "No freeze is saved in this browser: the game has not frozen here since the freeze watchdog was added.");
      return;
    }
    if (!asked && (r.recovered || r.seen)) return;
    reportFault(r.recovered ? "info" : "error", `${headline(r)} Report saved: copy it and send it with your message.`, errors ? `${reportText(r)}\n\n${errors}` : reportText(r));
  }
  const context = $derived({playing, locked: !!hud?.locked && !dialog && !cursorFree, spectator: hud?.mode === "spectator"});

  /** Command. The browser's context menu never opens in this app, anywhere, text fields included (the owner: "no point in time at all"). Capture phase on window: runs before everything, and the app's own right-click actions (slots, recipe lookup, place / use) still get the event. */
  const noContextMenu = e => e.preventDefault();

  /** Pure function. The phases of the page's first bar: the files (done: this script runs), the game's parts, making the game. */
  const bootPhases = started => [
    {id: "files", label: "Loading the game files", done: 1, total: 1},
    {id: "parts", label: `Loading the game parts (${subsystemProgress.done} of ${subsystemProgress.total})`, done: subsystemProgress.done, total: subsystemProgress.total},
    {id: "start", label: "Starting the game", done: started ? 1 : 0, total: 1},
  ];
  /** Pure function. A world phase as the bar's line: its label, with the count when there is more than one thing to do. */
  const phaseLine = p => p ? `${p.label}${p.total > 1 ? ` (${p.done} of ${p.total})` : ""}` : "Ready";

  // The world's bar follows the phases the HUD carries while a world loads (game/loadphases.js); the times are kept for next time.
  $effect(() => {
    const load = playing ? hud?.load : null, now = performance.now() / 1000;
    if (load) {
      worldTracker ??= followLoad(WORLD_PHASES.map(p => p.id), now);
      const s = worldTracker.update(load, now);
      worldLoad = {fraction: s.fraction, label: phaseLine(s.phase)};
    } else if (worldTracker && hud && !hud.loading) {
      worldTracker.update(WORLD_PHASES.map(p => ({...p, done: 1, total: 1})), now);  // the step that ended the load sent no phases: all done now
      worldTracker.finish(); worldTracker = null; worldLoad = {fraction: 0, label: "Starting the world"};
    }
  });

  onMount(() => {
    let unmounted = false;
    addEventListener("contextmenu", noContextMenu, {capture: true});
    addEventListener("click", uiClick, {capture: true});
    const bootTracker = followLoad(BOOT_PHASES, 0);  // from the page's start: the files phase lasted until this script ran
    let frame = 0;
    const followBoot = () => { const s = bootTracker.update(bootPhases(false), performance.now() / 1000); boot = {fraction: s.fraction, label: s.phase?.label ?? "Starting the game"}; frame = requestAnimationFrame(followBoot); };
    followBoot();
    document.getElementById("boot")?.remove();  // index.html's bar (the files): this card goes on from where it stopped
    const twoFrames = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));  // "Starting the game" is drawn before the constructor runs
    const stopHealth = startHealthWatch(), stopFaults = onFault(f => { fault = f; });
    health.onStale = saveBeforeReload;
    showFreezeReport(false);
    createGame(canvas, {onHud: h => { hud = h; }, beforeStart: twoFrames}).then(created => {
      cancelAnimationFrame(frame); bootTracker.update(bootPhases(true), performance.now() / 1000); bootTracker.finish();
      if (unmounted) { created.dispose(); return; }
      game = created; game.net.appVersion = VERSION;
      gameLoaded();
    }, err => { cancelAnimationFrame(frame); reportLoadFailure(err, "The game"); });  // a chunk that cannot be fetched (the site was replaced): the banner says so instead of "Loading the game" forever
    return () => { unmounted = true; stopHealth(); stopFaults(); health.onStale = null; removeEventListener("contextmenu", noContextMenu, {capture: true}); removeEventListener("click", uiClick, {capture: true}); removeEventListener("pagehide", pageHidden); removeEventListener("pageshow", pageShown); stopTouch?.(); game?.dispose(); };
  });

  /** Command. Wires the freshly loaded game to the UI and starts what the page address asks for (a demo, a seed, the backdrop). */
  function gameLoaded() {
    sheet = game.sheet;
    game.on("edit-pads", () => { if (touchOn && playing) padEdit = true; else game.say("Start playing with the touch pads on, then move the buttons."); });
    game.on("open-pack", () => openDialog("pack", {tab: "pack"}));
    game.on("open-notebook", () => { if (dialog && dialog !== "pack") return; showJournal("backrooms"); if (!dialog) openDialog("pack", {tab: "guide"}); }); // the Wanderer's Notebook item (interact.js gadget)
    game.on("open-guide", ({id, sign}) => { if (dialog && dialog !== "pack") return; showInGuide(id, sign); if (!dialog) openDialog("pack", {tab: "guide"}); });  // the Look closer key (interact.js lookCloser); sign: the words of a person or vehicle, for the Read button
    game.on("open-station", () => openDialog("pack", {tab: "pack"}));  // a station only changes what the crafting list can make (it reads the stations in reach)
    game.on("open-crate", c => openDialog("crate", {crate: c}));
    game.on("trade", t => openDialog("trade", t));
    game.on("frontier-ui", on => { frontierOn = on; });
    game.on("frontier-person", d => openDialog("frontierperson", d)); // right click on a resident of the Frontier demo (frontier/world/runtime.js talk)
    game.on("frontier-town", t => openDialog("frontiertown", t)); // a town of the Frontier demo (game/frontier/world/runtime.js)
    game.on("townboard", t => openDialog("townboard", t)); // the notice board of a settlement (shops/runtime.js openBoard)
    game.on("gatedial", () => openDialog("gatedial")); // the dial panel of a Gate Dialer (gates/runtime.js use)
    game.on("elevator", e => openDialog("elevator", e)); // the floor panel of a lift car's console (elevator/runtime.js openPanel)
    game.on("cabinet", c => openDialog("cabinet", c)); // an arcade cabinet: its game opens in a frame (arcade/use.js)
    game.on("book", b => openDialog("book", b)); // a linking book or a journal (ages/)
    game.on("fade", f => { fade = f; });
    game.on("age-title", t => { ageTitle = t; }); // the name card of an Age, once, when you arrive (ages/manager.js titleCard)
    game.on("lock", lockChanged);
    game.on("settings", s => { settingsView = s; });
    game.on("device", d => deviceWatch.set(d)); // the game pad became the device in use
    settingsView = game.settings;
    stopTouch = startTouch();
    game.on("vg-hint", h => { vgHint = h; });                     // quiet scenes (vignettes/): what you can do with the thing in front of you
    game.on("warp-demo", demo => { if (dialog) closed(); playDemo(demo); }); // /warp <demo name>
    game.on("open-warp", () => { if (!dialog) openDialog("places"); }); // /warp with no words
    game.on("open-locate", () => { if (!dialog) openDialog("locate"); }); // /locate with no words
    game.on("vg-searching", name => { vgSearching = name; });     // the Places search runs between frames
    game.on("pet-menu", d => openDialog("petMenu", d));              // right click on a pet with an empty hand (pets/down.js petClick)
    game.on("name-animal", d => openDialog("nameAnimal", d));      // a Name Tag was used on an animal: ask for the name (farm/care.js)
    game.on("pal-work", d => openDialog("palWork", d));            // your Buddy was right clicked with an empty hand: its job menu (buddies/workorders.js)
    game.on("meet-hint", h => { meetHint = h; });                // "Meet Name" over the crosshair when a click would open a villager's card (frontier/world/runtime.js)
    game.on("sign-hint", h => { signHint = h; });                // the "Read" prompt over a sign, a person or a vehicle with words (signs/runtime.js)
    game.on("read-sign", sign => openDialog("readsign", sign));  // the reading view of a sign (signs/runtime.js)
    game.on("edit-sign", sign => openDialog("sign", sign));       // a sign was used: write its text (signals/decor.js)
    game.on("vg-note", n => openDialog("note", n));               // a note read in the world
    game.on("vg-talk", t => {                                     // a talk: opened, updated after each choice, closed when it ends
      if (t === null) { if (dialog === "talk") talkRef?.close(); return; }
      if (dialog === "note") return;                              // a note was opened by this answer; the talk comes back when it closes
      talk = t; if (dialog !== "talk") openDialog("talk", t);
    });
    game.on("net-world", spec => startWorld(spec)); // a joiner has the host's world: start it
    // the autosave: the solo world every minute, when the page goes to the background and when the memory governor asks (budget/autosave.js); the title screen offers it back
    game.autosave = new Autosave(worlds, () => {
      if (!playing || !game.world || game.loading || game.net.store) return null;
      const save = toSaveObject(game.snapshot());
      if (worldId === null) { if (!save.edits.length) return null; worldId = newWorldId(); } // a demo gets a place in the list when the player changes it
      return {id: worldId, save, text: JSON.stringify(save)};
    });
    game.autosave.start();
    worlds.restoreFolder().catch(storeFailed);
    adoptLegacyAutosave(worlds).then(loadWorlds, storeFailed);
    game.net.subscribe(s => { netState = {...s, players: [...s.players]}; });
    game.on("die", () => { dead = true; killedBy = game.killedBy; game.setUiOpen(true); });
    game.on("ready", () => {
      ready = true; warmDialogs(); if (params.get("scripted")) game.input.scripted = true;
      if (hostOnReady) { hostOnReady = false; const prefs = loadPlayerPrefs(); hostWorld({name: prefs.name, color: prefs.color}).then(() => openDialog("online"), storeFailed); }
    });
    commands.listen(() => context);
    startEscapeGuard(() => game.uiOpen);  // reports a surface that took the pointer without joining the modal stack
    onEscapeFault(text => reportFault("error", text));
    const canCapture = game.input.canCapture;
    game.input.canCapture = () => canCapture() && !escapeClosingNow();  // the browser takes back a lock taken during the Escape press that closed something: so nothing takes one then
    addEventListener("pagehide", pageHidden); // after net.js's pagehide listener: see pageHidden
    addEventListener("pageshow", pageShown);
    // `modules`: the game's own module instances, for the browser tests. A test that import()s a module by its URL gets a second copy of it under the dev server
    // (a module edited since the server started is served as `file.js?t=...`), and a second copy of doors/register.js throws `duplicate multiblock kind`.
    window.__voxel = {game, startWorld, worlds, openDialog, ask, escapeStack, DEMOS, ID, modules: {multiblock: multiblockModule, blocks: blocksModule, items: itemsModule, mobs: mobsModule, save: {toSaveObject, fromSaveObject}, combat: combatModule, hand: handModule, arrival: arrivalModule, trades: tradesModule, plague: plagueModule, universe: universeModule, audio: audioModule, health}};
    const demo = params.get("demo"), seed = params.get("seed"), known = demo && DEMOS.find(d => d.id === demo);
    if (demo && !known) fileError = `There is no demo called "${demo}". Pick one from the Demos menu.`; // a mistyped or old link: say so on the title screen
    if (known) startWorld(known.spec, {id: null});
    else if (seed) startWorld({name: "Test world", seed, era: Number(params.get("era") ?? 1), mode: params.get("mode") ?? "survival"}, {id: null}); // era: a test link asks for the world era it wants (world/era.js); no era is an old world
    else if (params.get("backdrop") !== "off") game.startBackdrop(BACKDROP_SEED);  // off: a still start screen, for the UI checks (a software renderer draws the world too slowly)
    try { joinId = parseInvite(location.hash); } catch (err) { fileError = err.message; } // an invite link: the Join card; a damaged one says so on the title screen
    if (params.get("view") && game.world) openDialog(params.get("view"));
    else if (params.get("view") === "settings" || params.get("view") === "help") openDialog(params.get("view"));
    if (params.get("scripted")) game.input.scripted = true;
  }

  /** What to start again if the page comes back from the back/forward cache: a world's save text, "title", or null (nothing). */
  let resumeAs = null, resumeId = null;

  /**
   * Command. The page goes into the back/forward cache (pagehide, persisted): stops the world, which terminates every worker (world, far
   * land, light, assembly meshers). Why: a page in that cache stays alive, frozen, in the same renderer process, and so do its workers and
   * their heaps. The next page, often this game again (a demo link, the hub and back), starts its own workers in that process, and all of
   * them share the process's one JavaScript heap of about 4 GiB (world.js TAB_HEAP_MIB). Measured on 64 cores (agents/.scratchpad/
   * voxel23fix/navmem.cjs): title screen, then a demo in the same tab gave 46 worker threads in one renderer and "V8 javascript OOM" 4.8 s
   * after the navigation. A page that is unloaded (not persisted: a reload, the cache off) is left alone: the browser ended its 23 workers
   * within 250 ms, long before the next page starts its own, and stopping the world first would delay the next page by 20 to 135 ms.
   * Runs after net.js's own pagehide listener (added when the game was made), which saves online play from the live world first.
   */
  function pageHidden(e) {
    resumeAs = null;
    endSession(sessionStorage); // closing the page is not a crash (crashguard.js)
    if (!e.persisted || !game.world) return;
    try { resumeAs = playing && !game.net.store ? JSON.stringify(toSaveObject(game.snapshot())) : "title"; resumeId = worldId; }
    finally { game.stopWorld(); }  // the workers go even if the snapshot throws (the error still shows)
  }

  /** Command. The page came back from the back/forward cache (pageshow, persisted): starts again what pageHidden stopped. A world comes back as its save file would keep it; online play, whose connections are gone, comes back to the title screen. */
  function pageShown(e) {
    if (!e.persisted || resumeAs === null) return;
    const saved = resumeAs; resumeAs = null;
    if (saved === "title") newWorld(); else startWorld(fromSaveObject(JSON.parse(saved)), {id: resumeId});
  }

  function respawn() { game.respawn(); dead = false; game.setUiOpen(false); game.resume(); }

  /** Pure function. Whether a key press opens the chat: the chat key, or the slash key. @example chatPrefill({code: "KeyT", key: "t"}, "KeyT") // "" */
  const chatPrefill = (e, chatKey) => e.key === "/" ? "/" : e.code === chatKey ? "" : null;

  /** Command. Enters or leaves fullscreen (needs a key press or click; a refusal is said in the game and thrown). */
  function toggleFullscreen() {
    if (document.fullscreenElement) { document.exitFullscreen(); return; }
    if (!canFullscreen()) { game?.say("This browser has no fullscreen. On an iPhone use Share, then Add to Home Screen."); return; }
    const el = document.documentElement;
    Promise.resolve((el.requestFullscreen ?? el.webkitRequestFullscreen).call(el))  // older Safari's call returns nothing, not a promise
      .then(() => touchOn ? lockLandscape().catch(err => { game?.say(`The screen could not be kept sideways: ${err.message}`); console.warn(err); }) : undefined)
      .catch(err => { game?.say(`Fullscreen refused: ${err.message}`); throw err; });
  }

  let awakeUpdate = null, deviceWatch = null;
  /** Command. Starts what the touch pads need around the game: the device watch, no page zoom, sound on the first tap, a screen that stays on, letting go when the page is hidden. Returns the stopper. */
  function startTouch() {
    const watch = deviceWatch = new DeviceWatch(d => { device = d; });
    device = watch.device;
    const awake = keepAwake(() => touchOn && playing && pointerLocked);
    awakeUpdate = awake.update;
    const stops = [blockPageGestures(), unlockAudioOnTouch(game), releaseWhenHidden(game), () => watch.dispose(), awake.stop];
    return () => stops.forEach(stop => stop());
  }
  $effect(() => { if (game) game.input.touchMode = touchOn || device === "gamepad"; });
  $effect(() => { document.documentElement.classList.toggle("touch-ui", touchOn); });  // the item windows show their touch helpers (voxel.css .touch-only)
  $effect(() => { if (game && !touchOn && device !== "gamepad" && game.input.touchLive) game.input.release(); });  // the player picked up a mouse: the pads go, the game waits for a click (a game pad keeps the game running)
  $effect(() => { void [touchOn, playing, pointerLocked]; awakeUpdate?.(); });
  /** Command. A tile of the touch "More" sheet that opens one of the app's own panels (ui/Actions.svelte). */
  function touchSpecial(name) {
    if (name === "places") openPlaces();
    else if (name === "locate") openDialog("locate");
    else if (name === "items") openDialog("items");
    else if (name === "noise") toggleWarp();
    else if (name === "fullscreen") toggleFullscreen();
    else if (name === "palette") paletteOpen = true;
    else if (name === "layout") game.emit("edit-pads");
    else throw new Error(`Unknown touch sheet tile "${name}"`);
  }

  function onkey(e) {
    // Escape reaches here only with no layer open (the Escape stack takes it first): gameplay goes to the pause card. A locked pointer
    // never gets here (the browser takes that Escape to unlock it, and the lock loss shows the pause card); this is the "Click to resume" state.
    if (e.key === "Escape" && unlockedInGame && backToGame) { e.preventDefault(); backToGame = false; return; }
    if (e.code === bindings.fullscreen && !e.repeat && chordOf(e) === "" && e.target.tagName !== "INPUT" && !dialog && !chatOpen && !paletteOpen) { e.preventDefault(); toggleFullscreen(); return; }
    const prefill = chatPrefill(e, bindings.chat);
    if (prefill !== null && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === "/" || !e.shiftKey) && e.target.tagName !== "INPUT" && playing && hud?.locked && !hud.loading && !dialog && !dead && !chatOpen && !paletteOpen) {
      e.preventDefault(); openChat(prefill); return;
    }
    if ((dialog === "pack" || dialog === "crate") && game && e.code === bindings.inventory && !e.repeat && chordOf(e) === "" && e.target.tagName !== "INPUT") { e.preventDefault(); closeDialog(); }
  }
  /** Command. Tab in the Frontier: the cursor is freed (the game goes on, the panels and buttons can be clicked, a drag on the view turns it) or taken back for aiming. While following a villager it stays free. */
  function toggleCursor() {
    if (game.ages.run.story.follow.active) { game.say("The cursor stays free while you follow someone. Esc leaves."); return; }
    game.input.setFreeCursor(!game.input.freeWanted);
  }
  /** The Demos menu: newest demo first by default, or under the sections of demos.js DEMO_GROUPS (game/demomenu.js); the choice is saved in this browser. */
  let demoOrder = $state(loadDemoOrder());
  let recentDemos = $state(loadRecentDemos());
  const demoItems = $derived(menuRows(DEMO_GROUPS, demoOrder, recentDemos));
  const demoSearchTargets = demoTargets(DEMO_GROUPS, []);  // every demo as a Warp target: the menu's search ranks them like the Warp dialog does
  const searchDemoRows = (rows, query) => searchRows(rows, query, rankTargets, demoSearchTargets);
  /** Command. A pick in the Demos menu: Warp, Play online, the order switch, or a demo. */
  function demoAction(id) {
    if (id === "online") openDialog("online");
    else if (id === "places") openPlaces();
    else if (id === ORDER_ROW) { demoOrder = demoOrder === "date" ? "group" : "date"; saveDemoOrder(demoOrder); }
    else { recentDemos = pushRecent(recentDemos, id); saveRecentDemos(recentDemos); playDemo(DEMOS.find(d => d.id === id)); }
  }
  const worldItems = $derived([{value: "new", label: "New world"}, {value: "open", label: "Open file"}, {value: "save", label: "Save to file"}, {value: "respawn", label: "Back to spawn"},
    {value: "online", label: online ? "Online and players" : "Play online"}]);
  function worldAction(v) {
    if (v === "new") newWorld();
    else if (v === "open") openFile();
    else if (v === "save") saveFile();
    else if (v === "respawn" && playing) game.respawn();
    else if (v === "online") openDialog("online");
  }
</script>

<svelte:window onkeydown={onkey} bind:innerWidth={windowWidth} bind:innerHeight={windowHeight} />

<div class="app" class:photo={!!hud?.photo} class:touch={touchOn} class:hud-tight={hudTight} class:touch-left={settingsView?.touchHand === "left"}>
  <div class="theme-toolbar" aria-label="App bar">
    <button class="icon-button theme-control" type="button" aria-label="Penguin Suite" title="Penguin Suite: leave the game (it asks first)" onclick={() => { leaveAsk = true; }}><iconify-icon icon="mdi:penguin"></iconify-icon></button>
    {#if !hideControl.has("brand")}<span class="bar-label brand joined-control sq-5">Penguin Voxel</span>{/if}
    <div class="bar-slot sq-3 world-slot"><Dropdown items={worldItems} value={undefined} ariaLabel="World menu" onchange={worldAction}>
      {#snippet trigger()}<span class="dd-trigger-label">World</span><iconify-icon icon="mdi:chevron-down"></iconify-icon>{/snippet}</Dropdown></div>
    <div class={["bar-slot demos-slot", demosSqueezed ? "sq-3" : "sq-5"]}><SearchableDropdown items={demoItems} value={undefined} label="Demos menu" searchPlaceholder="Find a demo..." filter={searchDemoRows} widen={2} onchange={demoAction}>
      {#snippet item(it)}{#if it.kind === "label"}<span class="demo-label"><iconify-icon icon={it.icon}></iconify-icon>{it.label}</span>{:else}<span class="demo-row"><span class="demo-name">{#if it.icon}<iconify-icon icon={it.icon}></iconify-icon>{/if}<span class="demo-text">{it.label}</span></span>{#if it.day}<span class="demo-day">{it.day}</span>{/if}</span>{/if}{/snippet}
      {#snippet trigger()}<span class="dd-trigger-label">Demos</span><iconify-icon icon="mdi:chevron-down"></iconify-icon>{/snippet}</SearchableDropdown></div>
    {#if hud && playing && !hideControl.has("find")}<button class="theme-control sq-3" type="button" aria-label="Find a place and be guided" title="Find: a marker guides you on foot (O)" onclick={() => openDialog("locate")}><iconify-icon icon="mdi:map-search"></iconify-icon>Find</button>{/if}
    {#if hud && playing && !hideControl.has("warp")}<button class="theme-control sq-3" type="button" aria-label="Warp to a place or player" title="Warp: go to any place or player (J)" onclick={openPlaces}><iconify-icon icon="mdi:map-marker-star"></iconify-icon>Warp</button>{/if}
    {#if !hideControl.has("time")}<div class="bar-slot sq-3"><Dropdown items={TIMES.map(([label, t]) => ({value: t, label}))} value={undefined} ariaLabel="Time menu" onchange={setTime}>
      {#snippet trigger()}<span class="dd-trigger-label">Time</span><iconify-icon icon="mdi:chevron-down"></iconify-icon>{/snippet}</Dropdown></div>{/if}
    {#if hud && playing}
      {#if !hideControl.has("mode")}<button class="theme-control sq-3" type="button" aria-label="Game mode" title="Game mode: click for the next one" onclick={() => game.setMode(nextMode(hud.mode))}>{MODES.find(([id]) => id === hud.mode)?.[1] ?? hud.mode}</button>{/if}
      {#if online && !hideControl.has("online")}<button class="theme-control sq-3" type="button" aria-label="Online players" title={netState.text} onclick={() => openDialog("online")}><iconify-icon icon="mdi:account-multiple"></iconify-icon>{netState.players.length}</button>{/if}
      {#if !hideControl.has("readout") && !frontierOn}<span class="bar-readout joined-control" use:squares={{min: 3}} role="status">{skyLabel(hud.time)}</span>{/if}
    {/if}
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Settings" title="Settings" onclick={() => openDialog("settings")}><iconify-icon icon="mdi:cog"></iconify-icon></button>
    {#if !hideControl.has("help")}<button class="icon-button theme-control" type="button" aria-label="Help" title="Help and controls (F1)" onclick={() => openDialog("help")}><iconify-icon icon="mdi:help-circle-outline"></iconify-icon></button>{/if}
    {#if !hideControl.has("palette")}<button class="icon-button theme-control" type="button" aria-label="Command palette" title="Command palette: every command by name" onclick={() => paletteOpen = true}><iconify-icon icon="mdi:console-line"></iconify-icon></button>{/if}
    {#if !hideControl.has("family")}<div class="bar-slot sq-4"><Dropdown items={FAMILIES.map(value => ({value, label: value}))} value={family} ariaLabel="Colour family" onchange={v => family = v} /></div>{/if}
    {#if !hideControl.has("theme")}<button class="icon-button theme-control" type="button" aria-label={theme === "dark" ? "Light mode" : "Dark mode"} title={theme === "dark" ? "Switch to the light theme" : "Switch to the dark theme"} onclick={() => theme = theme === "dark" ? "light" : "dark"}><iconify-icon icon={theme === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>{/if}
  </div>

  <main class="stage">
    <canvas bind:this={canvas} aria-label="Game view"></canvas>
    <div class="age-fade" class:on={fade.on} style:transition-duration={`${fade.seconds}s`} style:background={fade.color}></div>
    {#if ageTitle}{#key ageTitle.key}<AgeTitle card={ageTitle} ondone={() => { ageTitle = null; }} />{/key}{/if}
    {#if touchOn && playing && hud && !hud.loading && !dead && pointerLocked}<TouchPads {game} {hud} settings={settingsView} editing={padEdit} ondone={() => { padEdit = false; }} onmenu={() => game.input.release()} onactions={() => openDialog("actions")} onchat={() => openChat("")} onpack={() => game.emit("open-pack")} />{/if}
    {#if rotateHint && hud && !hud.loading && !dialog}<div class="rotate-hint" role="status"><iconify-icon icon="mdi:phone-rotate-landscape"></iconify-icon><span>Turn the phone sideways for more room.</span><button class="icon-button theme-control" type="button" aria-label="Dismiss" onclick={() => rotateHintDismissed = true}><iconify-icon icon="mdi:close"></iconify-icon></button></div>{/if}
    {#if playing && hud && !hud.loading && sheet}<Hud {hud} {sheet} hideReadout={frontierOn} reloadKey={bindingLabel(bindings.sprint ?? "KeyR")} onselect={i => { game.inventory.selected = i; }} oncopyreport={() => game.copyPerfReport()} onsavereport={() => game.savePerfReport()} />{/if}
    {#if playing && hud && !hud.loading && !hud.photo}<Waypoint {game} />{/if}
    {#if playing && hud && !hud.loading && !hud.photo}<FrontierTime {game} />{/if}
    {#if playing && hud && !hud.loading && !hud.photo}<VgHint hint={vgHint} searching={vgSearching} />{#if !dialog}<SignHint hint={meetHint ?? signHint} />{/if}{/if}
    {#if playing && hud && !hud.loading && !hud.photo}<Captions {game} />{/if}
    {#if playing && hud && !hud.loading && !hud.photo && !dialog}<FrontierDock {game} onopen={(tab, data) => openDialog("frontierstories", {tab, ...data})} onbuy={id => openDialog("frontierstall", {id})} />{/if}
    {#if playing && hud && !hud.loading && hud.wheel && sheet}<WeaponWheel wheel={hud.wheel} {sheet} />{/if}
    {#if playing && hud && !hud.loading && hud.arena}<ArenaBoard arena={hud.arena} />{/if}
    {#if playing && hud && !hud.loading && !hud.photo}<NetOverlay net={netState} />{/if}
    {#if playing && hud && !hud.loading}<Chat {game} open={chatOpen} initial={chatInitial} onclose={closeChat} />{/if}

    {#if !playing && !game}
      <div class="overlay scrim"><LoadBar title="Loading the game" fraction={boot.fraction} label={boot.label} /></div>
    {:else if !playing}
      <Title onstart={spec => startWorld(spec)} ondemo={spec => startWorld(spec, {id: null})} onopen={openFile} oncontinue={continueWorld} onworlds={() => { loadWorlds(); worldsOpen = true; }} continueText={worldList[0] ? continueLabel(worldList[0], Date.now()) : ""} ononline={() => openDialog("online")} error={fileError} />
    {:else if !hud || hud.loading}
      {#if !quietLoad || quietBarDue}<div class="overlay scrim"><LoadBar title="Loading the world" fraction={worldLoad.fraction} label={worldLoad.label} /></div>{/if}
    {:else if dead}
      <div class="overlay scrim"><section class="card" aria-label="You died"><div class="card-body"><h2>{killedBy ? `Killed by ${killedBy}` : "You died"}</h2><p>Your pack is safe. You wake at your spawn point.</p><div class="joined-controls"><button class="theme-control bar-primary sq-3" type="button" onclick={respawn}>Respawn</button></div></div></section></div>
    {:else if unlockedInGame && backToGame}
      <div class="resume-hint" role="status">{hud.lockNote ?? "Click to resume"}</div>
    {:else if paused}
      <div class="overlay scrim" role="presentation" onclick={e => { if (e.target === e.currentTarget) game.resume(); }}>
        <section class="card" aria-label="Paused"><div class="card-body" role="presentation" onclick={e => { if (!e.target.closest("button")) game.resume(); }}>
          <h2>{ready ? "Ready" : "Paused"}</h2>
          <p>{touchOn ? "Tap anywhere" : "Click anywhere"}, or press Play, to {ready ? "start" : "continue"}. {touchOn ? "The Pack button" : bindingLabel(bindings.inventory ?? "KeyE")} opens the pack.</p>
          {#if hud.lockNote}<p class="note">{hud.lockNote}</p>{/if}
          <div class="tiles">
            <div class="joined-controls"><button class="theme-control tile" type="button" onclick={() => game.resume()}><iconify-icon icon="mdi:play"></iconify-icon><span class="tile-name">Play</span></button></div>
            <div class="joined-controls"><button class="theme-control tile" type="button" onclick={() => openDialog("settings")}><iconify-icon icon="mdi:cog"></iconify-icon><span class="tile-name">Settings</span></button></div>
            <div class="joined-controls"><button class="theme-control tile" type="button" onclick={() => openDialog("help")}><iconify-icon icon="mdi:help-circle-outline"></iconify-icon><span class="tile-name">Help</span></button></div>
            <div class="joined-controls"><button class="theme-control tile" type="button" onclick={saveFile}><iconify-icon icon="mdi:content-save"></iconify-icon><span class="tile-name">Save</span></button></div>
          </div>
        </div></section>
      </div>
    {/if}
  </main>

  {#if !hud?.photo && !touchOn && windowWidth >= PHONE_MAX_WIDTH}<ShortcutBar {commands} {context} />{/if}  <!-- keyboard hints: not on a touch screen, and not in a phone-wide window (they took two fifths of its height) -->
</div>

<!-- Each dialog is a chunk of its own, fetched when it first opens (warmDialogs fetches the common ones once the world is playable). -->
{#if dialog === "pack" && game && sheet}{#await import("./Pack.svelte") then {default: Pack}}<Pack bind:this={packRef} {game} {sheet} startTab={dialogData.tab} onclose={closed} />{/await}{/if}
{#if dialog === "crate" && game && sheet}{#await import("./Crate.svelte") then {default: Crate}}<Crate bind:this={crateRef} {game} {sheet} crate={dialogData.crate} onclose={closed} />{/await}{/if}
{#if dialog === "actions" && game && hud}{#await import("./Actions.svelte") then {default: Actions}}<Actions {game} {hud} onclose={closed} onspecial={touchSpecial} />{/await}{/if}
{#if dialog === "settings" && game}{#await import("./Settings.svelte") then {default: Settings}}<Settings bind:this={settingsRef} {game} onclose={closed} />{/await}{/if}
{#if dialog === "help" && game}{#await import("./Help.svelte") then {default: Help}}<Help bind:this={helpRef} {bindings} onclose={closed} />{/await}{/if}
{#if joinId && game}{#await import("./Join.svelte") then {default: Join}}<Join net={netState} onjoin={joinHosted} oncancel={cancelJoin} />{/await}{/if}
{#if worldsOpen}{#await import("./Worlds.svelte") then {default: Worlds}}<Worlds store={worlds} onclose={() => { worldsOpen = false; loadWorlds(); }} onplay={id => playWorld(id)} onhost={id => playWorld(id, true)} />{/await}{/if}
{#if dialog === "online" && game}{#await import("./Online.svelte") then {default: Online}}<Online bind:this={onlineRef} {game} net={netState} {playing} worldName={worldId ? worldList.find(w => w.id === worldId)?.name ?? "" : ""} onclose={closed} onplay={playOnline} onhost={hostWorld} onleave={newWorld} />{/await}{/if}
{#if dialog === "book" && game && dialogData.tome}{#await import("./Tome.svelte") then {default: Tome}}<Tome bind:this={bookRef} {game} id={dialogData.tome} onclose={closed} />{/await}{:else if dialog === "book" && game}{#await import("./Book.svelte") then {default: Book}}<Book bind:this={bookRef} {game} id={dialogData.id} lectern={dialogData.lectern} note={dialogData.note} onclose={closed} />{/await}{/if}
{#if dialog === "trade" && game && sheet}{#await import("./Trade.svelte") then {default: Trade}}<Trade bind:this={tradeRef} {game} {sheet} offers={dialogData.offers} shop={dialogData.shop} card={dialogData.card} readables={dialogData.readables} ontalk={dialogData.talkWith ? () => game.talks.open(dialogData.talkWith) : null} onclose={closed} />{/await}{/if}
{#if dialog === "townboard" && game}{#await import("./TownBoard.svelte") then {default: TownBoard}}<TownBoard bind:this={townBoardRef} {game} boardId={dialogData.id} onclose={closed} />{/await}{/if}
{#if leaveAsk}<LeaveAsk href="../" onclose={() => { leaveAsk = false; }} />{/if}
{#if dialog === "frontiertown" && game}{#await import("./FrontierTown.svelte") then {default: FrontierTown}}<FrontierTown game={game} townId={dialogData.town} tab={dialogData.tab} onclose={closed} />{/await}{/if}
{#if dialog === "frontierstories" && game}{#await import("./FrontierStories.svelte") then {default: FrontierStories}}<FrontierStories {game} tab={dialogData.tab} person={dialogData.person} town={dialogData.town} onclose={closed} />{/await}{/if}
{#if dialog === "frontierperson" && game}{#await import("./FrontierPerson.svelte") then {default: FrontierPerson}}<FrontierPerson {game} data={dialogData} onclose={closed} onstory={id => openDialog("frontierstories", {tab: "person", person: id})} onbuy={id => openDialog("frontierstall", {id})} onsell={id => openDialog("frontiersell", {id})} />{/await}{/if}
{#if dialog === "frontierstall" && game}{#await import("./FrontierStall.svelte") then {default: FrontierStall}}<FrontierStall {game} data={dialogData} onclose={closed} />{/await}{/if}
{#if dialog === "frontiersell" && game}{#await import("./FrontierSell.svelte") then {default: FrontierSell}}<FrontierSell {game} data={dialogData} onclose={closed} />{/await}{/if}
{#if dialog === "gatedial" && game}{#await import("./GateDial.svelte") then {default: GateDial}}<GateDial bind:this={gateDialRef} {game} onclose={closed} />{/await}{/if}
{#if dialog === "elevator" && game}{#await import("./Elevator.svelte") then {default: Elevator}}<Elevator bind:this={elevatorRef} floors={dialogData.floors} pick={dialogData.pick} onclose={closed} />{/await}{/if}
{#if dialog === "cabinet" && game}{#await import("./Cabinet.svelte") then {default: Cabinet}}<Cabinet bind:this={cabinetRef} cabinet={dialogData} onclose={closed} />{/await}{/if}
{#if dialog === "readsign" && game}{#await import("./SignReader.svelte") then {default: SignReader}}<SignReader bind:this={readSignRef} {game} sign={dialogData} onclose={closed} onedit={edit => openDialog("sign", {...edit, lines: game.signals.decor.getSignText(edit.x, edit.y, edit.z).lines})} />{/await}{/if}
{#if dialog === "sign" && game}{#await import("./Sign.svelte") then {default: Sign}}<Sign bind:this={signRef} {game} sign={dialogData} onclose={closed} />{/await}{/if}
{#if dialog === "petMenu" && game}{#await import("./PetMenu.svelte") then {default: PetMenu}}<PetMenu bind:this={petMenuRef} {game} mob={dialogData.mob} onclose={closed} />{/await}{/if}
{#if dialog === "nameAnimal" && game}{#await import("./NameAnimal.svelte") then {default: NameAnimal}}<NameAnimal bind:this={nameAnimalRef} {game} mob={dialogData.mob} onclose={closed} />{/await}{/if}
{#if dialog === "palWork" && game}{#await import("./PalWork.svelte") then {default: PalWork}}<PalWork bind:this={palWorkRef} {game} mob={dialogData.mob} onclose={closed} />{/await}{/if}
{#if dialog === "note" && game}{#await import("./Note.svelte") then {default: Note}}<Note bind:this={noteRef} {game} note={dialogData} onclose={noteClosed} />{/await}{/if}
{#if dialog === "talk" && game}{#await import("./Talk.svelte") then {default: Talk}}<Talk bind:this={talkRef} {talk} onpick={i => game.talks.active ? game.talks.choose(i) : game.vignettes.choose(i)} onclose={talkClosed} />{/await}{/if}
{#if dialog === "items" && game && sheet}{#await import("./ItemList.svelte") then {default: ItemList}}<ItemList {game} {sheet} onclose={closed} />{/await}{/if}
{#if dialog === "warp" && game}{#await import("./WarpPanel.svelte") then {default: WarpPanel}}<WarpPanel {game} on={warpOn} ontoggle={toggleWarp} onclose={closed} />{/await}{/if}
{#if dialog === "locate" && game}{#await import("./Locate.svelte") then {default: Locate}}<Locate {game} onclose={closed} />{/await}{/if}
{#if dialog === "places" && game}{#await import("./Places.svelte") then {default: Places}}<Places bind:this={placesRef} {game} searching={vgSearching} onclose={closed} onDemo={playDemo} />{/await}{/if}
{#if lookup.id && sheet}{#await import("./Lookup.svelte") then {default: Lookup}}<Lookup {game} {sheet} />{/await}{/if}
{#if planView.key && game && sheet}{#await import("./CraftPlan.svelte") then {default: CraftPlan}}<CraftPlan {game} {sheet} />{/await}{/if}
<ItemTip />
{#if fault}<FaultBanner {fault} ondismiss={() => { if (fault.report) reportSeen(); fault = null; }} />{/if}
<CommandPalette {commands} bind:open={paletteOpen} />
<Ask />
