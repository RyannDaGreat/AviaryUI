<!--
  StyleSection — the Format pane's look of the selected shapes, lines and pictures (all of them at once): quick styles,
  change shape (keeps the box), fill (none, solid, linear or radial gradient with 2–3 stops, picture, grid pattern),
  line (colour, width, dash; route and ends for connectors) and shadow (presets, colour, blur, distance, angle).
  Opacity is in the Geometry section. A blank value means the selection differs. Each change is one undo step;
  scrubbing a field is one step too.
-->
<script>
  import Dropdown from "../../aviary/svelte/Dropdown.svelte";
  import NumberField from "../../components/ui/NumberField.svelte";
  import ColorPicker from "../../components/ui/ColorPicker.svelte";
  import {app, edit, beginGesture, endGesture} from "../../lib/state/app.svelte.js";
  import {GEOMS} from "../../lib/model/shapes.js";
  import {resolveColor} from "../../lib/model/themes.js";
  import {cssFill, shadowFilter} from "../../lib/render/paint.js";
  import {liveElement, afterGeometry} from "../../canvas/commands.svelte.js";
  import {pickImageFiles, readAsDataURL, addAsset} from "../../io/assets.js";
  import ShapeGallery from "../../elements/ShapeGallery.svelte";
  import LinePreview from "../../elements/LinePreview.svelte";
  import {QUICK_STYLES, SHADOW_PRESETS, FILL_TYPES, DASHES, ENDS, shadowPresetOf, shadowPolar, withPolar, fillOfType, withStops} from "../../elements/styles.js";

  let {elements = []} = $props();
  let shapeOpen = $state(false), quickOpen = $state(false);
  const shapes = $derived(elements.filter(el => el.type === "shape"));
  const lined = $derived(elements.filter(el => el.type === "shape" || el.type === "connector" || el.type === "image"));
  const connectors = $derived(elements.filter(el => el.type === "connector"));
  const geomShapes = $derived(shapes.filter(el => !el.textbox && el.geom !== "icon"));
  const fill = $derived(same(shapes.map(el => JSON.stringify(el.fill ?? {type: "none"}))));
  const fillObj = $derived(fill === undefined ? null : JSON.parse(fill));
  const stroke = $derived(same(lined.map(el => JSON.stringify(el.stroke ?? null))));
  const strokeObj = $derived(stroke === undefined ? undefined : JSON.parse(stroke));
  const shadow = $derived(same(lined.map(el => JSON.stringify(el.shadow ?? null))));
  const shadowObj = $derived(shadow === undefined ? undefined : JSON.parse(shadow));
  const polar = $derived(shadowObj ? shadowPolar(shadowObj) : null);
  const geom = $derived(same(geomShapes.map(el => el.geom)));
  const theme = $derived(app.deck.theme);
  const FIT_ITEMS = [{value: "cover", label: "Fill"}, {value: "contain", label: "Fit"}];
  const ROUTES = [{value: "straight", label: "Straight", icon: "mdi:vector-line"}, {value: "elbow", label: "Elbow", icon: "mdi:vector-polyline"}, {value: "curved", label: "Curved", icon: "mdi:vector-curve"}];
  const DEFAULT_LINE = {color: "text", width: 2, dash: "solid"};  // a line switched on from none

  /** Pure function. The common value of a list, or undefined when they differ (or the list is empty). @example same([2, 2]) // 2 @example same([1, 2]) // undefined */
  function same(values) {
    return values.length && values.every(v => v === values[0]) ? values[0] : undefined;
  }

  /** Command. Scrubbing a field is one undo step. @param {"start"|"end"} phase */
  function gesture(phase) {
    if (phase === "start") beginGesture("Style"); else endGesture();
  }

  /**
   * Command. Change every element of a kind in the selection, one undo step.
   *
   * @param {string} label
   * @param {object[]} targets - shapes, lined or connectors
   * @param {(live: object) => void} fn
   */
  function apply(label, targets, fn) {
    const ids = targets.map(el => el.id);
    if (!ids.length) return;
    edit(label, () => { for (const id of ids) fn(liveElement(id)); afterGeometry(); });
  }

  /** Command. Set the shapes' fill type (a picture asks for a file). @param {string} type */
  async function setFillType(type) {
    if (type !== "image") { apply("Fill", shapes, el => { el.fill = fillOfType(el.fill, type); }); return; }
    const [file] = await pickImageFiles(false);
    if (!file) return;
    const assetId = addAsset({mime: file.type || "image/png", name: file.name ?? "image", data: await readAsDataURL(file)});
    apply("Picture fill", shapes, el => { el.fill = {type: "image", assetId, fit: "cover"}; });
  }

  /** Command. Patch the shapes' fill (only those whose fill has the same type). @param {string} label @param {object} patch */
  function patchFill(label, patch) {
    apply(label, shapes.filter(el => el.fill?.type === fillObj?.type), el => { el.fill = {...el.fill, ...patch}; });
  }

  /** Command. Patch the line of the lined elements, switching it on if needed. @param {string} label @param {object} patch */
  function patchStroke(label, patch) {
    apply(label, lined, el => { el.stroke = {...(el.stroke ?? DEFAULT_LINE), ...patch}; });
  }

  /** Command. Set or clear the shadow of the lined elements. @param {string} label @param {(old: object|null) => object|null} fn */
  function setShadow(label, fn) {
    apply(label, lined, el => { el.shadow = fn(el.shadow ?? null); });
  }

  /** Command. Apply a quick style to the shapes (and their text colour). @param {object} q */
  function quick(q) {
    quickOpen = false;
    apply(`Style: ${q.name}`, shapes, el => {
      el.fill = structuredClone(q.fill); el.stroke = q.stroke && structuredClone(q.stroke); el.shadow = q.shadow && structuredClone(q.shadow);
      if (el.text && !el.textbox) el.text.defaults = {...el.text.defaults, color: q.textColor};
    });
  }

  /** Command. Swap the shapes' preset, keeping their boxes (the adjustment resets to the new preset's). @param {string} key */
  function changeShape(key) {
    shapeOpen = false;
    apply("Change shape", geomShapes, el => { el.geom = key; delete el.adj; });
  }
