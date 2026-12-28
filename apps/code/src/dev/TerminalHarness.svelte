<!--
  Dev-only harness for Terminal.svelte: a small Vfs, a frame that can be resized, and window.__term / window.__vfs /
  window.__opened for the puppeteer checks.
-->
<script>
  import Terminal from "../lib/terminal/Terminal.svelte";
  import {Vfs} from "../lib/vfs.svelte.js";
  import {applyTheme, theme} from "../lib/theme.svelte.js";

  const HELLO_JS = `console.log("Hello from hello.js", process.argv.slice(2));
require("fs").writeFileSync("/from-js.txt", "written by hello.js\\n");
console.log({ok: true, list: [1, 2, 3]});
`;
  const HELLO_PY = `import sys
print("Hello from hello.py", sys.argv[1:])
open("from-py.txt", "w").write("written by hello.py\\n")
`;
  const vfs = new Vfs({
    "/README.md": "# Demo\nA penguin walks into a bar.\nThe bar is closed.\n",
    "/hello.js": HELLO_JS,
    "/hello.py": HELLO_PY,
    "/loop.js": "console.log('looping'); while (true) {}\n",
    "/notes.txt": "alpha\nbeta\ngamma\nalpha beta\n",
    "/src/main.js": "console.log('main');\n",
    "/src/util.js": "export const x = 1;\n",
    "/src/data.csv": "a,b\n1,2\n",
    "/long-file-name-number-one.txt": "1\n",
    "/long-file-name-number-two.txt": "2\n",
    "/long-file-name-number-three.txt": "3\n",
  }, ["/empty-dir"]);

  let terminal = $state();
  const opened = [];
  window.__vfs = vfs;
  window.__opened = opened;
  window.__theme = theme;
  $effect(() => { window.__term = terminal; });
  $effect(() => { applyTheme(); });
</script>

<div class="frame">
  <Terminal bind:this={terminal} getFiles={() => vfs.snapshot()} onopen={path => opened.push(path)} {vfs} />
</div>

<style>
  .frame { width: 70vw; height: 60vh; margin: var(--space-large); border: var(--line-width) solid var(--strong-line); resize: both; overflow: hidden; }
</style>
