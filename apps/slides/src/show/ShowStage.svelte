<!--
  ShowStage — one show player's picture at a given width: the slide with its animation looks, its entry transition
  (two slide layers, or morph's interpolated elements), pen ink, the laser dot, the slide number and, optionally, the
  black/white and end screens. With `interactive`, a click advances (if the slide advances on click), right-click goes
  back, and the pen and laser tools draw and point on the slide.
-->
<script>
  import SlideView from "../lib/render/SlideView.svelte";
  import {restFrame} from "./timeline.js";
  import {transitionLayers, morphElements, layerCss} from "./transitions.js";

  let {player, width, interactive = false, screens = false, clip = true} = $props();

  const CLICK_SLOP = 4;  // px a press may move and still count as a click (not a pen stroke or a drag)
  const NONE = {type: "none"};
  const deck = $derived(player.deck);
  const height = $derived(width * deck.size.h / deck.size.w);
  const slide = $derived(deck.slides[player.slide]);
  const tr = $derived(player.transition);
  const effect = $derived(slide.transition?.effect ?? "none");
  const layers = $derived(tr ? transitionLayers(effect, tr.p, slide.transition?.direction ?? "right", {w: width, h: height}) : null);
  const anim = $derived(tr ? player.animAt(player.slide, restFrame(0)) : player.anim);
  const fromAnim = $derived(tr && tr.from !== null ? player.animAt(tr.from, restFrame(player.stepCount(tr.from))) : null);
  const morph = $derived(tr && effect === "morph" && tr.from !== null ? morphFrame(tr) : null);
  const strokes = $derived(player.ink[slide.id] ?? []);
  let drawing = $state(null);  // the stroke being drawn: [[x, y]...] slide units

  /**
   * Query. Morph's three layers at the transition's progress: the old slide's backdrop, the new backdrop fading in, and
   * the matched elements interpolated (elements hidden at the end of the old slide or before the new one's entrances
   * stay out).
   */
  function morphFrame(transition) {
    const from = player.info(transition.from).resolved, to = player.info(player.slide).resolved;
    const shown = (els, looks) => els.filter(el => looks?.[el.id]?.visible !== false);
    return {from, to, elements: morphElements(shown(from.elements, fromAnim), shown(to.elements, anim), transition.p, deck.theme)};
  }

  /** Query. A pointer position in slide units. @param {PointerEvent} e @returns {[number, number]} */
  function slidePoint(e) {
    const r = e.currentTarget.getBoundingClientRect();
    return [Math.round((e.clientX - r.left) / r.width * deck.size.w), Math.round((e.clientY - r.top) / r.height * deck.size.h)];
  }

  /** Command. Press: start a pen stroke, or watch for a click that advances. */
  function down(e) {
    if (!interactive || e.button !== 0) return;
    if (player.tool === "pen") { e.currentTarget.setPointerCapture(e.pointerId); drawing = [slidePoint(e)]; return; }
    const x = e.clientX, y = e.clientY, target = e.currentTarget;
    const up = u => {
      target.removeEventListener("pointerup", up);
      if (Math.hypot(u.clientX - x, u.clientY - y) <= CLICK_SLOP && slide.advance?.onClick !== false) player.next();
    };
    target.addEventListener("pointerup", up);
  }

  /** Command. Move: extend the stroke, or move the laser dot. */
  function move(e) {
    if (!interactive) return;
    if (drawing) drawing = [...drawing, slidePoint(e)];
    else if (player.tool === "laser") { const [x, y] = slidePoint(e); player.setLaser({x, y}); }
  }

  /** Command. Release: the stroke joins the slide's ink. */
  function up() {
    if (!drawing) return;
    player.setInk([...$state.snapshot(strokes), {points: drawing}]);
    drawing = null;
  }

  /** Pure function. A stroke's SVG points list. @example points([[1, 2], [3, 4]]) // "1,2 3,4" */
  const points = list => list.map(p => p.join(",")).join(" ");
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (Pointer gestures on the projected slide; every action also has a key: N/P, arrows, L, Ctrl+P.) -->
<div class="stage" class:clip class:pen={interactive && player.tool === "pen"} class:laser={interactive && player.tool === "laser"}
  style:width="{width}px" style:height="{height}px" style:perspective={layers?.perspective}
  onpointerdown={down} onpointermove={move} onpointerup={up} onpointerleave={() => interactive && player.tool === "laser" && player.setLaser(null)}
  oncontextmenu={e => { if (interactive) { e.preventDefault(); player.prev(); } }}>
  {#if morph}
    <div class="layer" style={layerCss(layers.from)}><SlideView {deck} slide={deck.slides[tr.from]} {width} mode="show" override={{background: morph.from.background, under: morph.from.under, elements: []}} /></div>
    <div class="layer" style={layerCss(layers.to)}><SlideView {deck} {slide} {width} mode="show" override={{background: morph.to.background, under: morph.to.under, elements: []}} /></div>
    <div class="layer top"><SlideView {deck} {slide} {width} mode="show" override={{background: NONE, under: [], elements: morph.elements}} /></div>
  {:else if layers}
    {#if tr.from !== null}<div class="layer" style={layerCss(layers.from)}><SlideView {deck} slide={deck.slides[tr.from]} {width} mode="show" anim={fromAnim} /></div>{/if}
    <div class="layer" style={layerCss(layers.to)}><SlideView {deck} {slide} {width} mode="show" {anim} /></div>
  {:else}
    <div class="layer"><SlideView {deck} {slide} {width} mode="show" {anim} /></div>
  {/if}
  {#if strokes.length || drawing || player.laser}
    <svg class="ink" viewBox="0 0 {deck.size.w} {deck.size.h}" aria-hidden="true">
      {#each strokes as stroke}<polyline points={points(stroke.points)} />{/each}
      {#if drawing}<polyline points={points(drawing)} />{/if}
      {#if player.laser && !tr}<circle class="glow" cx={player.laser.x} cy={player.laser.y} /><circle class="dot" cx={player.laser.x} cy={player.laser.y} />{/if}
    </svg>
  {/if}
  {#if deck.show?.slideNumbers && !player.ended}
    <span class="number" style:font-size="{width / deck.size.w}px"><span>{player.order.indexOf(player.slide) + 1} / {player.order.length}</span></span>
  {/if}
  {#if screens && player.blank}<div class="blank {player.blank}"></div>{/if}
  {#if screens && player.ended}<div class="blank black end"><span>End of slide show</span></div>{/if}
</div>

<style>
  .stage { position: relative; flex: none; isolation: isolate; }  /* its layers' z-indexes stay inside: screens and bars drawn over the stage cover all of it */
  .clip { overflow: hidden; }
  .layer { position: absolute; inset: var(--zero); }
  .layer.top { z-index: 3; }
  .pen { cursor: crosshair; }
  .laser { cursor: none; }
  .ink { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); z-index: 4; pointer-events: none; overflow: visible; }
  .ink polyline { fill: none; stroke: var(--show-ink); stroke-width: var(--show-ink-width); stroke-linecap: round; stroke-linejoin: round; }
  .ink .dot { r: var(--show-laser-radius); fill: var(--show-laser); }
  .ink .glow { r: var(--show-laser-glow); fill: color-mix(in srgb, var(--show-laser) 28%, transparent); }
  .number { position: absolute; right: var(--zero); bottom: var(--zero); z-index: 5; pointer-events: none; }  /* font-size: 1 slide unit in px, so the em sizes below scale with the slide */
  .number span { display: block; margin: 1em; padding: 0.3em 0.7em; font-size: calc(var(--show-number-size) * 1em); font-family: var(--font-interface); color: var(--show-number-ink); background: var(--show-number-plate); }
  .blank { position: absolute; inset: var(--zero); z-index: 6; }
  .blank.black { background: var(--show-black); }
  .blank.white { background: var(--show-white); }
  .end { display: grid; place-items: center; color: var(--show-end-ink); font-size: var(--font-size-normal); letter-spacing: var(--letter-spacing); }
</style>
