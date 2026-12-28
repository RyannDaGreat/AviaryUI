<!--
  Penguin Artillery: the window. Bars (app, players, arsenal, controls, shortcuts) around the game stage. All game logic
  is in lib/controller.svelte.js; this file is layout.
  URL parameters for checks: ?theme=light|dark ?family=nocturne|whiteboard|graphite|tide|sandstone ?demo=quick|four|sandbox|cave|attract|puzzle1..
  ?view=start|setup|help|weapons|settings|puzzles|results|draft ?seed=text ?fast=1 (AI plays at once) ?speed=2 (game speed)
-->
<script>
  import {onMount} from "svelte";
  import Dropdown from "./aviary/svelte/Dropdown.svelte";
  import SearchableDropdown from "./aviary/svelte/SearchableDropdown.svelte";
  import ShortcutBar from "./aviary/svelte/ShortcutBar.svelte";
  import CommandPalette from "./aviary/svelte/CommandPalette.svelte";
  import {squares} from "./aviary/bar/squares.js";
  import MenuButton from "./lib/MenuButton.svelte";
  import StartDialog from "./dialogs/StartDialog.svelte";
  import SetupDialog from "./dialogs/SetupDialog.svelte";
  import DraftDialog from "./dialogs/DraftDialog.svelte";
  import ResultDialog from "./dialogs/ResultDialog.svelte";
  import WeaponsDialog from "./dialogs/WeaponsDialog.svelte";
  import SettingsDialog from "./dialogs/SettingsDialog.svelte";
  import HelpDialog from "./dialogs/HelpDialog.svelte";
  import PuzzlesDialog from "./dialogs/PuzzlesDialog.svelte";
  import {Controller, clock} from "./lib/controller.svelte.js";
  import {DEMOS} from "./lib/demos.js";
  import {THEMES} from "./game/gen.js";
  import {weaponById} from "./game/weapons/index.js";

  const FAMILIES = ["nocturne", "whiteboard", "graphite", "tide", "sandstone", "loam"].map((value) => ({value, label: value}));
  const MATCH_ITEMS = [{value: "setup", label: "New match"}, {value: "save", label: "Save match"}, {value: "load", label: "Load match"}, {value: "restart", label: "Restart"}, {value: "start", label: "Start screen"}];
  const DEMO_ITEMS = DEMOS.filter((d) => !d.hidden).map((d) => ({value: d.id, label: d.label}));
  const TERRAIN_ITEMS = THEMES.map((t) => ({value: t.id, label: t.name}));
  const params = new URLSearchParams(location.search);
  const WIND_STEP = 1;
  const CROWDED_PLAYERS = 4;  // from the fifth player on, the player cells shrink so that eight still fit a normal window

  const ctl = new Controller();
  const {hud, commands} = ctl;
  let canvas = $state();
  let seedText = $state("sandbox");
  let paletteOpen = $state(false);
  let sandbox = $derived(hud.mode === "sandbox");
  let puzzle = $derived(hud.puzzle);
  let aiming = $derived(hud.human && hud.phase === "aim" && !hud.replaying && ctl.dialog === null);
  let me = $derived(hud.me);
  let selected = $derived(me ? me.weapons[me.sel] : null);
  let selectedDef = $derived(selected ? weaponById(selected.id) : null);
  let weaponItems = $derived(me ? me.weapons.map((w, i) => ({value: i, label: w.name})) : []);
  let context = $derived({humanAim: aiming, mode: hud.mode, phase: hud.phase, replaying: hud.replaying, canUndo: hud.canUndo, canRedo: hud.canRedo, canReplay: hud.canReplay, dialog: ctl.dialog});
  let angleField = $state(0), powerField = $state(0);
  $effect(() => { if (me) { angleField = me.angle; powerField = me.power; } });
  $effect(() => { ctl.settings.theme; ctl.settings.family; ctl.applyTheme(); });
  $effect(() => { ctl.paletteOpen = paletteOpen; });

  /** Command. Menu picks from the Match menu. */
  function matchPick(value) {
    if (value === "setup") ctl.openDialog("setup");
    else if (value === "save") ctl.saveMatch();
    else if (value === "load") ctl.loadMatch();
    else if (value === "restart") ctl.restart();
    else if (value === "start") { ctl.toStart(); }
  }

  /** Command. Starts a sandbox on another terrain or seed. */
  function sandboxTerrain(theme = ctl.game.theme, seed = seedText) {
    ctl.newGame({...ctl.game.cfg, theme, seed});
  }

  /** Command. Gives the sandbox's tanks and targets full health again. */
  function sandboxHeal() {
    for (const t of ctl.game.tanks) if (t.alive) { t.hp = t.maxHp; t.shield = 0; }
    ctl.syncHud();
  }

  /** Command. Holds a drive key while a drive button is pressed. */
  function hold(key, down) { if (down) ctl.keys.add(key); else ctl.keys.delete(key); }

  onMount(() => {
    if (params.get("family")) ctl.settings.family = params.get("family");
    if (params.get("theme")) ctl.settings.theme = params.get("theme");
    ctl.applyTheme();
    const stop = ctl.attach(canvas);
    const onWheel = (e) => ctl.wheel(e);
    canvas.addEventListener("wheel", onWheel, {passive: false});
    const demo = params.get("demo"), view = params.get("view");
    if (demo?.startsWith("puzzle")) ctl.startPuzzle(Number(demo.slice(6)) - 1);
    else if (demo) ctl.startDemo(demo);
    else ctl.toStart();
    if (params.get("seed") && ctl.game) ctl.newGame({...ctl.game.cfg, seed: params.get("seed")}, {attract: ctl.attract});
    if (view && view !== "stage") ctl.openDialog(view);
    window.__tanks = ctl;  // for the browser checks
    return () => { stop(); canvas.removeEventListener("wheel", onWheel); };
  });
