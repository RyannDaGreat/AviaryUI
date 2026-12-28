<!--
  HelpDialog: how to use the map, the keyboard shortcuts, and the credits the data licences ask for.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import KeyCombo from "../aviary/svelte/KeyCombo.svelte";

  let {commands} = $props();
  let modal;
  export const open = () => modal.open();

  const shortcuts = $derived(commands.palette({}).filter(command => command.keys));
  const CREDITS = [
    ["Map data", "© OpenStreetMap contributors (ODbL), served as vector tiles by OpenFreeMap, schema by OpenMapTiles"],
    ["Satellite pictures", "Esri, Maxar, Earthstar Geographics, and the GIS user community"],
    ["Terrain", "Terrarium elevation tiles on Amazon Web Services: Mapzen, USGS, NASA SRTM, and other open sources"],
    ["Place search", "Photon by Komoot, from OpenStreetMap data"],
    ["Addresses", "Nominatim, from OpenStreetMap data"],
    ["Directions", "OSRM routing servers of OpenStreetMap Germany"],
    ["Map drawing", "MapLibre GL JS"],
  ];
</script>

<Modal bind:this={modal} title="Help and credits" class="wide" cancel="Close">
  <div class="help">
    <section>
      <h2>Using the map</h2>
      <ul>
        <li>Search a place, or click the map to drop a pin. The pin offers its address, a saved place, a bookmark and directions.</li>
        <li>Draw with the tools above the map: place, label, line, area. Select a drawing to name it, colour it, write a note and add a photo.</li>
        <li>Route: press the plus button in the Route tab, click the start, stops and end. Drag a point to move it, drag the route line to add a stop, right-click a point to remove it.</li>
        <li>Measure a distance or an area; keep the result as a drawing.</li>
        <li>Layers: satellite, terrain shading, 3D terrain, 3D buildings, transit, trails, globe.</li>
        <li>File menu: save and open the whole map (drawings, routes, bookmarks, photos), import and export GPX, KML and GeoJSON, save a PNG, print.</li>
        <li>Find me needs an https address; this app works without it on plain http.</li>
      </ul>
    </section>
    <section>
      <h2>Shortcuts</h2>
      <dl class="keys">
        {#each shortcuts as command (command.id)}<dt>{command.label}</dt><dd><KeyCombo keys={command.keys} /></dd>{/each}
      </dl>
    </section>
    <section>
      <h2>Credits</h2>
      <dl class="credits">
        {#each CREDITS as [what, who] (what)}<dt>{what}</dt><dd>{who}</dd>{/each}
      </dl>
    </section>
  </div>
</Modal>

<style>
  .help { display: grid; grid-template-columns: repeat(3, minmax(var(--zero), 1fr)); gap: var(--space-large); max-height: 80vh; overflow: auto; }
  h2 { margin: var(--zero) var(--zero) var(--space-medium); font-family: var(--font-label); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--muted); font-weight: normal; }
  ul { margin: var(--zero); padding-left: var(--space-large); display: grid; gap: var(--space-small); font-size: var(--font-size-small); line-height: 1.45; }
  dl { margin: var(--zero); display: grid; grid-template-columns: 1fr auto; gap: var(--space-small) var(--space-medium); align-items: center; font-size: var(--font-size-small); }
  .credits { grid-template-columns: 1fr; gap: var(--space-small); }
  .credits dt { color: var(--muted); text-transform: uppercase; letter-spacing: var(--letter-spacing); margin-top: var(--space-small); }
  dd { margin: var(--zero); }
</style>
