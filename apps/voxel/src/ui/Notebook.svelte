<!--
  The Wanderer's Notebook page of the Journal (Journal.svelte, "Backrooms"): a map of the levels of the Backrooms the player has reached, a line for each way
  taken between them, a short stub for each way not yet taken ("seen" when it came into view, hollow when it has not), and, for the level picked, its title and
  feel, the ways taken, and the margin notes of the notebook's first owner about the ways still to find. Data: game/liminal/guide/notebook.js (kept by ages/manager.js).
-->
<script>
  import {mapOf, pageOf, summaryOf} from "../game/liminal/guide/notebook.js";
  import {REELS_NEEDED, WAY_OUT_ENTRY} from "../game/liminal/survey/story.js";

  let {game} = $props();
  const nb = $derived(game.ages.notebook), map = $derived(mapOf(nb)), summary = $derived(summaryOf(nb));
  /** The level whose page is open: the one picked, else the one the player is in, else the first reached. */
  let picked = $state(null);
  const open = $derived(map.nodes.find(n => n.id === picked) ?? map.nodes.find(n => n.id === game.ages.id) ?? map.nodes.find(n => n.number !== null) ?? null);
  const page = $derived(open && open.number !== null ? pageOf(nb, open.id) : null);
  const at = id => map.nodes.find(n => n.id === id);
  /** The map is drawn in a 100 x 100 box: a stub leaves its node this far at its angle, a node is this big, and the texts are this size and sit this far under or inside their node (box units). */
  const STUB_LENGTH = 9, NODE_RADIUS = 3.2, NUMBER_SIZE = 3.4, NUMBER_DROP = 0.9, LABEL_SIZE = 3, LABEL_DROP = 4, STUB_END_RADIUS = 1.3;
  const stubEnd = s => ({x: at(s.from).x + Math.cos(s.angle) * STUB_LENGTH, y: at(s.from).y + Math.sin(s.angle) * STUB_LENGTH});
</script>

<div class="notebook">
  <svg class="map" viewBox="0 0 100 100" role="img" aria-label="Map of the Backrooms levels you have reached">
    {#each map.links as l}
      <line class="link" x1={at(l.a).x} y1={at(l.a).y} x2={at(l.b).x} y2={at(l.b).y} />
    {/each}
    {#each map.stubs as s}
      {@const end = stubEnd(s)}
      <line class="stub" class:seen={s.seen} x1={at(s.from).x} y1={at(s.from).y} x2={end.x} y2={end.y} />
      <circle class="stub-end" class:seen={s.seen} cx={end.x} cy={end.y} r={STUB_END_RADIUS}><title>{s.seen ? "An exit you have seen and not taken" : "An exit you have not found"}</title></circle>
    {/each}
    {#each map.nodes as n}
      <g class="node" class:open={open?.id === n.id} class:here={game.ages.id === n.id || (n.id === "home" && !game.ages.id)} role="button" tabindex="0" aria-label={n.title}
         onclick={() => { if (n.number !== null) picked = n.id; }} onkeydown={e => { if (e.key === "Enter" && n.number !== null) picked = n.id; }}>
        <circle cx={n.x} cy={n.y} r={NODE_RADIUS} />
        <text x={n.x} y={n.y + NUMBER_DROP} font-size={NUMBER_SIZE} text-anchor="middle" class="num">{n.number ?? ""}</text>
        <text x={n.x} y={n.y + NODE_RADIUS + LABEL_DROP} font-size={LABEL_SIZE} text-anchor="middle" class="label">{n.title}</text>
      </g>
    {/each}
  </svg>
  <div class="page" aria-live="polite">
    {#if page}
      <span class="note">{page.kicker}</span>
      <strong>{page.title}</strong>
      <p>{page.feel}</p>
      {#if page.taken.length}<span class="note">Ways taken</span>{#each page.taken as t}<span class="line">{t.name}, to {t.to}</span>{/each}{/if}
      {#if page.notes.length}<span class="note">In the margin</span>{#each page.notes as n}<p class="margin" class:seen={n.seen}>{n.text}</p>{/each}{:else}<span class="note">Every way out of this level is in the notebook.</span>{/if}
      <span class="note">First reached on day {page.day + 1}, entered {page.visits} {page.visits === 1 ? "time" : "times"}</span>
    {:else}<p class="note">Nothing in the notebook yet.</p>{/if}
    <span class="note total">{summary.levels} of {summary.levelsTotal} levels, {summary.exits} of {summary.exitsTotal} ways taken</span>
    {#if nb.reels || nb.wayOut !== null}<span class="note total">Survey reels found: {nb.reels} of {REELS_NEEDED}</span>{/if}
    {#if nb.wayOut !== null}<span class="note">{WAY_OUT_ENTRY.title}, day {nb.wayOut + 1}</span><p class="margin seen">{WAY_OUT_ENTRY.text}</p>{/if}
  </div>
</div>

<style>
  :global(:root) { --notebook-map-width: 55%; --notebook-stroke: 0.6; --notebook-stub-dash: 1.4; }  /* the map's share of the page, and its line widths in map units (a hundredth of the map) */
  .notebook { display: flex; gap: var(--space-large); flex: 1; min-height: var(--zero); }
  .map { flex: none; width: var(--notebook-map-width); height: var(--full); background: var(--panel); box-shadow: var(--sunken-bevel); }
  .link { stroke: var(--text); stroke-width: var(--notebook-stroke); }
  .stub { stroke: var(--muted); stroke-width: var(--notebook-stroke); stroke-dasharray: var(--notebook-stub-dash); }
  .stub.seen { stroke: var(--text); }
  .stub-end { fill: var(--panel); stroke: var(--muted); stroke-width: var(--notebook-stroke); }
  .stub-end.seen { fill: var(--text); stroke: var(--text); }
  .node { cursor: pointer; }
  .node circle { fill: var(--panel); stroke: var(--muted); stroke-width: var(--notebook-stroke); }
  .node.open circle { stroke: var(--text); }
  .node.here circle { fill: var(--text); }
  .node.here .num { fill: var(--panel); }
  .num, .label { fill: var(--text); }
  .page { display: flex; flex-direction: column; gap: var(--space-medium); overflow: auto; flex: 1; min-height: var(--zero); }
  .margin { margin: var(--zero); font-style: italic; color: var(--muted); }
  .margin.seen { color: var(--text); }
  .total { margin-top: auto; }
</style>
