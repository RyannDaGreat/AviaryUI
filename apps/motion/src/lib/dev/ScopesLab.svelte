<script>
  // Dev test bench for Scopes.svelte (?lab=Scopes). A fake compositor serves a synthetic, animated test frame (75%
  // colour bars, a luma ramp, a turning hue wheel and a skin patch) and bumps viewerState.frameVersion like the Viewer.
  // Query: theme=dark|light   family=<theme family>   w=380&h=560 (pane size, CSS px)   nopic (no compositor)
  //        still (no animation, for screenshot diffs)
  import {onMount} from "svelte";
  import Scopes from "../components/Scopes.svelte";
  import {viewerState} from "../components/viewerState.svelte.js";

  const DEFAULT_PANE = {width: 380, height: 560};  // about the Grade page's left pane on a laptop screen
  const FRAME_RATE = 30;  // frames per second of the fake viewer: faster than the scopes' redraw limit, as playback is
  const WHEEL_TURN_SECONDS = 6;  // one turn of the hue wheel
  const NOISE = 6;  // ± code values of grain, so traces have the texture of real footage
  const BARS_75 = [[191, 191, 191], [191, 191, 0], [0, 191, 191], [0, 191, 0], [191, 0, 191], [191, 0, 0], [0, 0, 191]];  // 75% bars: white, yellow, cyan, green, magenta, red, blue
  const SKIN_LIGHT = [236, 188, 160];  // lit side of the skin patch
  const SKIN_SHADE = [120, 74, 52];  // shaded side

  const query = new URLSearchParams(location.search);
  const pane = {width: +(query.get("w") ?? DEFAULT_PANE.width), height: +(query.get("h") ?? DEFAULT_PANE.height)};
  Object.assign(document.documentElement.dataset, {theme: query.get("theme") ?? "dark", family: query.get("family") ?? "nocturne"});

  /**
   * Pure function. HSV (all 0..1) to RGB bytes.
   *
   * @example hsvBytes(0, 1, 1) // [255, 0, 0]
   * @example hsvBytes(1 / 3, 1, 0.5) // [0, 128, 0]
   */
  function hsvBytes(hue, saturation, value) {
    const channel = n => {
      const k = (n + hue * 6) % 6;
      return Math.round(255 * value * (1 - saturation * Math.max(0, Math.min(k, 4 - k, 1))));
    };
    return [channel(5), channel(3), channel(1)];
  }

  /**
   * Near-pure function (grain from Math.random). The test frame at time t: bars on the top half, a black-to-white ramp
   * below, then a turning hue wheel (left) and a skin gradient (right). Rows bottom-up, as WebGL readPixels returns them.
   *
   * @param {number} width
   * @param {number} height
   * @param {number} t - seconds
   * @returns {Uint8Array} (height, width, 4) RGBA
   *
   * @example testFrame(256, 144, 0).length // 147456
   */
  function testFrame(width, height, t) {
    const rgba = new Uint8Array(width * height * 4);
    const barsEnd = Math.round(height * 0.5), rampEnd = Math.round(height * 0.62);  // band heights as shares of the frame
    const turn = t / WHEEL_TURN_SECONDS;
    for (let row = 0; row < height; row++) {
      for (let x = 0; x < width; x++) {
        const u = x / (width - 1);
        let rgb;
        if (row < barsEnd) rgb = BARS_75[Math.min(BARS_75.length - 1, Math.floor(u * BARS_75.length))];  // u = 1 is the last bar
        else if (row < rampEnd) rgb = [255 * u, 255 * u, 255 * u];
        else if (u < 0.5) {
          const dx = u * 2 - 0.5, dy = (row - rampEnd) / (height - rampEnd) - 0.5;
          rgb = hsvBytes(((Math.atan2(dy, dx) / (2 * Math.PI) + turn) % 1 + 1) % 1, Math.min(1, Math.hypot(dx, dy) * 2), 0.85);
        } else {
          const light = (u - 0.5) * 2;
          rgb = SKIN_SHADE.map((shade, c) => shade + (SKIN_LIGHT[c] - shade) * light);
        }
        const grain = (Math.random() - 0.5) * 2 * NOISE;
        const i = ((height - 1 - row) * width + x) * 4;
        for (let c = 0; c < 3; c++) rgba[i + c] = Math.max(0, Math.min(255, Math.round(rgb[c] + grain)));  // a byte wraps past 0..255: clamp
        rgba[i + 3] = 255;
      }
    }
    return rgba;
  }

  onMount(() => {
    if (query.has("nopic")) return;
    const start = performance.now();
    const still = query.has("still");
    viewerState.compositor = {readScope: (width, height) => testFrame(width, height, still ? 0 : (performance.now() - start) / 1000)};
    const ticker = setInterval(() => viewerState.frameVersion += 1, 1000 / FRAME_RATE);
    return () => { clearInterval(ticker); viewerState.compositor = null; };
  });
</script>

<main class="lab">
  <div class="frame" style:width="{pane.width}px" style:height="{pane.height}px"><Scopes /></div>
</main>

<style>
  .lab { position: fixed; inset: var(--zero); background: var(--background); padding: var(--space-large); }
  .frame { position: relative; outline: var(--line-width) solid var(--line); }
</style>
