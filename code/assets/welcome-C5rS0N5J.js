var e=Object.assign({"../welcome/README.md":`# Welcome to Penguin Code

Penguin Code is a code editor that runs in your browser. Nothing is uploaded: your files live in this browser, and the
editor, the terminal, JavaScript, TypeScript and Python all run on your own computer.

It is built on the same editor as VS Code, so most of what you know already works.

## Try it in 60 seconds

1. Open \`hello.js\`, then press **F5**. The terminal opens and prints a greeting. It also writes \`hello-js.txt\`.
2. Open \`hello.py\` and press **F5**. Same idea, in Python.
3. Open \`sandbox/index.html\`. The **live preview** shows a snowy page. Click it to add penguins.
4. Edit \`sandbox/style.css\` (change the sky colour) and watch the preview update as you type.
5. Press **Ctrl+Shift+P** and type "theme" to change how the editor looks.

## Keyboard shortcuts

On a Mac, use **Cmd** where this table says **Ctrl**.

| Keys | What it does |
| --- | --- |
| Ctrl+P | Quick open: jump to a file by name |
| Ctrl+Shift+P | Command palette: every command in the app |
| Ctrl+S | Save |
| Ctrl+Shift+F | Search in all files |
| Ctrl+Shift+E | Show the explorer |
| Ctrl+B | Show or hide the sidebar |
| Ctrl+J | Show or hide the bottom panel |
| Ctrl+\\\` | Show or hide the terminal |
| Ctrl+\\\\ | Split the editor in two |
| Alt+W | Close the tab (Chrome keeps Ctrl+W for itself) |
| Ctrl+G | Go to a line |
| Ctrl+Shift+D | Diff: compare the open file with its saved version |
| Ctrl+Shift+V | Markdown preview (try it on this file) |
| Ctrl+K V | Live preview of the open HTML page |
| F5 | Run the open file |
| Ctrl+, | Settings |

## Open your own work

All of these are in the command palette (Ctrl+Shift+P): type "folder", "zip" or "demo".

- **Open a folder** from your computer. In browsers that can write to folders, every save goes straight to the folder
  on your disk. In other browsers the folder is copied into the browser; use "Export as zip" to get it back.
- **Open a zip**: it becomes a new project.
- **Demos**: a few small projects (a game, a website, data scripts, a tour of 40 languages).
  Each one keeps your edits until you reset it.

## The terminal

Press **Ctrl+\\\`**. It is a small shell with the usual commands: \`ls\`, \`cd\`, \`cat\`, \`mkdir\`, \`touch\`, \`cp\`, \`mv\`, \`rm\`,
\`grep\`, \`find\`, \`tree\`. Type \`help\` for the full list. These commands start programs:

| Command | What it does |
| --- | --- |
| \`run hello.js\` | Run a JavaScript, TypeScript or Python file (chosen by its extension) |
| \`node\` | A JavaScript prompt. \`node file.js\` runs a file |
| \`python\` | A Python prompt. \`python file.py\` runs a file |
| \`open notes.md\` | Open a file in the editor |

JavaScript runs like Node: \`require\`, \`import\`, and the \`fs\`, \`path\`, \`os\` and \`crypto\` modules work, and \`fs\` can change
your project files. Python is the standard library only: packages such as numpy are not available.

## Two editors at once

Press **Ctrl+\\\\** to split the editor. Open the same file on both sides, or keep a file on one side and its Markdown
preview or live preview on the other.

## Find things

- **Ctrl+P** finds a file by name.
- **Ctrl+Shift+F** finds text in all files.
- **Ctrl+G** jumps to a line.

## Compare

**Ctrl+Shift+D** shows what you changed since the last save, side by side.

## Preview

- **Markdown**: Ctrl+Shift+V shows a Markdown file as a page.
- **Live preview**: Ctrl+K V runs an HTML page next to your code. The page can load the CSS, scripts and images in
  your project, and it updates when you change them.

## What is in this project

| File | What it is |
| --- | --- |
| \`hello.js\` | A short Node-style script |
| \`hello.py\` | A short Python script |
| \`sandbox/\` | A small web page: snow, and penguins that appear where you click |
| \`notes.md\` | A page to scribble on |

Delete anything you like. You can get this project back any time with the "demo" command in the palette.
`,"../welcome/hello.js":`// Run this file: press F5, or type \`run hello.js\` in the terminal.
// It runs like Node: console.log, require, fs and path all work.
const fs = require("fs");
const path = require("path");

const penguins = ["Emperor", "King", "Adelie", "Gentoo", "Chinstrap"];

console.log("Hello from Penguin Code!");
console.log(\`Today is \${new Date().toDateString()}.\`);
console.table(penguins.map((name, index) => ({id: index + 1, name, letters: name.length})));

// fs changes your project: look for hello-js.txt in the explorer after the run.
const report = path.join(__dirname, "hello-js.txt");
fs.writeFileSync(report, \`\${penguins.length} penguin species, written by hello.js\\n\`);
console.log(\`Wrote \${path.basename(report)}: \${fs.readFileSync(report, "utf8").trim()}\`);

// Timers work too. The run ends when nothing is waiting any more.
setTimeout(() => console.log("Done. Now try changing the names above."), 300);
`,"../welcome/hello.py":`# Run this file: press F5, or type \`run hello.py\` in the terminal.
# Only the Python standard library is available here (no numpy, no pip).
import statistics
from datetime import date

PENGUINS = {"Emperor": 115, "King": 95, "Adelie": 46, "Gentoo": 80, "Chinstrap": 72}  # name: height in cm

print("Hello from Penguin Code!")
print(f"Today is {date.today():%A, %d %B %Y}.")

for name, height in sorted(PENGUINS.items(), key=lambda item: -item[1]):
    print(f"{name:<10} {height:>4} cm  {'#' * (height // 5)}")

print(f"Average height: {statistics.mean(PENGUINS.values()):.1f} cm")

# Files you write show up in the explorer: look for hello-py.txt after the run.
with open("hello-py.txt", "w", encoding="utf-8") as report:
    report.write(f"{len(PENGUINS)} penguin species, written by hello.py\\n")
print("Wrote hello-py.txt")
`,"../welcome/notes.md":'# Notes\n\nA scratch page. Press **Ctrl+Shift+V** to see it as a page, and edit it while the preview is open.\n\n## Things I want to try\n\n- [ ] Open a file with **Ctrl+P**\n- [ ] Search every file for "penguin" with **Ctrl+Shift+F**\n- [ ] Split the editor with **Ctrl+\\\\** and open `sandbox/style.css` next to `sandbox/index.html`\n- [ ] Change a line, then press **Ctrl+Shift+D** to see the diff\n- [ ] Run `hello.py` and `hello.js` and compare the output\n\n## Markdown cheat sheet\n\n| You type | You get |\n| --- | --- |\n| `**bold**` | **bold** |\n| `*italic*` | *italic* |\n| `` `code` `` | `code` |\n| `[text](https://example.com)` | a link |\n| `- item` | a bullet |\n\n```js\n// code blocks get syntax colours\nconst greeting = "Hello, ice!";\nconsole.log(greeting);\n```\n\n> A quote looks like this.\n',"../welcome/sandbox/app.js":`// Drifting snow, and a penguin wherever you click. Change SNOWFLAKES or WIND to feel the difference.
const SNOWFLAKES = 140;
const WIND = 0.35;
const GROUND = 0.88; // where the ice starts, as a fraction of the height

const canvas = document.getElementById("scene");
const ctx = canvas.getContext("2d");
const count = document.getElementById("count");
const penguins = [];
let flakes = [];

function resize() {
  canvas.width = canvas.clientWidth;
  canvas.height = canvas.clientHeight;
  flakes = Array.from({length: SNOWFLAKES}, () => ({x: Math.random() * canvas.width, y: Math.random() * canvas.height, r: 1 + Math.random() * 2.5}));
}

function drawPenguin(p, time) {
  const waddle = Math.sin(time / 180 + p.phase) * 0.15;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(waddle);
  ctx.fillStyle = "#101820";
  ctx.beginPath(); ctx.ellipse(0, -p.size, p.size * 0.55, p.size, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f4f7fa";
  ctx.beginPath(); ctx.ellipse(0, -p.size * 0.85, p.size * 0.36, p.size * 0.7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f2a33a";
  ctx.beginPath(); ctx.moveTo(-p.size * 0.15, -p.size * 1.5); ctx.lineTo(p.size * 0.15, -p.size * 1.5); ctx.lineTo(0, -p.size * 1.3); ctx.fill();
  ctx.fillRect(-p.size * 0.4, -p.size * 0.06, p.size * 0.3, p.size * 0.08);
  ctx.fillRect(p.size * 0.1, -p.size * 0.06, p.size * 0.3, p.size * 0.08);
  ctx.restore();
}

function frame(time) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#dbe9f6";
  ctx.fillRect(0, canvas.height * GROUND, canvas.width, canvas.height);
  for (const p of penguins) drawPenguin(p, time);
  ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
  for (const f of flakes) {
    f.y = (f.y + f.r * 0.4) % canvas.height;
    f.x = (f.x + WIND * f.r + canvas.width) % canvas.width;
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
  }
  requestAnimationFrame(frame);
}

canvas.addEventListener("click", event => {
  const box = canvas.getBoundingClientRect();
  const y = Math.max(event.clientY - box.top, canvas.height * GROUND);
  penguins.push({x: event.clientX - box.left, y, size: 14 + y / canvas.height * 22, phase: Math.random() * 6});
  count.textContent = penguins.length;
});

window.addEventListener("resize", resize);
resize();
requestAnimationFrame(frame);
`,"../welcome/sandbox/index.html":`<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Snow Globe</title>
    <link rel="stylesheet" href="style.css" />
  </head>
  <body>
    <canvas id="scene"></canvas>
    <p class="hint">Click anywhere to add a penguin. <span id="count">0</span> so far.</p>
    <script src="app.js"><\/script>
  </body>
</html>
`,"../welcome/sandbox/style.css":`/* Try changing --sky-top and --sky-bottom, and watch the preview. */
:root {
  --sky-top: #0b1d3a;
  --sky-bottom: #3d6c9e;
  --text: #e8f1fb;
}

html,
body {
  height: 100%;
  margin: 0;
  overflow: hidden;
  background: linear-gradient(var(--sky-top), var(--sky-bottom));
  font-family: system-ui, sans-serif;
}

canvas {
  display: block;
  width: 100%;
  height: 100%;
  cursor: pointer;
}

.hint {
  position: fixed;
  top: 12px;
  left: 0;
  right: 0;
  margin: 0;
  text-align: center;
  color: var(--text);
  opacity: 0.85;
  pointer-events: none;
}
`}),t=Object.assign({});export{t as binary,e as text};