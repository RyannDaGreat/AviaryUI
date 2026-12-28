<!--
  Channel rack: one row per channel (mute, volume, pan, name) and a step sequencer for the selected pattern. A lit step is a
  note that starts in that sixteenth. Click or drag paints, right-drag on a lit step sets its velocity, the lane under the
  rack draws the velocity of the selected channel's steps. The bar adds, clones, renames and deletes channels and holds the
  project swing.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import Knob from "./Knob.svelte";
  import NameDialog from "./NameDialog.svelte";
  import {app, edit, beginGesture, endGesture, selectedPattern, selectedChannel, previewNote, toggleSolo} from "../state/app.svelte.js";
  import {addChannel, cloneChannel, deleteChannel} from "../state/channels.svelte.js";
  import {ask} from "../aviary/javascript/ask.svelte.js";
  import {INSTRUMENTS, CHANNEL_SPECS, formatValue} from "../model/specs.js";
  import {createNote} from "../model/project.js";
  import {STEP, barTicks, beatTicks} from "../model/time.js";
  import {audibility} from "../audio/mixer.js";
  import {stepNotes, patternTickAt, clamp01, ensureNotes} from "../model/notes.js";

  const NEW_STEP_VELOCITY = 0.8;
  const PREVIEW_SECONDS = 0.25;
  const VELOCITY_DRAG_PIXELS = 100;  // right-drag distance that sweeps velocity 0..1
  const MIN_LIT = 25, LIT_RANGE = 75;  // a lit step's fill is MIN_LIT..100 percent of the channel colour: quiet steps stay visible
  const SWING_SPEC = {key: "swing", label: "Swing", kind: "number", min: 0, max: 1, default: 0, curve: "lin", unit: "%"};
  const [VOLUME_SPEC, PAN_SPEC] = CHANNEL_SPECS;
  const INSTRUMENT_ITEMS = Object.entries(INSTRUMENTS).map(([value, spec]) => ({value, label: spec.label}));
  const NEW_CHANNEL_PARAMS = {sampler: {sample: "snare-tight"}};

  let scroller = $state();
  let nameDialog;
  /** The step cell that takes keyboard focus (one tab stop for the whole grid): {channelId, step}. */
  let cursor = $state({channelId: null, step: 0});
  /** The running pointer gesture: {kind: "paint" | "velocity" | "lane", ...}. */
  let drag = null;

  const project = $derived(app.project);
  const pattern = $derived(selectedPattern());
  const channel = $derived(selectedChannel());
  const heard = $derived(audibility(project).channel);  // false for a channel silenced by mute or by another channel's solo
  const stepCount = $derived(pattern ? Math.ceil(pattern.length / STEP) : 0);
  const stepsPerBeat = $derived(Math.max(1, Math.round(beatTicks(project.timeSig) / STEP)));
  const stepsPerBar = $derived(Math.max(1, Math.round(barTicks(project.timeSig) / STEP)));
  const velocities = $derived(Object.fromEntries(project.channels.map(each => [each.id, stepVelocities(pattern?.notes[each.id] ?? [], stepCount)])));
  const nowTick = $derived(app.playing && pattern ? patternTickAt(project, app.mode, pattern.id, app.position) : null);
  const nowStep = $derived(nowTick === null ? null : Math.floor(nowTick / STEP));
  const focusChannelId = $derived(cursor.channelId && project.channels.some(each => each.id === cursor.channelId) ? cursor.channelId : project.channels[0]?.id);

  /**
   * Pure function. The loudest velocity of the notes starting in each step (0 = unlit).
   *
   * Examples:
   *     >>> stepVelocities([{tick: 0, vel: 0.5}, {tick: 50, vel: 1}], 4)  // [0.5, 0, 1, 0]
   */
  function stepVelocities(notes, count) {
    const out = new Array(count).fill(0);
    for (const note of notes) {
      const step = Math.floor(note.tick / STEP);
      if (step < count) out[step] = Math.max(out[step], note.vel);
    }
    return out;
  }

  /** Pure function. Fill percent of a lit step for a velocity. @example litPercent(1) // 100 */
  const litPercent = velocity => MIN_LIT + LIT_RANGE * velocity;

  /** Command. Turn a step on or off for a channel, with a preview sound when it turns on. Edits the live pattern: call inside a gesture. */
  function setStep(channelRow, step, on) {
    const notes = ensureNotes(pattern, channelRow.id);
    const existing = stepNotes(notes, step);
    if (on && !existing.length) {
      notes.push(createNote(step * STEP, channelRow.rootPitch, STEP, NEW_STEP_VELOCITY));
      previewNote(channelRow.id, channelRow.rootPitch, NEW_STEP_VELOCITY, PREVIEW_SECONDS);
    } else if (!on && existing.length) {
      const gone = new Set(existing.map(note => note.id));
      pattern.notes[channelRow.id] = notes.filter(note => !gone.has(note.id));
    }
  }

  /** Query. The step under a pointer in a row of step cells (clamped to the row). */
  function stepAt(event, row) {
    const cells = row.children, first = cells[0].getBoundingClientRect();
    const pitch = cells.length > 1 ? cells[1].getBoundingClientRect().left - first.left : first.width;
    return Math.min(stepCount - 1, Math.max(0, Math.floor((event.clientX - first.left) / pitch)));
  }

  /** Command. Pointer down on a channel's steps: paint (left) or start a velocity drag on a lit step (right). */
  function stepDown(event, row) {
    const step = stepAt(event, event.currentTarget);
    app.channelId = row.id; app.inspect = "channel";
    cursor = {channelId: row.id, step};
    if (event.button === 2) {
      const notes = stepNotes(pattern.notes[row.id] ?? [], step);
      if (!notes.length) return;
      beginGesture();
      drag = {kind: "velocity", notes, startY: event.clientY, startVelocity: Math.max(...notes.map(note => note.vel))};
    } else if (event.button === 0) {
      beginGesture();
      const on = velocities[row.id][step] === 0;
      drag = {kind: "paint", row, on, last: step};
      setStep(row, step, on);
    } else return;
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  /** Command. Pointer move: paint every step passed over, or sweep the velocity. */
  function stepMove(event) {
    if (!drag || drag.kind === "lane") return;
    if (drag.kind === "velocity") {
      const velocity = clamp01(drag.startVelocity + (drag.startY - event.clientY) / VELOCITY_DRAG_PIXELS);
      for (const note of drag.notes) note.vel = velocity;
      return;
    }
    const step = stepAt(event, event.currentTarget);
    for (let at = drag.last; at !== step; ) {
      at += Math.sign(step - at);
      setStep(drag.row, at, drag.on);
    }
    drag.last = step;
  }

  /** Command. End any pointer gesture as one undo step. */
  function pointerEnd() {
    if (!drag) return;
    drag = null;
    endGesture();
  }

  /** Command. Pointer down on the velocity lane: set the velocity of the selected channel's step under the pointer. */
  function laneDown(event) {
    if (event.button !== 0 || !channel) return;
    beginGesture();
    drag = {kind: "lane"};
    event.currentTarget.setPointerCapture(event.pointerId);
    laneSet(event);
  }
  /** Command. Set the velocity under the pointer from its height in the lane. */
  function laneSet(event) {
    const row = event.currentTarget, box = row.getBoundingClientRect();
    const notes = stepNotes(pattern.notes[channel.id] ?? [], stepAt(event, row));
    const velocity = clamp01(1 - (event.clientY - box.top) / box.height);
    for (const note of notes) note.vel = velocity;
  }
  /** Command. Pointer move in the lane while a lane gesture runs. */
  function laneMove(event) { if (drag?.kind === "lane") laneSet(event); }

  /** Command. Keyboard on a step: Space or Enter toggles, arrows move the cursor. */
  function stepKey(event, row, step) {
    const move = {ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0]}[event.key];
    if (move) {
      event.preventDefault();
      const rows = project.channels, next = rows[Math.min(rows.length - 1, Math.max(0, rows.indexOf(row) + move[0]))];
      const nextStep = Math.min(stepCount - 1, Math.max(0, step + move[1]));
      cursor = {channelId: next.id, step: nextStep};
      queueMicrotask(() => scroller.querySelector(`[data-channel="${next.id}"][data-step="${nextStep}"]`)?.focus());
    } else if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      beginGesture();
      setStep(row, step, velocities[row.id][step] === 0);
      endGesture();
    }
  }

  /** Command. Select a channel; a double-click opens it in the piano roll. */
  function selectChannel(row, event) {
    app.channelId = row.id; app.inspect = "channel";
    if (event.detail === 2) app.dock = "piano";
  }

  /** Command. Mute (click) or solo (Shift-click, like the S button) a channel. */
  function ledClick(row, event) {
    if (event.shiftKey) toggleSolo(row, event);
    else edit(() => { row.mute = !row.mute; });
  }

  /** Command. Delete the selected channel after asking. */
  async function removeChannel() {
    if (!channel || project.channels.length <= 1) return;
    if ((await ask("Delete channel", `Delete ${channel.name} and its notes in every pattern?`, [{value: "cancel", label: "Keep"}, {value: "delete", label: "Delete"}])) === "delete") deleteChannel(channel.id);
  }

  /** Command. Remove the selected channel's steps from this pattern. */
  function clearSteps() {
    if (channel && pattern) edit(() => { delete pattern.notes[channel.id]; });
  }

  /** Command. While playing, keep the playhead column in view when the pattern is wider than the rack. */
  $effect(() => {
    const cell = scroller?.querySelector(".steps .step");
    if (nowStep === null || !cell) return;
    const pitch = cell.offsetWidth - parseFloat(getComputedStyle(cell).borderLeftWidth);  // cells share their one-pixel edge
    const left = scroller.querySelector(".left").offsetWidth, x = left + nowStep * pitch;
    if (x < scroller.scrollLeft + left || x + pitch > scroller.scrollLeft + scroller.clientWidth) scroller.scrollLeft = Math.max(0, x - left);
  });

  /** Command. Keep the selected channel's row on screen (the browser, the piano roll and undo can change the selection). */
  $effect(() => {
    app.channelId;
    scroller?.querySelector(".row.selected")?.scrollIntoView({block: "nearest", inline: "nearest"});
  });

  const velocityText = $derived(channel && pattern ? `${stepVelocities(pattern.notes[channel.id] ?? [], stepCount).filter(Boolean).length} steps` : "");
