<!-- The Inspector: the properties of what is selected. Objects: transform, appearance, fill, stroke, shape, text, swatches. An artboard:
     its name, size and background. Nothing: the document's grid and the style new shapes get. Rows and cells are styled in inspector/inspector.css. -->
<script>
  import "./inspector/inspector.css";
  import TransformSection from "./inspector/TransformSection.svelte";
  import AppearanceSection from "./inspector/AppearanceSection.svelte";
  import PaintSection from "./inspector/PaintSection.svelte";
  import StrokeSection from "./inspector/StrokeSection.svelte";
  import ShapeSection from "./inspector/ShapeSection.svelte";
  import TextSection from "./inspector/TextSection.svelte";
  import SwatchesSection from "./inspector/SwatchesSection.svelte";
  import ArtboardSection from "./inspector/ArtboardSection.svelte";
  import DocumentSection from "./inspector/DocumentSection.svelte";
  import {editor} from "../editor/store.svelte.js";
</script>

<div class="inspector">
  {#if editor.selectedNodes.length}
    <TransformSection />
    <AppearanceSection />
    <PaintSection which="fill" />
    <PaintSection which="stroke" />
    <StrokeSection />
    <ShapeSection />
    <TextSection />
    <SwatchesSection />
  {:else if editor.artboardId}
    <ArtboardSection />
  {:else}
    <DocumentSection />
    <SwatchesSection />
  {/if}
</div>
