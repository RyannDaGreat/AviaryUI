<!--
  Table: the play view of one match. Draws both players' boards, the hand, the stack and the log, and turns clicks and keys into
  actions for the engine (through `match.act`). Everything a person can do goes through one of three flows:
    - a plan (cast or activate: questions answered one at a time, targets chosen on the board),
    - a selection (attackers, blockers, discards, cards to pick),
    - a plain button (pass, keep, mulligan, yes, no).
  Usage: <Table {match} bind:this={table} onhome={...} onrematch={...} />
-->
<script>
  import {untrack} from 'svelte';
  import SplitPane from '../aviary/svelte/SplitPane.svelte';
  import Modal from '../aviary/svelte/Modal.svelte';
  import Dropdown from '../aviary/svelte/Dropdown.svelte';
  import PlayerBar from './PlayerBar.svelte';
  import Field from './Field.svelte';
  import Hand from './Hand.svelte';
  import Side from './Side.svelte';
  import Card from './Card.svelte';
  import Symbols from './Symbols.svelte';
  import {legalActions} from '../engine/rules.js';
  import {defOf} from '../engine/chars.js';
  import {isP, pIdx} from '../engine/query.js';
  import {nextQuestion, narrow, answerLabel} from '../game/narrow.js';
  import {castCandidates, activateCandidates, abilityLabel, whyNot, blockableBy} from '../game/interact.js';
  import {objView, refName, stackViews, TRACK, trackCell, STEP_NAMES} from '../game/view.js';
  import {SPEEDS} from '../game/match.svelte.js';
  import {STOP_MODES} from '../game/auto.js';
  import {notify} from '../app.svelte.js';
  import {squares} from '../aviary/bar/squares.js';

  let {match, onhome, onrematch, coach = null, oncoachclose} = $props();

  const s = $derived(match.s);
  const replaying = $derived(match.replayAt !== null);
  const pend = $derived(replaying ? null : s.pending);
  /** The player a person is deciding for right now, if the shown seat is that player. */
  const me = $derived(match.viewer);
  const opp = $derived(1 - me);
  const acting = $derived(!replaying && pend !== null && match.waitingFor === me && match.curtain === null);
  const compact = $derived(match.humans.length === 0);

  let preview = $state(null);
  let plan = $state.raw(null);
  let attackSel = $state.raw([]);
  let pairs = $state.raw([]);
  let blockPick = $state(null);
  let picks = $state.raw([]);
  let zoneView = $state(null);
  let showWhy = $state(untrack(() => match.humans.length === 0));
  let zoneModal;
  let endModal;

  /** Command. Forgets every half-finished input (a new decision, undo, replay). */
  function reset() {
    plan = null;
    pairs = [];
    blockPick = null;
    picks = [];
    attackSel = pend && pend.type === 'attackers' ? pend.legal.filter((id) => forced(id)) : [];
  }

  /** Query. Whether a creature must attack (Reckless). */
  const forced = (id) => defOf(s.objs[id]).kw.includes('reckless') || chars_hasKw(id, 'reckless');
  const chars_hasKw = (id, kw) => objView(s, id).kw.some((k) => k === kw || k.startsWith(kw + ':'));

  $effect(() => {
    void match.rev;
    untrack(reset);
  });

  $effect(() => {
    if (match.over && !replaying) endModal?.open();
  });

  /** Command. Shows a one-line message to the person (rules explanations, errors from the engine). */
  const say = (text, kind = 'info') => notify(text, kind);

  /** Command. Sends an action to the engine; an illegal one is reported, not swallowed. */
  function commit(action) {
    try {
      match.act(action);
    } catch (e) {
      say(e.message, 'error');
      throw e;
    }
  }

  // ---- plans: cast / activate / target -------------------------------------------------------------------------------

  /** Command. Starts building an action from a list of legal candidates; commits at once when nothing is left to choose. */
  function startPlan(kind, cands, oid) {
    plan = {kind, cands, oid};
    advance();
  }

  /** Command. Asks the next question of the plan, or commits when there is none. */
  function advance() {
    const q = nextQuestion(plan.cands);
    if (!q) {
      const action = plan.cands[0];
      plan = null;
      commit(action);
      return;
    }
    plan = {...plan, q};
  }

  /** Command. Answers the plan's current question. */
  function answer(value) {
    plan = {...plan, cands: narrow(plan.cands, plan.q, value)};
    advance();
  }

  /** Query. Text for one answer button of the plan's question. */
  function answerText(value) {
    const q = plan.q;
    if (q.field === 'i') return abilityLabel(s, plan.oid, value);
    if (q.field === 'targets') return value === null ? 'No target' : refName(s, value);
    return answerLabel(value, q, (x) => refName(s, x));
  }

  /** Query. The question's prompt sentence. */
  function questionText() {
    const q = plan.q;
    const what = plan.oid !== undefined ? defOf(s.objs[plan.oid]).name : 'this';
    switch (q.field) {
      case 'targets': return `Choose a target for ${what}${q.index ? ` (target ${q.index + 1})` : ''}.`;
      case 'i': return `Which ability of ${what}?`;
      case 'x': return `Choose X for ${what}.`;
      case 'mode': return `Choose a mode for ${what}.`;
      case 'kicked': return `Pay the kicker for ${what}?`;
      case 'flashback': return `Cast ${what} how?`;
      default: return `Choose for ${what}.`;
    }
  }

  // ---- clicks ---------------------------------------------------------------------------------------------------------

  /** Command. A card or permanent was clicked (or chosen with a key). */
  function pick(oid) {
    if (!acting) return;
    const type = pend.type;
    const o = s.objs[oid];
    if (plan && plan.q && plan.q.kind === 'target') {
      if (plan.q.values.includes(oid)) answer(oid);
      else say('That is not a legal target.');
      return;
    }
    if (type === 'priority') return clickPriority(oid, o);
    if (type === 'attackers') {
      if (!pend.legal.includes(oid)) return say('That creature cannot attack now.');
      if (forced(oid)) return say('It must attack.');
      attackSel = attackSel.includes(oid) ? attackSel.filter((x) => x !== oid) : [...attackSel, oid];
      return;
    }
    if (type === 'blockers') return clickBlock(oid, o);
    if (type === 'bottom' || type === 'handsize') {
      if (o.zone !== 'hand') return;
      const n = pend.n;
      picks = picks.includes(oid) ? picks.filter((x) => x !== oid) : picks.length < n ? [...picks, oid] : [...picks.slice(1), oid];
      return;
    }
    if (type === 'choose' && pend.kind === 'cards') {
      if (!pend.options.includes(oid)) return;
      const max = pend.max === undefined ? Math.max(1, pend.min || 1) : pend.max;
      picks = picks.includes(oid) ? picks.filter((x) => x !== oid) : picks.length < max ? [...picks, oid] : max === 1 ? [oid] : picks;
      return;
    }
    if (type === 'order') {
      if (!pend.blockers.includes(oid) || picks.includes(oid)) return;
      picks = [...picks, oid];
    }
  }

  /** Command. Click in a priority decision: play a spring, start casting, or start an ability. */
  function clickPriority(oid, o) {
    const p = pend.player;
    if (o.owner !== p) return;
    const def = defOf(o);
    if (o.zone === 'hand') {
      if (def.type === 'spring') {
        if (legalActions(s).some((a) => a.t === 'play' && a.oid === oid)) commit({t: 'play', oid});
        else say(whyNot(s, p, oid));
        return;
      }
      const cands = castCandidates(s, p, oid);
      if (!cands.length) return say(whyNot(s, p, oid));
      startPlan('cast', cands, oid);
      return;
    }
    if (o.zone === 'battlefield' && s.objs[oid].controller === p) {
      const cands = activateCandidates(s, p, oid);
      if (cands.length) return startPlan('act', cands, oid);
      if (objView(s, oid).def.abilities.some((a) => a.type === 'activated')) say(`${def.name} has an ability you cannot use now: it may be tapped, summoning sick, or you cannot pay.`);
    }
  }

  /** Command. Click while declaring blockers: pick a blocker, then the attacker it blocks (click it again to unassign). */
  function clickBlock(oid) {
    if (pend.blockers.includes(oid)) {
      if (pairs.some(([b]) => b === oid)) pairs = pairs.filter(([b]) => b !== oid);
      blockPick = blockPick === oid ? null : oid;
      return;
    }
    if (pend.attackers.includes(oid)) {
      if (blockPick === null) return say('Choose one of your creatures first, then the attacker it blocks.');
      if (!blockableBy(s, pend, blockPick).includes(oid)) return say('That creature cannot block that attacker.');
      pairs = [...pairs.filter(([b]) => b !== blockPick), [blockPick, oid]];
      blockPick = null;
    }
  }

  /** Command. The player entity was clicked as a target. */
  function pickPlayer(p) {
    if (plan && plan.q && plan.q.kind === 'target' && plan.q.values.includes('P' + p)) answer('P' + p);
  }

  // ---- bottom bar -----------------------------------------------------------------------------------------------------

  /** Query. Label of the pass button for the current moment. */
  const passLabel = $derived(!pend || pend.type !== 'priority' ? 'Pass' : s.stack.length ? 'Resolve' : pend.player === s.active && s.step === 'main1' ? 'To combat' : pend.player === s.active && s.step === 'main2' ? 'End turn' : 'Pass');

  /** The main button: its label, whether it can be pressed, and what it does. */
  const primaryButton = $derived.by(() => {
    if (match.curtain !== null && !replaying) return {label: 'Show hand', enabled: true, run: () => match.openCurtain()};
    if (!acting) return {label: passLabel, enabled: false, run() {}};
    switch (pend.type) {
      case 'mulligan': return {label: 'Keep', enabled: true, run: () => commit({t: 'keep'})};
      case 'bottom': return {label: `Bottom ${picks.length}/${pend.n}`, enabled: picks.length === pend.n, run: () => commit({t: 'bottom', cards: picks})};
      case 'handsize': return {label: `Discard ${picks.length}/${pend.n}`, enabled: picks.length === pend.n, run: () => commit({t: 'choose', picks})};
      case 'attackers': return {label: attackSel.length ? `Attack ${attackSel.length}` : 'Attack', enabled: attackSel.length > 0, run: () => commit({t: 'attack', list: attackSel})};
      case 'blockers': return {label: pairs.length ? `Block ${pairs.length}` : 'Block', enabled: pairs.length > 0, run: () => commit({t: 'block', pairs})};
      case 'order': return {label: 'Confirm', enabled: picks.length === pend.blockers.length, run: () => commit({t: 'order', order: picks})};
      case 'targets': return {label: 'Confirm', enabled: false, run() {}};
      case 'choose': return chooseButton();
      default: return {label: passLabel, enabled: !plan, run: () => commit({t: 'pass'})};
    }
  });

  /** Query. The main button for a `choose` decision. */
  function chooseButton() {
    if (pend.kind === 'yesno') return {label: 'Yes', enabled: true, run: () => commit({t: 'choose', picks: [true]})};
    if (pend.kind === 'option') return {label: 'Choose', enabled: false, run() {}};
    const min = pend.min === undefined ? 1 : pend.min;
    return {label: `Confirm ${picks.length}`, enabled: picks.length >= min, run: () => commit({t: 'choose', picks})};
  }

  /** The second button: its label, whether it can be pressed, and what it does. */
  const secondaryButton = $derived.by(() => {
    const none = {label: 'Cancel', enabled: false, run() {}};
    if (!acting) return none;
    if (plan) return {label: 'Cancel', enabled: true, run: () => { plan = null; }};
    switch (pend.type) {
      case 'mulligan': return {label: 'Mulligan', enabled: legalActions(s).some((a) => a.t === 'mulligan'), run: () => commit({t: 'mulligan'})};
      case 'attackers': return {label: 'No attack', enabled: legalActions(s).some((a) => a.t === 'attack' && a.list.length === 0), run: () => commit({t: 'attack', list: []})};
      case 'blockers': return {label: 'No blocks', enabled: true, run: () => commit({t: 'block', pairs: []})};
      case 'choose':
        if (pend.kind === 'yesno') return {label: 'No', enabled: true, run: () => commit({t: 'choose', picks: [false]})};
        return {label: 'Clear', enabled: picks.length > 0, run: () => { picks = []; }};
      case 'bottom': case 'handsize': case 'order': return {label: 'Clear', enabled: picks.length > 0, run: () => { picks = []; }};
      default: return none;
    }
  });

  /** Command. Escape: drop a half-built plan or selection. */
  export function cancel() {
    if (plan) plan = null;
    else if (pairs.length || blockPick !== null) { pairs = []; blockPick = null; }
    else if (picks.length) picks = [];
  }
  /** Command. Space or Enter: the main button. */
  export function primary() { if (primaryButton.enabled) primaryButton.run(); }
  /** Command. The second button. */
  export function secondary() { if (secondaryButton.enabled) secondaryButton.run(); }
  /** Command. Selects every creature that can attack. */
  export function attackAll() { if (acting && pend.type === 'attackers') attackSel = pend.legal.slice(); }
  /** Command. Clicks the nth card of the hand (1 is the first). */
  export function handCard(n) { const oid = s.players[me].hand[n - 1]; if (oid !== undefined) pick(oid); }

  // ---- marks (how each card is highlighted) ------------------------------------------------------------------------------

  /** The highlight of every card that is not plain: selected, targetable, picked, dim, badge. */
  const marks = $derived.by(() => {
    const m = {};
    const set = (oid, v) => { m[oid] = {...m[oid], ...v}; };
    if (!acting) return m;
    if (plan && plan.q) {
      if (plan.oid !== undefined) set(plan.oid, {selected: true});
      if (plan.q.kind === 'target') for (const v of plan.q.values) if (typeof v === 'number') set(v, {targetable: true});
      return m;
    }
    switch (pend.type) {
      case 'attackers':
        for (const id of pend.legal) set(id, {targetable: !attackSel.includes(id)});
        for (const id of attackSel) set(id, {picked: true, badge: 'Attack'});
        break;
      case 'blockers':
        for (const b of pend.blockers) set(b, {targetable: blockPick === null && !pairs.some(([x]) => x === b)});
        for (const [b, at] of pairs) { set(b, {picked: true, badge: 'Blocks'}); set(at, {picked: true, badge: 'Blocked'}); }
        if (blockPick !== null) { set(blockPick, {selected: true}); for (const at of blockableBy(s, pend, blockPick)) set(at, {targetable: true}); }
        break;
      case 'bottom': case 'handsize':
        for (const id of s.players[pend.player].hand) set(id, {targetable: !picks.includes(id)});
        for (const id of picks) set(id, {picked: true});
        break;
      case 'choose':
        if (pend.kind === 'cards') { for (const id of pend.options) set(id, {targetable: !picks.includes(id)}); for (const id of picks) set(id, {picked: true}); }
        break;
      case 'order':
        for (const id of pend.blockers) set(id, {targetable: !picks.includes(id)});
        picks.forEach((id, i) => set(id, {picked: true, badge: String(i + 1)}));
        break;
      case 'priority': break;
    }
    return m;
  });

  const playerTargetable = (p) => !!(acting && plan && plan.q && plan.q.kind === 'target' && plan.q.values.includes('P' + p));

  // ---- prompt text -------------------------------------------------------------------------------------------------------

  /** Sentence that tells the person what to do now. */
  const prompt = $derived.by(() => {
    if (replaying) return `Replay: after action ${match.replayAt} of ${match.actions.length}.`;
    if (match.over) return s.winner === 'draw' ? 'The game is a draw.' : `${s.players[s.winner].name} wins.`;
    if (match.curtain !== null) return `Pass the device to ${s.players[match.curtain].name}.`;
    if (!pend) return '';
    if (!acting) return match.paused ? 'Paused.' : match.thinking !== null ? `${s.players[match.thinking].name} is thinking.` : `Waiting for ${s.players[pend.player].name}.`;
    if (plan && plan.q) return questionText();
    switch (pend.type) {
      case 'mulligan': return `Keep this hand of ${s.players[me].hand.length}, or take a mulligan?`;
      case 'bottom': return `Choose ${pend.n} card${pend.n > 1 ? 's' : ''} to put on the bottom of your library.`;
      case 'handsize': return `Discard ${pend.n} card${pend.n > 1 ? 's' : ''} down to the hand limit.`;
      case 'attackers': return 'Choose attackers: click your creatures, then Attack.';
      case 'blockers': return 'Choose blocks: click your creature, then the attacker it blocks.';
      case 'order': return 'Order the blockers: click them in the order they take damage.';
      case 'targets': return `${pend.srcName}: choose targets.`;
      case 'choose': return pend.prompt;
      case 'priority': return s.stack.length ? 'You have priority. Respond, or resolve the top of the stack.' : s.step === 'main1' || s.step === 'main2' ? 'Your main phase: play cards, then pass.' : 'You have priority.';
      default: return '';
    }
  });

  /** Choices shown in the prompt bar: the plan's pick or set question, or option / trigger-target decisions. */
  const choices = $derived.by(() => {
    if (!acting) return [];
    if (plan && plan.q && plan.q.kind !== 'target') return plan.q.values.map((v) => ({label: answerText(v), run: () => answer(v)}));
    if (plan && plan.q && plan.q.values.includes(null)) return [{label: 'No target', run: () => answer(null)}];
    if (pend.type === 'choose' && pend.kind === 'option') return pend.options.map((label, i) => ({label, run: () => commit({t: 'choose', picks: [i]})}));
    return [];
  });

  // A pending trigger target prompt is a plan whose candidates are the engine's combos.
  $effect(() => {
    if (acting && pend.type === 'targets' && !plan) untrack(() => startPlan('targets', pend.combos.map((targets) => ({t: 'targets', targets})), pend.source));
  });

  const stack = $derived(stackViews(s));
  const cell = $derived(trackCell(s.step));
  const optionCards = $derived(acting && pend.type === 'choose' && pend.kind === 'cards' ? pend.options.filter((id) => !s.players[me].hand.includes(id)).map((id) => objView(s, id)) : []);
  const zoneCards = $derived(zoneView ? s.players[zoneView.p][zoneView.zone].map((id) => objView(s, id)) : []);

  /** Command. Opens the graveyard or exile list of a player. */
  function openZone(zone, p) {
    zoneView = {zone, p};
    zoneModal.open();
  }

  /** Command. Click in the zone list: cast a flashback card from the graveyard. */
  function zonePick(oid) {
    if (!acting || pend.type !== 'priority' || zoneView.zone !== 'graveyard' || zoneView.p !== pend.player) return;
    const cands = castCandidates(s, pend.player, oid);
    if (!cands.length) return say(`${defOf(s.objs[oid]).name} cannot be cast from the graveyard now.`);
    zoneModal.close();
    startPlan('cast', cands, oid);
  }

  const STEP_LABEL = STEP_NAMES;
  const speedItems = SPEEDS.map(({value, label}) => ({value, label}));
  const stopItems = STOP_MODES;
  const resultTitle = $derived(!match.over ? '' : s.winner === 'draw' ? 'Draw' : match.humans.length === 1 ? (s.winner === match.humans[0] ? 'Victory' : 'Defeat') : `${s.players[s.winner].name} wins`);
