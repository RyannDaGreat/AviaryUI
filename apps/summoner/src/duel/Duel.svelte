<!--
  Duel: one duel on screen. The board on the left; on the right the detail card and the tabs Actions (every legal action, numbered),
  Log (with replay) and AI (why the AI chose what it did). Mouse: click a glowing card (one action: it runs; several: pick from the
  list). Keyboard: digits, arrows, Enter, N, E, P, Y, Z; see the shortcut bar. All shortcuts are registered in the app's command registry.
-->
<script>
  import {onMount, tick} from 'svelte';
  import Modal from '../aviary/svelte/Modal.svelte';
  import Dropdown from '../aviary/svelte/Dropdown.svelte';
  import Board from './Board.svelte';
  import Prompt from './Prompt.svelte';
  import Guide from './Guide.svelte';
  import Card from '../ui/Card.svelte';
  import {SPEEDS} from './session.svelte.js';
  import {canSee, snapshot, groupByCard, findOption, statusText, toggled, pickValid, dockFits, ZONE_LABEL, actionVerb} from './view.js';
  import {other} from '../engine/util.js';

  let {session, commands, onexit, onrematch, onsave} = $props();

  const EVENT_TEXT = {summoned: 'a summon', attackDeclared: 'an attack', damageStep: 'the damage step', phaseEnd: 'the end of the phase', chainLink: 'a chain link'};
  const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const SIDE_BY_SIDE_MIN_WIDTH = 1100;  // px. Below this the table is too small to share the window: the drawer covers it and the dock gets its own band
  const SPEED_ITEMS = SPEEDS.map(value => ({value, label: `${value}x`}));

  let g = $derived((void session.version, session.shown));
  let v = $derived((void session.version, snapshot(g)));  // the screen reads this picture, not the game: the game is changed in place, the picture is new every time
  let live = $derived(session.live);
  let pending = $derived((void session.version, session.game.s.pending));
  let over = $derived((void session.version, session.game.over));
  let humans = $derived(session.cfg.controllers.flatMap((c, i) => c.type === 'human' ? [i] : []));
  let hotseat = $derived(humans.length === 2);
  let human = $derived(live && !over && pending !== null && humans.includes(pending.p));
  let shownSeat = $state(0);
  let covered = $state(false);
  let viewer = $derived(humans.length === 1 ? humans[0] : hotseat ? shownSeat : 0);
  let reveal = $derived(humans.length === 0 || over || Boolean(session.cfg.reveal));
  let sel = $state(null), cursor = $state(0), focus = $state(null), tab = $state('actions'), chosen = $state([]);
  let zoneView = $state(null), zoneModal = $state(), showNotes = $state(false), drawer = $state(false), windowWidth = $state(0);
  let logEl = $state();

  $effect(() => { covered = hotseat && !over; });  // a hot-seat duel starts covered, so the first player takes the device
  $effect(() => { if (hotseat && live && !over && pending && pending.p !== shownSeat && !covered) covered = true; });
  /** Command. Drops focus from a button that a mouse click focused, so Enter and Space reach the duel's shortcuts (the registry leaves them to a focused button). */
  function releaseMouseFocus() { const el = document.activeElement; if (el instanceof HTMLElement && el !== document.body && !el.matches(':focus-visible')) el.blur(); }
  $effect(() => { void session.version; chosen = []; sel = null; cursor = 0; releaseMouseFocus(); });
  $effect(() => { if (zoneView) tick().then(() => zoneModal?.open()); });
  $effect(() => { void [session.version, tab, v.log.length]; if (tab === 'log' && logEl) tick().then(() => { if (live) logEl.scrollTop = logEl.scrollHeight; }); });

  let options = $derived(human && pending.type === 'menu' ? pending.options : []);
  let byCard = $derived(groupByCard(options));
  let glow = $derived(human ? new Set(byCard.keys()) : new Set());
  let asking = $derived(human && pending.type === 'ask');
  let targets = $derived(new Set(asking && pending.kind === 'pick' ? pending.options : sel !== null ? options.filter(a => a.type === 'attack' && a.uid === sel && a.target !== null).map(a => a.target) : []));
  let direct = $derived(sel !== null && options.some(a => a.type === 'attack' && a.uid === sel && a.target === null));
  let rows = $derived(sel === null ? options.map((_, i) => i) : byCard.get(sel) ?? []);
  let cursorRow = $derived(Math.min(cursor, Math.max(0, rows.length - 1)));
  let detailUid = $derived(focus ?? sel);
  let phaseIndexes = $derived({battle: findOption(options, {type: 'phase', to: 'battle'}), main2: findOption(options, {type: 'phase', to: 'main2'}), end: findOption(options, {type: 'phase', to: 'end'}), pass: findOption(options, {type: 'pass'})});
  let nextPhase = $derived(phaseIndexes.battle >= 0 ? phaseIndexes.battle : phaseIndexes.main2 >= 0 ? phaseIndexes.main2 : phaseIndexes.end);
  let status = $derived(live ? statusText(over ? null : pending, v.names) : `Replay: after ${session.viewIndex} of ${session.answers.length} decisions`);
  let responding = $derived(human && pending.type === 'menu' && pending.ctx === 'respond' ? (g.s.chain.length ? `Chain: ${g.name(g.s.chain.at(-1).uid)}` : EVENT_TEXT[pending.ev?.name] ?? 'the last action') : null);
  let spectating = $derived(humans.length === 0);
  let notesVisible = $derived(spectating || over || showNotes);
  const seen = uid => canSee(v.cards[uid], viewer, reveal);

  /** Command. Answers the pending menu with option `i`. */
  function run(i) { if (i >= 0 && human) session.answer(i); }
  /** Command. A click on a card: details always; then the card's action, a selection or a target or a pick. */
  function pickCard(uid) {
    focus = uid;
    if (!human) return;
    if (pending.type === 'ask') {
      if (pending.kind !== 'pick' || !pending.options.includes(uid)) return;
      if (pending.min === 1 && pending.max === 1 && !pending.sumLevel) return session.answer([uid]);
      chosen = toggled(chosen, uid, pending.max);
      return;
    }
    if (sel !== null) { const hit = findOption(options, {type: 'attack', uid: sel, target: uid}); if (hit >= 0) return run(hit); }
    const own = byCard.get(uid);
    if (!own) { sel = null; return; }
    if (own.length === 1) return run(own[0]);
    sel = sel === uid ? null : uid; cursor = 0;
  }
  function pickDirect() { const hit = findOption(options, {type: 'attack', uid: sel, target: null}); if (hit >= 0) run(hit); }
  function togglePick(uid) { if (human && asking) pickCard(uid); }
  function openZone(p, zone) {
    if (zone === 'deck') return;
    if (['vault', 'hand'].includes(zone) && p !== viewer && !reveal) return;
    zoneView = {p, zone};
  }
  const zoneCards = view => v.players[view.p][view.zone].filter(u => u !== null);

  // ---------- commands ----------
  const press = n => asking ? (pending.kind === 'pick' ? pending.options[n - 1] !== undefined : pending.kind === 'choice' && n <= pending.options.length) : rows[n - 1] !== undefined;
  function digit(n) {
    if (asking && pending.kind === 'pick') pickCard(pending.options[n - 1]);
    else if (asking) session.answer(n - 1);
    else run(rows[n - 1]);
  }
  function confirm() {
    if (asking && pending.kind === 'pick') { if (pickValid(g, pending, chosen)) session.answer(chosen); }
    else if (human && pending.type === 'menu') run(rows[cursorRow]);
  }
  const ready = () => human && !covered;
  let wide = $derived(windowWidth >= SIDE_BY_SIDE_MIN_WIDTH);
  let tableW = $state(0), tableH = $state(0), drawerW = $state(0), dockW = $state(0), board = $state({cols: 1, rows: 1, ratio: 1, margin: 0});
  onMount(() => {  // the board's shape and the dock's margin are tokens in app.css; read them once
    const css = getComputedStyle(document.documentElement), dockLeft = parseFloat(getComputedStyle(document.querySelector('.dock')).left);
    board = {cols: parseFloat(css.getPropertyValue('--board-cols')), rows: parseFloat(css.getPropertyValue('--board-rows')), ratio: parseFloat(css.getPropertyValue('--card-ratio')), margin: dockLeft};
  });
  /** Whether the dock gets its own band above the board: it does when the free space beside the board is too narrow for it (a small window, or a wide drawer next to the board). */
  let banded = $derived(!dockFits({stageW: tableW - (drawer && wide ? drawerW : 0), stageH: tableH, ...board, dockW}));
  onMount(() => { drawer = Boolean(session.cfg.guide) || innerWidth >= SIDE_BY_SIDE_MIN_WIDTH; });  // a guided duel needs its guide in sight
  onMount(() => commands.register(
    ...DIGITS.map(n => ({id: `duel-choose-${n}`, label: `Choose option ${n}`, group: 'Duel', keys: [String(n)], hint: false, palette: false, enabled: () => ready() && press(n), run: () => digit(n)})),
    {id: 'duel-do', label: 'Do the highlighted action / confirm', group: 'Duel', keys: ['Enter'], hint: () => asking ? 'Confirm' : 'Do', enabled: () => ready() && (asking ? pending.kind === 'pick' && pickValid(g, pending, chosen) : rows.length > 0), run: confirm},
    {id: 'duel-up', label: 'Previous action', group: 'Duel', keys: ['ArrowUp'], hint: false, palette: false, enabled: () => ready() && !asking && rows.length > 1, run: () => { cursor = (cursorRow + rows.length - 1) % rows.length; }},
    {id: 'duel-down', label: 'Next action', group: 'Duel', keys: ['ArrowDown'], hint: false, palette: false, enabled: () => ready() && !asking && rows.length > 1, run: () => { cursor = (cursorRow + 1) % rows.length; }},
    {id: 'duel-next', label: 'Next phase', group: 'Duel', icon: 'mdi:skip-next', keys: ['N'], enabled: () => ready() && !asking && nextPhase >= 0, hint: () => phaseIndexes.battle >= 0 ? 'Battle' : phaseIndexes.main2 >= 0 ? 'Main 2' : 'End turn', run: () => run(nextPhase)},
    {id: 'duel-end', label: 'End turn', group: 'Duel', icon: 'mdi:flag-checkered', keys: ['E'], enabled: () => ready() && !asking && phaseIndexes.end >= 0, run: () => run(phaseIndexes.end)},
    {id: 'duel-pass', label: 'Pass (no response)', group: 'Duel', icon: 'mdi:hand-back-left', keys: ['P'], enabled: () => ready() && !asking && phaseIndexes.pass >= 0, run: () => run(phaseIndexes.pass)},
    {id: 'duel-yes', label: 'Answer yes', group: 'Duel', keys: ['Y'], hint: 'Yes', enabled: () => ready() && asking && pending.kind === 'yesno', run: () => session.answer(true)},
    {id: 'duel-no', label: 'Answer no', group: 'Duel', keys: ['N'], hint: 'No', enabled: () => ready() && asking && pending.kind === 'yesno', run: () => session.answer(false)},
    {id: 'duel-deselect', label: 'Clear selection', group: 'Duel', keys: ['Escape'], hint: 'Back', enabled: () => sel !== null || (!live), run: () => { if (sel !== null) sel = null; else session.scrub(null); }},
    {id: 'duel-undo', label: 'Undo last decision', group: 'Edit', icon: 'mdi:undo', keys: ['Mod', 'Z'], enabled: () => session.canUndo, run: () => session.undo()},
    {id: 'duel-redo', label: 'Redo decision', group: 'Edit', icon: 'mdi:redo', keys: ['Mod', 'Shift', 'Z'], aliases: [['Mod', 'Y']], enabled: () => session.canRedo, run: () => session.redo()},
    {id: 'duel-pause', label: 'Pause or resume the AI duel', group: 'Spectate', icon: 'mdi:play-pause', keys: ['Space'], hint: () => session.paused ? 'Resume' : 'Pause', when: () => spectating && !over, run: () => session.setPaused(!session.paused)},
    {id: 'duel-step', label: 'Step one AI decision', group: 'Spectate', icon: 'mdi:step-forward', keys: ['S'], hint: 'Step', when: () => spectating && !over, run: () => session.stepAi()},
    {id: 'duel-slower', label: 'Slower', group: 'Spectate', keys: ['['], hint: false, when: () => spectating, run: () => { session.speed = SPEEDS[Math.max(0, SPEEDS.indexOf(session.speed) - 1)]; }},
    {id: 'duel-faster', label: 'Faster', group: 'Spectate', keys: [']'], hint: false, when: () => spectating, run: () => { session.speed = SPEEDS[Math.min(SPEEDS.length - 1, SPEEDS.indexOf(session.speed) + 1)]; }},
    {id: 'duel-crypt', label: 'Show my crypt', group: 'Zones', keys: ['C'], hint: 'Crypt', run: () => openZone(viewer, 'crypt')},
    {id: 'duel-foe-crypt', label: "Show the opponent's crypt", group: 'Zones', keys: ['Shift', 'C'], hint: false, run: () => openZone(other(viewer), 'crypt')},
    {id: 'duel-void', label: 'Show my void', group: 'Zones', keys: ['V'], hint: false, run: () => openZone(viewer, 'void')},
    {id: 'duel-vault', label: 'Show my vault', group: 'Zones', keys: ['X'], hint: false, run: () => openZone(viewer, 'vault')},
    {id: 'duel-drawer', label: 'Show or hide the side drawer', group: 'Panel', icon: 'mdi:dock-right', keys: ['H'], hint: 'Drawer', run: () => { drawer = !drawer; }},
    {id: 'duel-tab-actions', label: 'Actions tab', group: 'Panel', keys: ['Alt', '1'], hint: false, run: () => { tab = 'actions'; drawer = true; }},
    {id: 'duel-tab-log', label: 'Log tab', group: 'Panel', keys: ['Alt', '2'], hint: false, run: () => { tab = 'log'; drawer = true; }},
    {id: 'duel-tab-ai', label: 'AI tab', group: 'Panel', keys: ['Alt', '3'], hint: false, run: () => { tab = 'ai'; drawer = true; }},
    {id: 'duel-live', label: 'Back to the live duel', group: 'Replay', keys: ['End'], hint: false, enabled: () => !live, run: () => session.scrub(null)},
    {id: 'duel-replay-back', label: 'Replay: one decision back', group: 'Replay', keys: ['ArrowLeft'], hint: false, when: () => tab === 'log', run: () => session.scrub(Math.max(0, (session.viewIndex ?? session.answers.length) - 1))},
    {id: 'duel-replay-fwd', label: 'Replay: one decision forward', group: 'Replay', keys: ['ArrowRight'], hint: false, when: () => tab === 'log', run: () => session.scrub((session.viewIndex ?? session.answers.length) + 1)},
  ));

  const cardFacts = uid => {
    const i = v.cards[uid];
    return `${ZONE_LABEL[i.zone] ?? i.zone}${i.zone === 'mon' || i.zone === 'sup' ? `, ${i.face ? 'face up' : 'face down'}` : ''}${i.type === 'creature' && i.zone === 'mon' ? `, ${i.pos === 'atk' ? 'attack' : 'guard'}` : ''}`;
  };
  const who = seat => v.names[seat];
