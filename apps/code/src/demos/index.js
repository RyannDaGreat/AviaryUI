/*
 * The demo projects. Each demo is a folder next to this file; its files load only when the demo opens, as one chunk per
 * demo (_bundles/<id>.js holds the glob of that folder). To add a demo: add the folder, a _bundles/<id>.js (copy one),
 * an entry in BUNDLES and an entry in DEMOS.
 */

/**
 * @typedef {Object} Demo
 * @property {string} id - Folder name, also the id in `?demo=<id>` links
 * @property {string} name - Title shown in menus
 * @property {string} summary - One short sentence
 * @property {string} icon - Iconify name from the mdi set
 * @property {string[]} tags - Short labels (languages, topics)
 * @property {string[]} open - Paths to open as editor tabs at start; the first one is focused
 * @property {string} preview - Path of an HTML page for the live preview, or ""
 * @property {string} markdown - Path of a Markdown file for the Markdown preview, or ""
 * @property {string} run - Terminal command to suggest (for example "run analyze.py"), or ""
 */

/** @type {Demo[]} */
export const DEMOS = [
  {
    id: "welcome", name: "Welcome", summary: "A short tour of Penguin Code, with scripts and a page to play with.", icon: "mdi:hand-wave",
    tags: ["Tour", "JavaScript", "Python", "HTML"],
    open: ["/README.md", "/hello.js", "/hello.py", "/sandbox/index.html"], preview: "", markdown: "/README.md", run: "run hello.js",
  },
  {
    id: "penguin-dash", name: "Penguin Dash", summary: "An endless-runner game drawn on a canvas, in plain JavaScript.", icon: "mdi:gamepad-variant",
    tags: ["Canvas", "JavaScript", "Game"],
    open: ["/src/game.js", "/README.md", "/src/player.js", "/index.html"], preview: "/index.html", markdown: "", run: "",
  },
  {
    id: "field-notes", name: "Field Notes", summary: "A static website with Markdown posts and a hand-written converter.", icon: "mdi:book-open-page-variant",
    tags: ["HTML", "CSS", "Markdown", "JavaScript"],
    open: ["/index.html", "/css/site.css", "/js/site.js", "/posts/arrival.md"], preview: "/index.html", markdown: "", run: "",
  },
  {
    id: "krill-census", name: "Krill Census", summary: "Clean and analyse survey data, in Python and TypeScript.", icon: "mdi:chart-bar",
    tags: ["Python", "TypeScript", "CSV", "Data"],
    open: ["/README.md", "/analyze.py", "/analyze.ts", "/data/surveys.csv"], preview: "", markdown: "/README.md", run: "run analyze.py",
  },
  {
    id: "language-tour", name: "Language Tour", summary: "The same small program in 40 languages, to see the syntax colours.", icon: "mdi:translate",
    tags: ["40 languages", "Syntax"],
    open: ["/README.md", "/rust/colony.rs", "/python/colony.py", "/typescript/colony.ts"], preview: "", markdown: "/README.md", run: "",
  },
];

const BUNDLES = {
  "welcome": () => import("./_bundles/welcome.js"),
  "penguin-dash": () => import("./_bundles/penguin-dash.js"),
  "field-notes": () => import("./_bundles/field-notes.js"),
  "krill-census": () => import("./_bundles/krill-census.js"),
  "language-tour": () => import("./_bundles/language-tour.js"),
};

/**
 * Pure function. The project path of a glob key: the demo folder becomes the root "/".
 *
 * @param {string} key - Glob key, relative to the _bundles folder
 * @param {string} id - Demo id
 * @returns {string}
 *
 * @example projectPath("../welcome/sandbox/app.js", "welcome") // "/sandbox/app.js"
 * @example projectPath("../krill-census/README.md", "krill-census") // "/README.md"
 */
export function projectPath(key, id) {
  const prefix = `../${id}/`;
  if (!key.startsWith(prefix)) throw new Error(`Demo "${id}": unexpected file ${key}`);
  return "/" + key.slice(prefix.length);
}

/**
 * Command. Fetch a binary demo file (its bundled URL) as bytes. Throws if the request fails.
 *
 * @param {string} url
 * @returns {Promise<Uint8Array>}
 */
async function fetchBytes(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load demo file ${url}: HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * Query (loads the demo's chunk and its binary files). The files of a demo, with the demo folder as the root "/".
 *
 * @param {string} id - Demo id from DEMOS
 * @returns {Promise<Record<string, string | Uint8Array>>} Path to text, or to bytes for binary files
 *
 * @example await loadDemo("welcome") // {"/README.md": "# Welcome to Penguin Code...", "/hello.js": "...", ...}
 */
export async function loadDemo(id) {
  const load = BUNDLES[id];
  if (!load) throw new Error(`No demo "${id}"`);
  const {text, binary} = await load();
  const files = {};
  for (const [key, content] of Object.entries(text)) files[projectPath(key, id)] = content;
  const urls = Object.entries(binary);
  const bytes = await Promise.all(urls.map(([, url]) => fetchBytes(url)));
  urls.forEach(([key], index) => { files[projectPath(key, id)] = bytes[index]; });
  return files;
}
