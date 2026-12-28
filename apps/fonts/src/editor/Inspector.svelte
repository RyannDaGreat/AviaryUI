<!--
  The properties panel (right): Glyph (name, character, alternate, the selected point, transforms), Metrics (advance, side
  bearings, font metrics), Kerning (pairs of the preview text, pairs of the glyph, a new pair), Font (names, alternates).
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {editor} from "./store.svelte.js";
  import Field from "./Field.svelte";
  import VirtualList from "./VirtualList.svelte";
  import * as P from "./pathmodel.js";
  import {familyOf, styleOf, indexOfName, indexOfChar, kerningOf, pairsOfGlyph, FEATURES} from "./fontdoc.js";
  import {adjacentPairs, glyphLabel, codeLabel} from "./layout.js";
  import {say} from "../state.svelte.js";
  import {tokenPx} from "./tokens.js";

  const TABS = [{id: "glyph", label: "Glyph"}, {id: "metrics", label: "Metrics"}, {id: "kerning", label: "Kerning"}, {id: "font", label: "Font"}];
  const KERN_STEP = 10;           // the plus and minus buttons change a pair by 10 font units
  const SCALE_UP = 1.1, SCALE_DOWN = 1 / 1.1;
  const ROTATE_STEP = 90;
  const ALIGNMENTS = [
    {mode: "left", icon: "mdi:align-horizontal-left", name: "Align left"}, {mode: "hcentre", icon: "mdi:align-horizontal-center", name: "Align centres horizontally"}, {mode: "right", icon: "mdi:align-horizontal-right", name: "Align right"},
    {mode: "top", icon: "mdi:align-vertical-top", name: "Align top"}, {mode: "vcentre", icon: "mdi:align-vertical-center", name: "Align centres vertically"}, {mode: "bottom", icon: "mdi:align-vertical-bottom", name: "Align bottom"},
  ];
  const TRANSFORMS = [
    {icon: "mdi:flip-horizontal", name: "Flip horizontally", spec: {sx: -1}, label: "Flip horizontally"}, {icon: "mdi:flip-vertical", name: "Flip vertically", spec: {sy: -1}, label: "Flip vertically"},
    {icon: "mdi:rotate-left", name: "Rotate 90° left", spec: {rotate: ROTATE_STEP}, label: "Rotate left"}, {icon: "mdi:rotate-right", name: "Rotate 90° right", spec: {rotate: -ROTATE_STEP}, label: "Rotate right"},
    {icon: "mdi:arrow-expand-all", name: "Scale up 10%", spec: {sx: SCALE_UP, sy: SCALE_UP}, label: "Scale up"}, {icon: "mdi:arrow-collapse-all", name: "Scale down 10%", spec: {sx: SCALE_DOWN, sy: SCALE_DOWN}, label: "Scale down"},
  ];

  const doc = $derived(editor.doc), glyph = $derived(editor.glyph);
  const box = $derived(P.boundsOf(editor.contours));
  const metrics = $derived(box ? {lsb: Math.round(box.xMin), rsb: Math.round(editor.advance - box.xMax), xMin: box.xMin, xMax: box.xMax} : null);
  const alternate = $derived(doc.subs.find(sub => sub.to === glyph.name) ?? null);
  const selectedPoints = $derived([...editor.selection].map(key => { const {ci, pi} = P.parseKey(key); return {ci, pi, point: editor.contours[ci]?.pts[pi]}; }).filter(item => item.point));
  const onePoint = $derived(selectedPoints.length === 1 ? selectedPoints[0].point : null);
  const onCurveSelected = $derived(selectedPoints.filter(item => item.point.t === P.ON));
  const nextKind = $derived.by(() => {
    if (onCurveSelected.length !== 1) return null;
    const {ci, pi} = onCurveSelected[0];
    return P.segmentsOf(editor.contours[ci]).find(segment => segment.start === pi)?.kind ?? null;
  });
  let featureChoice = $state("ss01"), rowHeight = $state(0);
  $effect(() => { if (alternate) featureChoice = alternate.feature; });
  $effect(() => { if (editor.tab === "kerning") rowHeight = tokenPx("--toolbar-step"); });

  /** Pure function. The glyph name for what the user typed: a name, or a character that has a glyph. @example nameFromInput(doc, "a") // "a" */
  function nameFromInput(text) {
    const trimmed = text.trim();
    if (Array.from(trimmed).length === 1) { const index = indexOfChar(doc, trimmed.codePointAt(0)); if (index >= 0) return doc.glyphs[index].name; }
    return trimmed;
  }

  // ---- the selected point ---------------------------------------------------------------------------------------------

  /** Command. Moves the one selected point to a new x or y. */
  function setPosition(axis, value) {
    const point = onePoint;
    editor.attempt(() => editor.commitContours(P.moveSelected(editor.contours, editor.selection, axis === "x" ? Math.round(value) - point.x : 0, axis === "y" ? Math.round(value) - point.y : 0), "Move point"));
  }

  // ---- kerning ----------------------------------------------------------------------------------------------------------

  let newLeft = $state(""), newRight = $state(""), newValue = $state(-KERN_STEP);
  $effect(() => { if (glyph) newLeft = glyph.unicodes.length ? String.fromCodePoint(glyph.unicodes[0]) : glyph.name; });

  const previewPairs = $derived(adjacentPairs(doc, editor.preview.text, new Set(editor.preview.feature ? [editor.preview.feature] : [])));
  const glyphPairs = $derived(pairsOfGlyph(doc, glyph.name));
  /** Query. The short label of a glyph name in the kerning rows: its character if it has one, else the name. */
  const pairLabel = name => { const index = indexOfName(doc, name); return index >= 0 && doc.glyphs[index].unicodes.length ? glyphLabel(doc.glyphs[index]) : name; };

  /** Command. Sets a pair from the "new pair" row. */
  function addPair() {
    editor.attempt(() => {
      const left = nameFromInput(newLeft), right = nameFromInput(newRight);
      for (const name of [left, right]) if (indexOfName(doc, name) < 0) throw new Error(`There is no glyph called ${name || "(empty)"}.`);
      editor.setKern(left, right, newValue);
    }, "Could not set the pair");
  }

  /** Query. The kerning value of a pair in the open document (0 when there is none). */
  const kern = (left, right) => kerningOf(doc, left, right);
  /** Command. Changes a pair by `delta`. */
  const nudgePair = (left, right, delta) => editor.attempt(() => editor.setKern(left, right, kern(left, right) + delta));