</script>

<svelte:window bind:innerWidth={windowWidth} />
<div class="duel view" data-testid="duel">
  <section class="table" aria-label="Table" bind:clientWidth={tableW} bind:clientHeight={tableH}>
    <div class="stage" class:shifted={drawer && wide} class:banded>
      <Board {v} {viewer} {reveal} {glow} {targets} selected={sel} directTarget={direct} onpick={pickCard} onhover={uid => { focus = uid; }} onpile={openZone} ondirect={pickDirect} />
      {#if human && asking && !covered}<Prompt {g} {v} {pending} {chosen} {seen} onToggle={togglePick} onhover={uid => { focus = uid; }} onanswer={answer => session.answer(answer)} />{/if}
      {#if over}
        <div class="banner theme-dialog" role="alert">
          <span class="heading">{v.winner === 'draw' ? 'Draw' : `${who(v.winner)} ${who(v.winner) === 'You' ? 'win' : 'wins'}`}</span><span class="note">{v.reason}</span>
          <span class="banner-actions theme-toolbar framed"><button class="theme-control app-primary sq-3" type="button" onclick={onrematch}>Rematch</button><button class="theme-control sq-3" type="button" onclick={onexit}>Leave</button></span>
        </div>
      {/if}
    </div>
    {#if covered}
      <div class="cover">
        <span class="heading">Pass the device to {who(pending?.p ?? 0)}</span>
        <span class="note">The other player looks away.</span>
        <button class="theme-control app-primary" type="button" onclick={() => { shownSeat = pending.p; covered = false; }}>Show {who(pending?.p ?? 0)}'s cards</button>
      </div>
    {/if}
    <div class="dock" aria-label="Duel controls" bind:offsetWidth={dockW}>
      <div class="theme-toolbar framed">
        {#if spectating}
          <button class="icon-button theme-control" type="button" aria-label={session.paused ? 'Resume' : 'Pause'} onclick={() => session.setPaused(!session.paused)}><iconify-icon icon={session.paused ? 'mdi:play' : 'mdi:pause'}></iconify-icon></button>
          <button class="icon-button theme-control" type="button" aria-label="Step" onclick={() => session.stepAi()}><iconify-icon icon="mdi:step-forward"></iconify-icon></button>
          <div class="bar-slot sq-2"><Dropdown items={SPEED_ITEMS} value={session.speed} ariaLabel="Speed" onchange={value => { session.speed = value; }} /></div>
        {:else}
          <button class="icon-button theme-control" type="button" aria-label="Undo" disabled={!session.canUndo} onclick={() => session.undo()}><iconify-icon icon="mdi:undo"></iconify-icon></button>
          <button class="icon-button theme-control" type="button" aria-label="Redo" disabled={!session.canRedo} onclick={() => session.redo()}><iconify-icon icon="mdi:redo"></iconify-icon></button>
        {/if}
        {#if session.saveable}<button class="icon-button theme-control" type="button" aria-label="Save duel" onclick={onsave}><iconify-icon icon="mdi:content-save"></iconify-icon></button>{/if}
        <button class="icon-button theme-control" type="button" aria-label="Leave duel" onclick={onexit}><iconify-icon icon="mdi:exit-to-app"></iconify-icon></button>
        <div class="bar-fill"></div>
        <button class="icon-button theme-control" type="button" aria-label="Side drawer" aria-pressed={drawer} onclick={() => { drawer = !drawer; }}><iconify-icon icon="mdi:dock-right"></iconify-icon></button>
      </div>
    </div>
  </section>
  <aside class="drawer" class:open={drawer} aria-label="Details" inert={!drawer} bind:offsetWidth={drawerW}>
    <div class="theme-toolbar" aria-label="Status">
      <span class="bar-text status" role="status">{status}</span>
      {#if session.thinking}<span class="bar-text thinking">thinking</span>{/if}
    </div>
    {#if session.cfg.guide}<Guide guide={session.cfg.guide} game={session.game} version={session.version} />{/if}
    <div class="detail">
      {#if detailUid !== null}
        {@const i = v.cards[detailUid]}
        <div class="detail-card"><Card card={seen(detailUid) ? i.d : null} face={seen(detailUid)} atk={i.type === 'creature' ? i.atk : null} def={i.type === 'creature' ? i.def : null} level={i.type === 'creature' ? i.level : null} pos="atk" /></div>
        <p class="note facts">{seen(detailUid) || !['hand', 'deck', 'vault'].includes(i.zone) ? cardFacts(detailUid) : 'Hidden card'}</p>
        {#if seen(detailUid)}<p class="rules-text">{i.d.text}</p>{/if}
      {:else}<p class="note pad">Point at a card to read it.</p>{/if}
    </div>
    <div class="theme-toolbar" aria-label="Panel tabs">
      <button class="theme-control theme-tab sq-3" class:active={tab === 'actions'} type="button" aria-pressed={tab === 'actions'} onclick={() => { tab = 'actions'; }}>Actions</button>
      <button class="theme-control theme-tab sq-3" class:active={tab === 'log'} type="button" aria-pressed={tab === 'log'} onclick={() => { tab = 'log'; }}>Log</button>
      <button class="theme-control theme-tab sq-3" class:active={tab === 'ai'} type="button" aria-pressed={tab === 'ai'} onclick={() => { tab = 'ai'; }}>AI</button>
      <div class="bar-fill"></div>
    </div>
    <div class="tab-body scroll-y">
      {#if tab === 'actions'}
        {#if over}<p class="note pad">The duel is over. Open the Log tab to replay it.</p>
        {:else if !human}<p class="note pad">{covered ? 'Waiting for the next player.' : live ? `${pending ? who(pending.p) : ''} is deciding.` : 'Replay position. Press End to go live.'}</p>
        {:else if asking}<p class="note pad">Answer the question on the board: {pending.title}.</p>
        {:else}
          {#if responding}<p class="note pad respond">You may respond to {responding}.</p>{/if}
          {#if sel !== null}<p class="note pad">Actions for {g.name(sel)} <button class="link" type="button" onclick={() => { sel = null; }}>show all</button></p>{/if}
          <ol class="actions">
            {#each rows as index, n (index)}
              {@const a = options[index]}
              <li><button type="button" class="action" class:cursor={n === cursorRow} class:phase={a.type === 'phase' || a.type === 'pass'} data-action={a.type} onpointerenter={() => { cursor = n; if (a.uid !== undefined) focus = a.uid; }} onclick={() => run(index)}>
                <span class="key">{n < 9 ? n + 1 : '·'}</span><span class="verb">{g.describe(a)}</span>
              </button></li>
            {/each}
          </ol>
        {/if}
      {:else if tab === 'log'}
        <ol class="log" bind:this={logEl}>
          {#each v.log as entry}
            <li class={entry.kind ?? 'plain'} class:turn={entry.kind === 'turn'}>{entry.text}</li>
          {/each}
        </ol>
      {:else}
        {#if !notesVisible}
          <p class="note pad">The AI's reasons would show what it holds in its hand, so they stay hidden during your duel.</p>
          <p class="pad"><button class="theme-control" type="button" onclick={() => { showNotes = true; }}>Show them anyway</button></p>
        {:else if !session.notes.length}<p class="note pad">No AI decisions yet.</p>
        {:else}
          <ol class="notes">
            {#each session.notes as note (note.n)}
              <li><span class="note">Turn {note.turn} · {who(note.seat)}</span><strong>{note.text}</strong><span class="why">{note.why}</span></li>
            {/each}
          </ol>
        {/if}
      {/if}
    </div>
    {#if tab === 'log' && session.answers.length}
      <div class="theme-toolbar replay" aria-label="Replay">
        <button class="icon-button theme-control" type="button" aria-label="Start" onclick={() => session.scrub(0)}><iconify-icon icon="mdi:skip-previous"></iconify-icon></button>
        <button class="icon-button theme-control" type="button" aria-label="Back" onclick={() => session.scrub(Math.max(0, (session.viewIndex ?? session.answers.length) - 1))}><iconify-icon icon="mdi:chevron-left"></iconify-icon></button>
        <label class="bar-field"><input type="range" min="0" max={session.answers.length} value={session.viewIndex ?? session.answers.length} aria-label="Replay position" oninput={event => session.scrub(Number(event.currentTarget.value))} /></label>
        <button class="icon-button theme-control" type="button" aria-label="Forward" onclick={() => session.scrub((session.viewIndex ?? session.answers.length) + 1)}><iconify-icon icon="mdi:chevron-right"></iconify-icon></button>
        <button class="theme-control sq-2" type="button" disabled={live} onclick={() => session.scrub(null)}>Live</button>
      </div>
    {/if}
  </aside>
</div>
{#if zoneView}
  <Modal bind:this={zoneModal} title={`${who(zoneView.p)} ${ZONE_LABEL[zoneView.zone]}`} class="wide" cancel="Close" onclose={() => { zoneView = null; tick().then(releaseMouseFocus); }}>
    <h2 class="heading">{who(zoneView.p)} · {ZONE_LABEL[zoneView.zone]} · {zoneCards(zoneView).length}</h2>
    {#if zoneCards(zoneView).length}
      <div class="zone-cards scroll-y">
        {#each zoneCards(zoneView) as uid (uid)}
          {@const i = v.cards[uid]}
          <button class="zone-card" type="button" aria-label={i.name} onpointerenter={() => { focus = uid; }} onclick={() => { if (glow.has(uid)) { zoneModal.close(); pickCard(uid); } }}><Card card={i.d} mini glow={glow.has(uid)} atk={i.type === 'creature' ? i.atk : null} def={i.type === 'creature' ? i.def : null} /></button>
        {/each}
      </div>
    {:else}<p class="note">Empty.</p>{/if}
  </Modal>
{/if}

<style>
  .duel { background: var(--background); }
  .table { position: absolute; inset: var(--line-width) var(--zero) var(--zero); background: var(--background); overflow: hidden; }  /* inset by one line: the first line is the app bar's bottom line */
  .stage { position: absolute; inset: var(--zero); transition: right var(--slide-time) ease; }
  .stage.shifted { right: var(--drawer-width); }
  .stage.banded { top: calc(var(--toolbar-height) + 2 * var(--space-medium)); }  /* the dock sits above the board, not on it */
  .dock { position: absolute; top: var(--space-medium); left: var(--space-medium); width: var(--dock-width); z-index: var(--dock-layer); }
  .drawer { position: absolute; top: var(--line-width); bottom: var(--zero); right: var(--zero); width: var(--drawer-width); z-index: var(--dock-layer); display: flex; flex-direction: column; background: var(--panel); border-left: var(--line-width) solid var(--line); transform: translateX(var(--full)); visibility: hidden; transition: transform var(--slide-time) ease, visibility var(--slide-time); }
  .drawer.open { transform: none; visibility: visible; }
  .detail { flex: none; display: flex; flex-direction: column; align-items: center; gap: var(--space-small); padding: var(--space-medium); background: var(--background); border-bottom: var(--line-width) solid var(--line); }
  .detail-card { width: min(var(--detail-card-width), var(--full)); }
  .facts { margin: var(--zero); text-align: center; }
  .rules-text { margin: var(--zero); text-align: left; align-self: stretch; }  /* the whole rules text, at reading size: the card face shrinks a long text to fit */
  .tab-body { flex: 1; min-height: var(--zero); }
  .pad { padding: var(--space-medium); margin: var(--zero); }
  .respond { color: var(--warn); }
  .actions, .log, .notes { list-style: none; margin: var(--zero); padding: var(--zero); }
  .action { display: flex; gap: var(--space-medium); width: var(--full); align-items: center; min-height: var(--row-height); padding: var(--zero) var(--space-medium); font: inherit; color: var(--text); background: transparent; border: var(--zero); border-bottom: var(--line-width) solid var(--line); text-align: left; cursor: pointer; }
  .action.cursor, .action:hover { background: var(--hover); }
  .action.cursor { box-shadow: inset var(--ring-width) var(--zero) var(--accent); }
  .action.phase { color: var(--muted); }
  .key { background: var(--accent); color: var(--accent-contrast); font-size: var(--font-size-small); min-width: var(--space-large); text-align: center; padding: var(--zero) var(--space-small); flex: none; }
  .phase .key { background: var(--strong-line); }
  .link { font: inherit; color: var(--accent); background: transparent; border: var(--zero); cursor: pointer; text-decoration: underline; padding: var(--zero); }
  .log li { padding: var(--space-small) var(--space-medium); border-bottom: var(--line-width) solid var(--line); font-size: var(--font-size-small); }
  .log li.turn { background: var(--hover); font-family: var(--font-label); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .log li.end { background: var(--accent); color: var(--accent-contrast); }
  .notes li { display: flex; flex-direction: column; gap: var(--space-small); padding: var(--space-medium); border-bottom: var(--line-width) solid var(--line); }
  .why { font-size: var(--font-size-small); color: var(--muted); }
  .thinking { color: var(--accent); }
  .status { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .banner { position: absolute; top: var(--space-large); left: 50%; transform: translateX(-50%); z-index: var(--sheet-layer); display: flex; flex-direction: column; align-items: center; gap: var(--space-medium); padding: var(--space-large); background: var(--panel); border: var(--line-width) solid var(--accent); color: var(--text); }
  .cover { position: absolute; inset: var(--zero); z-index: var(--cover-layer); background: var(--background); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-large); }
  .zone-cards { display: grid; grid-template-columns: repeat(auto-fill, var(--list-card-width)); gap: var(--space-medium); max-height: var(--zone-height); padding: var(--space-medium) var(--zero); }
  .zone-card { width: var(--list-card-width); padding: var(--zero); border: var(--zero); background: transparent; cursor: default; }
  .replay .bar-field { padding: var(--zero) var(--space-medium); }
  .replay input[type='range'] { width: var(--full); padding: var(--zero); }
</style>
