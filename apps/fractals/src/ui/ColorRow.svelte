<!--
  ColorRow: a label and a colour swatch that shows its hex text. The invisible colour input covers the swatch,
  so a click opens the system colour picker.
  <ColorRow label="Sun colour" bind:value={scene.colors.sun} />
-->
<script>
  import {commit} from "../history.svelte.js";

  let {label, value = $bindable()} = $props();

  /** Luma above which dark text reads better than light text on a swatch. */
  const DARK_TEXT_LUMA = 0.55;

  /**
   * Pure function. Text colour that reads on a swatch of this hex colour.
   *
   * @param {string} hex - "#rrggbb"
   * @returns {string} "#000000" or "#ffffff"
   *
   * @example inkFor("#ffffff") // "#000000"
   * @example inkFor("#101820") // "#ffffff"
   */
  function inkFor(hex) {
    const n = parseInt(hex.slice(1), 16);
    const luma = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
    return luma > DARK_TEXT_LUMA ? "#000000" : "#ffffff";
  }
</script>

<div class="theme-toolbar color-row">
  <span class="bar-label joined-control sq-4">{label}</span>
  <label class="joined-control bar-fill swatch" style:background={value} style:color={inkFor(value)}>
    <span class="swatch-hex">{value}</span>
    <input type="color" {value} aria-label={label} oninput={event => { value = event.target.value; }} onchange={() => commit()} />
  </label>
</div>