</script>

{#snippet pairRow(left, right)}
  <div class="theme-toolbar pair-row">
    <span class="bar-readout joined-control sq-3" title="{left} {right}">{pairLabel(left)}  {pairLabel(right)}</span>
    <Field label="Kern" value={kern(left, right)} onchange={value => editor.attempt(() => editor.setKern(left, right, value))} />
    <button class="icon-button theme-control" type="button" title="Tighter" aria-label="Tighter {left} {right}" onclick={() => nudgePair(left, right, -KERN_STEP)}><iconify-icon icon="mdi:minus"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" title="Looser" aria-label="Looser {left} {right}" onclick={() => nudgePair(left, right, KERN_STEP)}><iconify-icon icon="mdi:plus"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" title="Remove pair" aria-label="Remove pair {left} {right}" disabled={!kern(left, right)} onclick={() => editor.attempt(() => editor.setKern(left, right, 0))}><iconify-icon icon="mdi:close"></iconify-icon></button>
  </div>
{/snippet}

<div class="inspector">
  <div class="theme-toolbar" aria-label="Inspector tabs">
    {#each TABS as tab (tab.id)}
      <button class="theme-control theme-tab flex-cell" class:active={editor.tab === tab.id} type="button" aria-pressed={editor.tab === tab.id} onclick={() => editor.tab = tab.id}>{tab.label}</button>
    {/each}
  </div>

  <div class="panel">
    {#if editor.tab === "glyph"}
      <div class="theme-toolbar"><span class="bar-label">Glyph</span></div>
      <div class="theme-toolbar">
        <Field label="Name" value={glyph.name} number={false} mono={false} onchange={name => editor.attempt(() => editor.renameGlyph(name), "Could not rename")} />
      </div>
      <div class="theme-toolbar">
        <Field label="Char" value={glyph.unicodes.length ? String.fromCodePoint(glyph.unicodes[0]) : ""} number={false} mono={false} onchange={text => editor.attempt(() => editor.setCharacter(text), "Could not set the character")} />
        <span class="bar-readout joined-control sq-3" aria-label="Code">{glyph.unicodes.length ? codeLabel(glyph.unicodes[0]) : "no code"}</span>
      </div>
      <div class="theme-toolbar">
        <Field label="Alt of" value={alternate?.from ?? ""} number={false} mono={false} hint="Glyph name or character this glyph replaces" onchange={text => editor.attempt(() => editor.setAlternateOf(nameFromInput(text), featureChoice), "Could not set the alternate")} />
        <div class="bar-slot sq-3 bar-dropdown">
          <Dropdown items={FEATURES.map(feature => ({value: feature, label: feature}))} value={featureChoice} ariaLabel="Alternate feature" onchange={feature => { featureChoice = feature; if (alternate) editor.attempt(() => editor.setAlternateOf(alternate.from, feature)); }}>
            {#snippet trigger()}<span class="dropdown-value">{featureChoice}</span><iconify-icon icon="mdi:chevron-down"></iconify-icon>{/snippet}
          </Dropdown>
        </div>
      </div>
      <div class="theme-toolbar">
        <button class="theme-control flex-cell" type="button" title="Copy this glyph as an alternate" onclick={() => editor.attempt(() => editor.makeAlternate(featureChoice))}>New alt</button>
        <button class="theme-control flex-cell" type="button" title="Remove every contour" disabled={!editor.contours.length} onclick={() => editor.attempt(() => editor.clearGlyph())}>Clear</button>
        <button class="theme-control flex-cell" type="button" title={glyph.added ? "Delete this glyph" : "Only glyphs added here can be deleted"} disabled={!glyph.added} onclick={() => editor.attempt(() => editor.deleteGlyph())}>Delete</button>
      </div>

      <div class="theme-toolbar"><span class="bar-label">Selected point</span></div>
      <div class="theme-toolbar">
        <Field label="X" value={onePoint ? onePoint.x : ""} disabled={!onePoint} onchange={value => setPosition("x", value)} />
        <Field label="Y" value={onePoint ? onePoint.y : ""} disabled={!onePoint} onchange={value => setPosition("y", value)} />
      </div>
      <div class="theme-toolbar">
        <button class="theme-control" class:active={onCurveSelected.length > 0 && onCurveSelected.every(item => !item.point.smooth)} type="button" use:squares={{min: 3}} disabled={!onCurveSelected.length} title="Corner point" onclick={() => editor.setSmooth(false)}>Corner</button>
        <button class="theme-control" class:active={onCurveSelected.length > 0 && onCurveSelected.every(item => item.point.smooth)} type="button" use:squares={{min: 3}} disabled={!onCurveSelected.length} title="Smooth point (S)" onclick={() => editor.setSmooth(true)}>Smooth</button>
        <div class="bar-fill"></div>
        <button class="icon-button theme-control" type="button" title="Delete points" aria-label="Delete selected points" disabled={!editor.selection.size} onclick={() => editor.deleteSelection()}><iconify-icon icon="mdi:vector-point-minus"></iconify-icon></button>
      </div>
      <div class="theme-toolbar">
        <span class="bar-label joined-control" use:squares={{min: 2}}>Next</span>
        {#each ["line", "quad", "cubic"] as kind}
          <button class="theme-control flex-cell" class:active={nextKind === kind} type="button" disabled={!onCurveSelected.length} title="Make the segment after the point {kind === 'line' ? 'straight' : kind}" aria-pressed={nextKind === kind} onclick={() => editor.setSegmentKind(kind)}>{kind}</button>
        {/each}
      </div>

      <div class="theme-toolbar"><span class="bar-label">Transform {editor.selection.size ? "selection" : "glyph"}</span></div>
      <div class="theme-toolbar">
        {#each TRANSFORMS as item (item.icon)}
          <button class="icon-button theme-control" type="button" title={item.name} aria-label={item.name} disabled={!editor.contours.length} onclick={() => editor.attempt(() => editor.transform(item.spec, item.label))}><iconify-icon icon={item.icon}></iconify-icon></button>
        {/each}
        <div class="bar-fill"></div>
      </div>
      <div class="theme-toolbar">
        {#each ALIGNMENTS as item (item.mode)}
          <button class="icon-button theme-control" type="button" title={item.name} aria-label={item.name} disabled={editor.selection.size < 2} onclick={() => editor.attempt(() => editor.align(item.mode))}><iconify-icon icon={item.icon}></iconify-icon></button>
        {/each}
        <div class="bar-fill"></div>
      </div>
      <div class="theme-toolbar">
        <button class="theme-control" type="button" use:squares={{min: 3}} title="Reverse contour direction" disabled={!editor.contours.length} onclick={() => editor.reverse()}>Reverse</button>
        <button class="theme-control" type="button" use:squares={{min: 3}} title="Outer contours counter-clockwise, holes clockwise" disabled={!editor.contours.length} onclick={() => editor.fixDirections()}>Fix dirs</button>
        <div class="bar-fill"></div>
      </div>

    {:else if editor.tab === "metrics"}
      <div class="theme-toolbar"><span class="bar-label">Glyph {glyph.name}</span></div>
      <div class="theme-toolbar">
        <Field label="Advance" value={editor.advance} onchange={value => editor.attempt(() => editor.setAdvance(value))} />
        <span class="bar-readout joined-control sq-3" aria-label="Units per em">{doc.meta.unitsPerEm} em</span>
      </div>
      <div class="theme-toolbar">
        <Field label="LSB" value={metrics ? metrics.lsb : ""} disabled={!metrics} onchange={value => editor.attempt(() => editor.setLsb(value))} />
        <Field label="RSB" value={metrics ? metrics.rsb : ""} disabled={!metrics} onchange={value => editor.attempt(() => editor.setRsb(value))} />
      </div>
      <div class="theme-toolbar"><span class="bar-text">{metrics ? `Outline from x ${Math.round(metrics.xMin)} to ${Math.round(metrics.xMax)}` : "Empty glyph: draw an outline to get side bearings"}</span></div>
      <div class="theme-toolbar"><span class="bar-label">Font</span></div>
      <div class="theme-toolbar">
        <Field label="Ascender" value={doc.meta.ascender} onchange={value => editor.attempt(() => editor.setMeta({ascender: Math.round(value)}, "Set ascender"))} />
        <Field label="Descender" value={doc.meta.descender} onchange={value => editor.attempt(() => { if (value > 0) throw new Error("The descender is below the baseline: it must be zero or negative."); editor.setMeta({descender: Math.round(value)}, "Set descender"); })} />
      </div>
      <div class="theme-toolbar">
        <Field label="x-height" value={doc.meta.xHeight} onchange={value => editor.attempt(() => editor.setMeta({xHeight: Math.round(value)}, "Set x-height"))} />
        <Field label="Cap height" value={doc.meta.capHeight} onchange={value => editor.attempt(() => editor.setMeta({capHeight: Math.round(value)}, "Set cap height"))} />
      </div>
      <div class="theme-toolbar"><span class="bar-text">Guides on the canvas follow these numbers.</span></div>

    {:else if editor.tab === "kerning"}
      <div class="theme-toolbar"><span class="bar-label">New pair</span></div>
      <div class="theme-toolbar">
        <Field label="Left" value={newLeft} number={false} mono={false} onchange={text => newLeft = text} />
        <Field label="Right" value={newRight} number={false} mono={false} onchange={text => newRight = text} />
      </div>
      <div class="theme-toolbar">
        <Field label="Value" value={newValue} onchange={value => newValue = value} />
        <button class="theme-control" type="button" use:squares={{min: 2}} onclick={addPair}>Set</button>
      </div>
      <div class="theme-toolbar"><span class="bar-label">Pairs in the preview text</span></div>
      {#each previewPairs as [left, right] (`${left}|${right}`)}{@render pairRow(left, right)}{:else}
        <div class="theme-toolbar"><span class="bar-text">Type two or more characters in the preview.</span></div>
      {/each}
      <div class="theme-toolbar"><span class="bar-label">Pairs with {glyph.name} ({glyphPairs.length})</span></div>
      {#if glyphPairs.length}
        <div class="pairs"><VirtualList items={glyphPairs} {rowHeight} label="Kerning pairs of {glyph.name}" key={pair => `${pair.left}|${pair.right}`}>
          {#snippet row(pair)}{@render pairRow(pair.left, pair.right)}{/snippet}
        </VirtualList></div>
      {:else}
        <div class="theme-toolbar"><span class="bar-text">No pairs with this glyph yet.</span></div>
      {/if}

    {:else}
      <div class="theme-toolbar"><span class="bar-label">Names</span></div>
      <div class="theme-toolbar"><Field label="Family" value={familyOf(doc)} number={false} mono={false} onchange={name => editor.attempt(() => editor.setFamily(name), "Could not rename the family")} /></div>
      <div class="theme-toolbar"><Field label="Style" value={styleOf(doc)} number={false} mono={false} onchange={name => editor.attempt(() => editor.setNames({fontSubfamily: name, preferredSubfamily: name, fullName: `${familyOf(doc)} ${name}`}, "Rename style"))} /></div>
      <div class="theme-toolbar"><Field label="Version" value={doc.meta.names.version ?? ""} number={false} mono={false} onchange={text => editor.setNames({version: text}, "Set version")} /></div>
      <div class="theme-toolbar"><Field label="Designer" value={doc.meta.names.designer ?? ""} number={false} mono={false} onchange={text => editor.setNames({designer: text}, "Set designer")} /></div>
      <div class="theme-toolbar"><Field label="Copyright" value={doc.meta.names.copyright ?? ""} number={false} mono={false} onchange={text => editor.setNames({copyright: text}, "Set copyright")} /></div>
      <div class="theme-toolbar"><Field label="Licence" value={doc.meta.names.license ?? ""} number={false} mono={false} onchange={text => editor.setNames({license: text}, "Set licence")} /></div>
      <div class="theme-toolbar"><span class="bar-label">Alternates</span></div>
      {#each doc.subs as sub (`${sub.feature}|${sub.from}|${sub.to}`)}
        <div class="theme-toolbar">
          <span class="bar-text sub-text">{sub.feature}: {pairLabel(sub.from)} becomes {sub.to}</span>
          <div class="bar-fill"></div>
          <button class="icon-button theme-control" type="button" title="Remove" aria-label="Remove {sub.feature} {sub.to}" onclick={() => editor.removeSubstitution(sub)}><iconify-icon icon="mdi:close"></iconify-icon></button>
        </div>
      {:else}
        <div class="theme-toolbar"><span class="bar-text">None. Give a glyph an "Alt of" in the Glyph tab.</span></div>
      {/each}
      <div class="theme-toolbar"><span class="bar-label">Source</span></div>
      <div class="theme-toolbar"><span class="bar-text">{doc.meta.origin} · {doc.glyphs.length} glyphs · {Object.keys(doc.kerning).length} pairs</span></div>
      {#if doc.meta.flattened}<div class="theme-toolbar"><span class="bar-text">Variable font: only the default instance is edited and exported.</span></div>{/if}
    {/if}
  </div>
</div>

<style>
  .inspector { display: flex; flex-direction: column; height: var(--full); min-width: var(--zero); }
  .panel { flex: 1; min-height: var(--zero); overflow-y: auto; overflow-x: hidden; margin-top: calc(-1 * var(--line-width)); }
  .panel > :global(.theme-toolbar:first-child) { margin-top: var(--zero); }
  .pairs { display: flex; flex-direction: column; height: var(--editor-pairs-height); margin-top: calc(-1 * var(--line-width)); }
  .pair-row :global(.field) { flex: 1 1 var(--zero); }
  .dropdown-value { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
  .flex-cell { flex: 1 1 var(--zero); min-width: var(--zero); }  /* shares the row: whole-square buttons here ran off the pane edge when the inspector was narrower than their squares */
  .sub-text { text-transform: none; }
</style>
