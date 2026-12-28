<!-- An item icon from the game's icon sheet, drawn pixel-crisp. <ItemIcon {sheet} id={itemId} /> -->
<script>
  import {drawItemIcon} from "../game/icons.js";
  let {sheet, id} = $props();
  let canvas;
  $effect(() => {
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (id) drawItemIcon(ctx, sheet, id, 0, 0, canvas.width);
  });
</script>

<canvas bind:this={canvas} width={sheet.cell} height={sheet.cell} aria-hidden="true"></canvas>
