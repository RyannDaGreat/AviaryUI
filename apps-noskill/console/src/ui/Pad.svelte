<script>
  import { app } from '../lib/app.svelte.js';
  let { player = 0, big = false } = $props();
  // buttons: bit index → element label
  function press(bit, on, e) {
    e?.preventDefault();
    app.setVpad(player, bit, on);
  }
  const hold = (bit) => ({
    onpointerdown: (e) => { e.currentTarget.setPointerCapture?.(e.pointerId); press(bit, true, e); },
    onpointerup: (e) => press(bit, false, e),
    onpointercancel: (e) => press(bit, false, e),
    onlostpointercapture: (e) => press(bit, false),
  });
</script>

<div class="pad" class:big aria-label="On-screen controller">
  <div class="dpad">
    <button class="u" aria-label="Up" {...hold(2)}>▲</button>
    <button class="l" aria-label="Left" {...hold(0)}>◀</button>
    <button class="r" aria-label="Right" {...hold(1)}>▶</button>
    <button class="d" aria-label="Down" {...hold(3)}>▼</button>
    <i></i>
  </div>
  <div class="mid">
    <button class="st pix" aria-label="Start" {...hold(6)}>Start</button>
  </div>
  <div class="ab">
    <button class="b pix" aria-label="B button" {...hold(5)}>B</button>
    <button class="a pix" aria-label="A button" {...hold(4)}>A</button>
  </div>
</div>

<style>
  .pad { display: flex; align-items: center; justify-content: space-between; gap: 10px; user-select: none; touch-action: none; }
  button { appearance: none; border: 2px solid #000; background: #2a3a78; color: var(--snow); cursor: pointer; touch-action: none; }
  button:active { filter: brightness(1.5); }
  .dpad { display: grid; grid-template: repeat(3, 28px) / repeat(3, 28px); }
  .dpad button { border-radius: 3px; font-size: 10px; padding: 0; background: #34468f; }
  .u { grid-area: 1 / 2; } .l { grid-area: 2 / 1; } .r { grid-area: 2 / 3; } .d { grid-area: 3 / 2; }
  .dpad i { grid-area: 2 / 2; background: #2a3a78; }
  .st { font-size: 8px; padding: 5px 8px; background: #3a4a80; border-radius: 8px; }
  .ab { display: flex; gap: 10px; transform: rotate(-12deg); }
  .ab button { width: 42px; height: 42px; border-radius: 50%; font-size: 14px; }
  .a { background: #c9423f; } .b { background: #e8a92e; color: #1a1000; }
  .big .dpad { grid-template: repeat(3, 56px) / repeat(3, 56px); }
  .big .ab button { width: 76px; height: 76px; font-size: 22px; }
</style>