</script>

<div class="theme-toolbar" aria-label="Rack bar">
  <div class="bar-slot sq-5"><Dropdown items={INSTRUMENT_ITEMS} value={null} ariaLabel="Add channel" onchange={type => addChannel(INSTRUMENTS[type].label, type, NEW_CHANNEL_PARAMS[type])}>
    {#snippet trigger()}<iconify-icon icon="mdi:plus"></iconify-icon><span class="trigger-text">Add channel</span>{/snippet}</Dropdown></div>
  <button class="icon-button theme-control" type="button" aria-label="Clone channel" disabled={!channel} onclick={() => cloneChannel(channel.id)}><iconify-icon icon="mdi:content-copy"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Rename channel" disabled={!channel} onclick={() => nameDialog.open(channel, ({name, color}) => edit(() => { channel.name = name; channel.color = color; }))}><iconify-icon icon="mdi:rename-outline"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Delete channel" disabled={!channel || project.channels.length <= 1} onclick={removeChannel}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Clear steps" disabled={!channel} onclick={clearSteps}><iconify-icon icon="mdi:eraser"></iconify-icon></button>
  <div class="bar-fill"></div>
  <span class="bar-text steps-info">{velocityText}</span>
  <span class="bar-label joined-control sq-2">Swing</span>
  <div class="cell-slot"><Knob spec={SWING_SPEC} value={project.swing} onbegin={beginGesture} onend={endGesture} onchange={value => { project.swing = value; }} /></div>
  <span class="joined-control bar-readout sq-2" aria-label="Swing amount">{formatValue(SWING_SPEC, project.swing)}</span>
</div>

<div class="rack" bind:this={scroller} style:--steps={stepCount} role="grid" aria-label="Channel rack">
  {#if !pattern}
    <p class="hint">Add a pattern to start.</p>
  {:else}
    <div class="grid">
      <div class="row head" role="row">
        <div class="left"><span class="cell label wide">Channels</span></div>
        <div class="steps">
          {#each {length: stepCount} as _, step}
            <span class="cell ruler" class:bar={step % stepsPerBar === 0} class:group={Math.floor(step / stepsPerBeat) % 2 === 1}>{step % stepsPerBeat === 0 ? (step % stepsPerBar === 0 ? Math.floor(step / stepsPerBar) + 1 : Math.floor((step % stepsPerBar) / stepsPerBeat) + 1) : ""}</span>
          {/each}
        </div>
      </div>
      {#each project.channels as row (row.id)}
        {@const lit = velocities[row.id]}
        <div class="row" class:selected={row.id === app.channelId} style:--channel={row.color} role="row">
          <div class="left">
            <button class="cell led" type="button" aria-pressed={!row.mute} aria-label={`${row.name} on`} title="Mute (Shift-click: solo)" onclick={event => ledClick(row, event)}>
              <span class="dot" class:off={row.mute} class:solo={row.solo}></span>
            </button>
            <button class="cell solo-button" class:active={row.solo} type="button" aria-pressed={row.solo} aria-label={`Solo ${row.name}`} title="Solo (Alt-click: only this)" onclick={event => toggleSolo(row, event)}>S</button>
            <div class="cell"><Knob spec={VOLUME_SPEC} value={row.volume} label={`${row.name} volume`} onbegin={beginGesture} onend={endGesture} onchange={value => { row.volume = value; }} /></div>
            <div class="cell"><Knob spec={PAN_SPEC} value={row.pan} label={`${row.name} pan`} onbegin={beginGesture} onend={endGesture} onchange={value => { row.pan = value; }} /></div>
            <button class="cell name" class:silenced={!heard.get(row.id)} type="button" title="Double-click: piano roll" onclick={event => selectChannel(row, event)}><span class="name-text">{row.name}</span></button>
          </div>
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div class="steps" onpointerdown={event => stepDown(event, row)} onpointermove={stepMove} onpointerup={pointerEnd} onpointercancel={pointerEnd} oncontextmenu={event => event.preventDefault()}>
            {#each lit as velocity, step}
              <button class="cell step" class:on={velocity > 0} class:bar={step % stepsPerBar === 0} class:group={Math.floor(step / stepsPerBeat) % 2 === 1} type="button" tabindex={row.id === focusChannelId && step === cursor.step ? 0 : -1}
                data-channel={row.id} data-step={step} aria-pressed={velocity > 0} aria-label={`${row.name} step ${step + 1}`} style:--lit={velocity > 0 ? `${litPercent(velocity)}%` : null}
                onkeydown={event => stepKey(event, row, step)}></button>
            {/each}
          </div>
        </div>
      {/each}
      <div class="row lane" role="row">
        <div class="left"><span class="cell label wide">{channel ? `Velocity · ${channel.name}` : "Velocity"}</span></div>
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div class="steps" style:--channel={channel?.color} onpointerdown={laneDown} onpointermove={laneMove} onpointerup={pointerEnd} onpointercancel={pointerEnd}>
          {#each channel ? velocities[channel.id] ?? [] : [] as velocity, step}
            <span class="cell lane-cell" class:bar={step % stepsPerBar === 0} class:group={Math.floor(step / stepsPerBeat) % 2 === 1}><span class="level" style:height={`${velocity * 100}%`}></span></span>
          {/each}
        </div>
      </div>
      {#if nowStep !== null}<div class="now" style:--now={nowStep}></div>{/if}
    </div>
  {/if}
</div>

<NameDialog bind:this={nameDialog} title="Rename channel" />

<style>
  .trigger-text { text-transform: uppercase; font-size: var(--font-size-small); font-family: var(--font-label); }
  .steps-info { flex: none; }
  .cell-slot { width: var(--toolbar-height); flex: none; display: grid; place-items: center; border: var(--line-width) solid var(--line); margin-left: calc(-1 * var(--line-width)); position: relative; }

  .rack { scroll-padding: var(--toolbar-height) var(--zero) calc(2 * var(--toolbar-height)) var(--zero);  /* the sticky ruler and velocity lane cover the edges */
    --left-width: calc(8 * var(--toolbar-step) + var(--line-width)); flex: 1; min-height: var(--zero); overflow: auto; position: relative; background: var(--background); }
  .hint { margin: var(--space-large); color: var(--muted); }
  .grid { position: relative; width: max-content; min-width: var(--full); }
  .row { display: flex; height: var(--toolbar-height); }
  .row + .row { margin-top: calc(-1 * var(--line-width)); }
  .head { position: sticky; top: var(--zero); z-index: calc(var(--sticky-layer) + 2); }
  .lane { position: sticky; bottom: var(--zero); z-index: calc(var(--sticky-layer) + 2); height: calc(2 * var(--toolbar-height)); }
  .left { position: sticky; left: var(--zero); z-index: calc(var(--sticky-layer) + 1); display: flex; flex: none; width: var(--left-width); background: var(--panel); }
  .steps { display: flex; flex: none; touch-action: none; margin-left: calc(-1 * var(--line-width)); }  /* shares the left block's last line */

  .cell { position: relative; width: var(--toolbar-height); height: var(--full); flex: none; display: grid; place-items: center; padding: var(--zero); border: var(--line-width) solid var(--line); border-radius: var(--zero); margin-left: calc(-1 * var(--line-width)); background: var(--panel); color: var(--text); }
  .left > .cell:first-child, .steps > .cell:first-child { margin-left: var(--zero); }
  .left > .cell { background: var(--panel); }
  .label { width: var(--left-width); color: var(--muted); font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; padding: var(--zero) var(--text-inset); justify-content: start; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ruler { background: var(--panel); color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); }
  .ruler.group { background: var(--raised); }
  .head .cell.bar, .step.bar, .lane-cell.bar { border-left-color: var(--strong-line); }
  .ruler.bar { color: var(--text); }

  .solo-button { cursor: pointer; font-family: var(--font-label); font-size: var(--font-size-small); color: var(--muted); }
  .solo-button:hover { background: var(--hover); border-color: var(--strong-line); z-index: var(--sticky-layer); }
  .solo-button.active { color: var(--accent-contrast); background: var(--accent); }
  .solo-button.active:hover { background: var(--accent); }
  .name.silenced .name-text { color: var(--muted); }  /* muted, or another channel is soloed */
  .led { cursor: pointer; }
  .led:hover, .name:hover { background: var(--hover); }
  .dot { width: var(--led-size); height: var(--led-size); border-radius: var(--full); background: var(--channel); border: var(--line-width) solid var(--strong-line); }
  .dot.off { background: transparent; }
  .dot.solo { box-shadow: var(--zero) var(--zero) var(--zero) var(--line-width) var(--accent); }
  .name { width: var(--rack-name-width); text-align: left; justify-content: start; font-size: var(--font-size-normal); cursor: pointer; box-shadow: inset var(--stripe-width) var(--zero) var(--zero) var(--channel); padding: var(--zero) var(--space-small) var(--zero) calc(var(--stripe-width) + var(--space-small)); }
  .name-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: var(--full); }
  .selected .name { color: var(--accent); }
  .selected .name::after { content: ""; position: absolute; left: var(--zero); right: var(--zero); bottom: calc(-1 * var(--line-width)); height: var(--line-width); background: var(--accent); }

  .step { cursor: pointer; background: var(--background); }
  .step.group { background: color-mix(in srgb, var(--panel) 70%, var(--background)); }
  .step:hover { border-color: var(--strong-line); z-index: var(--sticky-layer); }
  .step:focus { outline: none; border-color: var(--strong-line); z-index: var(--sticky-layer); }
  .step.on { background: color-mix(in srgb, var(--channel) var(--lit), var(--panel)); }
  .lane-cell { background: var(--background); place-items: end stretch; overflow: hidden; cursor: ns-resize; }
  .lane-cell.group { background: color-mix(in srgb, var(--panel) 70%, var(--background)); }
  .level { display: block; background: var(--channel); width: var(--full); }
  .now { position: absolute; top: var(--zero); bottom: var(--zero); left: calc(var(--left-width) + var(--now) * var(--toolbar-step) - var(--line-width)); width: var(--toolbar-height); background: color-mix(in srgb, var(--playhead) 22%, transparent); pointer-events: none; z-index: var(--sticky-layer); border: var(--line-width) solid var(--playhead); }
</style>
