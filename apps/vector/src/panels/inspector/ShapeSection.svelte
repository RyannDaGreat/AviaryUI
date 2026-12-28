<!-- SHAPE: what is specific to the kinds of object selected: a rectangle's corner radius, a polygon's sides, a star's points and
     inner radius, a path's fill rule, and (read-only) whether a group clips. Shows only the kinds present; edits reach those objects. -->
<script>
  import Section from "./Section.svelte";
  import Row from "./Row.svelte";
  import NumberField from "./NumberField.svelte";
  import Segments from "./Segments.svelte";
  import {editor} from "../../editor/store.svelte.js";
  import {apply} from "./edit.js";
  import {common, leaves} from "./values.js";

  const PERCENT = 100;
  const MIN_SIDES = 3;  // a polygon needs three sides to enclose an area
  const MIN_POINTS = 2;  // a star needs two outer points to enclose an area (one is a line); starSubpaths draws from two
  const RULES = [{value: "nonzero", label: "Nonzero"}, {value: "evenodd", label: "Even-odd"}];

  const shapes = $derived(leaves(editor.selectedNodes));
  /** Query. The selected shapes of one type (reads the selection). */
  const ofType = type => shapes.filter(n => n.type === type);
  const rects = $derived(ofType("rect"));
  const polygons = $derived(ofType("polygon"));
  const stars = $derived(ofType("star"));
  const paths = $derived(ofType("path"));
  const clips = $derived(editor.selectedNodes.filter(n => n.type === "group"));
  /** Pure function. The ids of a list of nodes. @example ids([{id: "a"}, {id: "b"}]) // ["a", "b"] */
  const ids = list => list.map(n => n.id);
  const any = $derived(rects.length + polygons.length + stars.length + paths.length + clips.length > 0);
</script>

{#if any}
  <Section id="shape" title="Shape">
    {#if rects.length}
      <Row label="Corners" aria="Corner radius">
        <!-- min 0: a negative radius would turn the corners inside out -->
        <NumberField label="" ariaLabel="Corner radius" suffix="px" value={common(rects, n => n.r ?? 0)} min={0} onchange={v => apply(ids(rects), {r: v}, "radius")} />
      </Row>
    {/if}
    {#if polygons.length}
      <Row label="Sides" aria="Polygon sides">
        <NumberField label="" ariaLabel="Sides" value={common(polygons, n => n.sides)} min={MIN_SIDES} onchange={v => apply(ids(polygons), {sides: Math.round(v)}, "sides")} />
      </Row>
    {/if}
    {#if stars.length}
      <Row aria="Star points and inner radius">
        <NumberField label="Points" ariaLabel="Star points" value={common(stars, n => n.points)} min={MIN_POINTS} onchange={v => apply(ids(stars), {points: Math.round(v)}, "points")} />
        <!-- min 0: a negative inner radius would mirror the star -->
        <NumberField label="Inner" ariaLabel="Star inner radius" suffix="%" value={common(stars, n => n.inner * PERCENT)} min={0} onchange={v => apply(ids(stars), {inner: v / PERCENT}, "inner")} />
      </Row>
    {/if}
    {#if paths.length}
      <Row label="Fill rule" aria="Fill rule"><Segments items={RULES} value={common(paths, n => n.fillRule ?? "nonzero")} onpick={value => apply(ids(paths), {fillRule: value})} /></Row>
    {/if}
    {#if clips.length}
      <p class="ins-note">{common(clips, n => Boolean(n.clip)) === true ? "Clipping mask: the first object clips the rest" : "Not a clipping mask"}</p>
    {/if}
  </Section>
{/if}
