<!--
  Tooltips inside the simulated systems, in the period look: any element with data-tip="text" shows it after a short
  hover, below the pointer. (The outer app's own tooltips come from the Aviary kit; programs never use `title`.)
-->
<script>
  let {os} = $props();
  const DELAY = 600;      // ms of hover before the tip shows, about what the period systems waited
  const OFFSET = 18;      // px below the pointer, clear of the cursor arrow
  let tip = $state(null); // {text, x, y}
  let timer = null, current = null;

  $effect(() => {
    const screen = os.screenEl;
    if (!screen) return;
    const over = event => {
      const target = event.target.closest?.("[data-tip]");
      if (target === current) return;
      current = target; tip = null; clearTimeout(timer);
      if (!target) return;
      const at = os.toScreen(event.clientX, event.clientY);
      timer = setTimeout(() => {
        const {w} = os.screenSize;
        tip = {text: target.dataset.tip, x: Math.min(at.x, w - 160), y: at.y + OFFSET};
      }, DELAY);
    };
    const hide = () => { clearTimeout(timer); tip = null; current = null; };
    screen.addEventListener("pointerover", over);
    screen.addEventListener("pointerdown", hide, true);
    screen.addEventListener("pointerleave", hide);
    return () => { screen.removeEventListener("pointerover", over); screen.removeEventListener("pointerdown", hide, true); screen.removeEventListener("pointerleave", hide); };
  });
</script>

{#if tip}<div class="r-tooltip" role="tooltip" style="left:{tip.x}px;top:{tip.y}px">{tip.text}</div>{/if}
