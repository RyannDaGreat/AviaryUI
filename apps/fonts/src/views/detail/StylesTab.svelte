<!--
  StylesTab: every style the family has, marked bundled or not, with downloads, then credits and the licence. Props: entry, onDownload("woff2:400" | "ttf:400").
-->
<script>
  import {cssStack, ensureKey} from "../../lib/fontload.js";
  import {bundledStyles, parseKey, styleName, designerLine, googleUrl, LICENCE_NAMES, LICENCE_URLS} from "../../lib/catalogue.js";

  let {entry, onDownload} = $props();
  const covered = $derived(bundledStyles(entry));
  const byWeight = (a, b) => parseKey(a).italic - parseKey(b).italic || parseKey(a).weight - parseKey(b).weight;
  const styles = $derived([...entry.styles].sort(byWeight));
  /** Pure function. The file key that holds a style: its own file, or the variable file of its slant. */
  const fileKeyOf = style => entry.files[style] ? style : parseKey(style).italic ? "vari" : "var";
  $effect(() => { for (const style of styles) if (covered.has(style)) ensureKey(entry, fileKeyOf(style)); });
</script>

<div class="styles">
  <table>
    <thead><tr><th scope="col">Style</th><th scope="col">Sample</th><th scope="col">Bundled</th><th scope="col">Files</th></tr></thead>
    <tbody>
      {#each styles as style (style)}
        {@const have = covered.has(style)}
        <tr class:missing={!have}>
          <th scope="row">{styleName(style)}</th>
          <td class="sample" style:font-family={have ? cssStack(entry) : undefined} style:font-weight={parseKey(style).weight} style:font-style={parseKey(style).italic ? "italic" : "normal"}>{have ? "Hamburgefonstiv 0123" : "Not bundled"}</td>
          <td>{have ? (entry.files[style] ? "Own file" : "Variable file") : "No"}</td>
          <td class="actions">{#if have}
            <button class="theme-control" type="button" onclick={() => onDownload(`woff2:${fileKeyOf(style)}`)}>WOFF2</button>
            <button class="theme-control" type="button" onclick={() => onDownload(`ttf:${fileKeyOf(style)}`)}>TTF</button>{/if}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <section class="credits" aria-label="Credits and licence">
    <h4>Credits and licence</h4>
    <dl>
      <dt>Designers</dt><dd>{designerLine(entry)}</dd>
      <dt>Licence</dt><dd><a href={LICENCE_URLS[entry.lic]} target="_blank" rel="noreferrer">{LICENCE_NAMES[entry.lic] ?? entry.lic}</a></dd>
      <dt>Published by</dt><dd>Google Fonts, <a href={googleUrl(entry)} target="_blank" rel="noreferrer">{entry.name} at fonts.google.com</a></dd>
      <dt>Files</dt><dd>Fontsource builds of the Google Fonts release, {entry.subset} subset only. {entry.styles.length - covered.size ? `${entry.styles.length - covered.size} styles are left out to keep the site small; they are at Google Fonts.` : "Every style is bundled."}</dd>
      <dt>Added</dt><dd>{entry.added}</dd>
    </dl>
  </section>
</div>

<style>
  .styles { height: var(--full); overflow: auto; }
  table { width: var(--full); border-collapse: collapse; }
  th, td { height: var(--toolbar-height); padding: var(--zero) var(--text-inset); border-bottom: var(--line-width) solid var(--line); text-align: left; font-weight: normal; white-space: nowrap; }
  thead th { color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; height: var(--row-height); }
  tbody th { color: var(--text); width: calc(6 * var(--toolbar-step)); }
  .sample { font-size: var(--detail-sample-size); width: var(--full); }
  tr.missing { color: var(--muted); }
  .actions { padding: var(--zero); display: flex; justify-content: flex-end; border-bottom: var(--line-width) solid var(--line); }
  .actions button { height: var(--toolbar-height); border: var(--zero); border-left: var(--line-width) solid var(--line); }
  .credits { padding: var(--space-large); }
  h4 { margin: var(--zero) var(--zero) var(--space-medium); font: var(--font-size-small) var(--font-label); text-transform: uppercase; color: var(--muted); letter-spacing: var(--letter-spacing); }
  dl { margin: var(--zero); display: grid; grid-template-columns: calc(6 * var(--toolbar-step)) 1fr; row-gap: var(--space-small); }
  dt { color: var(--muted); } dd { margin: var(--zero); }
  a { color: var(--accent); }
</style>
