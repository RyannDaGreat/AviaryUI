<!-- The Frontier's time control, on the game's HUD (top right, under the app bar): the game date and speed always, and one-click pause, slower, faster, a jump of N years and the button of the sim panel (F8). Reads and drives the Frontier runtime (game/frontier/world/runtime.js timeView, setSpeed, jump). Hidden in every other world. -->
<script>
  import {stepSpeed, hourText} from "../game/frontier/world/calendar.js";
  import {skyLabel} from "./labels.js";
  let {game} = $props();
  /** Milliseconds between reads of the runtime's date and speed (the date changes slowly; one read builds a few strings). */
  const POLL_MS = 250;
  /** Years the jump box starts with (the sim panel's box starts the same). */
  const DEFAULT_JUMP_YEARS = 10;
  /** The speed pause returns to, and the speed faster starts from when paused. */
  const NORMAL_SPEED = 1;
  let godOpen = $state(false), godSaid = $state("");
  let view = $state(null), jumpYears = $state(DEFAULT_JUMP_YEARS), resumeSpeed = NORMAL_SPEED;
  const run = () => game.ages.run;
  const jumpOk = $derived(Number.isFinite(Number(jumpYears)) && Number(jumpYears) >= 1);
  $effect(() => {
    const read = () => { view = game.ages.id === "frontier" ? run()?.timeView?.() ?? null : null; };
    read();
    const timer = setInterval(read, POLL_MS);
    return () => clearInterval(timer);
  });
  /** Command. Sets the speed, then reads it back at once so the buttons do not wait for the next poll. */
  function setSpeed(speed) { run().setSpeed(speed); view = run().timeView(); }
  /** Command. Pauses, or goes back to the speed before the pause. */
  function togglePause() {
    if (view.paused) setSpeed(resumeSpeed);
    else { resumeSpeed = view.rate; setSpeed(0); }
  }
  /** Command. A Play god tool was picked; an error (an unavailable tool) is shown in the section, not swallowed. @param {string} id */
  function pickGod(id) {
    try { run().pickGod(id); godSaid = ""; view = run().timeView(); } catch (e) { godSaid = e.message; console.error("frontier play god:", e); }
  }
  /** Command. Jumps the typed number of whole years ahead. */
  function jump() { if (jumpOk) run().jump(Math.floor(Number(jumpYears))); }
  /** Command. A button was used: it gives its keyboard focus back, so Space (jump) and Enter do not press it again in the game. @param {Event} e */
  const release = e => e.currentTarget.blur();
  /** Command. Keys typed in the years box stay in the box: the game must not read them (W, A, S, D would walk the player). F8 still reaches the panel. @param {KeyboardEvent} e */
  function boxKey(e) {
    if (e.key === "F8") return;
    e.stopPropagation();
    if (e.key === "Enter") { jump(); e.currentTarget.blur(); }
    else if (e.key === "Escape") e.currentTarget.blur();
  }
</script>