</script>

<div class="app">
  <div class="theme-toolbar" aria-label="App bar">
    <a class="joined-control back icon-button" href="../" aria-label="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
    <span class="bar-label joined-control optional-4" use:squares={{min: 4}}>Penguin Artillery</span>
    <div class="bar-slot sq-3"><MenuButton label="Match" items={MATCH_ITEMS} onpick={matchPick} /></div>
    <div class="bar-slot sq-3"><MenuButton label="Demos" items={DEMO_ITEMS} onpick={(id) => ctl.startDemo(id)} /></div>
    <button class="theme-control sq-3" type="button" onclick={() => ctl.openDialog("weapons")}>Weapons</button>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control optional-2" type="button" aria-label="Replay last shot" disabled={!hud.canReplay} onclick={() => ctl.replayLast()}><iconify-icon icon="mdi:replay"></iconify-icon></button>
    <button class="icon-button theme-control optional-2" type="button" aria-label="Undo shot" disabled={!hud.canUndo} onclick={() => ctl.undoShot()}><iconify-icon icon="mdi:undo"></iconify-icon></button>
    <button class="icon-button theme-control optional-2" type="button" aria-label="Redo shot" disabled={!hud.canRedo} onclick={() => ctl.redoShot()}><iconify-icon icon="mdi:redo"></iconify-icon></button>
    <button class="icon-button theme-control optional-3" type="button" aria-label="Trajectory hint" aria-pressed={ctl.settings.hint} class:active={ctl.settings.hint} onclick={() => commands.run("hint", context)}><iconify-icon icon="mdi:chart-bell-curve"></iconify-icon></button>
    <button class="icon-button theme-control optional-3" type="button" aria-label={ctl.settings.muted ? "Sound off" : "Sound on"} aria-pressed={!ctl.settings.muted} onclick={() => commands.run("mute", context)}><iconify-icon icon={ctl.settings.muted ? "mdi:volume-off" : "mdi:volume-high"}></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Settings" onclick={() => ctl.openDialog("settings")}><iconify-icon icon="mdi:cog"></iconify-icon></button>
    <button class="icon-button theme-control optional-3" type="button" aria-label="Help" onclick={() => ctl.openDialog("help")}><iconify-icon icon="mdi:help-circle-outline"></iconify-icon></button>
    <div class="bar-slot sq-3 optional-1"><Dropdown items={FAMILIES} value={ctl.settings.family} ariaLabel="Colour family" onchange={(value) => { ctl.settings.family = value; ctl.commitSettings(); }} /></div>
    <button class="icon-button theme-control" type="button" aria-label={ctl.settings.theme === "dark" ? "Light mode" : "Dark mode"} onclick={() => commands.run("theme", context)}><iconify-icon icon={ctl.settings.theme === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Command palette" onclick={() => paletteOpen = true}><iconify-icon icon="mdi:console-line"></iconify-icon></button>
  </div>

  {#if sandbox}
    <div class="theme-toolbar" aria-label="Sandbox bar">
      <span class="bar-label joined-control sq-3">Terrain</span>
      <div class="bar-slot sq-4"><Dropdown items={TERRAIN_ITEMS} value={hud.theme} ariaLabel="Terrain" onchange={(value) => sandboxTerrain(value)} /></div>
      <label class="joined-control bar-input sq-5"><span>Seed</span><input aria-label="Seed" bind:value={seedText} onchange={() => sandboxTerrain()} /></label>
      <button class="icon-button theme-control" type="button" aria-label="New random terrain" onclick={() => { seedText = Math.random().toString(36).slice(2, 7); sandboxTerrain(); }}><iconify-icon icon="mdi:dice-5"></iconify-icon></button>
      <label class="joined-control bar-input sq-4"><span>Wind</span><input type="number" aria-label="Wind" value={hud.wind} step={WIND_STEP} onchange={(e) => { ctl.game.wind = Number(e.currentTarget.value); ctl.syncHud(); }} /></label>
      <div class="bar-fill"></div>
      <button class="theme-control sq-3" type="button" onclick={sandboxHeal}>Heal all</button>
    </div>
  {:else if puzzle}
    <div class="theme-toolbar" aria-label="Puzzle bar">
      <span class="bar-label joined-control sq-4">Puzzle {puzzle.index + 1}/{puzzle.total}</span>
      <span class="bar-text">{puzzle.title}. {puzzle.text}</span>
      <div class="bar-fill"></div>
      <span class="joined-control bar-readout sq-3" role="status">Shots {puzzle.shotsLeft}</span>
      <span class="joined-control bar-readout sq-3" role="status">Targets {puzzle.targets.filter(Boolean).length}</span>
      <button class="theme-control sq-3" type="button" onclick={() => ctl.startPuzzle(ctl.puzzleIndex)}>Retry</button>
      <button class="theme-control sq-3" type="button" onclick={() => ctl.openDialog("puzzles")}>Puzzles</button>
    </div>
  {:else}
    <div class="theme-toolbar players-bar" class:crowded={hud.players.length > CROWDED_PLAYERS} aria-label="Players bar">
      {#each hud.players as p, i}
        <div class="joined-control player" class:active={hud.phase !== "draft" && i === hud.cur} class:out={!p.alive} style:--chip={p.color} style:--hp={p.hp / p.maxHp * 100} aria-label={`${p.name}: ${p.hp} hit points, ${p.score} points`}>
          <span class="pdot"></span><span class="pname">{p.name}</span>
          <span class="pstat"><iconify-icon icon="mdi:heart"></iconify-icon>{p.hp}</span>
          <span class="pstat"><iconify-icon icon="mdi:star"></iconify-icon>{p.score}</span>
        </div>
      {/each}
      <div class="bar-fill"></div>
      <span class="joined-control bar-readout sq-3 optional-3" role="status">Round {hud.round}/{hud.rounds}</span>
      <span class="joined-control bar-readout sq-4" role="status"><iconify-icon icon={hud.wind < 0 ? "mdi:arrow-left-bold" : "mdi:arrow-right-bold"}></iconify-icon>&nbsp;Wind {Math.abs(hud.wind)}</span>
      <span class="joined-control bar-readout sq-2" role="status">{hud.timer > 0 && hud.phase === "aim" ? clock(hud.timeLeft) : "--"}</span>
    </div>
  {/if}

  <main class="stage" aria-label="Game">
    <canvas bind:this={canvas} aria-label="Battlefield" onpointerdown={(e) => ctl.pointerDown(e)} onpointermove={(e) => ctl.pointerMove(e)} onpointerup={(e) => ctl.pointerUp(e)} onpointercancel={(e) => ctl.pointerUp(e)} oncontextmenu={(e) => e.preventDefault()} ondblclick={() => ctl.doubleClick()}></canvas>
    {#if ctl.banner}{#key ctl.banner}<div class="banner" aria-live="polite"><span class="big" style:color={ctl.banner.color}>{ctl.banner.text}</span><span class="sub">{ctl.banner.sub}</span></div>{/key}{/if}
    {#if hud.status}<div class="status" role="status">{hud.status}</div>{/if}
    {#if ctl.toast}<div class="toast" role="status">{ctl.toast}</div>{/if}
  </main>

  <div class="theme-toolbar" aria-label="Arsenal bar">
    <span class="bar-label joined-control sq-3">{sandbox ? "Weapon" : "Arsenal"}</span>
    {#if sandbox}
      <div class="bar-slot sq-8"><SearchableDropdown label="Weapon" items={weaponItems} value={me?.sel ?? 0} searchPlaceholder="Find weapon" onchange={(value) => ctl.selectWeapon(Number(value))} /></div>
      <button class="icon-button theme-control" type="button" aria-label="Previous weapon" disabled={!aiming} onclick={() => ctl.stepWeapon(-1)}><iconify-icon icon="mdi:chevron-left"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Next weapon" disabled={!aiming} onclick={() => ctl.stepWeapon(1)}><iconify-icon icon="mdi:chevron-right"></iconify-icon></button>
    {:else}
      {#each me?.weapons ?? [] as w, i}
        <button class="icon-button theme-control weapon-sq" class:active={i === me.sel} type="button" aria-label={w.name} aria-pressed={i === me.sel} title={w.name} disabled={!aiming || w.left === 0} onclick={() => ctl.selectWeapon(i)}>
          <iconify-icon icon={w.icon}></iconify-icon>{#if w.left !== null && w.left > 1}<span class="count">{w.left}</span>{/if}
        </button>
      {/each}
    {/if}
    <div class="bar-fill"></div>
    {#if selectedDef}<span class="bar-text">{selectedDef.name}: {selectedDef.desc}</span>{/if}
  </div>

  <div class="theme-toolbar" aria-label="Controls bar">
    <button class="icon-button theme-control" type="button" aria-label="Drive left" disabled={!aiming} onpointerdown={() => hold("A", true)} onpointerup={() => hold("A", false)} onpointerleave={() => hold("A", false)}><iconify-icon icon="mdi:arrow-left-bold"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Drive right" disabled={!aiming} onpointerdown={() => hold("D", true)} onpointerup={() => hold("D", false)} onpointerleave={() => hold("D", false)}><iconify-icon icon="mdi:arrow-right-bold"></iconify-icon></button>
    <span class="joined-control bar-readout sq-3 optional-1" role="status"><iconify-icon icon="mdi:gas-station"></iconify-icon>&nbsp;{me ? me.fuel : 0}</span>
    <button class="icon-button theme-control" type="button" aria-label="Angle down" disabled={!aiming} onclick={() => ctl.nudge(-1, 0)}><iconify-icon icon="mdi:minus"></iconify-icon></button>
    <label class="joined-control bar-input sq-4"><span>Angle</span><input type="number" step="1" aria-label="Angle" disabled={!aiming} bind:value={angleField} onchange={() => ctl.setAim(Number(angleField), undefined)} /></label>
    <button class="icon-button theme-control" type="button" aria-label="Angle up" disabled={!aiming} onclick={() => ctl.nudge(1, 0)}><iconify-icon icon="mdi:plus"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Power down" disabled={!aiming} onclick={() => ctl.nudge(0, -1)}><iconify-icon icon="mdi:minus"></iconify-icon></button>
    <label class="joined-control bar-input sq-4"><span>Power</span><input type="number" step="1" aria-label="Power" disabled={!aiming} bind:value={powerField} onchange={() => ctl.setAim(undefined, Number(powerField))} /></label>
    <button class="icon-button theme-control" type="button" aria-label="Power up" disabled={!aiming} onclick={() => ctl.nudge(0, 1)}><iconify-icon icon="mdi:plus"></iconify-icon></button>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Pass turn" disabled={!aiming || sandbox} onclick={() => ctl.skip()}><iconify-icon icon="mdi:skip-next"></iconify-icon></button>
    <button class="theme-control bar-primary sq-3" type="button" disabled={!aiming} onclick={() => ctl.fire()}><iconify-icon icon="mdi:rocket-launch"></iconify-icon>Fire</button>
  </div>
  <ShortcutBar {commands} {context} />
</div>
<CommandPalette {commands} {context} bind:open={paletteOpen} />

{#if ctl.dialog === "start"}<StartDialog {ctl} />{/if}
{#if ctl.dialog === "setup"}<SetupDialog {ctl} />{/if}
{#if ctl.dialog === "draft"}<DraftDialog {ctl} />{/if}
{#if ctl.dialog === "results"}<ResultDialog {ctl} />{/if}
{#if ctl.dialog === "weapons"}<WeaponsDialog {ctl} />{/if}
{#if ctl.dialog === "settings"}<SettingsDialog {ctl} />{/if}
{#if ctl.dialog === "help"}<HelpDialog {ctl} />{/if}
{#if ctl.dialog === "puzzles"}<PuzzlesDialog {ctl} />{/if}
