<!-- Online overlay, top right: the names of the players who are here (with their ping), and with Settings, "Network stats and ping", the bytes per second sent and received by message type. -->
<script>
  import {formatRate} from "../game/net/stats.js";
  /** @type {{net: object}} net: the connection state (`game.net.state`) */
  let {net} = $props();
  const live = $derived(net.role !== "solo" && net.phase === "live");
  const visible = $derived(live && net.players.length > 1);
  const directions = $derived(net.stats ? [["Up", net.stats.up], ["Down", net.stats.down]] : []);
</script>

{#if live && (visible || net.stats)}
  <div class="net-corner">
    {#if visible}
      <div class="net-list" aria-label="Players online">
        {#each net.players as p (p.id)}
          <div class="net-row"><i class="net-dot" style:--swatch={p.color}></i><span class="net-name">{p.name}</span>{#if net.stats && !p.self}<span class="net-figure">{p.ping === null ? "? ms" : `${p.ping} ms`}</span>{/if}</div>
        {/each}
      </div>
    {/if}
    {#if net.stats}
      <div class="net-list" aria-label="Network stats">
        {#each directions as [label, side] (label)}
          <div class="net-row net-head"><span class="net-name">{label}</span><span class="net-figure">{formatRate(side.bytes)}</span></div>
          {#each side.byType as t (t.type)}
            <div class="net-row net-type"><span class="net-name">{t.type}</span><span class="net-figure">{formatRate(t.bytes)}</span></div>
          {/each}
        {/each}
      </div>
    {/if}
  </div>
{/if}

<style>
  .net-corner { position: absolute; top: var(--hud-gap); right: var(--hud-gap); display: flex; flex-direction: column; align-items: flex-end; gap: var(--space-medium); pointer-events: none; }
  .net-list { min-width: calc(6 * var(--toolbar-step)); background: var(--panel); box-shadow: var(--frame-notch), var(--frame-bevel); font-size: var(--font-size-small); }
  .net-row { display: flex; align-items: center; gap: var(--space-medium); height: calc(var(--toolbar-height) * 3 / 4); padding: var(--zero) var(--space-large); }
  .net-head { font-weight: bold; }
  .net-type { opacity: 0.8; }
  .net-dot { display: block; width: var(--space-large); height: var(--space-large); background: var(--swatch); flex: none; }
  .net-name { white-space: nowrap; flex: 1; }
  .net-figure { white-space: nowrap; font-variant-numeric: tabular-nums; }
</style>
