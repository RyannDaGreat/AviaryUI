<!-- The Frontier demo's always-on story layer: a name plate with a town's one sentence when you come into it, buttons for the story window (Towns, Stories, Labels), the card of the
     resident you clicked (who, what they do and why, where they go), the follow panel (camera on a resident: caption, Leave, their story kept open) and a small live log of real
     events near you, each a link to its person or town. Everything is read from game.ages.run.story (game/frontier/world/storydesk.js); nothing here decides anything.
     Renders nothing outside the Frontier demo. -->
<script>
  import {onMount} from "svelte";
  import {squares} from "../aviary/bar/squares.js";
  import StoryLines from "./StoryLines.svelte";
  import FloatPanel from "./FloatPanel.svelte";
  import Ties from "./Ties.svelte";
  import {calendar} from "../game/frontier/world/calendar.js";

  /** `onopen(tab, data)` opens the story window on a tab ("towns", "lives", "person") with {person} or {town}. */
  let {game, onopen} = $props();
  let tick = $state(0), storyOpen = $state(true), labelsOn = $state(false);
  /** Milliseconds between looks at the desk (the card and the log change slowly). */
  const REFRESH_MS = 250;
  onMount(() => { const timer = setInterval(() => tick++, REFRESH_MS); return () => clearInterval(timer); });
  const desk = $derived((void tick, game.ages?.run?.story ?? null));
  const plate = $derived(desk ? (void tick, desk.plate()) : null);
  const following = $derived(desk ? (void tick, desk.follow.active) : false);
  const card = $derived((void tick, desk && desk.selected !== null && !following ? desk.personView(desk.selected) : null));
  const building = $derived((void tick, desk && !following ? desk.building : null)); // the card of the house or workshop last right-clicked (housecard.js)
  const ended = $derived((void tick, desk && !following ? desk.follow.ended : null)); // why the camera came back (the resident died): stays until closed or a new follow
  const watched = $derived((void tick, following ? desk.personView(desk.follow.id) : null));
  const cardTies = $derived((void tick, desk && card ? desk.ties(card.id) : null));
  const watchedTies = $derived((void tick, following ? desk.ties(desk.follow.id) : null));
  /** Command. Jumps to another villager: when they live in a town now their card comes up (a followed person is followed no longer), else their story opens. @param {number} id */
  function visit(id) { if (desk.find(id)) { if (desk.follow.active) desk.follow.start(id, desk.follow.mode); else desk.selected = id; } else onopen("person", {person: id}); }
  const watchedStory = $derived((void tick, following ? desk.life(desk.follow.id) : null));
  const log = $derived(desk ? (void tick, [...desk.liveLog()]) : []);
  const notes = $derived(desk ? (void tick, desk.notes) : true); // the town tags and this log are shown (the Notes key, App.svelte)
  const spd = $derived(desk ? (void tick, desk.rt.state.snap.daysPerYear) : 1);
  /** Pure function. A log line's date. @example stamp(1205, 12) // "Y100 d6" */
  const stamp = (day, perYear) => { const c = calendar(day, perYear); return `Y${c.year} d${c.dayOfYear}`; };
  /** Command. Opens what a log line is about: its person's story, else its town. @param {{person: number|null, town: number}} line */
  const openLine = line => (line.person !== null ? onopen("person", {person: line.person}) : onopen("towns", {town: line.town}));
  const toggleLabels = () => { desk.labels.on = !desk.labels.on; labelsOn = desk.labels.on; };
</script>

