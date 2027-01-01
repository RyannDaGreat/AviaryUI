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
  import {friendsText} from "../game/frontier/world/ties.js";
  import {holdText} from "../game/frontier/world/texthold.js";
  import {copperWords} from "../game/frontier/world/tabdesk.js";

  /** `onopen(tab, data)` opens the story window on a tab ("towns", "lives", "person") with {person} or {town}. */
  let {game, onopen, onbuy} = $props();
  let tick = $state(0), storyOpen = $state(false), labelsOn = $state(false), more = $state(false);
  /** Milliseconds between looks at the desk (the card and the log change slowly). */
  const REFRESH_MS = 250;
  onMount(() => { const timer = setInterval(() => tick++, REFRESH_MS); return () => clearInterval(timer); });
  const desk = $derived((void tick, game.ages?.run?.story ?? null));
  const plate = $derived(desk ? (void tick, desk.plate()) : null);
  const following = $derived(desk ? (void tick, desk.follow.active) : false);
  const card = $derived((void tick, desk && desk.selected !== null && !following ? desk.personView(desk.selected) : null));
  const building = $derived((void tick, desk && !following ? desk.building : null)); // the card of the house or workshop last right-clicked (housecard.js)
  const ended = $derived((void tick, desk && !following ? desk.follow.ended : null)); // why the camera came back (the resident died): stays until closed or a new follow
  /** Pure function. The text with its first letter a capital (the sim's reasons are written to follow a colon). @example capital("the field has no work") // "The field has no work" */
  const capital = text => text.charAt(0).toUpperCase() + text.slice(1);
  /** Pure function. One sentence, with the villager's first name as its subject, of what they do now and where they go. @example doingLine({name: "Ann Hale", now: "eats at home", going: "the mill"}) // "Ann eats at home, heading to the mill." @example doingLine({name: "Bastian Carter", now: "is carried", going: null}) // "Bastian is carried." */
  const doingLine = v => `${v.name.split(" ")[0]} ${v.now}${v.going ? `, heading to ${v.going}` : ""}.`;
  /** Pure function. What a villager talks or talked about, and the last line they said. @example talkLine({with: "Ann", topic: "haggling over a price", line: "Done.", past: true}) // "Talked with Ann about haggling over a price: \"Done.\"" */
  const talkLine = t => `${t.past ? "Talked" : "Talking"} with ${t.with} about ${t.topic}${t.line ? `: "${t.line}"` : ""}`;
  const watched = $derived((void tick, following ? desk.personView(desk.follow.id) : null));
  const shown = $derived(following ? watched : card);
  /** What the card says they do (the sentence, then why), held a few seconds so it does not flicker between two states (texthold.js). [sentence, why] */
  let held = null;
  const doingShown = $derived.by(() => {
    void tick;
    if (!shown) { held = null; return ["", ""]; }
    held = holdText(held, shown.id, `${doingLine(shown)}\u0000${shown.why ?? ""}`, performance.now());
    const [line, why] = held.shown.split("\u0000");
    return [line, why ? capital(why) : ""];
  });
  /** What the picked villager sells now (stallsale.js offer), or null: the card offers Buy, as the right-click menu does. */
  const forSale = $derived((void tick, card ? game.ages.run.stalls.offer(card.id) : null));
  /** What the player owes the picked villager (the tab, asked of the sim), in words, or "". */
  let owedLine = $state("");
  $effect(() => {
    void tick;
    const id = card?.id, stalls = game.ages?.run?.stalls;
    if (id === undefined || !stalls?.lends) { owedLine = ""; return; }
    let live = true;
    stalls.owedTo(id).then(owed => { if (live) owedLine = owed > 0 ? `You owe them ${copperWords(owed)}.` : ""; });
    return () => { live = false; };
  });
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
  </div>
  {#if building && !following && !card}
    <section class="frontier-card frontier-strip house-card" aria-label="The building you picked" role="status">
      <p><strong>{building.title}</strong></p>
      {#each building.lines as line}<p>{line}</p>{/each}
      {#each building.reasons as r}<p class="note"><strong>{r.choice}</strong>: {r.why}.</p>{/each}
      <div class="joined-controls">
        <button class="theme-control" type="button" use:squares={{min: 2}} aria-label="Close" onclick={() => desk.deselect()}><iconify-icon icon="mdi:close"></iconify-icon></button>
      </div>
    </section>
  {/if}
  {#if following || card}
    <section class="frontier-card frontier-strip" aria-label={following ? "The person you follow" : "The villager you picked"} role="status">
      {#if more}
        <div class="strip-more">
          {#if !following && card.facts.length}<p class="note">{card.facts.join(" ")}</p>{/if}
          <Ties ties={following ? watchedTies : cardTies} onperson={visit} />
          {#if following}<p class="note">Drag the view to turn it. Wheel: zoom, in to their eyes.</p>{/if}
        </div>
      {/if}
      <div class="strip-text" class:expanded={more}>
        <p class="one-line"><strong>{following ? (desk.follow.mode === "eye" ? "Through the eyes of " : "Following ") + (watched?.who ?? "someone") : card.who}</strong></p>
        {#if shown?.talk}<p class="one-line" title={talkLine(shown.talk)}>{talkLine(shown.talk)}</p>{/if}
        <p class="two-lines" title={`${doingShown[0]} ${doingShown[1]}`}>{doingShown[0]}{#if doingShown[1]}{" "}<span class="note">{doingShown[1]}.</span>{/if}</p>
        <p class="one-line note" title={(following ? watchedTies : cardTies) ? friendsText(following ? watchedTies : cardTies) : ""}>{(following ? watchedTies : cardTies) ? friendsText(following ? watchedTies : cardTies) : ""}</p>
        {#if owedLine && !following}<p class="one-line note">{owedLine}</p>{/if}
      </div>
      <div class="joined-controls">
        {#if following}
          <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => desk.follow.start(desk.follow.id, desk.follow.mode === "eye" ? "orbit" : "eye")}><iconify-icon icon={desk.follow.mode === "eye" ? "mdi:walk" : "mdi:eye"}></iconify-icon>{desk.follow.mode === "eye" ? "Behind" : "Eyes"}</button>
          <button class="theme-control" type="button" use:squares={{min: 3}} aria-pressed={storyOpen} onclick={() => { storyOpen = !storyOpen; }}><iconify-icon icon="mdi:book-open-variant"></iconify-icon>Story</button>
          <button class="theme-control bar-primary" type="button" use:squares={{min: 4}} onclick={() => desk.follow.leave()}><iconify-icon icon="mdi:exit-run"></iconify-icon>Leave<span class="key">Esc</span></button>
        {:else}
          <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => onopen("person", {person: card.id})}><iconify-icon icon="mdi:book-open-variant"></iconify-icon>Story</button>
          <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => desk.follow.start(card.id, "orbit")}><iconify-icon icon="mdi:walk"></iconify-icon>Follow</button>
          <button class="theme-control" type="button" use:squares={{min: 4}} onclick={() => desk.follow.start(card.id, "eye")}><iconify-icon icon="mdi:eye"></iconify-icon>First person</button>
          {#if forSale}<button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => onbuy(card.id)}><iconify-icon icon="mdi:cart"></iconify-icon>Buy {forSale.good}</button>{/if}
        {/if}
        <button class="theme-control" type="button" use:squares={{min: 2}} aria-label={more ? "Less" : "Family and friends"} aria-pressed={more} onclick={() => { more = !more; }}><iconify-icon icon={more ? "mdi:chevron-down" : "mdi:chevron-up"}></iconify-icon></button>
        {#if !following}<button class="theme-control" type="button" use:squares={{min: 2}} aria-label="Close" onclick={() => desk.deselect()}><iconify-icon icon="mdi:close"></iconify-icon></button>{/if}
      </div>
    </section>
  {/if}
  <nav class="frontier-dock joined-controls" aria-label="Frontier">
    <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => onopen("towns", {})}><iconify-icon icon="mdi:home-group"></iconify-icon>Towns<span class="key">Shift J</span></button>
    <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => onopen("lives", {})}><iconify-icon icon="mdi:book-open-page-variant"></iconify-icon>Stories</button>
    <button class="theme-control" type="button" use:squares={{min: 3}} aria-pressed={labelsOn} onclick={toggleLabels}><iconify-icon icon="mdi:tag-text-outline"></iconify-icon>Labels</button>
  </nav>
  {#if !following && !card && !building}<p class="frontier-hint note">Click a villager to meet them. Right click a house to see who lives there. Tab frees the cursor.</p>{/if}
  {#if log.length && notes}
    <ol class="frontier-log" aria-label="What is happening">
      {#each log as line (line.index)}
        <li><button class="theme-control log-line" type="button" title={`${stamp(line.day, spd)} ${line.text}`} onclick={() => openLine(line)}><span class="note">{stamp(line.day, spd)}</span> {line.text}</button></li>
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
  .frontier-top { position: absolute; z-index: calc(var(--sticky-layer) + 3); top: calc(var(--toolbar-height) + var(--space-large)); left: calc(var(--hud-gap) + var(--frontier-left-squares) * var(--toolbar-height)); right: calc(var(--hud-gap) + (var(--frontier-time-squares) + 1) * var(--toolbar-height)); display: flex; flex-direction: column; align-items: center; gap: var(--space-medium); font-size: var(--font-size-small); }
  /* the cards sit between the left column (dock and log) and the time control, never over either; where that gap is too narrow they go under the time control */
  @media (max-width: 75rem) { .frontier-top { left: auto; right: var(--hud-gap); top: calc(var(--hud-gap) + 2 * var(--toolbar-height) + var(--space-medium)); width: calc(var(--frontier-time-squares) * var(--toolbar-height)); max-width: calc(100vw - 2 * var(--hud-gap)); align-items: stretch; } }
  .frontier-plate { height: auto; min-height: var(--toolbar-height); padding-block: var(--space-medium); gap: var(--space-large); pointer-events: none; }
  .frontier-card { background: var(--panel); box-shadow: var(--frame-notch), var(--frame-bevel); padding: var(--space-medium) var(--space-large); display: flex; flex-direction: column; gap: var(--space-small); }
  .frontier-card p { margin: var(--zero); }
  :global(:root) { --frontier-above-squares: 5; } /* the app bar and the time control above the card, in bar squares */
  .chip { flex: none; width: var(--space-large); height: var(--space-large); box-shadow: 0 0 0 var(--line-width) var(--strong-line); }
  .note { color: var(--muted); font-size: var(--font-size-small); }
  .key { color: var(--muted); font-size: var(--font-size-small); margin-left: var(--space-medium); }
  .frontier-dock { position: absolute; left: var(--space-large); top: calc(2 * var(--toolbar-height) + var(--space-large)); display: flex; flex-direction: column; }
  /* docked to the bottom right, above the shortcut bar: the middle of the view stays clear of the person */
  :global(:root) { --frontier-pill-squares: 1.5; } /* the strip stands above the shortcut bar and the small "charted" pill in the corner: a square for the pill and half a square of air */
  .frontier-strip { position: absolute; z-index: calc(var(--sticky-layer) + 4); right: var(--hud-gap); bottom: calc(var(--shortcut-bar-height, var(--zero)) + var(--frontier-pill-squares) * var(--toolbar-height)); width: calc(var(--frontier-strip-squares) * var(--toolbar-height) + 2 * var(--space-large)); max-width: calc(100% - 2 * var(--hud-gap)); max-height: calc(100dvh - var(--shortcut-bar-height, var(--zero)) - (var(--frontier-above-squares) + var(--frontier-pill-squares)) * var(--toolbar-height)); overflow-y: auto; font-size: var(--font-size-small); } /* a long card (family, friends, a house's reasons) scrolls; it never reaches the time control above it */ /* one above the story panel: a panel dragged or opened over it never hides the buttons */
  .strip-more { display: flex; flex-direction: column; gap: var(--space-small); }
  /* the words of the compact card have a fixed height (a line each for who, talk and friend, two for what they do): the card, which sits on the bottom edge, never grows and shrinks as the text changes; the whole text is the tooltip and the chevron shows the rest */
  .strip-text { display: flex; flex-direction: column; gap: var(--space-small); height: calc(var(--strip-text-lines) * 1lh + 3 * var(--space-small)); }
  .strip-text p { flex: none; }
  .strip-text.expanded { height: auto; } /* the chevron opens the whole text: nothing is cut with dots */
  .strip-text.expanded .one-line, .strip-text.expanded .two-lines { display: block; height: auto; overflow: visible; }
  .one-line, .two-lines { overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; }
  .one-line { -webkit-line-clamp: 1; height: 1lh; }
  .two-lines { -webkit-line-clamp: 2; height: 2lh; }
  :global(:root) { --strip-text-lines: 5; }
  :global(:root) { --frontier-strip-squares: 14; } /* the widest button row (Story, Follow, First person, the chevron and Close: 3 + 3 + 4 + 2 + 2 squares) fits one row; the card's padding comes on top (not approved by owner) */
  .frontier-strip .joined-controls { flex-wrap: wrap; } /* more buttons than fit one row of the strip: the rest go on a second row, never out of sight */
  .frontier-hint { pointer-events: none; position: absolute; left: 50%; transform: translateX(-50%); bottom: calc(var(--shortcut-bar-height, var(--zero)) + var(--space-large)); width: max-content; max-width: calc(100% - 2 * var(--space-large)); text-align: center; margin: var(--zero); padding: var(--space-medium); background: var(--panel); }
  .frontier-log { position: absolute; left: var(--space-large); top: calc(5 * var(--toolbar-height) + var(--space-large)); width: calc(7 * var(--toolbar-height)); max-width: 40%; max-height: calc(round(down, max(var(--zero), calc(100dvh - (5 + var(--frontier-hints-squares)) * var(--toolbar-height) - var(--space-large) - var(--line-width))), calc(var(--toolbar-height) - var(--line-width))) + var(--line-width)); overflow: hidden; margin: var(--zero); padding: var(--zero); list-style: none; display: flex; flex-direction: column; flex-wrap: wrap; align-content: flex-start; gap: var(--zero); font-size: var(--font-size-small); opacity: 0.85; } /* the height is a whole number of lines (a line is a square less the shared stroke) plus the last stroke: no half lines */
  .frontier-log li { width: 100%; height: var(--toolbar-height); }
  .frontier-log li + li { margin-top: calc(-1 * var(--line-width)); } /* single stroke: two lines share one border */
  .log-line { width: 100%; height: 100%; justify-content: flex-start; text-align: left; padding: var(--zero) var(--space-medium); background: var(--panel); text-transform: none; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; display: block; line-height: calc(var(--toolbar-height) - 2 * var(--line-width)); } /* one line a square tall (the whole text is the tooltip), so the column never ends in a cut line; sentence case, not capitals */
  /* a phone-wide window: the time control (three squares) is the whole width, so everything else goes below it, in order: the three story buttons in a row, then the cards; nothing sits on the clock */
  :global(:root) { --frontier-time-rows: 3; }
  @media (max-width: 40rem) {
    .frontier-dock { flex-direction: row; left: var(--hud-gap); top: calc(var(--hud-gap) + var(--frontier-time-rows) * var(--toolbar-height) + var(--space-medium)); }
    .frontier-dock .key { display: none; } /* the key hint is for a keyboard */
    .frontier-top { top: calc(var(--hud-gap) + (var(--frontier-time-rows) + 1) * var(--toolbar-height) + 2 * var(--space-medium)); }
    .frontier-log { top: calc(var(--hud-gap) + (var(--frontier-time-rows) + 1) * var(--toolbar-height) + 2 * var(--space-medium)); }
  }
</style>
