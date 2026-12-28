<!-- The Tank Arena overlay: the lobby line on foot, and in a match the scoreboard (top left), turn, timer and wind (top middle), the match feed (top right), the aim and weapon panel (bottom) and the win screen. Reads `hud.tanks` (tankarena/runtime.js hud). -->
<script>
  import {escapeLayer, CARD} from "../aviary/javascript/escape.js";
  let {tanks} = $props();
  /** Pips in the health and power meters. */
  const PIPS = 10;
  /** The width of a weapon slot in slot units: wide enough for three letters, with the count under them (a plain square slot let them overlap). */
  const SLOT_WIDTH = 1.25;
  /** The wind arrow turns in steps this many degrees wide (pixel arrow, hard edges). */
  const WIND_STEP_DEG = 15;
  /**
   * Pure function. Lit pips (of PIPS) for value out of max; any amount left lights one.
   * @example lit(50, 100) // 5
   * @example lit(1, 100) // 1
   */
  const lit = (value, max) => Math.ceil(Math.max(0, Math.min(1, value / max)) * PIPS);
  /**
   * Pure function. A turn (radians, 0 = up) as a whole-step rotation in degrees.
   * @example snap(Math.PI / 2) // -90
   */
  const snap = turn => Math.round((-turn * 180) / Math.PI / WIND_STEP_DEG) * WIND_STEP_DEG;
  /**
   * Pure function. The slot label of a weapon: its first three letters.
   * @example short("Wrecking Orb") // "Wre"
   */
  const short = name => name.slice(0, 3);
  const lobby = $derived(tanks.lobby);
  const m = $derived(tanks.match);
  const weapon = $derived(m && m.weapons[m.weapon]);
  /** The win screen was closed with Escape (it is a card on the modal stack, aviary/javascript/escape.js); the next match brings its own. */
  let resultClosed = $state(false);
  const resultShown = $derived(!!m?.over && !resultClosed);
  $effect(() => { if (resultShown) return escapeLayer(() => { resultClosed = true; }, "tank arena result", CARD); });
  $effect(() => { if (!m?.over) resultClosed = false; });
</script>

