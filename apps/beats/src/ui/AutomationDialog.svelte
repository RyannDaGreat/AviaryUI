<!--
  Automation dialog: pick what to automate (a channel, a mixer track or an effect, then one of its parameters) and create
  an automation clip at the playhead. Call `open()` (bind:this) to show it.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import SearchableDropdown from "../aviary/svelte/SearchableDropdown.svelte";
  import {app} from "../state/app.svelte.js";
  import {SCOPES, ownersFor, paramsFor, buildTarget, createAutomationFor} from "../state/automation.js";
  import {view} from "../state/views.svelte.js";
  import {snapTicks} from "./playlistMath.js";
  import {floorTick, formatPosition} from "../model/time.js";

  let modal;
  let scope = $state("channel"), owner = $state(""), param = $state("");

  const owners = $derived(ownersFor(app.project, scope));
  const params = $derived(owner ? paramsFor(app.project, scope, owner) : []);
  const at = $derived(floorTick(app.position, snapTicks(view.snap, app.project.timeSig)));
  const ready = $derived(Boolean(owner && params.some(each => each.key === param)));

  /** Command. Choose a scope and fall to its first owner and a sensible parameter. */
  function setScope(next) {
    scope = next;
    const wanted = next === "channel" ? app.channelId : next === "mixer" ? app.mixerId : null;
    const list = ownersFor(app.project, next);
    owner = list.find(each => each.value === wanted)?.value ?? list[0]?.value ?? "";
    setOwner(owner);
  }
  /** Command. Choose an owner; keep the parameter if it exists there, else prefer a cutoff, else the first. */
  function setOwner(next) {
    owner = next;
    const list = next ? paramsFor(app.project, scope, next) : [];
    param = list.find(each => each.key === param)?.key ?? list.find(each => each.key === "cutoff")?.key ?? list[0]?.key ?? "";
  }

  /** Command. Open the dialog on the scope the inspector shows. */
  export function open() {
    param = "";
    setScope(app.inspect === "mixer" ? "mixer" : "channel");
    modal.open();
  }

  /** Command. Create the automation and close. */
  function create(event) {
    event.preventDefault();
    if (!ready) return;
    createAutomationFor(buildTarget(scope, owner, param), at);
    modal.close();
  }
</script>

<Modal bind:this={modal} title="New automation" class="fit">
  <form class="form" id="new-automation" onsubmit={create}>
    <div class="theme-toolbar framed" role="radiogroup" aria-label="Kind">
      {#each SCOPES as each}
        <button class="theme-control theme-tab kind" class:active={scope === each.value} type="button" role="radio" aria-checked={scope === each.value} onclick={() => setScope(each.value)}>{each.label}</button>
      {/each}
    </div>
    <div class="theme-toolbar framed">
      <span class="bar-label joined-control sq-2">Target</span>
      <div class="bar-slot field"><SearchableDropdown label="Target" items={owners} value={owner} placeholder="Nothing to automate" searchPlaceholder="Find target" onchange={setOwner} /></div>
    </div>
    <div class="theme-toolbar framed">
      <span class="bar-label joined-control sq-2">Param</span>
      <div class="bar-slot field"><SearchableDropdown label="Parameter" items={params.map(each => ({value: each.key, label: each.label}))} value={param} placeholder="No parameter" searchPlaceholder="Find parameter" onchange={value => { param = value; }} /></div>
    </div>
    <p class="note">{ready ? `Clip at ${formatPosition(at, app.project.timeSig)}, first free track` : "Nothing here can be automated yet."}</p>
  </form>
  {#snippet actions()}<button class="theme-control primary" type="submit" form="new-automation" disabled={!ready}>Create</button>{/snippet}
</Modal>

<style>
  .form { display: flex; flex-direction: column; gap: var(--space-large); }
  .kind { flex: 1 1 0; min-width: var(--zero); }  /* the three kinds share the row: no empty cell after them */
  .field { width: calc(8 * var(--toolbar-step) + var(--line-width)); }  /* eight squares, as a bar dropdown elsewhere */
  .note { margin: var(--zero); height: calc(var(--font-size-small) * 2); color: var(--muted); font-size: var(--font-size-small); }  /* reserved: the dialog does not jump */
</style>
