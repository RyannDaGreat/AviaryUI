<!--
  Board: the table. The viewer's side is at the bottom. Draws zones, cards, life, phase and chain; it does not decide anything:
  clicks go out through onpick / onpile / ondirect. Marks: glow = the card has a legal action, target = the card can be chosen.
-->
<script>
  import Card from '../ui/Card.svelte';
  import {canSee, PHASES, PHASE_LABEL, thousands} from './view.js';

  let {v, viewer, reveal = false, glow = new Set(), targets = new Set(), selected = null, directTarget = false, onpick, onhover, onpile, ondirect} = $props();

  const SLOTS = [0, 1, 2, 3, 4];
  const FLASH_MS = 1600;  // how long a life change stays on screen
  const START_LIFE = 8000;  // the bar is full at the starting life (see RULES.md)
  let foe = $derived(1 - viewer);
  let flashes = $state([null, null]);
  let lastLife = [null, null];
  $effect(() => {
    v.life.forEach((life, p) => {
      if (lastLife[p] !== null && life !== lastLife[p]) {
        const delta = life - lastLife[p], id = Math.random();
        flashes[p] = {delta, id};
        setTimeout(() => { if (flashes[p]?.id === id) flashes[p] = null; }, FLASH_MS);
      }
      lastLife[p] = life;
    });
  });
  const lifeShare = p => Math.max(0, Math.min(1, v.life[p] / START_LIFE));
  const mine = uid => v.cards[uid].ctrl === viewer;
</script>