</script>

<div class="theme-toolbar pane-title"><span class="bar-label">Style</span></div>
{#if shapes.length}
  <div class="theme-toolbar">
    <span class="bar-label sq-3">Quick</span>
    <div class="bar-slot fill">
      <Dropdown items={[]} action bind:open={quickOpen} triggerClass="menu-label" ariaLabel="Quick styles">
        {#snippet trigger()}<span class="dd-trigger-label">Quick styles</span><iconify-icon class="caret" icon="mdi:chevron-down"></iconify-icon>{/snippet}
        {#snippet header()}
          <div class="quick-grid">
            {#each QUICK_STYLES as q}
              <button type="button" class="quick" title={q.name} aria-label={q.name} onclick={() => quick(q)}>
                <span class="swatch" style:background={cssFill(q.fill, theme, app.deck.assets)} style:filter={shadowFilter(q.shadow, theme)}
                  style:box-shadow={q.stroke ? `inset 0 0 0 ${q.stroke.width}px ${resolveColor(q.stroke.color, theme)}` : null}
                  style:color={resolveColor(q.textColor, theme)}>Abc</span>
              </button>
            {/each}
          </div>
        {/snippet}
      </Dropdown>
    </div>
  </div>
{/if}
{#if geomShapes.length}
  <div class="theme-toolbar">
    <span class="bar-label sq-3">Shape</span>
    <div class="bar-slot fill">
      <Dropdown items={[]} action bind:open={shapeOpen} menuSquares={9} alignRight ariaLabel="Change shape">
        {#snippet trigger()}<span class="dd-trigger-label">{geom ? GEOMS[geom]?.name ?? geom : ""}</span><iconify-icon class="caret" icon="mdi:chevron-down"></iconify-icon>{/snippet}
        {#snippet header()}<ShapeGallery columns={9} current={geom} onpick={changeShape} />{/snippet}
      </Dropdown>
    </div>
  </div>
{/if}

{#if shapes.length}
  <div class="theme-toolbar">
    <span class="bar-label sq-3">Fill</span>
    <div class="bar-slot sq-3"><Dropdown items={FILL_TYPES} value={fillObj?.type} placeholder="" ariaLabel="Fill type" onchange={setFillType} /></div>
    {#if fillObj?.type === "solid" || fillObj?.type === "pattern"}
      <div class="bar-slot sq-1"><ColorPicker value={fillObj.color} label="Fill colour" alignRight onchange={color => patchFill("Fill colour", {color})} /></div>
    {/if}
    {#if fillObj?.type === "image"}
      <div class="bar-slot sq-2"><Dropdown items={FIT_ITEMS} value={fillObj.fit ?? "cover"} ariaLabel="Picture fit" onchange={fit => patchFill("Picture fit", {fit})} /></div>
    {/if}
  </div>
  {#if fillObj?.type === "gradient" || fillObj?.type === "radial"}
    <div class="theme-toolbar">
      <span class="bar-label sq-3">Stops</span>
      {#each fillObj.stops as stop, i}
        <div class="bar-slot sq-1"><ColorPicker value={stop.color} label="Stop {i + 1} colour" alignRight onchange={color => patchFill("Gradient colour", {stops: withStops(fillObj.stops, "color", i, color)})} /></div>
      {/each}
      {#if fillObj.stops.length < 3}
        <button class="icon-button theme-control" type="button" aria-label="Add middle stop" onclick={() => patchFill("Add stop", {stops: withStops(fillObj.stops, "add")})}><iconify-icon icon="mdi:plus"></iconify-icon></button>
      {:else}
        <button class="icon-button theme-control" type="button" aria-label="Remove middle stop" onclick={() => patchFill("Remove stop", {stops: withStops(fillObj.stops, "remove")})}><iconify-icon icon="mdi:minus"></iconify-icon></button>
      {/if}
    </div>
    <div class="theme-toolbar">
      {#if fillObj.type === "gradient"}
        <span class="bar-label sq-3">Angle</span>
        <NumberField class="sq-2" name="Gradient angle" unit="°" value={fillObj.angle ?? 180} step={5} ongesture={gesture} onchange={angle => patchFill("Gradient angle", {angle: ((angle % 360) + 360) % 360})} />
        <button class="icon-button theme-control" type="button" aria-label="Turn gradient 45°" onclick={() => patchFill("Gradient angle", {angle: ((fillObj.angle ?? 180) + 45) % 360})}><iconify-icon icon="mdi:rotate-right-variant"></iconify-icon></button>
      {:else}
        <span class="bar-label sq-3">Centre</span>
        <!-- 0–100: the centre is a percentage of the shape's box -->
        <NumberField class="sq-2" label="X" name="Gradient centre X" unit="%" value={fillObj.cx ?? 50} ongesture={gesture} onchange={cx => patchFill("Gradient centre", {cx})} />
        <NumberField class="sq-2" label="Y" name="Gradient centre Y" unit="%" value={fillObj.cy ?? 50} ongesture={gesture} onchange={cy => patchFill("Gradient centre", {cy})} />
      {/if}
    </div>
  {/if}
{/if}

{#if lined.length}
  <div class="theme-toolbar">
    <span class="bar-label sq-3">Line</span>
    <div class="bar-slot sq-1"><ColorPicker value={strokeObj === undefined ? undefined : strokeObj?.color ?? null} icon="mdi:border-color" label="Line colour" allowNone alignRight
      onchange={color => color === null ? apply("No line", lined.filter(el => el.type !== "connector"), el => { el.stroke = null; }) : patchStroke("Line colour", {color})} /></div>
    <!-- min 0: a negative line width is not drawable -->
    <NumberField class="sq-2" label="W" name="Line width" value={strokeObj === undefined ? undefined : strokeObj?.width ?? 0} min={0} step={0.5} decimals={1} ongesture={gesture} onchange={width => patchStroke("Line width", {width})} />
    <div class="bar-slot sq-2">
      <Dropdown items={DASHES.map(d => ({value: d, label: d}))} value={strokeObj?.dash ?? (strokeObj ? "solid" : undefined)} menuSquares={2} ariaLabel="Dash" title="Dash" onchange={dash => patchStroke("Dash", {dash})}>
        {#snippet trigger()}<LinePreview dash={strokeObj?.dash ?? "solid"} />{/snippet}
        {#snippet item(it)}<span class="preview-row"><LinePreview dash={it.value} /></span>{/snippet}
      </Dropdown>
    </div>
  </div>
{/if}
{#if connectors.length}
  {@const route = same(connectors.map(el => el.route ?? "straight"))}
  {@const head = same(connectors.map(el => el.headEnd ?? "none"))}
  {@const tail = same(connectors.map(el => el.tailEnd ?? "none"))}
  <div class="theme-toolbar">
    <span class="bar-label sq-3">Route</span>
    {#each ROUTES as r}
      <button class="icon-button theme-control" class:active={route === r.value} type="button" aria-label={r.label} aria-pressed={route === r.value}
        onclick={() => apply("Connector route", connectors, el => { el.route = r.value; })}><iconify-icon icon={r.icon}></iconify-icon></button>
    {/each}
  </div>
  <div class="theme-toolbar">
    <span class="bar-label sq-3">Ends</span>
    {#each [["headEnd", "Start", head], ["tailEnd", "End", tail]] as [key, label, value]}
      <div class="bar-slot sq-2">
        <Dropdown items={ENDS.map(e => ({value: e, label: e}))} {value} menuSquares={2} ariaLabel="{label} arrow" title="{label} arrow" onchange={v => apply(`${label} arrow`, connectors, el => { el[key] = v; })}>
          {#snippet trigger()}<span class:mirror={key === "headEnd"}><LinePreview end={value ?? "none"} /></span>{/snippet}
          {#snippet item(it)}<span class="preview-row" class:mirror={key === "headEnd"}><LinePreview end={it.value} /></span>{/snippet}
        </Dropdown>
      </div>
    {/each}
    <button class="icon-button theme-control" type="button" aria-label="Swap ends" onclick={() => apply("Swap ends", connectors, el => { [el.headEnd, el.tailEnd] = [el.tailEnd, el.headEnd]; })}><iconify-icon icon="mdi:swap-horizontal"></iconify-icon></button>
  </div>
{/if}

{#if lined.length}
  <div class="theme-toolbar">
    <span class="bar-label sq-3">Shadow</span>
    <div class="bar-slot sq-3">
      <Dropdown items={[...SHADOW_PRESETS, ...(shadowObj && shadowPresetOf(shadowObj) === "custom" ? [{value: "custom", label: "Custom", disabled: true}] : [])]}
        value={shadowObj === undefined ? undefined : shadowPresetOf(shadowObj)} placeholder="" ariaLabel="Shadow"
        onchange={v => setShadow("Shadow", () => structuredClone(SHADOW_PRESETS.find(p => p.value === v).shadow))} />
    </div>
    {#if shadowObj}
      <div class="bar-slot sq-1"><ColorPicker value={shadowObj.color} icon="mdi:box-shadow" label="Shadow colour" alignRight onchange={color => setShadow("Shadow colour", s => s && {...s, color})} /></div>
    {/if}
  </div>
  {#if shadowObj}
    <div class="theme-toolbar">
      <span class="bar-label sq-3">Blur, dist.</span>
      <!-- min 0: a negative blur or distance is not drawable -->
      <NumberField class="sq-2" label="B" name="Shadow blur" value={shadowObj.blur ?? 0} min={0} ongesture={gesture} onchange={blur => setShadow("Shadow blur", s => s && {...s, blur})} />
      <NumberField class="sq-2" label="D" name="Shadow distance" value={polar.distance} min={0} ongesture={gesture} onchange={d => setShadow("Shadow distance", s => s && withPolar(s, d, shadowPolar(s).angle))} />
    </div>
    <div class="theme-toolbar">
      <span class="bar-label sq-3">Angle</span>
      <NumberField class="sq-2" name="Shadow angle" unit="°" value={polar.angle} step={5} ongesture={gesture} onchange={a => setShadow("Shadow angle", s => s && withPolar(s, shadowPolar(s).distance, a))} />
    </div>
  {/if}
{/if}

<style>
  .fill { flex: 1; min-width: var(--zero); }
  .caret { margin-left: auto; color: var(--muted); }
  .preview-row { display: flex; align-items: center; height: var(--full); }
  .mirror { display: inline-flex; transform: scaleX(-1); }
  .quick-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--space-small); }
  .quick { aspect-ratio: 3 / 2; padding: var(--space-small); min-height: var(--zero); border: var(--line-width) solid var(--line); background: var(--canvas); cursor: pointer; display: flex; }
  .quick:hover { border-color: var(--strong-line); }
  .swatch { flex: 1; display: grid; place-items: center; border-radius: var(--quick-radius); font-size: var(--font-size-small); font-weight: 600; }
</style>