</script>

<div class="table" class:compact>
  <SplitPane orientation="horizontal" splits={[0.76]} minPanePx={400}>
    {#snippet children(pane)}
      {#if pane === 0}
        <section class="board" aria-label="Game board">
          <PlayerBar game={s} p={opp} turn={s.active === opp} thinking={match.thinking === opp} targetable={playerTargetable(opp)} ontarget={() => pickPlayer(opp)} onzone={openZone} controller={match.config.seats[opp]} />
          {#if compact}<Hand game={s} p={opp} visible marks={marks} onhover={(v) => (preview = v)} label="{s.players[opp].name} hand" />{/if}
          <Field game={s} p={opp} {marks} onpick={pick} onhover={(v) => (preview = v)} label="{s.players[opp].name} battlefield" />
          <div class="theme-toolbar" aria-label="Turn track">
            {#each TRACK as t (t.id)}<span class="joined-control bar-readout sq-3 cell" class:lit={t.id === cell}>{t.label}</span>{/each}
            <span class="joined-control bar-readout sq-4" role="status">{s.turn === 0 ? 'Mulligans' : `Turn ${s.turn} - ${s.players[s.active].name}`}</span>
            <span class="bar-label joined-control sq-2">Stack</span>
            <div class="stack" role="group" aria-label="Stack, top first">
              {#each stack as item (item.id)}
                <button type="button" class="theme-control stack-chip" class:mine={item.controller === me} onmouseenter={() => { if (item.oid !== undefined) preview = objView(s, item.oid); }}
                  title="{item.title}{item.targets.length ? ' -> ' + item.targets.join(', ') : ''}">
                  <span class="chip-text">{item.kind === 'ability' ? 'Ability: ' : ''}{item.title}{item.targets.length ? ' -> ' + item.targets.join(', ') : ''}</span>
                </button>
              {:else}
                <span class="bar-text">Empty</span>
              {/each}
            </div>
          </div>
          <Field game={s} p={me} {marks} onpick={pick} onhover={(v) => (preview = v)} label="{s.players[me].name} battlefield" />
          <PlayerBar game={s} p={me} turn={s.active === me} thinking={match.thinking === me} targetable={playerTargetable(me)} ontarget={() => pickPlayer(me)} onzone={openZone} controller={match.config.seats[me]} />
          {#if optionCards.length}
            <section class="options" aria-label="Cards to choose from">
              {#each optionCards as view (view.oid)}
                {@const mark = marks[view.oid] || {}}
                <Card {view} size="tile" targetable={mark.targetable} picked={mark.picked} onclick={() => pick(view.oid)} onhover={(v) => (preview = v)} />
              {/each}
            </section>
          {:else}
            <Hand game={s} p={me} visible={match.handVisible(me)} {marks} onpick={pick} onhover={(v) => (preview = v)} label="{s.players[me].name} hand" />
          {/if}
          <div class="theme-toolbar" aria-label="Prompt">
            <span class="bar-text prompt" role="status" title={prompt}>{prompt}</span>
            <div class="bar-fill"></div>
            {#each choices as c (c.label)}<button type="button" class="theme-control" use:squares={{min: 3}} onclick={c.run}>{c.label}</button>{/each}
          </div>
          {#if replaying}
            <div class="theme-toolbar" aria-label="Replay controls">
              <button type="button" class="icon-button theme-control" aria-label="Start" onclick={() => match.seek(0)}><iconify-icon icon="mdi:rewind"></iconify-icon></button>
              <button type="button" class="icon-button theme-control" aria-label="Back one action" disabled={match.replayAt === 0} onclick={() => match.seek(match.replayAt - 1)}><iconify-icon icon="mdi:chevron-left"></iconify-icon></button>
              <label class="bar-field scrub"><input type="range" min="0" max={match.actions.length} value={match.replayAt} aria-label="Replay position" oninput={(e) => match.seek(+e.currentTarget.value)} /></label>
              <button type="button" class="icon-button theme-control" aria-label="Forward one action" onclick={() => match.seek(match.replayAt + 1)}><iconify-icon icon="mdi:chevron-right"></iconify-icon></button>
              <button type="button" class="theme-control sq-4" onclick={() => match.seek(null)}>Back to game</button>
            </div>
          {:else}
            <div class="theme-toolbar" aria-label="Actions">
              <button type="button" class="icon-button theme-control" aria-label="Undo" disabled={!match.canUndo} onclick={() => match.undo()}><iconify-icon icon="mdi:undo"></iconify-icon></button>
              <button type="button" class="icon-button theme-control" aria-label="Redo" disabled={!match.canRedo} onclick={() => match.redo()}><iconify-icon icon="mdi:redo"></iconify-icon></button>
              <span class="joined-control bar-readout sq-4 opt-step-name" role="status">{match.over ? 'Game over' : s.step === 'mulligan' ? 'Mulligan' : STEP_LABEL[s.step]}</span>
              {#if match.config.seats.includes('ai')}
                <button type="button" class="icon-button theme-control opt-pause" aria-label={match.paused ? 'Resume' : 'Pause'} aria-pressed={match.paused} onclick={() => match.setPaused(!match.paused)}><iconify-icon icon={match.paused ? 'mdi:play' : 'mdi:pause'}></iconify-icon></button>
                <button type="button" class="icon-button theme-control opt-pause" aria-label="Step" disabled={!match.paused} onclick={() => match.step()}><iconify-icon icon="mdi:step-forward"></iconify-icon></button>
                <div class="bar-slot sq-4"><Dropdown items={speedItems} value={match.speed} ariaLabel="AI speed" onchange={(v) => (match.speed = v)} /></div>
              {/if}
              {#if match.humans.length}
                <div class="bar-slot sq-5 opt-stops"><Dropdown items={stopItems} value={match.stops} ariaLabel="Priority stops" onchange={(v) => (match.stops = v)} /></div>
              {/if}
              <div class="bar-fill"></div>
              <button type="button" class="icon-button theme-control" aria-label="Replay" disabled={match.actions.length === 0} onclick={() => match.seek(match.actions.length - 1)}><iconify-icon icon="mdi:history"></iconify-icon></button>
              <button type="button" class="theme-control sq-4" disabled={!secondaryButton.enabled} onclick={secondaryButton.run}>{secondaryButton.label}</button>
              <button type="button" class="theme-control bar-primary sq-4" disabled={!primaryButton.enabled} onclick={primaryButton.run}>{primaryButton.label}</button>
            </div>
          {/if}
        </section>
      {:else}
        <Side game={s} {preview} explain={match.explain} {showWhy} ontoggleWhy={() => (showWhy = !showWhy)} names={s.players.map((x) => x.name)} {coach} actions={match.actions} onretry={onrematch} oncoachclose={oncoachclose} />
      {/if}
    {/snippet}
  </SplitPane>
</div>

<Modal bind:this={zoneModal} title={zoneView ? `${s.players[zoneView.p].name}: ${zoneView.zone}` : 'Zone'} class="wide" cancel="Close">
  <div class="zone-grid">
    {#each zoneCards as view (view.oid)}
      <Card {view} size="tile" onclick={() => zonePick(view.oid)} onhover={(v) => (preview = v)} />
    {:else}
      <p class="empty">Nothing here.</p>
    {/each}
  </div>
</Modal>

<Modal bind:this={endModal} title={resultTitle || 'Game over'} class="fit" cancel="Close">
  <p class="result"><strong>{resultTitle}</strong></p>
  <p class="result-line">Turn {s.turn}. {s.players[0].name} {s.players[0].life} life, {s.players[1].name} {s.players[1].life} life.</p>
  {#snippet start()}<button type="button" class="theme-control" use:squares={{min: 2}} onclick={() => { endModal.close(); onhome?.(); }}>Menu</button>{/snippet}
  {#snippet actions()}
    <button type="button" class="theme-control" use:squares={{min: 2}} onclick={() => { endModal.close(); match.seek(0); }}>Replay</button>
    <button type="button" class="theme-control primary" use:squares={{min: 2}} onclick={() => { endModal.close(); onrematch?.(); }}>Rematch</button>
  {/snippet}
</Modal>

<style>
  .table { position: relative; flex: 1; min-height: var(--zero); margin-top: calc(-1 * var(--line-width)); }
  .board { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); overflow: hidden auto; container: board / inline-size; }
  /* The action bar needs about 26 squares for everything; its two buttons on the right must never be cut off. Container queries cannot read
     custom properties, so the widths are literals: the bar needs 26 squares of the normal 39px unit with everything, 22 without the step name,
     20 without pause and step, 15 without the stops menu (rounded up). Below each width the least needed control goes: the step name is
     also on the turn track, P and . still pause and step, and the priority stops have a command in the palette. */
  @container board (max-width: 1040px) { .opt-step-name { display: none; } }
  /* The turn track needs 24 squares: its six step cells narrow from 3 squares to 2 so the turn and the stack stay in view. */
  @container board (max-width: 940px) { .cell.sq-3 { width: calc(2 * var(--toolbar-step) + var(--line-width)); } }
  @container board (max-width: 900px) { .opt-pause { display: none; } }
  @container board (max-width: 790px) { .opt-stops { display: none; } }
  .board > :global(.theme-toolbar:first-child) { margin-top: var(--zero); }
  .cell { color: var(--muted); }
  .lit { background: var(--selection); color: var(--text); font-weight: var(--weight-strong); }
  .stack { display: flex; flex: 1; min-width: var(--zero); overflow: hidden; }
  .stack-chip { flex: none; width: var(--stack-chip-w); display: flex; align-items: center; justify-content: flex-start; overflow: hidden; padding: var(--zero) var(--text-inset); font-size: var(--font-size-small); }
  .stack-chip.mine { border-bottom-color: var(--accent); }
  .chip-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .options { display: flex; align-items: center; gap: var(--space-small); padding: var(--space-small) var(--space-large); overflow: auto hidden; min-height: calc(var(--tile-h) + 2 * var(--space-small)); background: var(--panel); flex: none; }
  .prompt { color: var(--text); flex: 0 1 auto; }
  .scrub input { width: var(--full); accent-color: var(--accent); }
  .zone-grid { display: flex; flex-wrap: wrap; gap: var(--space-small); padding: var(--space-small); }
  .empty { color: var(--muted); }
  .result { margin: var(--zero); font-size: var(--font-size-normal); }
  .result-line { margin: var(--space-small) var(--zero) var(--zero); color: var(--muted); font-size: var(--font-size-small); }
  .compact { --tile-w: calc(2.25 * var(--u)); --tile-h: calc(3 * var(--u)); --tile-art-h: calc(var(--tile-h) - 2 * var(--strip-h)); }
</style>