{#if lobby}
  <div class="tank-card tank-lobby" role="status" aria-label="Tank Arena">
    <div>Tank Arena: get into a tank (C beside it) to start a match against the bots.</div>
    <div class="note">[ ] bots: {lobby.bots} of {lobby.max}. \ skill: {lobby.skill}. ' arsenal: {lobby.arsenal}.</div>
    <div class="note">In your tank: WASD drive, mouse turns the turret, Up Down angle, Left Right power (Shift fine), [ ] or 1-9 weapon, Space fires, C gets out.</div>
  </div>
{/if}

{#if m}
  <div class="tank-board tank-card" role="status" aria-label="Scores">
    {#each m.tanks as t}
      <div class="tank-row" class:current={t.current} class:dead={!t.alive}>
        <i class="tank-swatch" style:background={t.color}></i>
        <span class="bar-text tank-name">{t.you ? "You" : t.name}{t.ward > 0 ? ` (ward ${t.ward})` : ""}</span>
        <div class="meter" role="meter" aria-label="{t.name} health" aria-valuemin="0" aria-valuemax={t.max} aria-valuenow={Math.ceil(t.health)} style:--meter-color="var(--hud-meter-health)">
          <div class="pips" aria-hidden="true">{#each Array(PIPS) as _, i}<i class="pip" class:lit={i < lit(t.health, t.max)}></i>{/each}</div><span class="value">{Math.ceil(t.health)}</span>
        </div>
        <span class="note tank-score">{t.score}</span>
      </div>
    {/each}
  </div>

  <div class="tank-top">
    <div class="hud-pill" role="status">{m.over ? "Match over" : m.mine || m.tanks.some(t => t.current && t.you) ? "Your turn" : `${m.turn}'s turn`}, round {m.round}{m.phase === "aim" ? `, ${m.timer}s` : ""}</div>
    <div class="hud-pill tank-wind" role="status" aria-label="Wind">
      <iconify-icon icon="mdi:navigation" style:transform="rotate({snap(m.wind.turn)}deg)" style:opacity={0.35 + 0.65 * Math.min(1, m.wind.strength / m.wind.max)}></iconify-icon>
      <span>Wind {m.wind.strength.toFixed(1)}</span>
    </div>
  </div>

  <div class="tank-feed" aria-live="polite">{#each m.feed as line}<div class="hud-pill">{line}</div>{/each}</div>

  {#if !m.over}
    <div class="tank-panel tank-card" role="group" aria-label="Aim and weapons" class:waiting={!m.mine}>
      <div class="tank-aims">
        <span class="bar-text">Angle {m.aim.angle}</span>
        <span class="bar-text">Heading {m.aim.heading}</span>
        <div class="meter" role="meter" aria-label="Power" aria-valuemin="0" aria-valuemax="100" aria-valuenow={m.aim.power} style:--meter-color="var(--accent)">
          <div class="pips" aria-hidden="true">{#each Array(PIPS) as _, i}<i class="pip" class:lit={i < lit(m.aim.power, 100)}></i>{/each}</div><span class="value">{m.aim.power}</span>
        </div>
        <div class="meter" role="meter" aria-label="Fuel" aria-valuemin="0" aria-valuemax={m.aim.fuelMax} aria-valuenow={Math.ceil(m.aim.fuel)} style:--meter-color="var(--hud-meter-hunger)">
          <div class="pips" aria-hidden="true">{#each Array(PIPS) as _, i}<i class="pip" class:lit={i < lit(m.aim.fuel, m.aim.fuelMax)}></i>{/each}</div><span class="value">fuel</span>
        </div>
      </div>
      <div class="slot-grid tank-slots" style:--tank-slot-scale={SLOT_WIDTH} style:grid-template-columns="repeat({m.weapons.length}, calc(var(--tank-slot-scale) * var(--slot-size)))">
        {#each m.weapons as w, i}
          <div class="slot" class:selected={i === m.weapon} class:dim={w.left <= 0} aria-label="{i + 1}: {w.name}, {w.left === Infinity ? 'unlimited' : w.left + ' left'}">
            <span class="tank-letters">{short(w.name)}</span>
            {#if w.left !== Infinity}<span class="count">{w.left}</span>{/if}
          </div>
        {/each}
      </div>
      <div class="tank-weapon"><b>{weapon.name}</b> <span class="note">{weapon.group}</span><br />{weapon.blurb}</div>
    </div>
  {/if}

  {#if resultShown}
    <div class="tank-over tank-card" role="dialog" aria-label="Match over">
      <div class="tank-over-title">{m.over.won ? "You win" : m.over.winner ? `${m.over.winner} wins` : "Nobody is left"}</div>
      {#each m.over.ranking as r, i}
        <div class="tank-row" class:dead={!r.alive}><span class="note">{i + 1}</span><i class="tank-swatch" style:background={r.color}></i><span class="bar-text tank-name">{r.name}</span><span class="note">{r.score} points, {r.kills} kills</span></div>
      {/each}
      <div class="note">Enter: rematch. C: get out.</div>
    </div>
  {/if}
{/if}

<style>
  .tank-card { background: var(--panel); box-shadow: var(--frame-notch), var(--frame-bevel); }  /* a stacked card: the toolbar class is one fixed-height row */
  .tank-row .meter { flex: none; width: calc(5 * var(--toolbar-height)); }
  .tank-aims .meter { flex: none; width: calc(5 * var(--toolbar-height)); }
  .tank-lobby { position: absolute; left: 50%; bottom: calc(var(--hud-gap) + 3 * var(--toolbar-height)); transform: translateX(-50%); padding: var(--space-medium) var(--space-large); text-align: center; max-width: calc(24 * var(--toolbar-height)); }
  .tank-board { position: absolute; left: var(--hud-gap); top: var(--hud-gap); display: flex; flex-direction: column; gap: var(--line-width); background: var(--panel); padding: var(--space-small); }
  .tank-row { display: flex; align-items: center; gap: var(--space-medium); min-height: var(--toolbar-height); }
  .tank-row.current { outline: var(--line-width) solid var(--accent); }
  .tank-row.dead { opacity: 0.45; }
  .tank-swatch { display: block; width: var(--space-large); height: var(--space-large); flex: none; }
  .tank-name { min-width: calc(3 * var(--toolbar-height)); white-space: nowrap; }
  .tank-score { min-width: calc(1.5 * var(--toolbar-height)); text-align: right; }
  .tank-top { position: absolute; top: var(--hud-gap); left: 50%; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: var(--space-medium); }
  .tank-wind iconify-icon { margin-right: var(--space-medium); }
  .tank-feed { position: absolute; right: var(--hud-gap); top: var(--hud-gap); display: flex; flex-direction: column; align-items: flex-end; gap: var(--space-small); }
  .tank-panel { position: absolute; left: 50%; bottom: calc(var(--hud-gap) + 3 * var(--toolbar-height)); transform: translateX(-50%); display: flex; flex-direction: column; gap: var(--space-medium); background: var(--panel); padding: var(--space-medium); align-items: center; }
  .tank-panel.waiting { opacity: 0.6; }
  .tank-aims { display: flex; align-items: center; gap: var(--space-large); }
  .tank-slots .slot { align-items: flex-start; height: calc(var(--tank-slot-scale) * var(--slot-size)); }
  .tank-letters { font-size: var(--font-size-small); line-height: 1; margin-top: var(--space-small); text-shadow: var(--text-drop); }
  .tank-weapon { text-align: center; max-width: calc(20 * var(--toolbar-height)); }
  .tank-over { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); display: flex; flex-direction: column; gap: var(--space-medium); background: var(--panel); padding: var(--space-large); min-width: calc(10 * var(--toolbar-height)); pointer-events: auto; }
  .tank-over-title { font-size: var(--font-size-large, var(--font-size-normal)); text-align: center; }
</style>