{#if desk}
  <div class="frontier-top">
    {#if ended}
      <div class="frontier-card" role="status"><p>{ended}</p><div class="joined-controls"><button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => { desk.follow.ended = null; }}>Close</button></div></div>
    {/if}
    {#if plate?.card}
      <div class="frontier-plate hud-pill" role="status"><i class="chip" style:background={plate.card.color}></i><strong>{plate.card.name}</strong><span>{plate.card.sentence}</span></div>
    {/if}
    {#if following}
      <div class="frontier-card" role="status">
        <p><strong>{desk.follow.mode === "eye" ? "Through the eyes of" : "Following"} {watched?.who ?? "someone"}</strong></p>
        {#if watched}<p>{watched.now}{#if watched.going}, heading to {watched.going}{/if}.{#if watched.why} <span class="note">{watched.why}.</span>{/if}</p>{/if}
        <Ties ties={watchedTies} onperson={visit} />
        <p class="note">Drag the view to turn it. Wheel: zoom, in to their eyes.</p>
        <div class="joined-controls">
          <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => desk.follow.start(desk.follow.id, desk.follow.mode === "eye" ? "orbit" : "eye")}><iconify-icon icon={desk.follow.mode === "eye" ? "mdi:walk" : "mdi:eye"}></iconify-icon>{desk.follow.mode === "eye" ? "Behind" : "Eyes"}</button>
          <button class="theme-control" type="button" use:squares={{min: 3}} aria-pressed={storyOpen} onclick={() => { storyOpen = !storyOpen; }}><iconify-icon icon="mdi:book-open-variant"></iconify-icon>Story</button>
          <button class="theme-control bar-primary" type="button" use:squares={{min: 3}} onclick={() => desk.follow.leave()}><iconify-icon icon="mdi:exit-run"></iconify-icon>Leave<span class="key">Esc</span></button>
        </div>
      </div>
    {:else if card}
      <div class="frontier-card" role="status">
        <p><strong>{card.who}</strong></p>
        <p>Now: {card.now}{#if card.going}, heading to {card.going}{/if}.{#if card.why} <span class="note">{card.why}.</span>{/if}</p>
        {#if card.facts.length}<p class="note">{card.facts.join(" ")}</p>{/if}
        <Ties ties={cardTies} onperson={visit} />
        <div class="joined-controls">
          <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => onopen("person", {person: card.id})}><iconify-icon icon="mdi:book-open-variant"></iconify-icon>Story</button>
          <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => desk.follow.start(card.id, "orbit")}><iconify-icon icon="mdi:walk"></iconify-icon>Follow</button>
          <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => desk.follow.start(card.id, "eye")}><iconify-icon icon="mdi:eye"></iconify-icon>First person</button>
          <button class="theme-control" type="button" use:squares={{min: 2}} aria-label="Close" onclick={() => desk.deselect()}><iconify-icon icon="mdi:close"></iconify-icon></button>
        </div>
      </div>
    {:else if building}
      <div class="frontier-card house-card" role="status">
        <p><strong>{building.title}</strong></p>
        {#each building.lines as line}<p>{line}</p>{/each}
        {#each building.reasons as r}<p class="note"><strong>{r.choice}</strong>: {r.why}.</p>{/each}
        <div class="joined-controls">
          <button class="theme-control" type="button" use:squares={{min: 2}} aria-label="Close" onclick={() => desk.deselect()}><iconify-icon icon="mdi:close"></iconify-icon></button>
        </div>
      </div>
    {/if}
  </div>
  <nav class="frontier-dock joined-controls" aria-label="Frontier">
    <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => onopen("towns", {})}><iconify-icon icon="mdi:home-group"></iconify-icon>Towns<span class="key">Shift J</span></button>
    <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => onopen("lives", {})}><iconify-icon icon="mdi:book-open-page-variant"></iconify-icon>Stories</button>
    <button class="theme-control" type="button" use:squares={{min: 3}} aria-pressed={labelsOn} onclick={toggleLabels}><iconify-icon icon="mdi:tag-text-outline"></iconify-icon>Labels</button>
  </nav>
  {#if !following && !card}<p class="frontier-hint note">Aim at a villager and click to meet them, then Follow or First person. Tab frees the cursor for the buttons.</p>{/if}
  {#if log.length && notes}
    <ol class="frontier-log" aria-label="What is happening">
      {#each log as line (line.index)}
        <li><button class="theme-control log-line" type="button" onclick={() => openLine(line)}><span class="note">{stamp(line.day, spd)}</span> {line.text}</button></li>
      {/each}
    </ol>
  {/if}
  {#if following && storyOpen}
    <FloatPanel title={`Story of ${watched?.name ?? "the person you follow"}`} label="Story of the person you follow" onclose={() => { storyOpen = false; }}><StoryLines story={watchedStory} onperson={id => onopen("person", {person: id})} /></FloatPanel>
  {/if}
{/if}

<style>
  :global(:root) { --frontier-hints-squares: 3.5; } /* the shortcut bar along the bottom (up to three rows on a phone) and its margin: the log ends above it, and where that leaves no room for a whole line the log shows none */
  :global(:root) { --frontier-left-squares: 8; } /* the left column (dock and log, 7 bar squares wide) and a square of air, in bar squares */
  /* over the time control (z-index one above its own): on a phone screen the two meet and the card is what was asked for; its close button clears it */
  .frontier-top { position: absolute; z-index: calc(var(--sticky-layer) + 3); top: calc(var(--toolbar-height) + var(--space-large)); left: calc(var(--hud-gap) + var(--frontier-left-squares) * var(--toolbar-height)); right: calc(var(--hud-gap) + (var(--frontier-time-squares) + 1) * var(--toolbar-height)); display: flex; flex-direction: column; align-items: center; gap: var(--space-medium); font-size: var(--font-size-small); --house-card-height: 55vh; }
  /* the cards sit between the left column (dock and log) and the time control, never over either; where that gap is too narrow they go under the time control */
  @media (max-width: 75rem) { .frontier-top { left: auto; right: var(--hud-gap); top: calc(var(--hud-gap) + 2 * var(--toolbar-height) + var(--space-medium)); width: calc(var(--frontier-time-squares) * var(--toolbar-height)); max-width: calc(100vw - 2 * var(--hud-gap)); align-items: stretch; } }
  .frontier-plate { height: auto; min-height: var(--toolbar-height); padding-block: var(--space-medium); gap: var(--space-large); pointer-events: none; }
  .frontier-card { background: var(--panel); box-shadow: var(--frame-notch), var(--frame-bevel); padding: var(--space-medium) var(--space-large); display: flex; flex-direction: column; gap: var(--space-small); }
  .frontier-card p { margin: var(--zero); }
  .house-card { max-height: var(--house-card-height); overflow-y: auto; } /* a house has a reason for every choice: more lines than fit under the toolbar, so the card scrolls */
  .chip { flex: none; width: var(--space-large); height: var(--space-large); box-shadow: 0 0 0 var(--line-width) var(--strong-line); }
  .note { color: var(--muted); font-size: var(--font-size-small); }
  .key { color: var(--muted); font-size: var(--font-size-small); margin-left: var(--space-medium); }
  .frontier-dock { position: absolute; left: var(--space-large); top: calc(2 * var(--toolbar-height) + var(--space-large)); display: flex; flex-direction: column; }
  .frontier-hint { pointer-events: none; position: absolute; left: 50%; transform: translateX(-50%); bottom: calc(var(--frontier-hints-squares) * var(--toolbar-height)); width: max-content; max-width: calc(100% - 2 * var(--space-large)); text-align: center; margin: var(--zero); padding: var(--space-medium); background: var(--panel); }
  .frontier-log { position: absolute; left: var(--space-large); top: calc(5 * var(--toolbar-height) + var(--space-large)); width: calc(7 * var(--toolbar-height)); max-width: 40%; max-height: max(var(--zero), calc(100dvh - (5 + var(--frontier-hints-squares)) * var(--toolbar-height) - var(--space-large))); overflow: hidden; margin: var(--zero); padding: var(--zero); list-style: none; display: flex; flex-direction: column; flex-wrap: wrap; align-content: flex-start; gap: var(--space-small); font-size: var(--font-size-small); opacity: 0.85; } /* a line that does not fit whole wraps into a second column the overflow hides: no half lines */
  .frontier-log li { width: 100%; }
  .log-line { width: 100%; height: auto; justify-content: flex-start; text-align: left; padding: var(--zero) var(--space-medium); background: var(--panel); }
</style>
