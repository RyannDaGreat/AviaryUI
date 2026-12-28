<!--
  Users: the name this computer greets you with (log-on screen, menus). Saved in the disk image.
-->
<script>
  let {os, win, draft = $bindable(), onchange} = $props();
</script>

<div class="users">
  <img src={os.icon("user", 48)} alt="" />
  <label class="row">User name:
    <input class="r-field grow" value={draft.user} aria-label="User name"
      oninput={event => { draft.user = event.currentTarget.value.trim() || "Pat"; onchange?.(); }} />
  </label>
  <p class="note">{os.skin === "floexb" ? "The welcome screen shows this name. Log off from the Begin menu to see it." : "Programs and the About box show this name."}</p>
</div>

<style>
  .users { --gap: 10px; display: flex; flex-direction: column; align-items: flex-start; gap: var(--gap); }
  .users img { image-rendering: pixelated; }
  .row { display: flex; align-items: center; gap: var(--gap); align-self: stretch; }
  .grow { flex: 1; }
  .note { margin: 0; }
</style>
