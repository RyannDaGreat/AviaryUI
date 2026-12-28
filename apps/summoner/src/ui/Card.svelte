<!--
  Card: one card drawn from its definition. Sizes come from the container width (the parent sets the card's width);
  inside, everything is a share of that width (see the --card-* tokens in app.css).
  Props: card (definition), face (false = back), pos ('def' turns it sideways), atk/def (current values, coloured when changed),
  mini (no rules text: board and list size), plus state marks: selected, glow (has a legal action), target (can be chosen), dim.
-->
<script>
  import {cardArtUrl, cardBackSvg} from '../art/art.js';
  let {card, face = true, pos = 'atk', atk = null, def = null, level = null, mini = false, selected = false, glow = false, target = false, dim = false, counters = 0, charges = 0, count = 0, sideways = false, label = null, setMark = false} = $props();

  const TYPE_LABEL = {creature: 'Creature', rite: 'Rite', ambush: 'Ambush'};
  const BACK_URL = `data:image/svg+xml;utf8,${encodeURIComponent(cardBackSvg())}`;
  let art = $derived(card && face ? cardArtUrl(card) : null);
  let shownLevel = $derived(level ?? card?.level ?? 0);
  const delta = (now, base) => (now === null || now === base ? '' : now > base ? 'up' : 'down');

  const SMALLEST_SCALE = 0.3;  // the loop below must end; at this share of the normal size the text would not be readable anyway
  const SCALE_STEP = 0.04;
  /**
   * Command (Svelte action). Shrinks the text of a card until all of it fits its box (`axis` 'height': a box with fixed height, 'width': a single line),
   * and again when the card changes size or the text changes. Without it the long rules text of about a sixth of the cards was cut off.
   * @param {HTMLElement} node
   * @param {{axis: 'height'|'width', size: string, text: string}} options `size`: the CSS length of the normal font size; `text` only makes the action refit when it changes.
   */
  function fit(node, options) {
    let current = options;
    const overflows = () => (current.axis === 'height' ? node.scrollHeight > node.clientHeight + 1 : node.scrollWidth > node.clientWidth + 1);
    const refit = () => {
      let scale = 1;
      node.style.fontSize = '';
      while (overflows() && scale > SMALLEST_SCALE) { scale -= SCALE_STEP; node.style.fontSize = `calc(${current.size} * ${scale})`; }
    };
    const watcher = new ResizeObserver(refit);
    watcher.observe(node);
    refit();
    return {update(next) { current = next; queueMicrotask(refit); }, destroy() { watcher.disconnect(); }};  // later: the action's update runs before Svelte writes the new text into the box
  }
</script>

<div class="card" class:down={!face} class:selected class:glow class:target class:dim class:side={pos === 'def' && face || sideways}
     data-el={card?.element ?? (card?.type === 'ambush' ? 'shade' : 'neutral')} data-type={card?.type ?? 'back'} aria-label={face && card ? card.name : label ?? 'Face-down card'}>
 <div class="frame">
  {#if !face || !card}
    <img class="back" src={BACK_URL} alt="" draggable="false" />
  {:else}
    <div class="name" class:mini use:fit={{axis: 'width', size: mini ? 'var(--card-mini-name-size)' : 'var(--card-name-size)', text: card.name}}>{card.name}</div>
    {#if card.type === 'creature' && !mini}<div class="stars" aria-label={`Level ${shownLevel}`}>{#each Array(Math.min(shownLevel, 12)) as _, i}<span class="star" style:grid-column={i + 1}></span>{/each}</div>{/if}
    <div class="art" class:mini><img src={art} alt="" draggable="false" />{#if mini && card.type === 'creature'}<span class="lv">{shownLevel}</span>{/if}</div>
    {#if !mini}<div class="band"><span>{TYPE_LABEL[card.type]} · {card.sub}{card.type === 'creature' ? ` · ${card.kind}` : ''}</span><span class="elem">{card.element ?? card.type}</span></div>{/if}
    {#if !mini}<div class="text" use:fit={{axis: 'height', size: 'var(--card-text-size)', text: card.text}}>{card.text}</div>{/if}
    {#if card.type === 'creature'}
      <div class="stats" class:mini><span class={delta(atk, card.atk)}>ATK {atk ?? card.atk}</span><span class={delta(def, card.def)}>DEF {def ?? card.def}</span></div>
    {:else if mini}<div class="stats mini kind"><span>{card.type}</span></div>{/if}
    {#if counters > 0}<span class="badge counters" aria-label={`${counters} counters`}>{counters}</span>{/if}
    {#if charges > 0}<span class="badge charges" aria-label={`${charges} charges`}>{charges}</span>{/if}
  {/if}
  {#if setMark}<span class="badge setmark">Set</span>{/if}
  {#if count > 1}<span class="badge copies">x{count}</span>{/if}
 </div>
</div>

<style>
  .card { container-type: inline-size; position: relative; width: var(--full); aspect-ratio: 5 / 7; border-radius: var(--card-radius); overflow: hidden; box-shadow: var(--card-shadow); user-select: none;
    --el-main: var(--el-neutral); --el-deep: var(--el-neutral-dark); transition: transform var(--anim-fast), box-shadow var(--anim-fast), opacity var(--anim-fast); }
  .frame { width: var(--full); height: var(--full); color: var(--card-ink); background: linear-gradient(160deg, var(--card-paper), color-mix(in srgb, var(--card-paper) 70%, var(--el-main)));
    border: var(--card-line) solid color-mix(in srgb, var(--el-main) 60%, var(--card-ink)); display: grid; grid-template-rows: auto auto auto auto 1fr auto; padding: var(--card-pad); gap: var(--card-line); border-radius: var(--card-radius); }
  .card[data-el='frost'] { --el-main: var(--el-frost); --el-deep: var(--el-frost-dark); }
  .card[data-el='ember'] { --el-main: var(--el-ember); --el-deep: var(--el-ember-dark); }
  .card[data-el='gale'] { --el-main: var(--el-gale); --el-deep: var(--el-gale-dark); }
  .card[data-el='stone'] { --el-main: var(--el-stone); --el-deep: var(--el-stone-dark); }
  .card[data-el='spark'] { --el-main: var(--el-spark); --el-deep: var(--el-spark-dark); }
  .card[data-el='shade'] { --el-main: var(--el-shade); --el-deep: var(--el-shade-dark); }
  .card[data-el='bloom'] { --el-main: var(--el-bloom); --el-deep: var(--el-bloom-dark); }
  .card[data-el='radiant'] { --el-main: var(--el-radiant); --el-deep: var(--el-radiant-dark); }
  .card[data-type='rite'] .frame { background: linear-gradient(160deg, var(--card-rite-paper), color-mix(in srgb, var(--type-rite) 55%, var(--card-rite-paper))); }
  .card[data-type='ambush'] .frame { background: linear-gradient(160deg, var(--card-ambush-paper), color-mix(in srgb, var(--type-ambush) 55%, var(--card-ambush-paper))); }
  .card.down .frame { padding: var(--zero); border-color: var(--el-shade); background: var(--card-back-color); }
  .back { width: var(--full); height: var(--full); object-fit: cover; display: block; }
  .side { transform: rotate(90deg) scale(var(--card-sideways-scale)); }
  .name { background: var(--el-deep); color: var(--card-paper); font-family: var(--font-label); font-size: var(--card-name-size); height: var(--card-name-height); display: flex; align-items: center; padding: var(--zero) var(--card-pad); border-radius: calc(var(--card-radius) / 2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; letter-spacing: 0; }
  .name.mini { font-size: var(--card-mini-name-size); height: var(--card-mini-name-height); }
  .stars { display: grid; grid-template-columns: repeat(var(--card-levels), 1fr); height: var(--card-star-size); direction: rtl; }
  .star { background: color-mix(in srgb, var(--card-star) 90%, var(--card-ink)); clip-path: polygon(50% 0, 62% 36%, 100% 38%, 70% 60%, 80% 100%, 50% 76%, 20% 100%, 30% 60%, 0 38%, 38% 36%); width: var(--card-star-size); height: var(--card-star-size); }
  .art { position: relative; aspect-ratio: var(--card-art-ratio); overflow: hidden; border: var(--card-line) solid var(--el-deep); border-radius: calc(var(--card-radius) / 3); background: var(--el-deep); }
  .art.mini { aspect-ratio: auto; height: var(--full); min-height: var(--zero); }
  .art img { width: var(--full); height: var(--full); object-fit: cover; display: block; }
  .lv { position: absolute; left: var(--card-pad); top: var(--card-pad); background: var(--card-scrim); color: var(--card-level-text); font-size: var(--card-mini-stat-size); padding: var(--zero) var(--card-pad); border-radius: var(--card-pad); }
  .band { display: flex; justify-content: space-between; font-size: var(--card-band-size); color: var(--el-deep); font-family: var(--font-label); text-transform: uppercase; letter-spacing: 0; }
  .text { font-size: var(--card-text-size); line-height: var(--card-text-leading); overflow: hidden; background: var(--card-text-wash); border-radius: calc(var(--card-radius) / 3); padding: var(--card-pad); letter-spacing: 0; }
  .stats { white-space: nowrap; display: flex; justify-content: space-between; font-family: var(--font-label); font-size: var(--card-stat-size); height: var(--card-stat-height); align-items: center; padding: var(--zero) var(--card-pad); letter-spacing: 0; }
  .stats.mini { font-size: var(--card-mini-stat-size); height: var(--card-mini-stat-height); }
  .stats.kind { justify-content: center; text-transform: uppercase; color: var(--el-deep); }
  .up { color: var(--card-stat-up); } .down { color: var(--card-stat-down); }
  .card:not(.mini) .art { min-height: var(--zero); }
  .badge { position: absolute; background: var(--card-badge-bg); color: var(--card-badge-text); font-size: var(--card-mini-stat-size); padding: var(--zero) var(--card-pad); border-radius: var(--card-pad); }
  .counters { right: var(--card-pad); top: var(--card-mini-name-height); background: var(--card-counter); }
  .charges { left: var(--card-pad); bottom: var(--card-mini-stat-height); background: var(--card-charge); }
  .setmark { left: var(--card-pad); bottom: var(--card-pad); background: var(--el-shade); }
  .copies { right: var(--card-pad); bottom: var(--card-pad); background: var(--accent); color: var(--accent-contrast); }
  .selected { outline: var(--focus-ring) solid var(--accent); outline-offset: var(--ring-width); }
  .glow { box-shadow: 0 0 0 var(--ring-width) var(--accent), 0 0 var(--glow-blur) var(--accent); }
  .target { box-shadow: 0 0 0 var(--ring-width) var(--warn), 0 0 var(--glow-blur) var(--warn); }
  .dim { opacity: var(--dim); }
</style>
