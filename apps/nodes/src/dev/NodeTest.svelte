<!--
  Dev page (?view=nodetest): renders every registered node with its default params, its gray inputs fed by Perlin noise and
  its colour inputs by a coloured ramp of it, so node authors can see every node at once. ?type=a,b limits it to some
  types; ?res=256 sets the resolution; ?tile=2 shows 2x2 repeats (to check seams); ?feed=gray feeds "any" inputs gray. Each tile shows the node's outputs, its name and any error.
-->
<script>
  import {onMount} from "svelte";
  import {REGISTRY, defaultParams} from "../engine/registry.js";
  import {createEngine} from "../engine/engine.js";

  const params = new URLSearchParams(location.search);
  const only = params.get("type")?.split(",");
  const resolution = Number(params.get("res") ?? 256);
  const tile = Number(params.get("tile") ?? 1);
  const feedGray = params.get("feed") === "gray";
  const TILE = 160;  // thumbnail size in CSS pixels
  const defs = [...REGISTRY.values()].filter(def => !only || only.includes(def.type));
  let errors = $state({});
  let ms = $state(0);
  let canvases = $state({});

  /**
   * Pure function. The test document: shared sources plus one node per def under test.
   *
   * @param {object[]} list - Defs
   * @returns {object} graph document
   *
   * @example testDoc([]).nodes.length // 2
   */
  function testDoc(list) {
    const nodes = [
      {id: "srcGray", type: "perlin", params: {...defaultParams(REGISTRY.get("perlin")), scale: 4}},
      {id: "srcColor", type: "ramp", params: {ramp: [{t: 0, color: [0.1, 0.2, 0.6, 1]}, {t: 0.5, color: [0.9, 0.4, 0.2, 1]}, {t: 1, color: [1, 0.95, 0.6, 1]}]}},
    ];
    const links = [{id: "l0", from: "srcGray", fromPort: "out", to: "srcColor", toPort: "in"}];
    for (const def of list) {
      nodes.push({id: `t_${def.type}`, type: def.type, params: defaultParams(def)});
      def.inputs.forEach((input, k) => {
        if (k > 1 && def.type !== "material") return;  // a third input (mask) stays at its default
        const from = input.type === "gray" || (input.type === "any" && feedGray) ? "srcGray" : "srcColor";
        links.push({id: `l_${def.type}_${input.id}`, from, fromPort: "out", to: `t_${def.type}`, toPort: input.id});
      });
    }
    return {nodes, links, settings: {seed: 0}};
  }

  onMount(() => {
    const engine = createEngine();
    const doc = testDoc(defs);
    const result = engine.evaluate(doc, {resolution});
    ms = Math.round(result.ms);
    errors = Object.fromEntries(result.errors);
    for (const def of defs) for (const port of def.outputs) {
      const canvas = canvases[`${def.type}.${port.id}`];
      const size = TILE * devicePixelRatio;
      canvas.width = canvas.height = size;
      engine.paintOutput(canvas.getContext("2d"), size, size, `t_${def.type}`, port.id, {origin: [0, 0], span: [tile, tile], tile: true});
    }
    document.body.dataset.ready = "1";
  });
</script>

<main class="nodetest">
  <p class="summary">{defs.length} nodes · {resolution}px · {ms} ms · {Object.keys(errors).length} errors</p>
  <div class="grid">
    {#each defs as def}
      <figure class:failed={errors[`t_${def.type}`]}>
        <div class="outs">
          {#each def.outputs as port}
            <canvas bind:this={canvases[`${def.type}.${port.id}`]} title={port.name} style:width="{TILE}px" style:height="{TILE}px"></canvas>
          {/each}
        </div>
        <figcaption>{def.name} <small>{def.category} · {def.type}</small>{#if errors[`t_${def.type}`]}<em>{errors[`t_${def.type}`]}</em>{/if}</figcaption>
      </figure>
    {/each}
  </div>
</main>

<style>
  .nodetest { padding: var(--space-large); overflow: auto; height: 100%; box-sizing: border-box; }
  .grid { display: flex; flex-wrap: wrap; gap: var(--space-large); }
  figure { margin: 0; border: var(--line-width) solid var(--line); background: var(--panel); }
  figure.failed { border-color: var(--color-error); }
  .outs { display: flex; gap: var(--line-width); background: var(--line); }
  canvas { display: block; }
  figcaption { padding: var(--space-small); max-width: calc(4 * 160px); }
  small { color: var(--muted); display: block; }
  em { color: var(--color-error); display: block; font-size: var(--font-size-small); }
</style>
