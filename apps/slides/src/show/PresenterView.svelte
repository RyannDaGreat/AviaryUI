<!--
  PresenterView — the speaker's screen (app.view "presenter"): the current slide large, with its animations, ink and
  laser; what the next click shows; the speaker notes (adjustable size); the elapsed timer (pause, reset), the clock and
  slide n/m; a strip of every slide to jump to; and "Audience window", which opens this page at #/audience in a second
  window and keeps it in step over a BroadcastChannel (the deck once, then every action).
  Rehearse mode (showSession.rehearse) records each slide's time and offers to keep it as the slide's advance timing.
-->
<script>
  import {onMount} from "svelte";
  import SplitPane from "../aviary/svelte/SplitPane.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import SlideView from "../lib/render/SlideView.svelte";
  import ShowStage from "./ShowStage.svelte";
  import {ShowPlayer, showSession, AUDIENCE_CHANNEL} from "./player.svelte.js";
  import {app, edit, goToSlide, toast} from "../lib/state/app.svelte.js";
  import {ask} from "../aviary/javascript/ask.svelte.js";
  import ShortcutBar from "../aviary/svelte/ShortcutBar.svelte";
  import {commands, context, registerGroup, titleOf} from "../commands/registry.svelte.js";
  import {scrollEdges} from "../aviary/javascript/scroll-edges.js";

  const CLOCK_MS = 250;  // timer and clock refresh: a quarter second keeps the seconds digit on time
  const NOTES_STEPS = 8;  // A+ steps above the base notes size (and A- steps below it): from small print to across-the-room
  const STRIP_THUMB = 128;  // px width of a slide in the strip: big enough to recognise a slide
  const rehearse = showSession.rehearse;
  const timings = {};  // slide id -> ms on screen while rehearsing
  const channel = new BroadcastChannel(AUDIENCE_CHANNEL);
  const player = new ShowPlayer(app.deck, {
    emit: action => channel.postMessage({type: "action", action}),
    onend: exit, timed: !rehearse,
    onslide: (from, to, ms) => { const id = app.deck.slides[from].id; timings[id] = (timings[id] ?? 0) + ms; },
  });

  let now = $state(Date.now());
  let elapsed = $state(0);  // ms the timer has run before `runningSince`
  let runningSince = $state(Date.now());  // null while paused
  let notesStep = $state(0);
  let stage = $state({w: 0, h: 0}), next = $state({w: 0, h: 0});
  let strip = $state();
  const deck = $derived(player.deck);
  const aspect = $derived(deck.size.w / deck.size.h);
  const slide = $derived(deck.slides[player.slide]);
  const upcoming = $derived(player.upcoming);
  const timer = $derived(elapsed + (runningSince === null ? 0 : now - runningSince));
  const slideTime = $derived((now, player.slideSeconds() * 1000));  // reads `now` so it refreshes with the clock

  /** Pure function. Milliseconds as h:mm:ss or m:ss. @example clockText(83000) // "1:23" @example clockText(3723000) // "1:02:03" */
  function clockText(ms) {
    const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, pad = n => String(n).padStart(2, "0");
    return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
  }

  /** Pure function. The largest width of a box with the slide's aspect that fits. @example // fitWidth({w: 1000, h: 300}, 16 / 9) -> 533 */
  const fitWidth = (box, ratio) => Math.max(0, Math.floor(Math.min(box.w, box.h * ratio)));

  /**
   * Query. What the current slide's bar says: clicks left on this slide. (agent-qa) An automatic first step is not a
   * click (it plays by itself), so slide 1 of the demos no longer read "1 click to go" while it ran.
   * @param {ShowPlayer} p
   * @returns {string}
   */
  function stepsLeft(p) {
    const left = p.info(p.slide).timeline.steps.slice(p.done).filter(step => !step.auto).length;
    return left > 0 ? `${left} ${left === 1 ? "click" : "clicks"} to go` : "";
  }

  /** Command. Pause or resume the timer. */
  function toggleTimer() {
    if (runningSince === null) runningSince = Date.now();
    else { elapsed += Date.now() - runningSince; runningSince = null; }
  }

  /** Command. Zero the timer (keeps it running or paused). */
  function resetTimer() {
    elapsed = 0;
    if (runningSince !== null) runningSince = Date.now();
  }

  /** Command. Open the audience window; it says hello on the channel and gets the deck. */
  function openAudience() {
    const opened = window.open(`${location.pathname}${location.search}#/audience`, "penguin-slides-audience", "popup");
    if (!opened) toast("The browser blocked the audience window: allow pop-ups for this page", "error");
  }

  /** Command. End the presenter view (the audience window shows its end screen); offer rehearsed timings. */
  async function exit() {
    player.end();
    player.stop();
    if (document.fullscreenElement) document.exitFullscreen();
    const id = slide.id;
    timings[id] = (timings[id] ?? 0) + player.slideSeconds() * 1000;
    app.view = "normal";
    goToSlide(player.slide);
    if (!rehearse) return;
    showSession.rehearse = false;
    const total = Object.values(timings).reduce((a, b) => a + b, 0);
    const answer = await ask("Rehearsed timings", `Total time ${clockText(total)}. Keep the new timings? Each slide then advances by itself after its rehearsed time.`, [{value: "cancel", label: "Discard"}, {value: "keep", label: "Keep timings"}]);
    if (answer !== "keep") return;
    const DECIMALS = 10;  // timings keep tenths of a second
    edit("Rehearse timings", d => { for (const s of d.slides) if (timings[s.id]) s.advance = {...s.advance, after: Math.round(timings[s.id] / 1000 * DECIMALS) / DECIMALS}; });
    toast("Slide timings saved");
  }

  $effect(() => {  // keep the strip's current slide in view
    const index = player.slide;
    strip?.children[index]?.scrollIntoView({block: "nearest", inline: "nearest"});
  });

  onMount(() => {
    channel.onmessage = ({data}) => {
      if (data.type !== "hello") return;
      channel.postMessage({type: "init", deck: $state.snapshot(app.deck), slide: player.slide, done: player.done, ink: $state.snapshot(player.ink)});
    };
    player.start(app.showStart);
    showSession.player = player;
    showSession.exit = exit;
    const clock = setInterval(() => { now = Date.now(); }, CLOCK_MS);
    const unregister = registerGroup("Presenter", [  // the commands that need this view's own state: they leave the palette with it
      {id: "presenter-timer", label: "Pause or resume the timer", icon: "mdi:timer-outline", state: () => runningSince === null ? "Paused" : undefined, run: toggleTimer},
      {id: "presenter-reset-timer", label: "Reset the timer", icon: "mdi:restore", run: resetTimer},
      {id: "presenter-audience", label: "Open the audience window", icon: "mdi:monitor-share", run: openAudience},
      {id: "presenter-notes-larger", label: "Larger notes", icon: "mdi:format-font-size-increase", enabled: () => notesStep < NOTES_STEPS, run: () => { notesStep += 1; }},
      {id: "presenter-notes-smaller", label: "Smaller notes", icon: "mdi:format-font-size-decrease", enabled: () => notesStep > -NOTES_STEPS, run: () => { notesStep -= 1; }},
    ]);
    return () => {
      unregister();
      clearInterval(clock);
      channel.close();
      player.stop();
      if (showSession.player === player) { showSession.player = null; showSession.exit = null; }
    };
  });
