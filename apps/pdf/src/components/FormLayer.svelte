<!--
  FormLayer: the AcroForm fields of one page as real HTML controls, in the page space (PDF points, scaled to world px).
  Values live in the document model (doc.setField), so they are undoable and saved with the file.
-->
<script>
  import {CSS_UNITS} from "../lib/pdfjs.js";
  import {ui} from "../lib/ui.svelte.js";

  let {doc, page, fields} = $props();
  const size = $derived(doc.sources.get(page.src).sizes[page.index]);
  const AUTO_FONT_RATIO = 0.62;  // an auto-sized single-line field draws text at this fraction of its height
  const MULTILINE_FONT_PT = 11;  // an auto-sized multi-line field's text size in points
  const MIN_FONT_PT = 6;  // smallest text a field draws: below this it cannot be read

  /**
   * Pure function. The box of a field in page-space CSS px.
   *
   * @param {{rect: number[]}} field - FieldInfo
   * @returns {string} CSS left/top/width/height
   *
   * @example boxStyle({rect: [10, 20, 110, 40]}, {x: 0, y: 0, h: 100}) // "left:13.33px;top:80px;width:133.33px;height:26.67px" (CSS_UNITS = 4/3)
   */
  function boxStyle(field) {
    const [x1, y1, x2, y2] = field.rect;
    const px = n => `${Math.round(n * CSS_UNITS * 100) / 100}px`;
    return `left:${px(x1 - size.x)};top:${px(size.y + size.h - y2)};width:${px(x2 - x1)};height:${px(y2 - y1)}`;
  }

  /**
   * Pure function. The CSS font size of a field's text.
   *
   * @param {{fontSize: number, rect: number[], multiline: boolean}} field - FieldInfo
   * @returns {string}
   */
  function fontStyle(field) {
    const height = field.rect[3] - field.rect[1];
    const points = field.fontSize || (field.multiline ? MULTILINE_FONT_PT : height * AUTO_FONT_RATIO);
    return `font-size:${Math.max(MIN_FONT_PT, points) * CSS_UNITS}px`;
  }

  /** Query. The user's value for a field, or the file's. @param {object} field - FieldInfo @returns {*} */
  const valueOf = field => doc.fieldValue(page.src, field);
  /** Command. Store a field's value as one edit. @param {object} field - FieldInfo @param {*} value - FieldValue */
  const store = (field, value) => doc.setField(page.src, field.name, value);
  /** Query. Whether a required field still has no value. @param {object} field - FieldInfo @returns {boolean} */
  const missing = field => field.required && !valueOf(field).length && valueOf(field) !== true;
  const chosen = event => [...event.target.selectedOptions].map(o => o.value);
  const interactive = $derived(ui.tool === "select");
  const shown = $derived(fields.filter(f => !(f.kind === "text" && f.readOnly)));  // pdf.js paints read-only text fields on the page picture itself (its "own canvas")
</script>

<div class="forms" class:off={!interactive}>
  {#each shown as field (field.id)}
    {@const value = valueOf(field)}
    {@const style = `${boxStyle(field)};${fontStyle(field)}`}
    {#if field.kind === "text"}
      <!-- maxlength is the form's own MaxLen entry (PDF spec, text fields): the file sets it, a comb field has one box per character -->
      {#if field.multiline}
        <textarea class="widget text" {style} class:missing={missing(field)} aria-label={field.label || field.name} disabled={field.readOnly} maxlength={field.maxLen || null}
          style:text-align={["left", "center", "right"][field.align]} {value} onchange={event => store(field, event.target.value)}></textarea>
      {:else}
        <input class="widget text" {style} class:missing={missing(field)} type={field.password ? "password" : "text"} aria-label={field.label || field.name} disabled={field.readOnly} maxlength={field.maxLen || null}
          style:text-align={["left", "center", "right"][field.align]} style:letter-spacing={field.comb ? "0.6em" : null} {value} onchange={event => store(field, event.target.value)} />
      {/if}
    {:else if field.kind === "checkbox"}
      <button class="widget check" {style} class:on={value} type="button" role="checkbox" aria-checked={value} aria-label={field.label || field.name} disabled={field.readOnly}
        onclick={() => store(field, !value)}><iconify-icon icon="mdi:check-bold"></iconify-icon></button>
    {:else if field.kind === "radio"}
      <button class="widget radio" {style} class:on={value === field.exportValue} type="button" role="radio" aria-checked={value === field.exportValue} aria-label={`${field.label || field.name}: ${field.exportValue}`} disabled={field.readOnly}
        onclick={() => store(field, field.exportValue)}><span></span></button>
    {:else if field.kind === "combo"}
      <select class="widget combo" {style} class:missing={missing(field)} aria-label={field.label || field.name} disabled={field.readOnly} {value} onchange={event => store(field, event.target.value)}>
        <option value=""></option>
        {#each field.options as option}<option value={option.value} selected={option.value === value}>{option.label}</option>{/each}
      </select>
    {:else if field.kind === "list"}
      <select class="widget list" {style} multiple={field.multiSelect} size={Math.max(2, field.options.length)} aria-label={field.label || field.name} disabled={field.readOnly} onchange={event => store(field, chosen(event))}>
        {#each field.options as option}<option value={option.value} selected={value.includes(option.value)}>{option.label}</option>{/each}
      </select>
    {:else if field.kind === "signature"}
      <div class="widget signature" {style} aria-label="Signature (cannot be signed here)" role="img"></div>
    {/if}
  {/each}
</div>

<style>
  .forms { position: absolute; inset: var(--zero); }
  .forms.off .widget { pointer-events: none; }
  .widget { position: absolute; margin: var(--zero); padding: var(--form-pad); box-sizing: border-box; pointer-events: auto; font-family: Helvetica, Arial, sans-serif; color: var(--form-ink); background: var(--form-tint); border: var(--form-edge) solid var(--form-line); border-radius: var(--zero); outline: none; user-select: text; letter-spacing: normal; text-transform: none; }
  .widget:hover:not(:disabled) { border-color: var(--accent); }
  .widget:focus { background: var(--form-focus); border-color: var(--accent); box-shadow: 0 0 0 var(--form-edge) var(--accent); }
  textarea.widget { resize: none; line-height: 1.25; }
  .widget:disabled { background: var(--form-readonly); cursor: default; }
  .widget.missing { border-color: var(--color-error); }
  .check, .radio { display: grid; place-items: center; padding: var(--zero); cursor: pointer; }
  .check iconify-icon { width: 80%; height: 80%; font-size: inherit; transform: none; opacity: 0; color: var(--accent); }
  .check :global(svg) { width: 100%; height: 100%; }
  .check.on iconify-icon { opacity: 1; }
  .radio { border-radius: 50%; }
  .radio span { width: 50%; height: 50%; border-radius: 50%; background: var(--accent); opacity: 0; }
  .radio.on span { opacity: 1; }
  .signature { background: transparent; border-style: dashed; pointer-events: none; }
  select.widget { padding-inline: var(--form-pad); }
</style>
