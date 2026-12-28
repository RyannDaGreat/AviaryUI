<!--
  StartScreen: shown when no document is open. A row of three actions (new, open, paste) and one card per demo document.
  The cards' pictures are drawn by building each demo once, in the background, one after another.
-->
<script>
  import {onMount} from "svelte";
  import {DEMOS} from "../demos/index.js";
  import {Editor} from "../state/editor.svelte.js";
  import {compositeImage} from "../state/render.js";
  import {imageToCanvas} from "../engine/io.js";
  import {runCommand} from "../commands/registry.js";
  import {openDemo} from "../commands/file.js";
  import {notify} from "../state/app.svelte.js";

  const CARD_PIXELS = 320;  // a card picture's longest side in image pixels
  const ACTIONS = [
    {id: "file.new", label: "New", icon: "mdi:file-plus-outline"},
    {id: "file.open", label: "Open", icon: "mdi:folder-open-outline"},
    {id: "file.paste", label: "Paste", icon: "mdi:content-paste"},
  ];
  let pictures = $state({});
  let gone = false;

  /** Command (GPU). A small canvas of a demo's finished look, built in a throwaway editor. */
  async function pictureOf(demo) {
    const editor = new Editor(await demo.build(), "Thumbnail");
    const image = compositeImage(editor);
    const scale = CARD_PIXELS / Math.max(image.width, image.height);
    const small = document.createElement("canvas");
    small.width = Math.round(image.width * scale); small.height = Math.round(image.height * scale);
    const ctx = small.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(imageToCanvas(image), 0, 0, small.width, small.height);
    return small.toDataURL();
  }

  onMount(() => {
    (async () => {
      for (const demo of DEMOS) {
        if (gone) return;
        pictures[demo.id] = await pictureOf(demo);
        await new Promise(requestAnimationFrame);  // let the page draw between demos
      }
    })().catch(error => { notify(`Could not draw the demo pictures: ${error.message}`, "error"); throw error; });
    return () => { gone = true; };
  });
</script>

<section class="start" aria-label="Start">
  <div class="inner">
    <h1>Penguin Photo</h1>
    <div class="theme-toolbar framed actions">
      {#each ACTIONS as action (action.id)}
        <button class="theme-control sq-3" type="button" onclick={() => runCommand(action.id)}><iconify-icon icon={action.icon}></iconify-icon>{action.label}</button>
      {/each}
    </div>
    <div class="cards">
      {#each DEMOS as demo (demo.id)}
        <button class="card" type="button" onclick={() => openDemo(demo.id)}>
          <span class="picture">{#if pictures[demo.id]}<img src={pictures[demo.id]} alt="" />{:else}<iconify-icon icon={demo.icon}></iconify-icon>{/if}</span>
          <span class="name">{demo.name}</span>
          <span class="about">{demo.description}</span>
        </button>
      {/each}
    </div>
    <p class="hint">Drop an image here, or press Ctrl+V to paste one.</p>
  </div>
</section>

<style>
  .start { position: absolute; inset: var(--zero); overflow-y: auto; background: var(--canvas); display: grid; justify-items: center; align-items: start; }
  .inner { display: flex; flex-direction: column; align-items: center; gap: var(--space-large); padding: calc(2 * var(--toolbar-height)) var(--space-large); max-width: var(--full); }
  h1 { margin: var(--zero); font-family: var(--font-label); font-weight: normal; font-size: var(--font-size-normal); letter-spacing: var(--letter-spacing); text-transform: uppercase; color: var(--muted); }
  .cards { display: flex; flex-wrap: wrap; justify-content: center; padding-left: var(--line-width); padding-top: var(--line-width); }
  .card { display: flex; flex-direction: column; width: var(--card-width); margin: calc(-1 * var(--line-width)) var(--zero) var(--zero) calc(-1 * var(--line-width)); padding: var(--zero); border: var(--line-width) solid var(--line); background: var(--panel); color: var(--text); text-align: left; cursor: pointer; position: relative; }
  .card:hover { background: var(--hover); z-index: var(--sticky-layer); border-color: var(--accent); }
  .picture { display: grid; place-items: center; height: var(--card-thumb-height); background: var(--canvas); border-bottom: var(--line-width) solid var(--line); overflow: hidden; color: var(--muted); }
  .picture img { width: var(--full); height: var(--full); object-fit: contain; }
  .name { padding: var(--space-small) var(--text-inset) var(--zero); font-family: var(--font-label); text-transform: uppercase; font-size: var(--font-size-small); }
  .about { padding: var(--space-small) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); letter-spacing: normal; }
  .hint { margin: var(--zero); color: var(--muted); font-size: var(--font-size-small); }
</style>