{#snippet card(uid)}
  {@const i = v.cards[uid]}
  {@const seen = canSee(i, viewer, reveal)}
  {@const down = !i.face && ['mon', 'sup'].includes(i.zone)}
  <button class="slot-card" data-uid={uid} aria-label={seen ? i.name : 'Face-down card'}
          onclick={() => onpick(uid)} onpointerenter={() => onhover(uid)} onfocus={() => onhover(uid)}>
    <Card card={seen ? i.d : null} face={seen} pos={i.pos} atk={i.type === 'creature' ? i.atk : null} def={i.type === 'creature' ? i.def : null} level={i.type === 'creature' ? i.level : null}
          mini glow={glow.has(uid)} target={targets.has(uid)} selected={selected === uid} dim={seen && down} setMark={seen && down} sideways={down && i.pos === 'def' && i.zone === 'mon'}
          counters={i.counters} charges={i.charges} />
  </button>
{/snippet}

{#snippet pile(p, zone, hidden = false)}
  {@const list = v.players[p][zone]}
  {@const top = list.at(-1)}
  <button class="pile" class:glow={list.some(u => glow.has(u))} class:empty={!list.length} class:shows-card={list.length > 0 && !hidden} onclick={() => onpile(p, zone)} aria-label={`${v.names[p]} ${zone}, ${list.length} cards`}>
    {#if list.length}<Card card={hidden ? null : v.cards[top].d} face={!hidden} mini label={zone} />{/if}
    <span class="pile-name">{zone}</span><span class="pile-count">{list.length}</span>
  </button>
{/snippet}

{#snippet slot(uid, empty)}
  <div class="slot" class:filled={uid !== null}>
    {#if uid !== null}{@render card(uid)}{:else}<span class="slot-empty">{empty}</span>{/if}
  </div>
{/snippet}

{#snippet side(p)}
  {@const own = p === viewer || reveal}
  <div class="row supports">
    <div class="slot terrain">{#if v.players[p].terrain != null}{@render card(v.players[p].terrain)}{:else}<span class="slot-empty">Terrain</span>{/if}</div>
    {#each SLOTS as i}{@render slot(v.players[p].sup[i], 'Support')}{/each}
    {@render pile(p, 'crypt')}
  </div>
  <div class="row creatures">
    {@render pile(p, 'vault', !own)}
    {#each SLOTS as i}{@render slot(v.players[p].mon[i], 'Creature')}{/each}
    {@render pile(p, 'deck', true)}
  </div>
{/snippet}

{#snippet life(p)}
  {@const active = v.tp === p}
  <button class="life" class:active class:aim={directTarget && p === foe} onclick={() => p === foe && ondirect()} aria-label={`${v.names[p]} life ${v.life[p]}`} data-life={p}>
    <span class="life-name">{v.names[p]}{active ? ' (turn)' : ''}</span>
    <span class="life-value">{thousands(Math.max(0, v.life[p]))}</span>
    <span class="life-bar"><span class="life-fill" style:width={`${lifeShare(p) * 100}%`}></span></span>
    {#if flashes[p]}<span class="life-flash" class:gain={flashes[p].delta > 0}>{flashes[p].delta > 0 ? '+' : ''}{thousands(flashes[p].delta)}</span>{/if}
  </button>
{/snippet}

<div class="board" data-testid="board">
  <div class="grid">
    <div class="hand foe-hand" aria-label="Opponent hand">
      {#each v.players[foe].hand as uid (uid)}<div class="hand-card">{@render card(uid)}</div>{/each}
    </div>
    {@render side(foe)}
    <div class="band">
      {@render life(foe)}
      <div class="center">
        <div class="phases" aria-label="Phase">
          {#each PHASES as ph}<span class="phase" class:now={v.phase === ph}>{PHASE_LABEL[ph]}</span>{/each}
        </div>
        <div class="chain" aria-label="Chain">
          <span class="note">Turn {v.turn} · {v.names[v.tp]}</span>
          {#if v.chain.length}
            <span class="chain-links">{#each v.chain as link, n}
              <button class="chain-link" class:mine={link.p === viewer} onpointerenter={() => onhover(link.uid)} onclick={() => onhover(link.uid)}>{n + 1}. {v.cards[link.uid].name}</button>
            {/each}</span>
          {:else}<span class="note">Chain empty</span>{/if}
        </div>
        <div class="voids">
          <button class="chip" onclick={() => onpile(foe, 'void')}>{v.names[foe]} void · {v.players[foe].void.length}</button>
          <button class="chip" onclick={() => onpile(viewer, 'void')}>{v.names[viewer]} void · {v.players[viewer].void.length}</button>
        </div>
      </div>
      {@render life(viewer)}
    </div>
    {@render side(viewer)}
    <div class="hand my-hand" aria-label="Your hand">
      {#each v.players[viewer].hand as uid (uid)}<div class="hand-card">{@render card(uid)}</div>{/each}
    </div>
  </div>
</div>

<style>
  .board { container-type: size; position: absolute; inset: var(--zero); display: grid; place-content: center; overflow: hidden; }
  .grid {
    --gaps: calc(var(--board-gap-count) * var(--slot-gap));
    --cell: min(calc(100cqw / var(--board-cols)), calc((100cqh - var(--gaps)) / var(--board-rows) / var(--card-ratio)), calc((100cqh - var(--gaps) - var(--band-min)) / (var(--board-rows) - var(--band-share)) / var(--card-ratio)));  /* the last term keeps the band at its minimum height */
    --gap: var(--slot-gap);
    display: flex; flex-direction: column; gap: var(--gap); width: calc(var(--cell) * var(--board-cols)); align-items: stretch;
  }
  .row { display: grid; grid-template-columns: repeat(var(--board-columns), var(--cell)); gap: var(--gap); width: calc(var(--cell) * var(--board-columns) + var(--gap) * (var(--board-columns) - 1)); }
  .grid { --cell-h: calc(var(--cell) * var(--card-ratio)); }
  .slot, .pile { position: relative; width: var(--cell); height: var(--cell-h); border: var(--line-width) dashed var(--line); display: flex; align-items: center; justify-content: center; background: transparent; padding: var(--zero); color: var(--muted); }
  .slot.filled { border-style: solid; border-color: transparent; }
  .slot-empty, .pile-name { font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .slot-card { display: block; width: var(--full); border: var(--zero); padding: var(--zero); background: transparent; cursor: pointer; }
  .slot-card :global(.card.side) { margin: var(--zero); }
  .pile { cursor: pointer; border-style: solid; }
  .pile.empty { border-style: dashed; }
  .pile :global(.card) { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); }
  .pile-name { position: absolute; left: var(--space-small); top: var(--space-small); z-index: 1; background: var(--panel); padding: var(--zero) var(--space-small); }
  .pile-count { position: absolute; right: var(--space-small); bottom: var(--space-small); z-index: 1; background: var(--accent); color: var(--accent-contrast); padding: var(--zero) var(--space-small); font-size: var(--pile-count-size); }
  .pile:hover, .pile.glow { border-color: var(--accent); }
  .pile.glow { box-shadow: 0 0 0 var(--ring-width) var(--accent); }
  .pile.shows-card .pile-name { display: none; }  /* the card's own name is on it */
  .hand { display: flex; justify-content: center; gap: var(--gap); height: var(--cell-h); }
  .hand-card { width: var(--cell); }
  .foe-hand { height: calc(var(--cell-h) * var(--foe-hand-share)); overflow: hidden; align-items: flex-start; }
  .band { display: grid; grid-template-columns: calc(var(--cell) * var(--life-column-scale)) 1fr calc(var(--cell) * var(--life-column-scale)); gap: var(--gap); height: max(calc(var(--cell-h) * var(--band-share)), var(--band-min)); align-items: stretch; width: calc(var(--cell) * 7 + var(--gap) * 6); }
  .center { display: flex; flex-direction: column; justify-content: center; gap: var(--space-small); min-width: var(--zero); }
  .phases { display: flex; gap: var(--space-small); justify-content: center; flex-wrap: wrap; }
  .phase { font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--muted); padding: var(--zero) var(--space-small); border: var(--line-width) solid transparent; }
  .phase.now { color: var(--accent-contrast); background: var(--accent); }
  .chain { display: flex; align-items: center; justify-content: center; gap: var(--space-medium); flex-wrap: wrap; }
  .chain-links { display: flex; gap: var(--space-small); flex-wrap: wrap; justify-content: center; }
  .chain-link { font: inherit; font-size: var(--font-size-small); color: var(--text); background: var(--raised); border: var(--line-width) solid var(--strong-line); padding: var(--zero) var(--space-small); cursor: pointer; }
  .chain-link.mine { border-color: var(--accent); }
  .voids { display: flex; gap: var(--space-small); justify-content: center; }
  .chip { font: inherit; font-size: var(--font-size-small); color: var(--muted); background: transparent; border: var(--line-width) solid var(--line); padding: var(--zero) var(--space-small); cursor: pointer; }
  .chip:hover { color: var(--text); border-color: var(--accent); }
  .life { position: relative; display: flex; flex-direction: column; justify-content: center; gap: var(--space-small); padding: var(--space-small) var(--space-medium); background: var(--panel); border: var(--line-width) solid var(--line); color: var(--text); font: inherit; text-align: left; cursor: default; }
  .life.active { border-color: var(--accent); }
  .life.aim { border-color: var(--warn); cursor: pointer; box-shadow: 0 0 0 var(--ring-width) var(--warn); }
  .life-name { font-size: var(--font-size-small); color: var(--muted); text-transform: uppercase; letter-spacing: var(--letter-spacing); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .life-value { font-family: var(--font-label); font-size: min(var(--life-size), calc((var(--cell) * var(--life-column-scale) - 2 * var(--space-medium)) / var(--life-text-em))); line-height: 1; }  /* shrinks with a small board so the number stays inside its tile */
  .life-bar { height: var(--life-bar-height); background: var(--hover); display: block; }
  .life-fill { display: block; height: var(--full); background: var(--good); transition: width var(--anim-mid); }
  .life-flash { position: absolute; right: var(--space-medium); top: var(--space-small); font-size: var(--life-size); font-family: var(--font-label); color: var(--bad); animation: rise var(--flash-time) ease-out forwards; }
  .life-flash.gain { color: var(--good); }
  @keyframes rise { from { opacity: 1; transform: translateY(var(--zero)); } to { opacity: 0; transform: translateY(calc(-1 * var(--space-large))); } }
</style>
