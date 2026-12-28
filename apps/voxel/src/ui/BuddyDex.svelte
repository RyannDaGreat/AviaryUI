<!-- The Buddy Dex page of the pack: every kind a Buddyball takes, a "?" until you see it, its name and picture once seen, its Buddy facts once caught,
     and a completion bar (game/buddies/dex.js). Seen kinds come from the Field Guide; caught kinds from the roster. -->
<script>
  import {KINDS} from "../game/mobs.js";
  import {creatureEntry} from "../game/sundries/fieldguide.js";
  import {creaturePortrait} from "../game/sundries/portrait.js";
  import {dexKinds, stateOf, progress, dexFacts} from "../game/buddies/dex.js";

  let {game, tick} = $props();
  /** Pips of the completion bar: one lit pip is 1/PIPS of the book. */
  const PIPS = 20;
  /** The filters of the list, by the states they show. */
  const FILTERS = [["all", "All", ["unknown", "seen", "caught"]], ["caught", "Caught", ["caught"]], ["missing", "Not caught", ["unknown", "seen"]]];
  const entries = dexKinds(KINDS);
  const dex = $derived((void tick, game.inventory.buddies.dex));
  const seen = $derived((void tick, game.sundries.guide.creatures));
  const done = $derived(progress(entries, dex, seen));
  let filter = $state("all");
  let picked = $state(null);
  const states = $derived(FILTERS.find(f => f[0] === filter)[2]);
  const rows = $derived(entries.map((e, i) => ({...e, no: i + 1, state: stateOf(dex, seen, e.kind)})).filter(e => states.includes(e.state)));
  const focus = $derived(rows.find(e => e.kind === picked && e.state !== "unknown") ?? rows.find(e => e.state !== "unknown") ?? null);
  const facts = $derived(focus?.state === "caught" ? dexFacts(focus.kind, KINDS[focus.kind]) : null);
  const info = $derived(focus ? creatureEntry(focus.kind) : null);
  const stateText = {unknown: "Not seen yet", seen: "Seen, not caught", caught: "Caught"};
</script>

<div class="dex">
  <div class="dex-head">
    <span class="note">Caught {done.caught} of {done.total}, seen {done.seen}</span>
    <div class="meter" role="meter" aria-label="Buddy Dex completion" aria-valuemin="0" aria-valuemax={done.total} aria-valuenow={done.caught} style:--meter-color="var(--accent)">
      <div class="pips" aria-hidden="true">{#each Array(PIPS) as _, i}<i class="pip" class:lit={i < Math.floor(PIPS * done.caught / Math.max(1, done.total))}></i>{/each}</div>
      <span class="value">{done.pct}%</span>
    </div>
    <div class="dex-filters">
      {#each FILTERS as [id, label]}<button class="theme-control" class:active={filter === id} aria-pressed={filter === id} type="button" onclick={() => { filter = id; picked = null; }}>{label}</button>{/each}
    </div>
  </div>
  <div class="craft">
    <div class="craft-list" role="group" aria-label="Buddy Dex entries">
      {#each rows as e (e.kind)}
        <button class="recipe-row" class:locked={e.state !== "caught"} class:selected={focus?.kind === e.kind} type="button" disabled={e.state === "unknown"} onclick={() => picked = e.kind}>
          <span class="mark">{e.no}</span><span class="stateline">{e.state === "caught" ? "caught" : e.state === "seen" ? "seen" : ""}</span>
          <span class="name">{e.state === "unknown" ? "?" : e.name}</span>
        </button>
      {:else}<p class="note empty">Nothing here.</p>{/each}
    </div>
    <div class="recipe-detail" aria-live="polite">
      {#if focus}
        <div class="portrait" class:shadow={focus.state !== "caught"}><img src={creaturePortrait(game.renderer.gl, focus.kind)} alt={focus.name} /></div>
        <strong>{focus.name}</strong>
        <span class="note">{stateText[focus.state]}</span>
        {#if facts}
          <span class="note">Element {facts.element}, rarity {facts.rarity} of 5</span>
          <span class="note">{facts.catchPct ? `Catch rate ${facts.catchPct}% at full health, plain ball` : "Only caught when it is nearly beaten"}</span>
          <span class="note">Caught {dex[focus.kind].n}, best level {dex[focus.kind].best}</span>
        {:else}<span class="note">Catch one with a Buddyball to read its page.</span>{/if}
        <p>{info.note}</p>
      {:else}<p class="note">Nothing here yet. Creatures you see are added to the book; throw a Buddyball to catch them.</p>{/if}
    </div>
  </div>
</div>

<style>
  .dex { --portrait-size: calc(4 * var(--toolbar-height)); display: flex; flex-direction: column; gap: var(--space-medium); flex: 1; min-height: var(--zero); }
  .dex-head { display: flex; align-items: center; gap: var(--space-large); }
  .dex-head .meter { flex: none; width: calc(10 * var(--toolbar-height)); }
  .dex-filters { display: flex; gap: var(--space-medium); margin-left: auto; }
  .mark { min-width: calc(2 * var(--space-large)); text-align: right; color: var(--muted); flex: none; }
  .stateline { order: 3; margin-left: auto; color: var(--muted); font-size: var(--font-size-small); }
  .portrait { width: var(--portrait-size); height: var(--portrait-size); background: var(--panel); box-shadow: var(--sunken-bevel); display: flex; align-items: center; justify-content: center; }
  .portrait img { width: var(--full); height: var(--full); image-rendering: pixelated; }
  .portrait.shadow img { filter: brightness(0.35); }
</style>
