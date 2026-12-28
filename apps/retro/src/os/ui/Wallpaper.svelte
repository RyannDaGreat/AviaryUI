<!--
  The desktop background: the running skin's settings.wallpaper (see wallpapers.js) at the screen's size. Reacts to
  setting changes (the control panel switches wallpapers live) and to resolution changes (pictures repaint crisp).
-->
<script>
  import {wallpaperLayer, layerStyle} from "../wallpapers.js";
  let {os} = $props();

  const layer = $derived(wallpaperLayer(os.settings.wallpaper, os.screenSize, path => os.fs.read(path)?.data));
</script>

<div class="r-wallpaper" style={layerStyle(layer)}></div>

<style>
  .r-wallpaper { position: absolute; inset: 0; }
</style>