</script>

<div class="presenter" role="application" aria-label="Presenter view">
  <div class="theme-toolbar scroll-edges" use:scrollEdges aria-label="Presenter controls">  <!-- a narrow window scrolls the controls sideways, like the ribbon -->
    <span class="bar-label">{rehearse ? "Rehearsing" : "Timer"}</span>
    <span class="bar-readout sq-2 timer" role="timer" aria-label="Elapsed">{clockText(timer)}</span>
    <button class="icon-button theme-control" type="button" aria-label={runningSince === null ? "Resume timer" : "Pause timer"} onclick={toggleTimer}><iconify-icon icon={runningSince === null ? "mdi:play" : "mdi:pause"}></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Reset timer" onclick={resetTimer}><iconify-icon icon="mdi:restore"></iconify-icon></button>
    {#if rehearse}<span class="bar-label">Slide</span><span class="bar-readout sq-2" aria-label="Slide time">{clockText(slideTime)}</span>{/if}
    <span class="ribbon-gap"></span>
    <button class="icon-button theme-control" type="button" aria-label="Previous" title={titleOf("show-previous", "Previous")} onclick={() => player.prev()}><iconify-icon icon="mdi:chevron-left"></iconify-icon></button>
    <span class="bar-readout sq-2" aria-label="Slide">{player.slide + 1} / {deck.slides.length}</span>
    <button class="icon-button theme-control" type="button" aria-label="Next" title={titleOf("show-next", "Next")} onclick={() => player.next()}><iconify-icon icon="mdi:chevron-right"></iconify-icon></button>
    <span class="ribbon-gap"></span>
    <button class="icon-button theme-control" class:active={player.tool === "pen"} type="button" aria-label="Pen" title={titleOf("show-pen", "Pen")} aria-pressed={player.tool === "pen"} onclick={() => player.toggleTool("pen")}><iconify-icon icon="mdi:draw"></iconify-icon></button>
    <button class="icon-button theme-control" class:active={player.tool === "laser"} type="button" aria-label="Laser pointer" title={titleOf("show-laser", "Laser")} aria-pressed={player.tool === "laser"} onclick={() => player.toggleTool("laser")}><iconify-icon icon="mdi:laser-pointer"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Erase ink" title={titleOf("show-erase", "Erase ink")} onclick={() => player.clearInk()}><iconify-icon icon="mdi:eraser"></iconify-icon></button>
    <button class="icon-button theme-control" class:active={player.blank === "black"} type="button" aria-label="Black screen" title={titleOf("show-black", "Black screen")} aria-pressed={player.blank === "black"} onclick={() => player.setBlank("black")}><iconify-icon icon="mdi:monitor-off"></iconify-icon></button>
    <button class="icon-button theme-control" class:active={player.blank === "white"} type="button" aria-label="White screen" title={titleOf("show-white", "White screen")} aria-pressed={player.blank === "white"} onclick={() => player.setBlank("white")}><iconify-icon icon="mdi:monitor"></iconify-icon></button>
    <div class="bar-fill"></div>
    <span class="bar-readout sq-2" aria-label="Clock">{new Date(now).toLocaleTimeString([], {hour: "2-digit", minute: "2-digit"})}</span>
    <button class="theme-control labelled" type="button" use:squares={{min: 4}} onclick={openAudience}><iconify-icon icon="mdi:monitor-share"></iconify-icon>Audience</button>
    <button class="theme-control bar-primary labelled" type="button" use:squares={{min: 3}} title={titleOf("show-end", "End show")} onclick={exit}><iconify-icon icon="mdi:stop"></iconify-icon>End</button>
  </div>
  <div class="work">
    <SplitPane orientation="horizontal" splits={[0.64]} minPanePx={240}>
      {#snippet children(column)}
        {#if column === 0}
          <section class="current fill-pane" aria-label="Current slide">
            <div class="theme-toolbar"><span class="bar-label title">Current</span><span class="bar-text">{stepsLeft(player)}</span></div>
            <div class="stage-host"><div class="fit" bind:clientWidth={stage.w} bind:clientHeight={stage.h}>
              {#if fitWidth(stage, aspect) > 0}<div class="frame"><ShowStage {player} width={fitWidth(stage, aspect)} interactive screens /></div>{/if}
            </div></div>
          </section>
        {:else}
          <SplitPane orientation="vertical" splits={[0.42]} minPanePx={80}>
            {#snippet children(row)}
              {#if row === 0}
                <section class="next fill-pane" aria-label="Next">
                  <div class="theme-toolbar"><span class="bar-label title">Next</span><span class="bar-text">{upcoming ? (upcoming.index === player.slide ? "Next animation" : `Slide ${upcoming.index + 1}`) : "End of show"}</span></div>
                  <div class="stage-host"><div class="fit" bind:clientWidth={next.w} bind:clientHeight={next.h}>
                    {#if upcoming && fitWidth(next, aspect) > 0}
                      <div class="frame"><SlideView {deck} slide={deck.slides[upcoming.index]} width={fitWidth(next, aspect)} mode="show" anim={player.animAt(upcoming.index, upcoming.frame)} /></div>
                    {:else if !upcoming}<span class="end-note">End of slide show</span>{/if}
                  </div></div>
                </section>
              {:else}
                <section class="notes fill-pane" aria-label="Speaker notes">
                  <div class="theme-toolbar">
                    <span class="bar-label title">Notes</span>
                    <div class="bar-fill"></div>
                    <!-- ±NOTES_STEPS: past these the text is either unreadable or one word per line -->
                    <button class="icon-button theme-control" type="button" aria-label="Smaller notes" disabled={notesStep <= -NOTES_STEPS} onclick={() => notesStep -= 1}><iconify-icon icon="mdi:format-font-size-decrease"></iconify-icon></button>
                    <button class="icon-button theme-control" type="button" aria-label="Larger notes" disabled={notesStep >= NOTES_STEPS} onclick={() => notesStep += 1}><iconify-icon icon="mdi:format-font-size-increase"></iconify-icon></button>
                  </div>
                  <div class="notes-text" style:--notes-step={notesStep}>{slide.notes || "No notes for this slide."}</div>
                </section>
              {/if}
            {/snippet}
          </SplitPane>
        {/if}
      {/snippet}
    </SplitPane>
  </div>
  <div class="strip" bind:this={strip} role="listbox" aria-label="All slides" tabindex="-1" style:--strip-thumb="{STRIP_THUMB}px">
    {#each deck.slides as s, i (s.id)}
      <button class="thumb" class:current={i === player.slide} class:hidden-slide={s.hidden} type="button" role="option" aria-selected={i === player.slide} aria-label="Slide {i + 1}" onclick={() => player.goTo(i)}>
        <SlideView {deck} slide={s} width={STRIP_THUMB} />
        <span class="number">{i + 1}</span>
      </button>
    {/each}
  </div>
  <ShortcutBar {commands} {context} first={["command-palette"]} />
</div>

<style>
  .presenter { position: fixed; inset: var(--zero); z-index: var(--overlay-z-index); display: flex; flex-direction: column; background: var(--background); color: var(--text); }
  .work { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); }
  .current, .next, .notes { display: flex; flex-direction: column; background: var(--panel); }
  .title { color: var(--text); }
  .timer { color: var(--text); }
  .labelled { gap: var(--space-small); }
  .stage-host { flex: 1; min-height: var(--zero); position: relative; background: var(--canvas); overflow: hidden; }  /* (agent-audit) starts below the bar line, no overlap: positioned, it would paint over that line */
  .fit { position: absolute; inset: var(--space-large); display: grid; place-items: center; }  /* (agent-audit) the slide fits this box: measuring the padded host made it overflow its right margin */
  .frame { line-height: 0; box-shadow: 0 0 0 var(--line-width) var(--line); }
  .end-note { color: var(--muted); font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; }
  .notes-text { flex: 1; min-height: var(--zero); overflow: auto; white-space: pre-wrap; margin-top: calc(-1 * var(--line-width)); padding: var(--space-medium) var(--space-large);
    font-size: calc(var(--notes-font-size) + var(--notes-step) * var(--presenter-notes-step)); line-height: 1.6; letter-spacing: normal; }  /* 1.6: open leading for reading aloud */
  .strip { flex: none; display: flex; gap: var(--space-medium); overflow-x: auto; padding: var(--space-medium) var(--space-large); background: var(--panel); border-top: var(--line-width) solid var(--line); margin-top: calc(-1 * var(--line-width)); outline: none; }
  .thumb { position: relative; flex: none; width: var(--strip-thumb); padding: var(--zero); border: var(--zero); background: none; line-height: 0; box-shadow: 0 0 0 var(--line-width) var(--line); cursor: pointer; }
  .thumb:hover { box-shadow: 0 0 0 var(--line-width) var(--strong-line); }
  .thumb.current { box-shadow: 0 0 0 calc(2 * var(--line-width)) var(--accent); }
  .hidden-slide { opacity: var(--disabled-ink); }
  .number { position: absolute; left: var(--zero); top: var(--zero); padding: var(--zero) var(--space-small); line-height: var(--menu-row-height); font-size: var(--font-size-small); color: var(--accent-contrast); background: var(--accent); }
</style>
