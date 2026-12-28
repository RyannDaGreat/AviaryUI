<!--
  New match: players (name, colour, human or AI level), rounds, weapons per player, terrain, seed, wind, timer, hit points,
  fuel and the draft. Settings can be saved to and loaded from a file.
-->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {PLAYER_TYPES, WIND_CHOICES, WALL_CHOICES, freeColor} from "../lib/demos.js";
  import {THEMES} from "../game/gen.js";
  import {PLAYER_COLORS} from "../game/tank.js";

  let {ctl} = $props();
  let modal, error = $state("");
  const MIN_PLAYERS = 2;  // a match needs an opponent
  const MAX_PLAYERS = PLAYER_COLORS.length;  // each player needs their own colour
  const TERRAINS = [{value: "random", label: "Random"}, ...THEMES.map((t) => ({value: t.id, label: t.name}))];
  let setup = $derived(ctl.setup);
  onMount(() => modal.open());

  /** Pure function. The type dropdown value of a player. @example typeOf({ai: null}) // "human" */
  const typeOf = (p) => p.ai ?? "human";
  /** Pure function. The CSS colour of a player colour id. @example colorValue("ice") // "#4ec3f0" */
  const colorValue = (id) => PLAYER_COLORS.find((c) => c.id === id)?.value ?? id;

  /** Command. Gives a player the next colour not used by another player. */
  function cycleColor(p) {
    const used = new Set(setup.players.filter((o) => o !== p).map((o) => o.color));
    const start = PLAYER_COLORS.findIndex((c) => c.id === p.color);
    for (let k = 1; k <= PLAYER_COLORS.length; k++) { const c = PLAYER_COLORS[(start + k) % PLAYER_COLORS.length]; if (!used.has(c.id)) { p.color = c.id; return; } }
  }

  /** Command. Adds a player with a new colour and a default name. */
  function addPlayer() { setup.players.push({name: `Player ${setup.players.length + 1}`, color: freeColor(setup.players), ai: "cadet"}); }

  /** Pure function. The first problem with the settings, or "". @example problem({rounds: 0, players: [1, 2]}) // "Rounds must be at least 1." */
  function problem(s) {
    if (!(s.rounds >= 1)) return "Rounds must be at least 1.";
    if (!(s.weaponsPer >= 1)) return "Weapons per player must be at least 1.";
    if (!(s.hp >= 1)) return "Hit points must be at least 1.";
    if (!(s.fuel >= 0) || !(s.timer >= 0)) return "Fuel and timer cannot be negative.";
    if (s.players.some((p) => !p.name.trim())) return "Every player needs a name.";
    return "";
  }

  /** Command. Starts the match if the settings are fine; otherwise says what is wrong. */
  function begin() { error = problem(setup); if (!error) ctl.startMatch(); }
</script>

<Modal bind:this={modal} class="sized setup" title="New match" onclose={() => { if (ctl.dialog === "setup") ctl.closeDialog(); }}>
  {#each setup.players as p, i}
    <div class="theme-toolbar framed" aria-label={`Player ${i + 1}`}>
      <button class="icon-button theme-control" type="button" aria-label="Colour" onclick={() => cycleColor(p)}><span class="swatch" style:--chip={colorValue(p.color)}></span></button>
      <label class="bar-field"><input aria-label={`Player ${i + 1} name`} bind:value={p.name} /></label>
      <div class="bar-slot sq-4"><Dropdown items={PLAYER_TYPES} value={typeOf(p)} ariaLabel={`Player ${i + 1} type`} onchange={(value) => { p.ai = value === "human" ? null : value; }} /></div>
      <button class="icon-button theme-control" type="button" aria-label="Remove player" disabled={setup.players.length <= MIN_PLAYERS} onclick={() => setup.players.splice(i, 1)}><iconify-icon icon="mdi:close"></iconify-icon></button>
    </div>
  {/each}
  <div class="theme-toolbar framed" aria-label="Add player">
    <button class="theme-control sq-4" type="button" disabled={setup.players.length >= MAX_PLAYERS} onclick={addPlayer}><iconify-icon icon="mdi:plus"></iconify-icon>Player</button>
    <label class="joined-control bar-input bar-fill"><span>Rounds</span><input type="number" min="1" aria-label="Rounds" bind:value={setup.rounds} /></label>
    <label class="joined-control bar-input sq-4"><span>Weapons</span><input type="number" min="1" aria-label="Weapons per player" bind:value={setup.weaponsPer} /></label>
  </div>
  <div class="theme-toolbar framed" aria-label="Terrain">
    <span class="bar-label joined-control sq-3">Terrain</span>
    <div class="bar-slot sq-4"><Dropdown items={TERRAINS} value={setup.theme} ariaLabel="Terrain" onchange={(value) => { setup.theme = value; }} /></div>
    <label class="joined-control bar-input bar-fill"><span>Seed</span><input aria-label="Seed" bind:value={setup.seed} /></label>
    <button class="icon-button theme-control" type="button" aria-label="Random seed" onclick={() => { setup.seed = Math.random().toString(36).slice(2, 8); }}><iconify-icon icon="mdi:dice-5"></iconify-icon></button>
  </div>
  <div class="theme-toolbar framed" aria-label="Rules">
    <div class="bar-slot sq-4"><Dropdown items={WIND_CHOICES} value={setup.wind} ariaLabel="Wind" onchange={(value) => { setup.wind = value; }} /></div>
    <div class="bar-slot sq-4"><Dropdown items={WALL_CHOICES} value={setup.walls} ariaLabel="Edges" onchange={(value) => { setup.walls = value; }} /></div>
    <label class="joined-control bar-input sq-4"><span>HP</span><input type="number" min="1" aria-label="Hit points" bind:value={setup.hp} /></label>
    <label class="joined-control bar-input sq-4"><span>Fuel</span><input type="number" min="0" aria-label="Fuel" bind:value={setup.fuel} /></label>
  </div>
  <div class="theme-toolbar framed" aria-label="Turns">
    <label class="joined-control bar-input sq-4"><span>Timer</span><input type="number" min="0" aria-label="Turn timer in seconds, 0 for none" bind:value={setup.timer} /></label>
    <button class="theme-control sq-4" class:active={setup.draft} type="button" aria-pressed={setup.draft} onclick={() => { setup.draft = !setup.draft; }}>Draft</button>
    <button class="theme-control sq-4" class:active={setup.unique} type="button" aria-pressed={setup.unique} disabled={!setup.draft} onclick={() => { setup.unique = !setup.unique; }}>Unique</button>
    <button class="theme-control sq-4" class:active={setup.hint} type="button" aria-pressed={setup.hint} onclick={() => { setup.hint = !setup.hint; }}>Hint</button>
  </div>
  <p class="form-note" role="alert">{error}</p>
  {#snippet start()}<button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => ctl.saveSetup()}>Save setup</button><button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => ctl.loadSetup()}>Load setup</button>{/snippet}
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 3}} onclick={begin}>Start match</button>{/snippet}
</Modal>
