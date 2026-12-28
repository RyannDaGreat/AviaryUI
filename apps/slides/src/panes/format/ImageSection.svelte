<!--
  ImageSection — the Format pane's image settings for one image: crop mode and crop reset, corner radius, replace the
  picture (keeping the box's width and place), and alt text.
-->
<script>
  import NumberField from "../../components/ui/NumberField.svelte";
  import {squares} from "../../aviary/bar/squares.js";
  import {edit, beginGesture, endGesture} from "../../lib/state/app.svelte.js";
  import {cropFrame, applyCropFrame} from "../../lib/model/geometry.js";
  import {canvasMode} from "../../canvas/view.svelte.js";
  import {drawnElement, liveElement, afterGeometry} from "../../canvas/commands.svelte.js";
  import {pickImageFiles, readAsDataURL, imageSize, addAsset} from "../../io/assets.js";

  let {element} = $props();
  const el = $derived(drawnElement(element.id) ?? element);
  const cropping = $derived(canvasMode.crop === el.id);
  const cropped = $derived(Boolean(el.crop && (el.crop.l || el.crop.t || el.crop.r || el.crop.b)));

  /** Command. Scrubbing a field is one undo step. @param {"start"|"end"} phase */
  function gesture(phase) {
    if (phase === "start") beginGesture("Image"); else endGesture();
  }

  /** Command. Show the whole picture again at its current scale, centred where the crop was. */
  function resetCrop() {
    const frame = cropFrame(el);
    edit("Reset crop", () => { Object.assign(liveElement(el.id), applyCropFrame({...frame, vis: frame.full}, el)); afterGeometry(); });
  }

  /** Command. Pick a new picture for this image: same width and place, height from the new picture's shape, no crop. */
  async function replace() {
    const [file] = await pickImageFiles(false);
    if (!file) return;
    const data = await readAsDataURL(file);
    const size = await imageSize(data);
    const assetId = addAsset({mime: file.type || "image/png", name: file.name ?? "image", data});
    edit("Replace image", () => {
      const live = liveElement(el.id);
      Object.assign(live, {assetId, h: Math.round(live.w * size.h / size.w), crop: {l: 0, t: 0, r: 0, b: 0}});
      afterGeometry();
    });
  }
</script>

<div class="theme-toolbar pane-title"><span class="bar-label">Image</span></div>
<div class="theme-toolbar">
  <span class="bar-label sq-3">Crop</span>
  <button class="theme-control" class:active={cropping} type="button" aria-pressed={cropping} use:squares={{min: 2}} onclick={() => { canvasMode.crop = cropping ? null : el.id; }}><iconify-icon icon="mdi:crop"></iconify-icon>Crop</button>
  <button class="icon-button theme-control" type="button" aria-label="Reset crop" disabled={!cropped} onclick={resetCrop}><iconify-icon icon="mdi:backup-restore"></iconify-icon></button>
</div>
<div class="theme-toolbar">
  <span class="bar-label sq-3">Corners</span>
  <!-- min 0: a negative corner radius is not drawable -->
  <NumberField class="sq-2" label="R" name="Corner radius" value={el.radius ?? 0} min={0} ongesture={gesture} onchange={radius => edit("Corner radius", () => { liveElement(el.id).radius = radius; })} />
</div>
<div class="theme-toolbar">
  <span class="bar-label sq-3">Picture</span>
  <button class="theme-control" type="button" use:squares={{min: 2}} onclick={replace}><iconify-icon icon="mdi:image-refresh-outline"></iconify-icon>Replace</button>
</div>
<div class="theme-toolbar">
  <span class="bar-label sq-3">Alt text</span>
  <label class="bar-field"><input type="text" aria-label="Alt text" placeholder="Describe the picture" value={el.alt ?? ""}
    onchange={e => edit("Alt text", () => { liveElement(el.id).alt = e.currentTarget.value.trim() || undefined; })} /></label>
</div>
