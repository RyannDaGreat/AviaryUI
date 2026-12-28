<!--
  Art sheet (dev page, ?dev=art): every tile code in an autotiled sample scene per theme over its background, plus
  every sprite with all frames and variants, at 3x. Query params: ?still=1 freezes animation (for screenshots),
  ?frame=N picks the frozen animation step, ?only=scenes|sprites|font limits the sheet.
-->
<script>
  import {onMount} from "svelte";
  import {createArt} from "../game/art.js";
  import {drawBackground} from "../game/backgrounds.js";
  import {drawText, textWidth} from "../game/font.js";
  import {THEMES, THEME_NAMES, TILE} from "../game/constants.js";
  import {TILES} from "../game/tiles.js";

  const SCALE = 3;  // art pixels -> CSS pixels
  const SPRITE_SCALE = 4;  // the sprite sheet is drawn larger so single pixels are easy to judge
  const params = new URLSearchParams(location.search);
  const still = params.has("still");
  const frozenStep = Number(params.get("frame") ?? 0);
  const only = params.get("only");

  /* Sample scene, 32x15 tiles. Main layer collides; back and front are decoration. */
  const SCENE = {
    back: [
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "......wwww......................",
      "......wwww......................",
      "......wwwwww....................",
      "......wwwwww......t.............",
      "..t...wwwwww.....tk.......t.....",
      ".k....wwwwww.....t........k.....",
      "................................",
      "................................",
      "................................",
      "................................",
    ],
    main: [
      "................................",
      "................................",
      "...SSSSSS.............o.o.o.....",
      "...vvvvvv.......................",
      "................B?B!BUX.........",
      "..o.o.o.........................",
      ".........====...........###.....",
      "..IIII..................###.....",
      "..IIII.......####......#####....",
      "............######.....##.##....",
      "#####.......######.....#####..^^",
      "######~~~~~########~~~~#########",
      "######~~~~~#########~~~#########",
      "#####################~##########",
      "################################",
    ],
    front: [
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "................................",
      "..iiii.......lcra...............",
      "...............................",
      "gf..r.......f..g.......c.....l..",
      "................................",
      "................................",
      "................................",
      "................................",
    ].map(r => r.padEnd(32, ".")),
  };
  const SCENE_W = 32, SCENE_H = 15;
  const LAYERS = ["back", "main", "front"];
  const DEMO_SPRITES = [  // a few actors standing in each scene: [name, tileX, tileY (bottom row), opts]
    ["pip_small_idle", 1, 9, {}], ["pip_big_run", 14, 7, {frame: 6}], ["waddler_walk", 20, 10, {flip: true}],
    ["spikeback_walk", 9, 10, {}], ["goal", 30, 9, {}], ["checkpoint_on", 22, 10, {}], ["herring", 26, 5, {}],
  ];

  const SPRITE_ROW_GAP = 14;  // art px between rows of the sprite sheet (room for the label)
  const SHEET_W = 540;  // sprite sheet width in art px
  const CELL_GAP = 4;  // art px between frames

  let art = null;
  let canvases = $state({});
  let error = $state("");

  /** Pure function. The code at a scene cell; outside the scene counts as the same code so borders get no edges. */
  function cell(layer, x, y) {
    if (x < 0 || y < 0 || x >= SCENE_W || y >= SCENE_H) return null;
    return SCENE[layer][y][x];
  }

  /** Command (draws). One theme's scene: background, back tiles, main tiles, demo actors, front tiles. */
  function drawScene(ctx, theme, step) {
    const w = SCENE_W * TILE, h = SCENE_H * TILE;
    drawBackground(ctx, theme, step * 0.5, 0, w, h, step / 60);
    for (const layer of LAYERS) {
      for (let y = 0; y < SCENE_H; y++) for (let x = 0; x < SCENE_W; x++) {
        const code = cell(layer, x, y);
        if (code === ".") continue;
        const same = (dx, dy) => { const c = cell(layer, x + dx, y + dy); return c === null || c === code; };
        art.drawTile(ctx, code, theme, layer, x * TILE, y * TILE, same, step);
      }
      if (layer === "main") for (const [name, tx, ty, opts] of DEMO_SPRITES) {
        art.drawSprite(ctx, name, tx * TILE + TILE / 2, (ty + 1) * TILE, {frame: step, ...opts});
      }
    }
    drawText(ctx, THEME_NAMES[theme].toUpperCase(), 4, 4, {color: "#ffffff"});
  }

  /** Command (draws). Every tile code alone and as back layer, in a strip, for one theme. */
  function drawTileStrip(ctx, theme, step) {
    const c = art.themeColors(theme);
    ctx.fillStyle = c.skyBottom;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    TILES.forEach((tile, i) => {
      const x = 2 + i * (TILE + 4);
      for (const [row, layer] of [[0, "main"], [1, "back"]]) art.drawTile(ctx, tile.code, theme, layer, x, 10 + row * (TILE + 4), () => false, step);
      drawText(ctx, tile.code, x + 5, 1, {color: c.text, shadow: null});
    });
  }

  /** Pure function. Layout of the sprite sheet: one cell per sprite holding every frame of every variant, packed in rows. */
  function sheetLayout() {
    const cells = [];
    let x = 4, y = 4, rowH = 0;
    for (const name of art.names) {
      const info = art.spriteInfo(name);
      const frames = info.variants.flatMap(variant => Array.from({length: info.count}, (_, i) => ({variant, i})));
      const w = Math.max(frames.length * (info.w + CELL_GAP), textWidth(name) + CELL_GAP);
      if (x + w > SHEET_W) { x = 4; y += rowH + SPRITE_ROW_GAP; rowH = 0; }
      cells.push({name, x, y, frames, ...info});
      x += w + CELL_GAP * 2;
      rowH = Math.max(rowH, info.h);
    }
    return {cells, height: y + rowH + SPRITE_ROW_GAP};
  }

  /** Command (draws). All sprites, all frames and Pip variants, with labels. */
  function drawSprites(ctx, layout) {
    ctx.fillStyle = "#5b6f96";
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    for (const c of layout.cells) {
      drawText(ctx, c.name, c.x, c.y, {color: "#ffffff"});
      c.frames.forEach(({variant, i}, k) => {
        const cx = c.x + k * (c.w + CELL_GAP);
        ctx.fillStyle = k % 2 ? "#6c82ab" : "#7389b2";
        ctx.fillRect(cx, c.y + 9, c.w, c.h);
        art.drawSprite(ctx, c.name, cx + c.w / 2, c.y + 9 + c.h, {index: i, variant});
      });
    }
  }

  /** Command (draws). The font: every glyph, sizes, alignment. */
  function drawFont(ctx) {
    ctx.fillStyle = "#24304a";
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    drawText(ctx, "THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG", 4, 4);
    drawText(ctx, "0123456789 .,!?:'\"-+/×%()#  pip's ×3 coins: 100%", 4, 14, {color: "#ffd34d"});
    drawText(ctx, "SCALE 2", 4, 26, {scale: 2, color: "#9ae8ff"});
    drawText(ctx, "CENTER", SHEET_W / 2, 26, {align: "center"});
    drawText(ctx, "RIGHT", SHEET_W - 4, 26, {align: "right", shadow: null});
  }

  /** Command (sizes a canvas for art pixels at SCALE and returns its scaled context). */
  function prepare(canvas, w, h, scale = SCALE) {
    canvas.width = w * scale;
    canvas.height = h * scale;
    canvas.style.width = `${w * scale}px`;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    return ctx;
  }

  let sceneEls = $state({}), stripEls = $state({}), spriteEl = $state(null), fontEl = $state(null);

  onMount(() => {
    try { art = createArt(); } catch (e) { error = String(e.stack ?? e); throw e; }
    window.__art = art;
    const show = part => !only || only === part;
    const ctxs = {};
    for (const theme of THEMES) if (show("scenes")) {
      ctxs[theme] = prepare(sceneEls[theme], SCENE_W * TILE, SCENE_H * TILE);
      ctxs[theme + "_strip"] = prepare(stripEls[theme], TILES.length * (TILE + 4) + 4, 2 * (TILE + 4) + 10);
    }
    const layout = sheetLayout();
    const spriteCtx = show("sprites") ? prepare(spriteEl, SHEET_W, layout.height, SPRITE_SCALE) : null;
    if (show("font")) drawFont(prepare(fontEl, SHEET_W, 44));
    let raf = 0, step = frozenStep;
    const frame = () => {
      for (const theme of THEMES) if (show("scenes")) { drawScene(ctxs[theme], theme, step); drawTileStrip(ctxs[theme + "_strip"], theme, step); }
      if (spriteCtx) drawSprites(spriteCtx, layout);
      if (!still) { step++; raf = requestAnimationFrame(frame); }
    };
    frame();
    window.__artReady = true;
    return () => cancelAnimationFrame(raf);
  });
</script>

<main class="sheet">
  <h1>Penguin Platformer art sheet</h1>
  {#if error}<pre class="error">{error}</pre>{/if}
  {#each THEMES as theme}
    {#if !only || only === "scenes"}
      <section>
        <canvas bind:this={sceneEls[theme]} data-theme-scene={theme}></canvas>
        <canvas bind:this={stripEls[theme]} data-theme-strip={theme}></canvas>
      </section>
    {/if}
  {/each}
  {#if !only || only === "sprites"}<section><canvas bind:this={spriteEl} data-sprites></canvas></section>{/if}
  {#if !only || only === "font"}<section><canvas bind:this={fontEl} data-font></canvas></section>{/if}
</main>

<style>
  .sheet { --gap: 12px; --pad: 16px; padding: var(--pad); overflow: auto; height: 100vh; box-sizing: border-box; background: #101420; color: #e8ecf4; }
  h1 { font: 600 16px/1.4 "JetBrains Mono", monospace; margin: 0 0 var(--gap); }
  section { display: flex; flex-direction: column; gap: var(--gap); margin-bottom: var(--gap); align-items: flex-start; }
  canvas { image-rendering: pixelated; display: block; }
  .error { color: #ff8a7a; white-space: pre-wrap; }
</style>