{#if view}
  <div class="frontier-time" aria-label="Frontier time">
    <div class="theme-toolbar framed time-row">
      <span class="bar-text time-date" role="status" aria-label="Game date and speed">{view.date}<span class="time-speed" class:paused={view.paused}>{view.speed}</span></span>
      <button class="icon-button theme-control" type="button" aria-label="Frontier panel" title="Frontier panel: towns, stores, events and the sim choice (F8)" onclick={e => { run().togglePanel(); release(e); }}><iconify-icon icon="mdi:town-hall"></iconify-icon></button>
      <button class="icon-button theme-control" class:on={godOpen} type="button" aria-label="Play god" aria-expanded={godOpen} title="Play god: throw obstacles in the people's way and watch what they do" onclick={e => { godOpen = !godOpen; release(e); }}><iconify-icon icon="mdi:lightning-bolt"></iconify-icon></button>
    </div>
    <div class="theme-toolbar framed time-row">
      <span class="bar-text time-clock" role="status" aria-label="Time of day">{skyLabel(view.tod)}, {hourText(view.tod)}</span>
      <span class="bar-text time-year" role="status" aria-label="How long a year takes at this speed">{view.year}</span>
    </div>
    <div class="theme-toolbar framed time-row">
      <button class="icon-button theme-control" type="button" aria-label={view.paused ? "Play" : "Pause"} title={view.paused ? "Play: back to the speed before the pause" : "Pause the Frontier's time"} onclick={e => { togglePause(); release(e); }}><iconify-icon icon={view.paused ? "mdi:play" : "mdi:pause"}></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Slower" title="Slower time" disabled={stepSpeed(view.rate, -1) === view.rate} onclick={e => { setSpeed(stepSpeed(view.rate, -1)); release(e); }}><iconify-icon icon="mdi:rewind"></iconify-icon></button>
      <button class="icon-button theme-control" type="button" aria-label="Faster" title="Faster time" disabled={stepSpeed(view.rate, 1) === view.rate} onclick={e => { setSpeed(stepSpeed(view.rate, 1)); release(e); }}><iconify-icon icon="mdi:fast-forward"></iconify-icon></button>
      <label class="bar-field joined-control sq-3" title="Years to jump ahead"><input type="number" min="1" step="1" inputmode="numeric" aria-label="Years to jump" bind:value={jumpYears} onkeydown={boxKey} onkeyup={e => e.stopPropagation()} /><span class="field-unit">yr</span></label>
      <button class="theme-control sq-3" type="button" aria-label="Jump years ahead" title="Jump the typed number of years ahead" disabled={!jumpOk} onclick={e => { jump(); release(e); }}><iconify-icon icon="mdi:calendar-arrow-right"></iconify-icon>Jump</button>
    </div>
    {#if godOpen}
      <section class="god" aria-label="Play god">
        <div class="god-grid">
          {#each view.god as tool (tool.id)}
            <button class="theme-control god-tool" class:on={tool.armed} class:off={!!tool.reason} type="button" aria-disabled={!!tool.reason} title={tool.reason ? `Not available: ${tool.reason}` : tool.hint} onclick={e => { pickGod(tool.id); release(e); }}><iconify-icon icon={tool.icon}></iconify-icon>{tool.label}</button>
          {/each}
        </div>
        {#if godSaid}<p class="note god-said" role="status">{godSaid}</p>{/if}
      </section>
    {/if}
  </div>
{/if}

<style>
  .field-unit { flex: none; padding-right: var(--text-inset); color: var(--muted); } /* the number's unit: without it the field reads as a bare 10 */
  :global(:root) { --frontier-time-squares: 10; }  /* the time control is this many bar squares wide (hud.js keeps the town line left of it) */
  /* over the pause card's scrim too: the player can change the time while the game is paused for a menu */
  .frontier-time { --god-columns: 3; width: calc(var(--frontier-time-squares) * var(--toolbar-height)); max-width: calc(100vw - 2 * var(--hud-gap)); position: absolute; right: var(--hud-gap); top: var(--hud-gap); z-index: calc(var(--sticky-layer) + 2); display: flex; flex-direction: column; align-items: stretch; }
  .time-row { background: var(--panel); }
  .time-clock { color: var(--text); margin-right: var(--space-large); }
  .time-date { flex: 1; gap: var(--space-medium); color: var(--text); }
  .god { display: flex; flex-direction: column; background: var(--panel); box-shadow: inset 0 0 0 var(--line-width) var(--line); }
  .god-grid { display: grid; grid-template-columns: repeat(var(--god-columns), 1fr); }
  .god-tool { justify-content: flex-start; gap: var(--space-small); height: var(--toolbar-height); white-space: nowrap; }
  .god-tool.on { outline: var(--line-width) solid var(--accent); outline-offset: calc(-1 * var(--line-width)); }
  .god-tool.off { opacity: 0.5; }
  .god-said { margin: var(--zero); padding: var(--space-small) var(--space-medium); white-space: normal; }
  .theme-toolbar .on { outline: var(--line-width) solid var(--accent); }
  .time-speed { color: var(--accent); }
  .time-speed.paused { color: var(--hud-meter-health); }
</style>
