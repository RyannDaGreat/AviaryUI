<!-- One top-level node of the document, drawn by the shared SVG renderer. Re-renders only when its node object
     changes (the document is immutable, so an untouched node keeps its identity). -->
<script>
  import {nodeSvg} from "../doc/svgout.js";
  let {node} = $props();
  const markup = $derived(nodeSvg(node, {editor: true}));
</script>

<g>{@html markup}</g>
