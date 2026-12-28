<!--
  Taskbar window buttons (taskbar skins): one per top-level window, pressed while its window is active. Click tucks
  the window away or brings it forward; right-click opens the window menu. Each button tells the machine where it is
  (os.anchors) so minimizing animates into it. Skin CSS styles .task-buttons and .task (.on).
  Props: os
-->
<script>
  import {toggleTask, windowMenu, openMenuAbove} from "./commands.js";

  let {os} = $props();

  const tasks = $derived(os.windows.filter(win => !win.owner));

  /** Attachment factory. Keeps os.anchors[id] at the button's box while it exists. */
  function anchor(id) {
    return element => {
      tasks.length; os.screenSize;  // re-measure when buttons are added or removed, or the screen changes
      os.anchors[id] = os.rectOf(element);
      return () => { delete os.anchors[id]; };
    };
  }

  /** Command. Right-click: the window menu above the button. */
  function menu(event, win) {
    event.preventDefault();
    const box = os.rectOf(event.currentTarget), at = os.toScreen(event.clientX, event.clientY);
    openMenuAbove(os, windowMenu(os, win), at.x, box.y);
  }
</script>

<div class="task-buttons">
  {#each tasks as win (win.id)}
    <button type="button" class={["task", {on: os.focusedId === win.id && !win.minimized}]} {@attach anchor(win.id)}
      aria-pressed={os.focusedId === win.id && !win.minimized} data-tip={win.title}
      onclick={() => toggleTask(os, win)} oncontextmenu={event => menu(event, win)}>
      {#if win.icon}<img src={os.icon(win.icon, 16)} alt="" />{/if}
      <span>{win.title}</span>
    </button>
  {/each}
</div>

<style>
  .task-buttons { display: flex; flex: 1; min-width: 0; overflow: hidden; }
  .task { display: flex; align-items: center; min-width: 0; flex: 0 1 var(--task-w, 160px); overflow: hidden; }
  .task img { width: 16px; height: 16px; flex: none; image-rendering: pixelated; }
  .task span { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
