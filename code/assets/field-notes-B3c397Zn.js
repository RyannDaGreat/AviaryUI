var e=Object.assign({"../field-notes/README.md":'# Field Notes\n\nA small static website: the journal of a (fictional) summer at Halvorsen Station, a research station in Antarctica.\nIt is plain HTML, CSS and JavaScript, with no build step and no libraries. The site is open in the **live preview**;\nclick an entry to read it.\n\n## What is in here\n\n| Path | What it is |\n| --- | --- |\n| `index.html` | Home page: introduction, illustration, list of journal entries |\n| `post.html` | One entry. `post.html#arrival` shows `posts/arrival.md` |\n| `about.html` | About the station and the team |\n| `css/site.css` | All the styles. Colours, fonts and spacing are variables at the top; dark mode follows your system setting |\n| `js/site.js` | Loads `posts/index.json`, builds the entry list, and renders an entry with previous / next links |\n| `js/markdown.js` | A small Markdown-to-HTML converter, written by hand (about 100 lines) |\n| `posts/index.json` | The list of entries: slug, title, date, tag, summary |\n| `posts/*.md` | The entries, in Markdown |\n| `img/cape-ardent.svg` | The illustration, drawn as an SVG file |\n\n## The Markdown converter\n\n`js/markdown.js` handles the parts of Markdown these posts use:\n\n- `# headings` (they get ids, so `post.html#...` links to a section work)\n- paragraphs, `**bold**`, `*italic*` and `` `code` ``\n- `[links](about.html)` and `![images](img/cape-ardent.svg)`; an image on its own line becomes a figure with a caption\n- `-` and `1.` lists, `>` quotes, `---` rules and fenced code blocks\n\nAny HTML inside a post is escaped, so a post can never run a script.\n\n## Add an entry\n\n1. Create `posts/my-entry.md` and write it in Markdown.\n2. Add it to `posts/index.json`:\n\n   ```json\n   {"slug": "my-entry", "title": "My Entry", "date": "2026-03-01", "tag": "Notes", "summary": "One sentence."}\n   ```\n\n3. Save. The live preview reloads and the new entry appears at the top of the list.\n\n## Things to try\n\n- Change `--accent` in `css/site.css` and watch every link and highlight follow.\n- Switch your system to dark mode: the site has its own dark palette.\n- Open this file\'s Markdown preview and the live preview side by side, and edit a post.\n',"../field-notes/about.html":`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>About · Field Notes</title>
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="css/site.css">
</head>
<body class="page-about">
  <header class="site-header">
    <a class="brand" href="index.html">
      <svg class="mark" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="currentColor"/><ellipse cx="16" cy="19" rx="7" ry="9" fill="var(--bg)"/><circle cx="13" cy="11" r="1.6" fill="var(--bg)"/><circle cx="19" cy="11" r="1.6" fill="var(--bg)"/><path d="M14 14 h4 l-2 3z" fill="var(--warm)"/></svg>
      Field Notes
    </a>
    <nav>
      <a href="index.html" data-nav="journal">Journal</a>
      <a href="about.html" data-nav="about">About</a>
    </nav>
  </header>
  <main>
    <article class="prose">
      <p class="meta">About</p>
      <h1>About these notes</h1>
      <p>Halvorsen Station is a small summer station on Cape Ardent, on the coast of Antarctica. It opens in November and closes in
        March. Its main job is a long-running count of the Adélie penguin colony on the slope above the station, together with
        measurements of the sea ice in the bay.</p>
      <p>These notes were written during the 2025–26 season by the newest member of the team, mostly in the evenings, mostly in the
        kitchen. The station, the people and the numbers are made up; the way fieldwork feels is not.</p>
      <h2>The team</h2>
      <dl class="team">
        <dt>Maren</dt><dd>Station leader. Sixth season. Writes the condition code on the board every morning.</dd>
        <dt>Tomás</dt><dd>Seabird ecologist. Runs the census and times the foraging trips.</dd>
        <dt>Priya</dt><dd>Glaciologist. Measures how thick the sea ice is, and how fast it melts.</dd>
        <dt>Jun</dt><dd>Keeps the generators, the boats, the bread and the rest of us running.</dd>
      </dl>
      <h2>The station in numbers</h2>
      <ul class="facts">
        <li><strong>5</strong> people</li>
        <li><strong>143</strong> days open</li>
        <li><strong>24</strong> sub-colonies counted</li>
        <li><strong>−21 °C</strong> coldest reading</li>
      </ul>
      <p><a href="index.html">← Back to the journal</a></p>
    </article>
  </main>
  <footer class="site-footer">
    <p>Field Notes from Halvorsen Station, season 2025–26. A fictional journal, made as a demo.</p>
  </footer>
</body>
</html>
`,"../field-notes/css/site.css":`/* Field Notes: a quiet, readable journal. Light and dark follow your system setting (prefers-color-scheme). */

:root {
  /* colours: light */
  --bg: #fbfaf6;
  --surface: #ffffff;
  --text: #1e2328;
  --muted: #5d6770;
  --rule: #e4e0d6;
  --accent: #1c6e86;
  --accent-soft: #e3f0f3;
  --warm: #e0612f;
  --code-bg: #f1eee6;
  --shadow: 0 1px 2px rgb(30 35 40 / 6%), 0 4px 16px rgb(30 35 40 / 6%);

  /* type */
  --serif: Charter, "Bitstream Charter", "Sitka Text", Cambria, Georgia, serif;
  --sans: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --mono: ui-monospace, "Cascadia Code", "JetBrains Mono", Menlo, Consolas, monospace;
  --text-size: 1.125rem;
  --line: 1.7;
  --measure: 40rem;      /* about 70 characters per line: comfortable reading */
  --wide: 64rem;

  /* spacing scale */
  --s1: 0.25rem;
  --s2: 0.5rem;
  --s3: 1rem;
  --s4: 1.5rem;
  --s5: 2.5rem;
  --s6: 4rem;
  --radius: 0.75rem;
  --border: 1px;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: #11161b;
    --surface: #171e25;
    --text: #e8e4da;
    --muted: #9aa6b0;
    --rule: #28323c;
    --accent: #7cc7d9;
    --accent-soft: #19303a;
    --warm: #f08a5d;
    --code-bg: #1c252e;
    --shadow: 0 1px 2px rgb(0 0 0 / 30%), 0 4px 16px rgb(0 0 0 / 25%);
  }
}

* { box-sizing: border-box; }

html { color-scheme: light dark; }

body {
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font: var(--text-size) / var(--line) var(--serif);
  -webkit-font-smoothing: antialiased;
}

a { color: var(--accent); text-underline-offset: 0.2em; }
a:hover { text-decoration-thickness: 2px; }

/* ---------------------------------------------------------------- header and footer */

.site-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s3);
  max-width: var(--wide);
  margin: 0 auto;
  padding: var(--s4) var(--s4) var(--s3);
  font-family: var(--sans);
}

.brand {
  display: flex;
  align-items: center;
  gap: var(--s2);
  color: var(--text);
  font-weight: 700;
  letter-spacing: -0.01em;
  text-decoration: none;
}

.mark { width: 1.75rem; height: 1.75rem; color: var(--text); }

.site-header nav { display: flex; gap: var(--s1); }

.site-header nav a {
  padding: var(--s1) var(--s3);
  border-radius: 999px;
  color: var(--muted);
  font-size: 0.95rem;
  text-decoration: none;
}

.site-header nav a:hover { color: var(--text); background: var(--accent-soft); }
.page-journal [data-nav="journal"], .page-about [data-nav="about"] { color: var(--text); background: var(--accent-soft); }

.site-footer {
  max-width: var(--wide);
  margin: var(--s6) auto 0;
  padding: var(--s4);
  border-top: var(--border) solid var(--rule);
  color: var(--muted);
  font: 0.85rem / 1.5 var(--sans);
}

main { max-width: var(--wide); margin: 0 auto; padding: 0 var(--s4); }

/* ---------------------------------------------------------------- home page */

.hero { padding: var(--s5) 0 var(--s4); }

.kicker, .meta {
  margin: 0 0 var(--s2);
  color: var(--muted);
  font: 600 0.8rem / 1.4 var(--sans);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.hero h1 {
  max-width: 18em;
  margin: 0 0 var(--s3);
  font: 800 clamp(2rem, 5vw, 3.25rem) / 1.1 var(--sans);
  letter-spacing: -0.025em;
}

.lede { max-width: var(--measure); margin: 0; color: var(--muted); font-size: 1.25rem; }

.hero-art { margin: var(--s5) 0 0; }

.hero-art img, .prose figure img {
  display: block;
  width: 100%;
  height: auto;
  border-radius: var(--radius);
  box-shadow: var(--shadow);
}

.section-title {
  margin: var(--s5) 0 var(--s3);
  font: 700 0.85rem / 1 var(--sans);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--muted);
}

.cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(18rem, 1fr));
  gap: var(--s3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.card a {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: var(--s4);
  border: var(--border) solid var(--rule);
  border-radius: var(--radius);
  background: var(--surface);
  color: inherit;
  text-decoration: none;
  transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
}

.card a:hover { transform: translateY(-2px); border-color: var(--accent); box-shadow: var(--shadow); }

.card h2 { margin: 0 0 var(--s2); font: 700 1.3rem / 1.25 var(--sans); letter-spacing: -0.01em; }
.card p { flex: 1; margin: 0 0 var(--s3); color: var(--muted); font-size: 1rem; line-height: 1.55; }
.card .more { color: var(--accent); font: 600 0.9rem / 1 var(--sans); }

.loading { color: var(--muted); font-family: var(--sans); list-style: none; }
.error { color: var(--warm); font-family: var(--sans); }

/* ---------------------------------------------------------------- articles */

.prose { max-width: var(--measure); margin: 0 auto; padding-top: var(--s5); }

.prose h1 {
  margin: 0 0 var(--s4);
  font: 800 clamp(1.9rem, 4.5vw, 2.6rem) / 1.15 var(--sans);
  letter-spacing: -0.02em;
}

.prose h2 { margin: var(--s5) 0 var(--s2); font: 700 1.35rem / 1.3 var(--sans); letter-spacing: -0.01em; }
.prose h3 { margin: var(--s4) 0 var(--s2); font: 700 1.1rem / 1.3 var(--sans); }
.prose p, .prose ul, .prose ol { margin: 0 0 var(--s3); }
.prose li { margin-bottom: var(--s1); }
.prose li::marker { color: var(--accent); }

.prose blockquote {
  margin: var(--s4) 0;
  padding: var(--s1) 0 var(--s1) var(--s4);
  border-left: 3px solid var(--accent);
  color: var(--muted);
  font-size: 1.2rem;
  font-style: italic;
}

.prose blockquote p { margin: 0; }

.prose code {
  padding: 0.1em 0.35em;
  border-radius: 0.3em;
  background: var(--code-bg);
  font: 0.88em var(--mono);
}

.prose pre {
  overflow-x: auto;
  margin: var(--s4) 0;
  padding: var(--s3) var(--s4);
  border: var(--border) solid var(--rule);
  border-radius: var(--radius);
  background: var(--code-bg);
  line-height: 1.5;
}

.prose pre code { padding: 0; background: none; font-size: 0.85rem; }

.prose figure { margin: var(--s5) calc(-1 * var(--s4)); }

.prose figcaption {
  margin-top: var(--s2);
  padding: 0 var(--s4);
  color: var(--muted);
  font: 0.85rem / 1.4 var(--sans);
  text-align: center;
}

.prose hr { margin: var(--s5) 0; border: 0; border-top: var(--border) solid var(--rule); }

.pager {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--s3);
  margin-top: var(--s6);
  padding-top: var(--s4);
  border-top: var(--border) solid var(--rule);
  font-family: var(--sans);
}

.pager a { display: flex; flex-direction: column; gap: var(--s1); font-weight: 600; text-decoration: none; line-height: 1.3; }
.pager a span { color: var(--muted); font-size: 0.8rem; font-weight: 500; }
.pager .next { text-align: right; }

/* ---------------------------------------------------------------- about page */

.team { display: grid; grid-template-columns: max-content 1fr; gap: var(--s2) var(--s4); margin: 0 0 var(--s4); }
.team dt { font: 700 1rem / var(--line) var(--sans); }
.team dd { margin: 0; color: var(--muted); }

.facts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
  gap: var(--s3);
  padding: 0;
  list-style: none;
}

.facts li {
  padding: var(--s3);
  border: var(--border) solid var(--rule);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--muted);
  font: 0.9rem / 1.3 var(--sans);
}

.facts strong { display: block; color: var(--text); font-size: 1.6rem; letter-spacing: -0.02em; }

@media (max-width: 40rem) {
  :root { --text-size: 1.05rem; }
  .prose figure { margin-inline: 0; }
}
`,"../field-notes/img/cape-ardent.svg":`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 520" role="img" aria-labelledby="title">
  <title id="title">Halvorsen Station on Cape Ardent: two huts and a radio mast on the shore, a penguin colony on the slope behind, sea ice and mountains beyond.</title>
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#7fb2db"/><stop offset="0.55" stop-color="#cfe0ee"/><stop offset="1" stop-color="#f6e1cf"/>
    </linearGradient>
    <radialGradient id="sun" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#fff6e0"/><stop offset="0.25" stop-color="#ffe9c2" stop-opacity="0.9"/><stop offset="1" stop-color="#ffe9c2" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="ice" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#e3eef7"/><stop offset="1" stop-color="#c3d9ea"/>
    </linearGradient>
    <linearGradient id="rock" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#6d5e55"/><stop offset="1" stop-color="#4a3f3a"/>
    </linearGradient>
    <linearGradient id="snow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dfe9f3"/>
    </linearGradient>
  </defs>

  <rect width="1200" height="520" fill="url(#sky)"/>
  <circle cx="960" cy="215" r="120" fill="url(#sun)"/>
  <circle cx="960" cy="215" r="22" fill="#fff8e8"/>

  <!-- distant mountains -->
  <path d="M520 270 L600 205 L640 228 L705 170 L760 222 L820 196 L900 262 L980 236 L1050 190 L1120 240 L1200 214 L1200 290 L520 290Z" fill="#a9bfd6"/>
  <path d="M686 188 L705 170 L726 192 L714 188 L705 196Z M1036 203 L1050 190 L1068 210 L1052 206Z M590 214 L600 205 L612 214 L601 218Z" fill="#f3f7fb"/>

  <!-- sea ice with open leads -->
  <rect x="0" y="282" width="1200" height="120" fill="url(#ice)"/>
  <path d="M640 318 q120 -6 260 2 t300 -4 v8 q-150 6 -300 2 t-260 0z" fill="#5f8fb5" opacity="0.8"/>
  <path d="M560 352 q90 4 200 -2 t240 4 v5 q-120 2 -240 -2 t-200 2z" fill="#6f9cc0" opacity="0.6"/>
  <path d="M633.043157078291 313.3943378764209 l78 1 l30 1" stroke="#9cc1dc" stroke-width="1.5" fill="none"/><path d="M930.1856012192977 356.86253654742035 l62 2 l49 -0" stroke="#9cc1dc" stroke-width="1.5" fill="none"/><path d="M900.4907396843242 323.8008284790468 l89 -2 l37 3" stroke="#9cc1dc" stroke-width="1.5" fill="none"/><path d="M1135.990512299823 302.7949608370654 l39 -0 l22 2" stroke="#9cc1dc" stroke-width="1.5" fill="none"/><path d="M1066.4963908387208 317.3765571799006 l76 0 l55 -0" stroke="#9cc1dc" stroke-width="1.5" fill="none"/><path d="M645.1104991808882 307.0675342847021 l72 1 l43 1" stroke="#9cc1dc" stroke-width="1.5" fill="none"/><path d="M742.0042762201413 348.96758154720186 l80 3 l39 2" stroke="#9cc1dc" stroke-width="1.5" fill="none"/><path d="M666.6285641551231 334.896009819748 l34 1 l46 4" stroke="#9cc1dc" stroke-width="1.5" fill="none"/><path d="M936.9589466664486 322.34385256354386 l79 -1 l35 2" stroke="#9cc1dc" stroke-width="1.5" fill="none"/><path d="M883.1692347686392 303.7673384983994 l31 -0 l27 -1" stroke="#9cc1dc" stroke-width="1.5" fill="none"/><path d="M595.1646902800773 312.3575227691596 l34 2 l25 -1" stroke="#9cc1dc" stroke-width="1.5" fill="none"/><path d="M961.4359841772537 325.6555383401642 l53 2 l23 1" stroke="#9cc1dc" stroke-width="1.5" fill="none"/><path d="M745.346830522307 335.1337118104583 l63 2 l53 3" stroke="#9cc1dc" stroke-width="1.5" fill="none"/><path d="M827.3787820587575 317.98601981182094 l47 -1 l34 3" stroke="#9cc1dc" stroke-width="1.5" fill="none"/>

  <!-- the cape -->
  <polygon points="0,520 0,278.5 0,278.5 10,276.1 20,273.4 30,270.3 40,266.9 50,262.9 60,258.5 70,253.6 80,248.3 90,242.6 100,236.7 110,230.6 120,224.6 130,218.8 140,213.3 150,208.2 160,203.7 170,199.9 180,196.7 190,194.3 200,192.6 210,191.7 220,191.3 230,191.5 240,192.0 250,192.9 260,194.1 270,195.3 280,196.6 290,197.9 300,199.1 310,200.3 320,201.5 330,202.7 340,204.0 350,205.6 360,207.4 370,209.7 380,212.4 390,215.6 400,219.3 410,223.7 420,228.5 430,233.8 440,239.6 450,245.6 460,251.7 470,257.9 480,264.0 490,269.7 500,275.2 510,280.1 520,284.5 530,288.3 540,291.5 550,294.1 560,296.3 570,298.0 580,299.4 590,300.6 600,301.8 610,302.9 620,304.2 630,305.7 640,307.5 650,309.5 660,311.8 670,314.3 680,317.0 690,319.7 700,322.4 710,325.0 720,327.3 730,329.3 740,330.8 750,331.9 760,520" fill="url(#rock)"/>
  <ellipse cx="60" cy="273" rx="25" ry="5" fill="#f4f7fb" opacity="0.9"/><ellipse cx="150" cy="222" rx="32" ry="4" fill="#f4f7fb" opacity="0.9"/><ellipse cx="230" cy="205" rx="30" ry="5" fill="#f4f7fb" opacity="0.9"/><ellipse cx="330" cy="217" rx="19" ry="6" fill="#f4f7fb" opacity="0.9"/><ellipse cx="520" cy="298" rx="19" ry="6" fill="#f4f7fb" opacity="0.9"/><ellipse cx="600" cy="316" rx="20" ry="4" fill="#f4f7fb" opacity="0.9"/><ellipse cx="690" cy="334" rx="27" ry="7" fill="#f4f7fb" opacity="0.9"/>
  <!-- the lookout on the hilltop -->
  <g transform="translate(262 186)">
    <rect x="-12" y="-14" width="24" height="14" fill="#d9542b"/><path d="M-15 -14 L0 -24 L15 -14Z" fill="#8f2f17"/>
    <rect x="-3" y="-9" width="6" height="9" fill="#5a2312"/>
  </g>

  <!-- colony -->
  <g>
    <g transform="translate(194.4 208.2) scale(0.83)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(176.1 214.7) scale(0.86)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(183.1 226.3) scale(0.90)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(209.8 209.7) scale(0.84)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(207.1 213.9) scale(0.85)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(180.7 226.0) scale(0.90)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(218.1 218.9) scale(0.87)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(168.4 231.9) scale(0.92)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(176.1 240.0) scale(0.95)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(172.3 236.7) scale(0.94)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(212.8 214.4) scale(0.86)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(147.0 232.8) scale(0.93)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(209.3 202.1) scale(0.81)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(202.3 202.9) scale(0.81)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(184.0 216.6) scale(0.86)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(195.0 203.4) scale(0.81)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(194.9 205.3) scale(0.82)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(180.0 218.5) scale(0.87)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(232.3 222.9) scale(0.89)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(188.4 208.3) scale(0.83)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(179.7 218.6) scale(0.87)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(204.0 204.8) scale(0.82)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(227.8 217.1) scale(0.87)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(113.3 255.0) scale(1.01)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(190.4 215.3) scale(0.86)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(186.2 213.2) scale(0.85)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(187.3 203.8) scale(0.81)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(166.4 245.3) scale(0.97)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(165.6 230.1) scale(0.92)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(177.4 206.5) scale(0.82)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(109.1 272.0) scale(1.08)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(167.3 235.3) scale(0.94)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(178.3 211.6) scale(0.84)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(204.8 229.4) scale(0.91)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(135.8 236.1) scale(0.94)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(170.8 216.0) scale(0.86)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(208.4 232.2) scale(0.92)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(110.2 269.1) scale(1.07)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(277.8 212.9) scale(0.85)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(221.2 219.0) scale(0.87)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(256.1 202.7) scale(0.81)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(265.0 213.3) scale(0.85)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(257.7 238.1) scale(0.95)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(299.9 224.1) scale(0.89)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(331.4 247.2) scale(0.98)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(230.2 213.3) scale(0.85)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(263.4 210.0) scale(0.84)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(278.3 212.1) scale(0.85)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(220.3 231.2) scale(0.92)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(220.8 217.5) scale(0.87)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(233.3 202.8) scale(0.81)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(221.8 224.4) scale(0.89)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(298.3 235.4) scale(0.94)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(235.6 217.9) scale(0.87)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(279.9 217.2) scale(0.87)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(301.3 237.7) scale(0.94)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(285.7 220.6) scale(0.88)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(255.4 237.5) scale(0.94)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(257.5 206.6) scale(0.83)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(244.3 206.1) scale(0.82)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(299.0 212.5) scale(0.85)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(233.5 231.0) scale(0.92)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(297.8 220.1) scale(0.88)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(255.3 222.4) scale(0.89)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(263.0 239.3) scale(0.95)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(263.2 227.1) scale(0.90)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(200.3 217.1) scale(0.87)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(249.9 234.1) scale(0.93)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(268.2 212.6) scale(0.85)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(244.1 211.5) scale(0.84)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(262.1 212.2) scale(0.85)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(294.5 222.3) scale(0.89)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(298.8 220.4) scale(0.88)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(301.9 224.7) scale(0.90)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(211.2 215.6) scale(0.86)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(231.8 234.4) scale(0.93)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(308.0 227.9) scale(0.91)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(339.7 212.7) scale(0.85)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(324.6 210.2) scale(0.84)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(346.1 243.3) scale(0.97)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(353.8 241.8) scale(0.96)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(366.0 237.9) scale(0.95)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(325.6 231.2) scale(0.92)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(367.9 247.0) scale(0.98)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(366.2 226.2) scale(0.90)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(360.6 226.1) scale(0.90)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(344.3 234.0) scale(0.93)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(309.3 237.1) scale(0.94)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(364.0 239.6) scale(0.95)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(325.3 229.3) scale(0.91)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(300.2 224.3) scale(0.89)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(337.0 231.9) scale(0.92)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(278.6 231.0) scale(0.92)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(348.5 246.7) scale(0.98)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(358.8 236.5) scale(0.94)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(332.8 246.9) scale(0.98)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(347.6 217.8) scale(0.87)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(328.1 227.3) scale(0.90)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(357.3 217.7) scale(0.87)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(348.5 238.8) scale(0.95)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(351.7 219.8) scale(0.88)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(285.8 232.5) scale(0.93)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(332.3 244.5) scale(0.97)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(327.8 247.2) scale(0.98)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(352.2 229.1) scale(0.91)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(403.0 247.1) scale(0.98)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(389.0 229.4) scale(0.91)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(336.9 228.0) scale(0.91)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(316.5 216.5) scale(0.86)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(337.7 223.8) scale(0.89)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(339.1 233.0) scale(0.93)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(334.9 228.1) scale(0.91)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(363.2 239.8) scale(0.95)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(342.6 231.9) scale(0.92)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(489.3 307.3) scale(1.21)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(449.6 290.3) scale(1.15)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(436.2 246.8) scale(0.98)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(432.5 272.8) scale(1.08)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(418.2 251.7) scale(1.00)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(433.6 278.5) scale(1.10)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(428.4 246.7) scale(0.98)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(401.7 263.0) scale(1.04)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(383.5 224.8) scale(0.90)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(402.7 230.6) scale(0.92)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(409.6 234.2) scale(0.93)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(394.7 260.9) scale(1.03)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(389.0 226.4) scale(0.90)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(385.0 254.5) scale(1.01)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(467.3 281.5) scale(1.11)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(441.1 261.1) scale(1.03)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(363.8 226.4) scale(0.90)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(400.5 232.5) scale(0.92)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(401.1 231.9) scale(0.92)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(416.8 241.0) scale(0.96)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(436.6 257.4) scale(1.02)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(425.4 250.9) scale(1.00)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(421.3 256.2) scale(1.02)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(398.5 233.5) scale(0.93)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(417.2 244.6) scale(0.97)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(424.1 239.2) scale(0.95)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(416.5 242.0) scale(0.96)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(387.3 240.7) scale(0.96)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(431.3 273.7) scale(1.08)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(415.1 250.5) scale(0.99)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(370.7 232.8) scale(0.93)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(421.5 256.6) scale(1.02)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(391.8 237.2) scale(0.94)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(351.7 245.5) scale(0.98)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(410.1 247.1) scale(0.98)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(384.4 234.9) scale(0.93)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(432.9 246.2) scale(0.98)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(424.6 267.1) scale(1.06)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(119.5 236.2) scale(0.94)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(135.5 255.7) scale(1.01)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(146.6 228.6) scale(0.91)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(91.8 258.7) scale(1.03)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(112.3 243.2) scale(0.97)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(147.8 234.2) scale(0.93)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(114.5 272.9) scale(1.08)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(186.2 223.9) scale(0.89)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(122.4 243.0) scale(0.97)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(187.5 216.4) scale(0.86)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(145.5 236.5) scale(0.94)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(120.2 251.6) scale(1.00)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(129.3 227.4) scale(0.91)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(149.4 226.5) scale(0.90)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(142.2 221.7) scale(0.88)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(134.0 225.4) scale(0.90)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(113.7 258.7) scale(1.03)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(137.8 242.5) scale(0.96)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(120.1 259.8) scale(1.03)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(81.9 288.6) scale(1.14)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(102.2 280.8) scale(1.11)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(134.8 229.8) scale(0.91)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(114.0 237.9) scale(0.95)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(83.2 286.3) scale(1.13)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(148.4 244.8) scale(0.97)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(97.1 277.3) scale(1.10)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(140.3 240.3) scale(0.95)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(144.3 250.7) scale(1.00)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(136.4 245.4) scale(0.97)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(74.2 293.4) scale(1.16)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(103.6 251.2) scale(1.00)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(83.5 255.5) scale(1.01)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(136.5 227.1) scale(0.90)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(138.3 254.0) scale(1.01)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(85.9 276.8) scale(1.10)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(106.9 266.4) scale(1.06)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(117.9 264.2) scale(1.05)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(120.1 261.0) scale(1.03)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(447.8 277.3) scale(1.10)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(479.4 274.1) scale(1.09)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(478.4 273.8) scale(1.08)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(460.2 270.0) scale(1.07)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(477.7 298.7) scale(1.18)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(462.5 298.4) scale(1.18)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(454.5 274.5) scale(1.09)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(481.0 298.5) scale(1.18)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(483.8 298.6) scale(1.18)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(444.2 253.0) scale(1.00)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(492.0 307.1) scale(1.21)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(495.9 292.6) scale(1.16)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(476.2 272.0) scale(1.08)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(478.3 281.2) scale(1.11)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(461.2 286.2) scale(1.13)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(444.8 261.5) scale(1.04)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(451.1 272.0) scale(1.08)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(477.0 274.7) scale(1.09)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(493.6 316.9) scale(1.25)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(469.3 301.0) scale(1.19)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(508.6 318.6) scale(1.26)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(483.2 310.6) scale(1.23)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(460.5 268.0) scale(1.06)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(486.4 311.6) scale(1.23)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(488.4 282.2) scale(1.12)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(513.3 309.5) scale(1.22)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(493.3 310.7) scale(1.23)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(475.9 288.9) scale(1.14)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(510.7 297.2) scale(1.17)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(453.6 289.9) scale(1.15)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(474.2 268.6) scale(1.06)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(480.5 290.9) scale(1.15)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(459.0 264.5) scale(1.05)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(486.7 288.9) scale(1.14)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(459.9 259.7) scale(1.03)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(525.6 323.2) scale(1.27)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(487.0 311.2) scale(1.23)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
    <g transform="translate(468.9 292.3) scale(1.15)"><ellipse rx="2.4" ry="4" fill="#1d2430"/><ellipse cx="0.8" cy="0.8" rx="1.3" ry="2.6" fill="#f7f7f2"/></g>
  </g>

  <!-- foreground snow -->
  <path d="M0 430 Q300 392 620 420 T1200 410 V520 H0Z" fill="url(#snow)"/>

  <!-- station -->
  <g transform="translate(790 406)">
    <line x1="150" y1="0" x2="150" y2="-150" stroke="#55606e" stroke-width="3"/>
    <line x1="150" y1="-150" x2="110" y2="0" stroke="#55606e" stroke-width="1"/>
    <line x1="150" y1="-150" x2="190" y2="0" stroke="#55606e" stroke-width="1"/>
    <circle cx="150" cy="-150" r="4" fill="#d9542b"/>
    <g>
      <rect x="-6" y="-8" width="4" height="12" fill="#55606e"/><rect x="120" y="-8" width="4" height="12" fill="#55606e"/>
      <rect x="-12" y="-62" width="142" height="56" rx="3" fill="#e0612f"/>
      <rect x="-12" y="-62" width="142" height="8" fill="#b94a20"/>
      <rect x="4" y="-44" width="22" height="16" fill="#cfe4f5" stroke="#8f2f17" stroke-width="2"/>
      <rect x="36" y="-44" width="22" height="16" fill="#cfe4f5" stroke="#8f2f17" stroke-width="2"/>
      <rect x="68" y="-44" width="22" height="16" fill="#fff2c6" stroke="#8f2f17" stroke-width="2"/>
      <rect x="100" y="-48" width="18" height="40" fill="#8f2f17"/>
      <path d="M-14 -62 h146 v-6 q-73 -10 -146 0z" fill="#ffffff"/>
    </g>
    <g transform="translate(210 0)">
      <rect x="0" y="-36" width="70" height="34" fill="#f2c14e"/>
      <rect x="0" y="-36" width="70" height="6" fill="#c99a2e"/>
      <rect x="26" y="-26" width="18" height="24" fill="#8a6a1e"/>
      <path d="M-2 -36 h74 v-4 q-37 -6 -74 0z" fill="#ffffff"/>
    </g>
    <g fill="#3c6e91">
      <rect x="300" y="-16" width="11" height="16" rx="2"/><rect x="314" y="-16" width="11" height="16" rx="2"/><rect x="307" y="-30" width="11" height="14" rx="2"/>
    </g>
    <path d="M128 -20 L210 -20" stroke="#55606e" stroke-width="1.5"/>
  </g>

  <!-- foreground penguins -->
  <g transform="translate(230 470) scale(1.25 1.25)">
      <ellipse cx="0" cy="-2" rx="16" ry="4" fill="#000" opacity="0.15"/>
      <ellipse cx="-6" cy="-3" rx="6" ry="2.5" fill="#f08a4b"/><ellipse cx="6" cy="-3" rx="6" ry="2.5" fill="#f08a4b"/>
      <ellipse cx="0" cy="-34" rx="17" ry="32" fill="#1d2430"/>
      <path d="M-14 -44 q-12 22 -6 40 q4 -18 8 -36z" fill="#121822"/>
      <ellipse cx="4" cy="-26" rx="11" ry="23" fill="#f7f7f2"/>
      <circle cx="4" cy="-58" r="13" fill="#1d2430"/>
      <circle cx="9" cy="-60" r="3.2" fill="#fff"/><circle cx="9.6" cy="-60" r="1.6" fill="#111"/>
      <path d="M15 -57 l10 3 l-10 3z" fill="#2a2a2a"/>
    </g>
  <g transform="translate(300 482) scale(-1.0 1.0)">
      <ellipse cx="0" cy="-2" rx="16" ry="4" fill="#000" opacity="0.15"/>
      <ellipse cx="-6" cy="-3" rx="6" ry="2.5" fill="#f08a4b"/><ellipse cx="6" cy="-3" rx="6" ry="2.5" fill="#f08a4b"/>
      <ellipse cx="0" cy="-34" rx="17" ry="32" fill="#1d2430"/>
      <path d="M-14 -44 q-12 22 -6 40 q4 -18 8 -36z" fill="#121822"/>
      <ellipse cx="4" cy="-26" rx="11" ry="23" fill="#f7f7f2"/>
      <circle cx="4" cy="-58" r="13" fill="#1d2430"/>
      <circle cx="9" cy="-60" r="3.2" fill="#fff"/><circle cx="9.6" cy="-60" r="1.6" fill="#111"/>
      <path d="M15 -57 l10 3 l-10 3z" fill="#2a2a2a"/>
    </g>
  <g transform="translate(1150 480) scale(-0.9 0.9)">
      <ellipse cx="0" cy="-2" rx="16" ry="4" fill="#000" opacity="0.15"/>
      <ellipse cx="-6" cy="-3" rx="6" ry="2.5" fill="#f08a4b"/><ellipse cx="6" cy="-3" rx="6" ry="2.5" fill="#f08a4b"/>
      <ellipse cx="0" cy="-34" rx="17" ry="32" fill="#1d2430"/>
      <path d="M-14 -44 q-12 22 -6 40 q4 -18 8 -36z" fill="#121822"/>
      <ellipse cx="4" cy="-26" rx="11" ry="23" fill="#f7f7f2"/>
      <circle cx="4" cy="-58" r="13" fill="#1d2430"/>
      <circle cx="9" cy="-60" r="3.2" fill="#fff"/><circle cx="9.6" cy="-60" r="1.6" fill="#111"/>
      <path d="M15 -57 l10 3 l-10 3z" fill="#2a2a2a"/>
    </g>
  <g transform="translate(700 478) scale(-1.1 1.1)">
      <ellipse cx="0" cy="-2" rx="16" ry="4" fill="#000" opacity="0.15"/>
      <ellipse cx="-6" cy="-3" rx="6" ry="2.5" fill="#f08a4b"/><ellipse cx="6" cy="-3" rx="6" ry="2.5" fill="#f08a4b"/>
      <ellipse cx="0" cy="-34" rx="17" ry="32" fill="#1d2430"/>
      <path d="M-14 -44 q-12 22 -6 40 q4 -18 8 -36z" fill="#121822"/>
      <ellipse cx="4" cy="-26" rx="11" ry="23" fill="#f7f7f2"/>
      <circle cx="4" cy="-58" r="13" fill="#1d2430"/>
      <circle cx="9" cy="-60" r="3.2" fill="#fff"/><circle cx="9.6" cy="-60" r="1.6" fill="#111"/>
      <path d="M15 -57 l10 3 l-10 3z" fill="#2a2a2a"/>
    </g>
</svg>
`,"../field-notes/index.html":`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Field Notes · A season at Halvorsen Station</title>
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="css/site.css">
</head>
<body class="page-journal">
  <header class="site-header">
    <a class="brand" href="index.html">
      <svg class="mark" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="currentColor"/><ellipse cx="16" cy="19" rx="7" ry="9" fill="var(--bg)"/><circle cx="13" cy="11" r="1.6" fill="var(--bg)"/><circle cx="19" cy="11" r="1.6" fill="var(--bg)"/><path d="M14 14 h4 l-2 3z" fill="var(--warm)"/></svg>
      Field Notes
    </a>
    <nav>
      <a href="index.html" data-nav="journal">Journal</a>
      <a href="about.html" data-nav="about">About</a>
    </nav>
  </header>
  <main>
    <section class="hero">
      <p class="kicker">Cape Ardent, Antarctica · November to March</p>
      <h1>Five months, five people, eleven thousand penguins.</h1>
      <p class="lede">Notes from one summer at a small research station: counting a penguin colony, waiting out the weather,
        and listening to the sea ice.</p>
      <figure class="hero-art">
        <img src="img/cape-ardent.svg" alt="Halvorsen Station on Cape Ardent, with the colony on the slope behind it">
      </figure>
    </section>
    <section aria-labelledby="entries">
      <h2 id="entries" class="section-title">Journal</h2>
      <ol id="posts" class="cards"><li class="loading">Loading entries…</li></ol>
    </section>
  </main>
  <footer class="site-footer">
    <p>Field Notes from Halvorsen Station, season 2025–26. A fictional journal, made as a demo.</p>
  </footer>
  <script type="module" src="js/site.js"><\/script>
</body>
</html>
`,"../field-notes/js/markdown.js":`// A small Markdown-to-HTML converter, written by hand for this site.
// Supports: # headings, paragraphs, **bold**, *italic*, \`code\`, [links](url), ![images](src), - and 1. lists,
// > blockquotes, \`\`\` fenced code blocks \`\`\`, and --- rules. Raw HTML in the source is escaped, never run.

const SAFE_URL = /^(https?:|mailto:|#|\\.{0,2}\\/|[\\w-]+(\\/|\\.|#|$))/i;   // relative paths and web links; no "javascript:"

/**
 * Pure function. Escapes the five characters that matter in HTML.
 *
 * @example escapeHtml('<b>"Hi" & bye</b>') // "&lt;b&gt;&quot;Hi&quot; &amp; bye&lt;/b&gt;"
 */
export function escapeHtml(text) {
  return text.replace(/[&<>"']/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
}

/**
 * Pure function. A URL that is safe to put in href or src, or "#" if it is not.
 *
 * @example safeUrl("img/hero.svg")          // "img/hero.svg"
 * @example safeUrl("javascript:alert(1)")   // "#"
 */
export function safeUrl(url) {
  return SAFE_URL.test(url.trim()) ? url.trim() : "#";
}

/**
 * Pure function. Converts inline Markdown (code, images, links, bold, italic) in one line or paragraph to HTML.
 *
 * @example renderInline("Read **this** and \`that\`")  // "Read <strong>this</strong> and <code>that</code>"
 * @example renderInline("[home](index.html)")        // '<a href="index.html">home</a>'
 */
export function renderInline(text) {
  const codes = [];
  // code spans first, so nothing inside them is treated as Markdown; \\u0000 never occurs in real text
  let html = escapeHtml(text).replace(/\`([^\`]+)\`/g, (_, code) => \`\\u0000\${codes.push(code) - 1}\\u0000\`);
  html = html
    .replace(/!\\[([^\\]]*)\\]\\(([^)\\s]+)\\)/g, (_, alt, src) => \`<img src="\${safeUrl(src)}" alt="\${alt}" loading="lazy">\`)
    .replace(/\\[([^\\]]+)\\]\\(([^)\\s]+)\\)/g, (_, label, href) => \`<a href="\${safeUrl(href)}">\${label}</a>\`)
    .replace(/\\*\\*([^*]+)\\*\\*/g, "<strong>$1</strong>")
    .replace(/(^|[^\\w*])\\*([^*\\s][^*]*)\\*/g, "$1<em>$2</em>")
    .replace(/(^|\\W)_([^_\\s][^_]*)_(?=\\W|$)/g, "$1<em>$2</em>")
    .replace(/ {2}\\n/g, "<br>\\n");
  return html.replace(/\\u0000(\\d+)\\u0000/g, (_, i) => \`<code>\${codes[i]}</code>\`);
}

/**
 * Pure function. Turns a heading's text into an id for links like post.html#section.
 *
 * @example slugify("The Weather Is the Boss!") // "the-weather-is-the-boss"
 */
export function slugify(text) {
  return text.toLowerCase().replace(/[^\\w\\s-]/g, "").trim().replace(/\\s+/g, "-");
}

const BLOCK_START = /^(#{1,6}\\s|\`\`\`|>|\\s*([-*+]|\\d+\\.)\\s|(-{3,}|\\*{3,})\\s*$)/;
const LIST_ITEM = /^\\s*([-*+]|\\d+\\.)\\s+(.*)$/;

/**
 * Pure function. Converts a Markdown document to HTML.
 *
 * @param {string} markdown
 * @returns {string} HTML
 *
 * @example markdownToHtml("# Hello\\n\\nA *short* note.") // '<h1 id="hello">Hello</h1>\\n<p>A <em>short</em> note.</p>'
 * @example markdownToHtml("- one\\n- two")               // "<ul><li>one</li><li>two</li></ul>"
 */
export function markdownToHtml(markdown) {
  const lines = markdown.replace(/\\r\\n?/g, "\\n").split("\\n");
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
    } else if (line.startsWith("\`\`\`")) {
      const lang = line.slice(3).trim();
      const code = [];
      for (i++; i < lines.length && !lines[i].startsWith("\`\`\`"); i++) code.push(lines[i]);
      i++;   // skip the closing fence
      const cls = lang ? \` class="language-\${escapeHtml(lang)}"\` : "";
      out.push(\`<pre><code\${cls}>\${escapeHtml(code.join("\\n"))}</code></pre>\`);
    } else if (/^#{1,6}\\s/.test(line)) {
      const level = line.match(/^#+/)[0].length;
      const text = line.slice(level).trim();
      out.push(\`<h\${level} id="\${slugify(text)}">\${renderInline(text)}</h\${level}>\`);
      i++;
    } else if (/^(-{3,}|\\*{3,})\\s*$/.test(line)) {
      out.push("<hr>");
      i++;
    } else if (line.startsWith(">")) {
      const quote = [];
      for (; i < lines.length && lines[i].startsWith(">"); i++) quote.push(lines[i].replace(/^>\\s?/, ""));
      out.push(\`<blockquote>\${markdownToHtml(quote.join("\\n"))}</blockquote>\`);
    } else if (LIST_ITEM.test(line)) {
      const ordered = /^\\s*\\d+\\./.test(line);
      const items = [];
      for (; i < lines.length && lines[i].trim(); i++) {
        const m = lines[i].match(LIST_ITEM);
        if (m) items.push(m[2]);
        else items[items.length - 1] += " " + lines[i].trim();   // a wrapped line continues the item above
      }
      const tag = ordered ? "ol" : "ul";
      out.push(\`<\${tag}>\${items.map((it) => \`<li>\${renderInline(it)}</li>\`).join("")}</\${tag}>\`);
    } else {
      const para = [];
      for (; i < lines.length && lines[i].trim() && !BLOCK_START.test(lines[i]); i++) para.push(lines[i]);
      const text = para.join("\\n");
      const lone = text.match(/^!\\[([^\\]]*)\\]\\(([^)\\s]+)\\)$/);   // an image on its own line becomes a figure with a caption
      out.push(lone
        ? \`<figure>\${renderInline(text)}<figcaption>\${escapeHtml(lone[1])}</figcaption></figure>\`
        : \`<p>\${renderInline(text)}</p>\`);
    }
  }
  return out.join("\\n");
}
`,"../field-notes/js/site.js":`// Fills in the pages: the post list on index.html and the article on post.html.
import {markdownToHtml} from "./markdown.js";

const WORDS_PER_MINUTE = 200;   // typical reading speed, for the "5 min read" labels
const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {day: "numeric", month: "long", year: "numeric"});

/**
 * Pure function. Reading time label for a text.
 *
 * @example readingTime("word ".repeat(900)) // "5 min read"
 */
export function readingTime(text) {
  const words = text.split(/\\s+/).filter(Boolean).length;
  return \`\${Math.max(1, Math.round(words / WORDS_PER_MINUTE))} min read\`;
}

/**
 * Pure function. "2025-11-04" -> "4 November 2025".
 *
 * @example formatDate("2025-11-04") // "4 November 2025"
 */
export function formatDate(iso) {
  return DATE_FORMAT.format(new Date(iso + "T12:00:00"));
}

/**
 * Query. Fetches a site file and fails loudly if it is missing.
 *
 * @param {string} path - Relative to the page, e.g. "posts/index.json"
 * @param {"json"|"text"} kind
 */
async function load(path, kind) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(\`Could not load \${path} (\${response.status})\`);
  return kind === "json" ? response.json() : response.text();
}

/**
 * Query. The slug of the post to show: post.html#first-light or post.html?slug=first-light.
 */
function currentSlug() {
  return location.hash.slice(1) || new URLSearchParams(location.search).get("slug") || "";
}

/**
 * Command. Renders the list of posts into #posts, newest first.
 */
async function renderIndex(target) {
  const posts = await load("posts/index.json", "json");
  target.innerHTML = posts
    .toSorted((a, b) => b.date.localeCompare(a.date))
    .map((p) => \`
      <li class="card">
        <a href="post.html#\${p.slug}">
          <span class="meta"><time datetime="\${p.date}">\${formatDate(p.date)}</time> · \${p.tag}</span>
          <h2>\${p.title}</h2>
          <p>\${p.summary}</p>
          <span class="more">Read the entry →</span>
        </a>
      </li>\`)
    .join("");
}

/**
 * Command. Renders one post into #article, with previous and next links.
 */
async function renderPost(target) {
  const posts = (await load("posts/index.json", "json")).toSorted((a, b) => a.date.localeCompare(b.date));
  const index = posts.findIndex((p) => p.slug === currentSlug());
  if (index < 0) {
    target.innerHTML = \`<h1>Entry not found</h1><p>There is no entry called “\${currentSlug()}”. <a href="index.html">Back to the journal</a>.</p>\`;
    return;
  }
  const post = posts[index];
  const markdown = await load(\`posts/\${post.slug}.md\`, "text");
  document.title = \`\${post.title} · Field Notes\`;
  const prev = posts[index - 1];
  const next = posts[index + 1];
  target.innerHTML = \`
    <p class="meta"><time datetime="\${post.date}">\${formatDate(post.date)}</time> · \${post.tag} · \${readingTime(markdown)}</p>
    \${markdownToHtml(markdown)}
    <nav class="pager">
      \${prev ? \`<a href="post.html#\${prev.slug}"><span>← Earlier</span>\${prev.title}</a>\` : "<span></span>"}
      \${next ? \`<a class="next" href="post.html#\${next.slug}"><span>Later →</span>\${next.title}</a>\` : "<span></span>"}
    </nav>\`;
  window.scrollTo(0, 0);
}

/**
 * Command. Shows a load error on the page instead of leaving it blank.
 */
function showError(target, error) {
  target.innerHTML = \`<p class="error">Something went wrong: \${error.message}</p>\`;
  throw error;
}

const list = document.getElementById("posts");
const article = document.getElementById("article");
if (list) renderIndex(list).catch((e) => showError(list, e));
if (article) {
  renderPost(article).catch((e) => showError(article, e));
  window.addEventListener("hashchange", () => renderPost(article).catch((e) => showError(article, e)));
}
`,"../field-notes/post.html":`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Field Notes</title>
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="css/site.css">
</head>
<body class="page-journal">
  <header class="site-header">
    <a class="brand" href="index.html">
      <svg class="mark" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="currentColor"/><ellipse cx="16" cy="19" rx="7" ry="9" fill="var(--bg)"/><circle cx="13" cy="11" r="1.6" fill="var(--bg)"/><circle cx="19" cy="11" r="1.6" fill="var(--bg)"/><path d="M14 14 h4 l-2 3z" fill="var(--warm)"/></svg>
      Field Notes
    </a>
    <nav>
      <a href="index.html" data-nav="journal">Journal</a>
      <a href="about.html" data-nav="about">About</a>
    </nav>
  </header>
  <main>
    <!-- js/site.js reads the entry name after the # (post.html#arrival), fetches posts/<name>.md and renders it here -->
    <article id="article" class="prose"><p class="loading">Loading…</p></article>
  </main>
  <footer class="site-footer">
    <p>Field Notes from Halvorsen Station, season 2025–26. A fictional journal, made as a demo.</p>
  </footer>
  <script type="module" src="js/site.js"><\/script>
</body>
</html>
`,"../field-notes/posts/arrival.md":`# Arrival at Halvorsen Station

It took four flights to get here, and one of them did not happen. We waited two days at the coast for the weather to clear,
playing cards in a hangar and checking the forecast every hour as if that would help. Then, on the third morning, the pilot
walked in, said "today", and forty minutes later we were in the air.

The first thing you notice is the light. It is early November and the sun already stays up for most of the day. Everything
is very bright and very quiet, and the colours are simple: white, blue, and the dark brown of the rock where the wind has
blown the snow away.

![Halvorsen Station on Cape Ardent, with the colony on the slope behind it](img/cape-ardent.svg)

## The station

Halvorsen is small. There are five of us this season:

- **Maren**, the station leader, on her sixth season here
- **Tomás**, a seabird ecologist, who runs the penguin census
- **Priya**, a glaciologist, here for the sea ice
- **Jun**, who keeps the generators, the boats and the rest of us running
- and me, the newest, helping with the census and writing these notes

The main hut has a kitchen, a lab, a radio room and five bunks. There is a separate hut for fuel and tools, and a small
shelter on the hill above the colony that we call *the lookout*.

## First walk

After unpacking, Tomás took me up to the lookout. From the top you can see the whole colony spread over the slope below:
thousands of small dark shapes on the pebbles, and a constant sound, like a crowd at a market, that the wind carries up the hill.

> You will stop hearing it in a week. Then one day it will be gone, and you will miss it.

He said that without looking up from his notebook. I wrote it down, so here it is.
`,"../field-notes/posts/counting-from-the-hill.md":`# Counting Penguins from a Hill

The main job this season is the census: how many pairs of Adélie penguins are nesting on Cape Ardent, and how that compares with
the years before. The colony has been counted every season since the station opened, so every number we write down joins a long
record.

## Why not just walk in and count?

Because the birds are nesting. A person walking through a colony makes the adults stand up, and an egg left uncovered in this
cold does not last long. So we count from a distance, from the lookout and from three marked points on the ridge.

## The method

The colony is split into **sub-colonies**: groups of nests on the same patch of raised ground. Each one has a number painted on a
rock nearby. For each sub-colony we:

1. Photograph it from the same marked point, with the same lens, as last year.
2. Count the nests on the photo, twice, by two different people.
3. If the two counts differ by more than 5%, count a third time.
4. Write the result in the field book *and* the spreadsheet the same evening.

That last step matters more than it sounds. A number in a wet notebook is easy to misread three months later.

## A day of counting

Tomás and I spent most of Tuesday on sub-colonies 12 to 19. The photos are the easy part. The counting is slow: you zoom in,
mark each nest with a dot, and try not to lose your place when two birds swap positions.

By evening our counts for sub-colony 14 were 412 and 419. Close enough. Sub-colony 17 was 233 and 261, so we will go back.

\`\`\`text
sub   count_a  count_b  diff   status
12      388      391    0.8%   ok
14      412      419    1.7%   ok
17      233      261   11.4%   recount
\`\`\`

Early numbers suggest the colony is a little smaller than last year, but it is far too soon to say. The season has barely started.
`,"../field-notes/posts/index.json":`[
  {
    "slug": "arrival",
    "title": "Arrival at Halvorsen Station",
    "date": "2025-11-04",
    "tag": "Station life",
    "summary": "Four flights, one cancelled, and a first look at the place that will be home until March."
  },
  {
    "slug": "counting-from-the-hill",
    "title": "Counting Penguins from a Hill",
    "date": "2025-11-21",
    "tag": "Fieldwork",
    "summary": "How you count eleven thousand nesting birds without disturbing a single one: a hill, a grid, and a lot of patience."
  },
  {
    "slug": "the-weather-is-the-boss",
    "title": "The Weather Is the Boss",
    "date": "2025-12-12",
    "tag": "Weather",
    "summary": "Three days inside during a blizzard, and what the condition codes on the board by the door really mean."
  },
  {
    "slug": "the-sound-of-ice",
    "title": "Midnight Sun and the Sound of Ice",
    "date": "2026-01-09",
    "tag": "Notes",
    "summary": "In January the sun never sets, the chicks are loud, and the sea ice starts to talk."
  },
  {
    "slug": "packing-up",
    "title": "Packing Up",
    "date": "2026-02-26",
    "tag": "Fieldwork",
    "summary": "The last count, the numbers we are taking home, and closing the station for winter."
  }
]
`,"../field-notes/posts/packing-up.md":`# Packing Up

The ship comes in four days. The last count is done, the samples are packed in insulated boxes, and the station is slowly
turning back into a set of empty, cold rooms.

## The numbers

Here is what we are taking home, in short. The full analysis will take months.

- **Nesting pairs:** 11,240, down about 4% on last season
- **Chicks per nest in late January:** 1.1, close to the long-term average
- **Average foraging trip:** 31 hours, up from 22 last season

The longer trips are the interesting part. They match what Priya saw on the sea ice: it broke up early, the water in the bay was
warmer, and the krill seem to have moved further out. The adults have to swim further to feed their chicks. If that becomes the
usual pattern, it will show up in the census a few years from now.

## Closing the station

Closing a station for the winter is a long checklist. Jun has it on a clipboard and nobody is allowed to tick a line except him.

\`\`\`text
[x] drain the water tank and pipes
[x] fuel drums sealed, counted, logged
[x] lab instruments packed, batteries removed
[ ] radio: final check-in, then shut down
[ ] shutters on, doors tied, sign the logbook
\`\`\`

## Last walk

This evening I went up to the lookout one more time. The chicks are almost grown now, losing their grey fluff in patches, and
some of them have already gone down to the water. The colony is quieter than in January.

Tomás was right. I stopped hearing the noise after a week. Now that it is fading, I notice it again, and I already miss it.

*This is the last entry for the season. Thank you for reading.*
`,"../field-notes/posts/the-sound-of-ice.md":`# Midnight Sun and the Sound of Ice

The sun has not set since the middle of December. It circles the sky: high in the north at midday, low over the sea ice at
midnight, never quite touching it. You lose track of time very easily. We keep the station on a strict clock, with meals at
fixed hours, because otherwise somebody would be up counting nests at three in the morning.

## The chicks

The eggs have hatched. The colony is louder now and it smells stronger, and every nest has one or two grey, fluffy chicks
that seem to be hungry all the time. The adults take turns: one stays on the nest, one walks down to the sea to feed, sometimes
for days, and then they swap.

We watch the trails from the colony to the shore. In a good year the trips are short, because there is plenty of krill close in.
This year they seem long. Tomás has started timing them.

## The ice

Priya took me out on the sea ice on Thursday to read her instruments. They measure how thick the ice is and how fast it is
melting from below. The ice in the bay is about a metre thick now, down from nearly two in November.

What nobody told me is how *noisy* it is. Standing still on the ice in calm weather, you hear it all around you: long creaks,
sharp cracks, a low hum that you feel in your boots more than you hear. It is the ice moving with the tide and the warming water.

> It sounds alive because it is changing.

We walked back to the station at what my watch said was midnight. The sun was bright and gold over the bay, and the colony was as
loud as ever.
`,"../field-notes/posts/the-weather-is-the-boss.md":`# The Weather Is the Boss

On the wall by the door there is a whiteboard with one big letter on it. Every morning Maren reads the forecast on the radio and
writes the day's **condition code**:

- **A**: go where you like, sign out on the board
- **B**: stay within sight of the station, always in pairs
- **C**: nobody goes outside except to check the generator, roped to the handline

For three days this week the board said C.

## Inside

A blizzard here is not mostly snow falling. It is snow that was already on the ground, picked up by the wind and thrown
sideways. You open the door and the world is a moving white wall. The handline between the main hut and the generator shed is
only thirty metres long, and you are glad of every metre of it.

So we stayed in. We entered three weeks of census data. Priya gave a talk on how sea ice forms, with diagrams drawn on the back of
a cereal box. Jun made bread. We played a long game of cards that nobody won, because nobody could remember the rules we had
agreed on the night before.

## The colony

The penguins do what penguins do in bad weather: they lie on their nests, face into the wind and wait. When the wind dropped on
the fourth morning, the slope below the lookout was white, with a dark dot on every nest. Almost all of them were still there.

> Weather does not care about your plan. Make a plan that does not need the weather to agree.

That is Maren's rule, and after this week I understand why it is the first thing she tells every new person.
`}),t=Object.assign({});export{t as binary,e as text};