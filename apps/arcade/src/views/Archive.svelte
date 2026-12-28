<!--
  Archive: a short history of the end of Flash (December 2020) and of the people who kept its games alive, plus how this arcade works and its numbers.
  Dates are the public record (Adobe's announcement, the end-of-life date, the block of January 2021); the Flashpoint counts come from the Flashpoint database this catalogue was built from.
-->
<script>
  import {GAMES, GENRES} from "../data/catalog.js";
  import {RUFFLE_VERSION} from "../lib/ruffle.js";
  import {go} from "../lib/router.svelte.js";

  const FLASHPOINT_FLASH_GAMES = 129019;  // rows with the Flash platform in the arcade library of the Flashpoint database used to build this catalogue
  const FLASHPOINT_FLASH_ANIMATIONS = 28117;  // the same, in its theatre library
  const TIMELINE = [
    ["1996", "FutureSplash Animator becomes Macromedia Flash. Vector drawings that play in a web page, in a few kilobytes, over a dial-up modem."],
    ["2005", "Adobe acquires Macromedia. Flash Player is by then on nearly every desktop browser, and Flash is where web games, cartoons and web portals live."],
    ["2010", "Apple's iPhone and iPad do not run Flash. Steve Jobs publishes \"Thoughts on Flash\" in April."],
    ["2011", "Adobe stops developing Flash Player for mobile browsers."],
    ["2016", "Browsers begin making Flash click-to-play; HTML5 becomes the default."],
    ["25 Jul 2017", "Adobe announces that Flash Player will reach end of life at the end of 2020, together with Apple, Facebook, Google, Microsoft and Mozilla."],
    ["2018", "BlueMaxima's Flashpoint begins: a volunteer project to save web games and animations before they go offline."],
    ["31 Dec 2020", "End of life. Adobe stops supporting Flash Player."],
    ["12 Jan 2021", "Adobe's player begins refusing to run Flash content; browsers remove it. Games that live only as .swf files can no longer be played the old way."],
  ];
  const PEOPLE = [
    {name: "Ruffle", url: "https://ruffle.rs", text: `The Flash Player emulator that runs every game here (version ${RUFFLE_VERSION}). Written in Rust and compiled to WebAssembly, so it runs in a browser tab with no plug-in. Begun in 2016 by Mike Welsh and built since by many contributors; MIT or Apache 2.0 licence.`},
    {name: "Flashpoint", url: "https://flashpointarchive.org", text: `A volunteer archive begun in 2018 by BlueMaxima and kept by a community of archivists. The copy of its database used to build this catalogue lists ${FLASHPOINT_FLASH_GAMES.toLocaleString()} Flash games and ${FLASHPOINT_FLASH_ANIMATIONS.toLocaleString()} Flash animations. Every game file here came from its archive.`},
    {name: "Internet Archive", url: "https://archive.org", text: "Keeps the Wayback Machine, which holds many original game pages, and in late 2020 began playing Flash files with Ruffle."},
    {name: "The authors", url: null, text: "The people who made these games in a few weekends or a few years, often alone. Each game's page names them. The games are theirs."},
  ];

  const authors = new Set(GAMES.flatMap(game => game.authors)).size;
  const years = GAMES.map(game => game.year);
  const stats = [["Games", GAMES.length], ["Authors", authors], ["Genres", new Set(GAMES.map(game => game.genre)).size || GENRES.length], ["Years", `${Math.min(...years)}-${Math.max(...years)}`]];
</script>

<div class="archive">
  <article>
    <header>
      <p class="kicker">The Archive</p>
      <h1>On 31 December 2020, Flash ended. The games did not have to.</h1>
      <p class="lead">For fifteen years a plug-in decided what a web game could be. When it was switched off, millions of small, odd games were left in files nothing could open. This arcade opens them.</p>
    </header>

    <dl class="stats" aria-label="This collection in numbers">{#each stats as [name, value]}<div><dt>{name}</dt><dd>{value}</dd></div>{/each}</dl>

    <h2 class="label">What happened</h2>
    <dl class="timeline">{#each TIMELINE as [date, text]}<dt>{date}</dt><dd>{text}</dd>{/each}</dl>

    <h2 class="label">How this arcade works</h2>
    <p>Every game is the original file the author published: a .swf with the assets it loads. Nothing is remade or re-drawn. A few games refuse to start anywhere but their original website; where a file had to be touched to get past that check, the game's page says exactly what was changed. The files are served from this site, and Ruffle plays them in your browser, so nothing needs installing and no server is asked anything.</p>
    <p>Ruffle is a young emulator. Games written in the older ActionScript 1 and 2 run well; ActionScript 3 games run well and sometimes show flaws. A game with a known problem says so on its page, and is marked Partial in the library.</p>
    <p>Saves are the games' own. Flash kept progress in small files called SharedObjects; Ruffle keeps them in your browser's local storage. Use Saves in the top bar to back them up to a file, move them to another computer or load them back. Nothing is stored anywhere else.</p>

    <h2 class="label">Thanks</h2>
    <ul class="people">{#each PEOPLE as person}<li><h3>{#if person.url}<a href={person.url} target="_blank" rel="noopener noreferrer">{person.name}<iconify-icon icon="mdi:open-in-new"></iconify-icon></a>{:else}{person.name}{/if}</h3><p>{person.text}</p></li>{/each}</ul>

    <h2 class="label">Rights</h2>
    <p>These games are preserved, not relicensed. Each belongs to its author or publisher, and the page of each game says where its file came from and what permission, if any, was found. If you made one of these games and want it removed, or credited differently, say so and it will be done.</p>
    <div class="actions"><button class="theme-control sq-4" type="button" onclick={() => go("library")}><iconify-icon icon="mdi:arrow-left"></iconify-icon>Library</button></div>
  </article>
</div>

<style>
  .archive { position: absolute; inset: var(--zero); overflow: auto; background: var(--background); padding: var(--space-large); }
  article { max-width: var(--article-width); margin: var(--zero) auto; background: var(--panel); border: var(--line-width) solid var(--line); padding: calc(2 * var(--space-large)); }
  .kicker { margin: var(--zero) var(--zero) var(--space-small); font-family: var(--font-label); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--accent); }
  h1 { margin: var(--zero) var(--zero) var(--space-medium); font-family: var(--font-label); font-weight: normal; font-size: var(--font-size-title); line-height: 1.25; }
  .lead { margin: var(--zero) var(--zero) var(--space-large); font-size: var(--font-size-heading); line-height: 1.5; color: var(--muted); }
  p { line-height: 1.6; margin: var(--zero) var(--zero) var(--space-medium); font-size: var(--font-size-normal); }
  .label { margin: calc(2 * var(--space-large)) var(--zero) var(--space-medium); padding-bottom: var(--space-small); border-bottom: var(--line-width) solid var(--line); font-family: var(--font-label); font-size: var(--font-size-small); font-weight: normal; text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--muted); }
  .stats { display: grid; grid-template-columns: repeat(4, 1fr); margin: var(--zero); border: var(--line-width) solid var(--line); }
  .stats div { padding: var(--space-medium); border-left: var(--line-width) solid var(--line); }
  .stats div:first-child { border-left: var(--zero); }
  .stats dt { font-size: var(--font-size-small); color: var(--muted); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .stats dd { margin: var(--space-small) var(--zero) var(--zero); font-family: var(--font-code); font-size: var(--font-size-heading); }
  .timeline { display: grid; grid-template-columns: calc(3 * var(--toolbar-step)) 1fr; margin: var(--zero); }
  .timeline dt, .timeline dd { padding: var(--space-medium) var(--zero); border-bottom: var(--line-width) solid var(--line); margin: var(--zero); font-size: var(--font-size-normal); line-height: 1.5; }
  .timeline dt { font-family: var(--font-code); font-size: var(--font-size-small); color: var(--accent); padding-right: var(--space-medium); }
  .people { list-style: none; margin: var(--zero); padding: var(--zero); display: grid; gap: var(--space-medium); }
  .people h3 { margin: var(--zero) var(--zero) var(--space-small); font-family: var(--font-label); font-weight: normal; font-size: var(--font-size-normal); }
  .people a { color: var(--accent); text-decoration: none; display: inline-flex; align-items: center; gap: var(--space-small); }
  .people a:hover { text-decoration: underline; }
  .people p { margin: var(--zero); color: var(--muted); }
  .actions { display: flex; margin-top: var(--space-large); }
  .actions .theme-control { border: var(--line-width) solid var(--line); }
  @media (max-width: 700px) { .stats { grid-template-columns: repeat(2, 1fr); } .stats div:nth-child(3) { border-left: var(--zero); } }  /* media queries cannot read custom properties */
</style>
