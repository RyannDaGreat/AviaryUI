<!--
  Patience: Klondike solitaire on green felt. Drag cards and runs between piles, double-click a card to send it to
  the foundations, click the stock to deal (one or three), Ctrl+Z to undo. A solved game finishes itself and the
  cards bounce off the table. The rules are klondike.js, the layout and the bounce patience.js, the art cardArt.js;
  options and the high score live in the virtual disk's /Games/scores.ini.

  Launch args: seed (a fixed deal), start: "nearlyWon" (all but the kings on the foundations; tests and demos).
-->
<script>
  import {untrack} from "svelte";
  import {deal, drawCards, move, toFoundation, isWon, canAutoFinish, nextFinishMove, timeBonus, addPoints, pickUp, nearlyWon} from "./klondike.js";
  import {CARD_W, CARD_H, cardSprite, backSprite, BACKS} from "./cardArt.js";
  import {placeCards, hitCard, hitSlot, dropTarget, launch, bounce, victoryOrder} from "./patience.js";
  import {spriteCanvas, monoColor} from "./pixels.js";
  import {readSection, writeSection} from "./scores.js";
  import {openDialog} from "./dialogs.js";
  import {freshSeed} from "./random.js";
  import {playEffect} from "./sound.js";

  let {os, win} = $props();

  const SECTION = "Patience";
  const PENALTY = 2, PENALTY_EVERY = 10;  // timed standard games lose 2 points every 10 seconds
  const DRAG_START = 3;                  // px a press must move before it becomes a drag
  const FINISH_MS = 90;                  // between the moves of an auto-finish
  const STEP_S = 1 / 120;                // victory physics step: small steps leave a dense trail
  const MAX_DT = 0.05;                   // s: longest frame step (a stalled frame must not throw a card across the table)
  const RING = {r: 15, w: 3};            // the empty stock's "deal again" ring: radius and width
  const FELT = {floe95: "#008000", floe98: "#008000", floexb: "#127a2c", pebble: "#808080"};
  const SLOT_LINE = {floe95: "#004000", floe98: "#004000", floexb: "#0a5a1c", pebble: "#000000"};
  const RING_COLOR = "#00e000";

  const saved = untrack(() => readSection(os, SECTION));
  const args = untrack(() => win.args);
  let options = $state({draw: saved.draw === "3" ? 3 : 1, scoring: saved.scoring === "none" ? "none" : "standard", timed: saved.timed !== "0"});
  let back = $state(BACKS.some(b => b.id === saved.back) ? saved.back : "lattice");
  let high = $state(Number(saved.high) || 0);
  let game = $state.raw(args.start === "nearlyWon" ? nearlyWon(untrack(() => options)) : deal(args.seed ?? freshSeed(), untrack(() => options)));
  let history = $state.raw([]);
  let seconds = $state(0);
  let started = $state(false);  // the clock starts with the first move
  let won = $state(false);
  let drag = $state.raw(null);  // {from, cards, grabX, grabY, x, y, moving}
  let finishing = $state(false);
  let victory = null;           // the bouncing-cards animation, while it runs
  let width = $state(0), height = $state(0);
  let canvas = $state(), root = $state();

  const mono = $derived(os.skin === "pebble");
  const placed = $derived(placeCards(game, width, height));

  // ---- game actions ---------------------------------------------------------------------------------------------

  /** Command. Deals a new game with the current options. */
  function newDeal() {
    stopVictory();
    game = deal(freshSeed(), options);
    history = []; seconds = 0; started = false; won = false; finishing = false; drag = null;
    root?.focus({preventScroll: true});
  }

  /** Command. Makes a move (keeping the old game for undo) and checks for a win or an auto-finish. */
  function commit(next) {
    if (next === game) return;
    history = [...history, game];
    game = next;
    started = true;
    playEffect(os, "card");
    settle();
  }

  /** Command. After a move: a won game celebrates; a game with nothing left hidden finishes itself. */
  function settle() {
    if (isWon(game)) return celebrate();
    if (canAutoFinish(game) && !finishing) autoFinish();
  }

  /** Command. Plays the remaining cards to the foundations one by one. */
  function autoFinish() {
    finishing = true;
    const timer = setInterval(() => {
      const next = nextFinishMove(game);
      if (!next) { clearInterval(timer); finishing = false; return; }
      game = move(game, next);
      playEffect(os, "card");
      if (isWon(game)) { clearInterval(timer); finishing = false; celebrate(); }
    }, FINISH_MS);
  }

  /** Command. The game is won: time bonus, high score, then the bouncing cards. */
  function celebrate() {
    won = true;
    if (options.timed && options.scoring === "standard") game = addPoints(game, timeBonus(seconds));
    if (options.scoring === "standard" && game.score > high) { high = game.score; writeSection(os, SECTION, {high}); }
    startVictory();
  }

  /** Command. Takes back the last move. */
  function undo() {
    if (!history.length || finishing || victory) return;
    game = history.at(-1);
    history = history.slice(0, -1);
    won = false;
  }

  /** Command. A click on the stock: deals onto the waste or turns the waste back over. */
  function clickStock() {
    if (!game.stock.length && !game.waste.length) return;
    commit(drawCards(game));
  }

  /** Command. Saves the options and, if the draw or the scoring changed, deals again. */
  async function editOptions() {
    const answer = await openDialog(os, win, {title: "Options", load: () => import("./PatienceOptions.svelte"), args: {...options}});
    if (!answer) return;
    const redeal = answer.draw !== options.draw || answer.scoring !== options.scoring;
    options = answer;
    writeSection(os, SECTION, {draw: answer.draw, scoring: answer.scoring, timed: answer.timed ? "1" : "0"});
    if (redeal) newDeal();
  }

  /** Command. Picks a card back. */
  async function pickBack() {
    const answer = await openDialog(os, win, {title: "Select Card Back", load: () => import("./CardBacks.svelte"), args: {back, mono}});
    if (!answer) return;
    back = answer;
    writeSection(os, SECTION, {back});
  }

  $effect(() => {
    os.setMenus(win, [
      {label: "&Game", items: [
        {label: "&Deal", shortcut: "F2", action: newDeal},
        {sep: true},
        {label: "&Undo", shortcut: "Ctrl+Z", disabled: !history.length || finishing, action: undo},
        {sep: true},
        {label: "De&ck...", action: pickBack},
        {label: "&Options...", action: editOptions},
        {sep: true},
        {label: "E&xit", action: () => os.close(win.id)},
      ]},
      {label: "&Help", items: [{label: "&About Patience", action: () => os.alert({title: "About Patience", owner: win,
        message: "Patience\nKlondike solitaire with a court of penguins.\n\nBuild the four foundations up by suit from ace to king.\nOn the table, build down in alternating colors; only kings go into empty spaces.\nDouble-click a card to send it to its foundation."})}]},
    ]);
  });

  $effect(() => {  // the game clock: runs from the first move until the game is won
    if (!started || won) return;
    const timer = setInterval(() => {
      seconds += 1;
      if (options.timed && options.scoring === "standard" && seconds % PENALTY_EVERY === 0) game = addPoints(game, -PENALTY);
    }, 1000);
    return () => clearInterval(timer);
  });

  $effect(() => { root?.focus({preventScroll: true}); });
  $effect(() => () => stopVictory());  // closing the window stops the animation

  // ---- drawing --------------------------------------------------------------------------------------------------

  const faces = new Map();

  /** Query. A card's face (or the current back) as a canvas, cached per one-bit mode. */
  function image(id, up) {
    const key = up ? `${id}:${mono}` : `back:${back}:${mono}`;
    if (!faces.has(key)) faces.set(key, spriteCanvas(up ? cardSprite(id) : backSprite(back), {mono}));
    return faces.get(key);
  }

  /** Query. The felt: plain green, or Pebble's 50% grey dot pattern. */
  function felt(ctx) {
    if (!mono) return FELT[os.skin];
    const tile = document.createElement("canvas");
    tile.width = tile.height = 4;
    const t = tile.getContext("2d");
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { t.fillStyle = monoColor(FELT.pebble, x, y); t.fillRect(x, y, 1, 1); }
    return ctx.createPattern(tile, "repeat");
  }

  /** Command. The outline of an empty pile's place. */
  function drawSlot(ctx, slot) {
    ctx.fillStyle = SLOT_LINE[os.skin];
    const {x, y} = slot, r = 3;
    ctx.fillRect(x + r, y, CARD_W - 2 * r, 1); ctx.fillRect(x + r, y + CARD_H - 1, CARD_W - 2 * r, 1);
    ctx.fillRect(x, y + r, 1, CARD_H - 2 * r); ctx.fillRect(x + CARD_W - 1, y + r, 1, CARD_H - 2 * r);
    ctx.fillRect(x + 1, y + 1, 2, 1); ctx.fillRect(x + 1, y + 2, 1, 1);
    ctx.fillRect(x + CARD_W - 3, y + 1, 2, 1); ctx.fillRect(x + CARD_W - 2, y + 2, 1, 1);
    ctx.fillRect(x + 1, y + CARD_H - 2, 2, 1); ctx.fillRect(x + 1, y + CARD_H - 3, 1, 1);
    ctx.fillRect(x + CARD_W - 3, y + CARD_H - 2, 2, 1); ctx.fillRect(x + CARD_W - 2, y + CARD_H - 3, 1, 1);
  }

  /** Command. The empty stock's ring: click it to turn the waste back over. */
  function drawRing(ctx, slot) {
    const cx = slot.x + CARD_W / 2, cy = slot.y + CARD_H / 2;
    ctx.fillStyle = mono ? "#ffffff" : RING_COLOR;
    for (let y = -RING.r; y <= RING.r; y++) for (let x = -RING.r; x <= RING.r; x++) {
      const d = Math.hypot(x + 0.5, y + 0.5);
      if (d <= RING.r && d > RING.r - RING.w) ctx.fillRect(Math.floor(cx + x), Math.floor(cy + y), 1, 1);
    }
  }

  /** Pure function. True if a placed card is being dragged (it is drawn at the pointer instead). */
  function isDragged(card, d) {
    if (!d?.moving || !card.from || card.from.pile !== d.from.pile || card.from.index !== d.from.index) return false;
    return card.from.pile !== "tableau" || card.from.at >= d.from.at;
  }

  /** Command. Draws the table. */
  function draw() {
    if (!canvas || victory) return;
    if (canvas.width !== width) canvas.width = width;  // sized here, not by attributes: resizing clears a canvas, so it must happen before painting
    if (canvas.height !== height) canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = felt(ctx);
    ctx.fillRect(0, 0, width, height);
    for (const slot of placed.slots) {
      if (slot.pile === "waste") continue;
      drawSlot(ctx, slot);
      if (slot.pile === "stock" && !game.stock.length && game.waste.length) drawRing(ctx, slot);
    }
    for (const card of placed.cards) if (!isDragged(card, drag)) ctx.drawImage(image(card.id, card.up), card.x, card.y);
    if (drag?.moving) {
      const offsets = placed.cards.filter(c => isDragged(c, drag)).map(c => c.y);
      drag.cards.forEach((id, i) => ctx.drawImage(image(id, true), Math.round(drag.x), Math.round(drag.y + ((offsets[i] ?? 0) - (offsets[0] ?? 0)))));
    }
  }

  $effect(() => { placed; drag; back; mono; width; height; untrack(draw); });

  // ---- the victory animation ------------------------------------------------------------------------------------

  /** Command. Starts the bouncing cards: each leaves its foundation in turn and bounces off the bottom, leaving a trail. */
  function startVictory() {
    stopVictory();
    draw();  // the last move is not painted yet (effects run later) and the trails go on top of it
    const order = victoryOrder(game.foundations), left = game.foundations.map(f => f.length);
    const ctx = canvas.getContext("2d"), floor = height - CARD_H;
    let current = null, last = performance.now();
    const frame = now => {
      let dt = Math.max(0, Math.min(MAX_DT, (now - last) / 1000));  // a frame time can precede the start
      last = now;
      while (dt > 0) {
        if (!current) {
          const next = order.shift();
          if (!next) return finishVictory();
          const slot = placed.slots.find(s => s.pile === "foundation" && s.index === next.pile);
          left[next.pile] -= 1;  // uncover the card below (or the empty place) before this one leaves
          ctx.fillStyle = felt(ctx); ctx.fillRect(slot.x, slot.y, CARD_W, CARD_H);
          if (left[next.pile] > 0) ctx.drawImage(image(game.foundations[next.pile][left[next.pile] - 1], true), slot.x, slot.y);
          else drawSlot(ctx, slot);
          current = {id: next.id, ...launch(slot.x, slot.y, Math.random(), Math.random())};
        }
        const step = Math.min(dt, STEP_S);
        dt -= step;
        const was = current.vy;
        current = bounce(current, step, floor);
        if (was > 0 && current.vy < 0) playEffect(os, "bounce");
        ctx.drawImage(image(current.id, true), Math.round(current.x), Math.round(current.y));
        if (current.x < -CARD_W || current.x > width) current = null;
      }
      victory.frame = requestAnimationFrame(frame);
    };
    victory = {frame: requestAnimationFrame(frame)};
  }

  /** Command. Stops the bouncing cards (if running). */
  function stopVictory() {
    if (!victory) return;
    cancelAnimationFrame(victory.frame);
    victory = null;
  }

  /** Command. The animation is over (or was cut short): offer a new deal. */
  async function finishVictory() {
    stopVictory();
    draw();
    const answer = await os.alert({title: "Patience", icon: "question", owner: win, buttons: ["Yes", "No"],
      message: `You won${options.scoring === "standard" ? ` with ${game.score} points` : ""}!\nDeal again?`});
    if (answer === 0) newDeal();
  }

  if (import.meta.env.DEV) {  // dev-only test hook
    globalThis.__games ??= {};
    globalThis.__games.patience = {get game() { return game; }, get placed() { return placed; }, get won() { return won; }, get animating() { return !!victory; }};
  }

  // ---- pointer --------------------------------------------------------------------------------------------------

  /** Query. A pointer event's position on the table, in table pixels. */
  function tablePoint(event) {
    const box = canvas.getBoundingClientRect();
    return {x: (event.clientX - box.left) / box.width * width, y: (event.clientY - box.top) / box.height * height};
  }

  /** Command. Press: on the stock it deals; on a movable card it starts a possible drag. Ends a running victory. */
  function pointerdown(event) {
    if (event.button !== 0) return;
    root?.focus({preventScroll: true});
    if (victory) return finishVictory();
    if (finishing || won) return;
    const p = tablePoint(event), slot = hitSlot(placed.slots, p.x, p.y);
    if (slot?.pile === "stock") return clickStock();
    const card = hitCard(placed.cards, p.x, p.y);
    if (!card?.from) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag = {from: card.from, cards: pickUp(game, card.from), grabX: p.x - card.x, grabY: p.y - card.y, x: card.x, y: card.y, startX: p.x, startY: p.y, moving: false};
  }

  /** Command. The dragged cards follow the pointer once it has moved a little. */
  function pointermove(event) {
    if (!drag) return;
    const p = tablePoint(event);
    const moving = drag.moving || Math.hypot(p.x - drag.startX, p.y - drag.startY) > DRAG_START;
    if (moving) drag = {...drag, moving, x: p.x - drag.grabX, y: p.y - drag.grabY};
  }

  /** Command. Release: drops the dragged cards on the pile they cover most, if the move is legal. */
  function pointerup() {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (!d.moving) return;
    const to = dropTarget(game, placed, d.from, d.x, d.y);
    if (to) commit(move(game, {from: d.from, to}));
  }

  /** Command. Double-click: sends the card to its foundation if it can go. */
  function dblclick(event) {
    if (finishing || won || victory) return;
    const p = tablePoint(event), card = hitCard(placed.cards, p.x, p.y);
    if (!card?.from || card.from.pile === "foundation") return;
    if (card.from.pile === "tableau" && card.from.at !== game.tableau[card.from.index].length - 1) return;
    const m = toFoundation(game, card.from);
    if (m) commit(move(game, m));
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (a key ends the victory animation; the menus are the keyboard interface) -->
<div class="patience" bind:this={root} tabindex="-1" onkeydown={event => { if (victory && !event.ctrlKey) finishVictory(); }}>
  <div class="table" bind:clientWidth={width} bind:clientHeight={height}>
    <canvas bind:this={canvas}
      onpointerdown={pointerdown} onpointermove={pointermove} onpointerup={pointerup} onpointercancel={() => { drag = null; }} ondblclick={dblclick}></canvas>
  </div>
  <div class="r-statusbar">
    <span class="r-status">{options.scoring === "standard" ? `Score: ${game.score}` : "Scoring off"}</span>
    {#if options.timed}<span class="r-status">Time: {seconds}</span>{/if}
    <span class="r-status">Best: {high}</span>
    <span class="r-status draw">{options.draw === 3 ? "Draw three" : "Draw one"}</span>
  </div>
</div>

<style>
  .patience { display: flex; flex-direction: column; height: 100%; background: var(--r-face); outline: none; }
  .table { position: relative; flex: 1; min-height: 0; overflow: hidden; }
  canvas { position: absolute; inset: 0; display: block; image-rendering: pixelated; }
  .r-statusbar { padding: 2px; }
  .r-status { flex: 1 1 0; }
</style>
