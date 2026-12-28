# Penguin Suite — brief for every app agent

> **Public snapshot.** The brief given to every AI agent that built an app here, copied when this source was exported, with the parts about
> the owner's machine removed. Paths under `agents/.scratchpad/` and `agents/reports/` it names are not in this repository.

Read all of this before you plan or change files. Paths are relative to the dump root (the folder holding `AGENTS.md`).

## What this is

Penguin Suite is a set of web apps, each built separately as a static site, all published together on GitHub Pages behind
one hub page. It tests one thing: **how good the `aviary-ui-style` skill is at its perfection level.** So every app must
be built from that skill alone, and every app must be genuinely good: fully functional, fast, elegant, worth using.
"Make them actually really cool." Each app ships several built-in demos (songs, images, games, documents…) that prove it
is worth using — nobody plays with an app that has no good demos.

## First steps

1. Load the `aviary-ui-style` skill (Skill tool) and follow all of it at the **perfection** level: copy its `kit/` (templates)
   into your app's library, build from it, audit with its `checks/`, look at the pixels yourself.
2. If you launch a frenzy or sub-frenzy, load the `frenzy` skill first.
   The skill points to the user's SvelteLib for pan/zoom, minimap, dividers and timelines; a read-only clone is at
   `agents/.scratchpad/sveltelib` (copy from it, never edit it).
3. Follow the user's global coding rules (your CLAUDE.md / AGENTS.md instructions: docstrings, no magic numbers, no silent
   failures, Svelte, einx where tensors exist, etc.).

## Sub-agents: allowed and encouraged

You are **explicitly allowed** to launch your own sub-agents (Agent tool), including sub-frenzies, and they may launch
their own. The user asked for this; it overrides any default advice against nested agents. Use them for parallel work:
separate features, demo content, auditing, review. Give each a narrow brief and its own files so none clobber another.
If an agent hits an API rate limit (429), wait and retry; never drop work because of it.

**Avoid frozen shells:** every freeze so far was a Bash call that wrote a file with a heredoc (`cat > f <<EOF`) and ran it in the same command. Write files with the Write tool; run them in their own short Bash call.

**Plain http on a LAN IP:** the user opens apps at http://<lan-ip>:28880/, which is NOT a secure context (no AudioWorklet, SharedArrayBuffer threads, Web Serial, File System Access, camera/mic, geolocation). The app must still work there (fall back) or say plainly what needs https. Never fail silently. Test it once.

**No AI-sounding words (user, 2026-12-21):** "Holy shit, that would be so embarrassing." Every user-facing string (app name, taglines, labels, tooltips, help, demo names and descriptions, sample content) must avoid the words in `agents/ai_words.txt` (delve, tapestry, testament, seamless, elevate, leverage, robust, unleash, realm, vibrant, showcase, curated, breathtaking, immersive …). Write plain, specific words. Names say plainly what the thing is. Technical identifiers in code (unlockAudio, landscape orientation, test harness) and real titles are fine. Check with `python3 agents/.scratchpad/ai_words_scan.py`.

**Skill only:** this run tests the skill alone. Never read other Aviary code outside this repository — not even for version numbers. Everything you know about the style must come from the skill.

**Rate limit cap (user, 2026-12-21):** the first run hit mass 429s; now 8 apps build at a time (new agents run on Sonnet). Inside your
app, keep **at most 2 sub-agents running at once** across your whole tree (you plus 2). Run more work in series, not
wider. Same strategy otherwise.

**Voxel: one system per concept (owner msg 263).** Read `agents/systems-map.md` before adding a system; extend the existing one instead of building a parallel one. Far away a thing may be drawn; up close it must be the real thing (Assembly, mob, blocks).

## Your project

- Your app lives in `apps/<id>/`: its own Vite + Svelte 5 project with its own `package.json` and `node_modules`.
- Copy the skill's `kit/` into `apps/<id>/src/aviary/`. It is a template: customize your copy freely; record changes in
  `apps/<id>/README.md`.
- `vite.config.js`: `base: './'`, `build: {outDir: '../../docs/<id>', emptyOutDir: true}`. The site must work from a
  subfolder URL (GitHub Pages serves `https://<user>.github.io/<repo>/<id>/`): relative paths only, hash routing if any.
- Add any npm packages you need (three, tone, pdfjs-dist, monaco-editor, codemirror, opentype.js…). Pin versions.
  Bundle everything: no runtime CDN, no external fonts. Network only where the app's purpose needs it (weather data).
- Static only: no server code, no accounts, no API keys.
- Touch only `apps/<id>/`, `docs/<id>/`, `agents/.scratchpad/<id>/`, `agents/.scratchpad/logs/<id>*.log` and
  `agents/reports/<id>.md`. Never edit other apps, `hub/`, the skill (it lives outside this repository), or anything outside the dump.
- Do not run git. The main agent commits.

## Required in every app

- **Back to the hub**: the first control of the top bar (top-left corner) is an icon button "Penguin Suite" that links
  to `../` (the hub). Then the app's name.
- **Files**: save to and load from the user's computer, always. Use the File System Access API where it exists, and fall
  back to a download link plus a file input, so it also works over plain http and in every browser.
- **Demos**: a Demos menu (or start screen) with at least three rich demos that show off the app.
- Light and dark mode and the kit's colour families, switchable.
- Keyboard shortcuts for the main actions; undo/redo wherever the user edits something.
- Original art, names and content only (exception: `arcade`, which archives real Flash games under their real titles and credits). No trademarked names or logos (no "Mario", "Photoshop", "Windows", "Mac",
  "PowerPoint" branding); describe genres and styles instead ("95-style desktop", "platformer").
- No real payments and no collection of payment details or passwords.
- Mic, camera and geolocation need a secure context (https or localhost): request them only on a user action and show a
  clear message when unavailable.

## Layout: treat this app like a little gem (user, 2026-12-22)

The user, verbatim: "it would be nice to see a bit more variety in the layout of these programs. Maybe adhering to the specificity of each one, treating each one like a little gem. ... still aviary, but like maybe not rigidly. Toolbar on top thing, on side thing, on here, thing on there. Are there other ways to express the aviary skill? make it look good not bad make it conform to the skill not fight it"

What this means for you:
- Many apps so far came out as the same shell: menu bar on top, tool rail on the left, inspector on the right, status bar at the bottom. Do not default to that. Design the layout from what THIS app is for and what the user looks at most.
- Keep the skill's grammar exactly: the square button unit, the strict grid, single-stroke one-pixel borders, theme tokens, hover on four sides, menus aligned to triggers. Vary the arrangement, not the rules. Conform to the skill; do not fight it.
- Ways to express it that are all still the skill (pick what fits, or find your own):
  - full-bleed content (map, canvas, page, video) with very little chrome, controls grouped into a few small square-unit clusters docked to an edge or a corner;
  - one bar only (top, bottom or a single side rail) instead of four;
  - a bottom dock or timeline strip as the main control surface;
  - a centred document column with chrome that recedes until needed;
  - a wide grid or gallery as the home view, with a detail view that takes over;
  - panels that slide over the content instead of permanently splitting it;
  - a domain-shaped arrangement (a mixer's channel strips, an instrument panel, a card table, a reader's margin).
- The required items still apply (hub button first at top-left, Files, Demos, themes, shortcuts). Place them where they fit your layout; the hub button stays the first control in the top-left corner.
- In your report, add a short "Layout" section: what you chose, why it fits this app, and what you rejected.

## Dev server and checks

- Ports 28880, 28890 and 28700 are the shared site servers: never use, stop or kill them (one agent did, and the site went down). For static tests serve on a free port of your own.
- Your dev server port is given in your task. Run `npx vite --host 0.0.0.0 --port <port> --strictPort`; use no other port;
  stop it when you finish.
- If `node`/`npm` fail as shell functions: `unset -f node npm npx; export PATH=$HOME/.nvm/versions/node/v24.14.1/bin:$PATH`.
- Run the skill's `checks/` scripts with the current directory `agents/.scratchpad/tools` (it has puppeteer installed);
  write their output under `agents/.scratchpad/<id>/`. Write a `states.json` for your app that covers every view, menu
  and dialog, in light and dark mode. Python is `python3` (pillow, numpy, scipy, fire installed). No `python -c`.
- Fix every defect the checks find. Then look at the screenshots yourself (4x crops of junctions and hovers).
- **Real visual testing is mandatory** (user, 2026-12-21: "actual puppeteer runs are probably really important").
  Drive the built app with puppeteer like a user: open every demo, click every main tool and menu, play/run things,
  drag, type, save and load a file. Screenshot each step and Read the screenshots yourself: is the canvas blank, is the
  demo actually rendering and moving, does anything overlap or break? Fix what you see. Your report lists what you ran.
- **RAM discipline.** 26 agents share this machine. Run every puppeteer command through the browser slot limiter:
  `bash agents/.scratchpad/tools/browser_slot.sh node your_script.cjs …` (12 Chromiums at most across all agents; it
  waits for a free slot). Prefix it with `timeout 600` (a hung run once stalled an agent for 2 hours). Always close the browser in a `finally`. Never leave a browser or dev server running when a
  step ends. For WebGL in headless Chromium launch with `--use-angle=swiftshader --enable-unsafe-swiftshader`;
  WebGPU is not available headless, so test your WebGL fallback there.
- Final: `npx vite build` passes with no warnings, and `docs/<id>/index.html` exists and works when served statically.

## Report (the point of the experiment)

Write `agents/reports/<id>.md`:
1. What the app does; the demos; shortcuts.
2. Check results with numbers (controls, seams, menus, defects found and fixed).
3. Known gaps.
4. **Skill feedback**: what the skill and kit made easy, what they lacked, every place you deviated from the skill and
   why, and concrete suggestions for the skill. Do not edit the skill; suggest.

End your final message with a five-line summary.

## RAM guard (owner, 2026-12-23: "Do not ever run out of RAM ... if you run out of RAM you crash")
- Before starting any heavy step (a build, a browser run, a big test suite), check `free -g`. If "available" is under 80 GB, wait and retry instead of starting it.
- Never hold more than 2 browsers of your own at once; close each browser as soon as its check ends.
- No huge in-memory arrays in scripts; stream logs to files.

## Benchmark the areas you touch (owner, 2026-12-23: "Can you benchmark different areas of the world when you're doing them? Try to watch out for inefficiencies ... Everything has to be profiled.")
- Before and after your change, measure frame time in every area your work affects (the demo or Place for it, plus the city and one cave), playing AND paused, in the same spot. Report ms/frame and the top JS functions from a CPU profile.
- A change that makes any area slower by more than 10% is not done. Watch for per-frame work that scans many blocks, entities or lights; anything that runs every frame must be O(nearby things), not O(world).

## Screen-space effects must be 3D-consistent (owner, 2026-12-23: "Any screen-space effects have to be scrutinized for 3D consistency, but also performance.")
- Test: stand still and rotate the camera in place. Nothing that belongs to the world (clouds, fog, foam, water, glow) may shift, swim or change shape. Also report its cost in ms/frame.

## Shared mechanics are fair game (owner, 2026-12-23: "Whatever Terraria and Minecraft have in common ... is fair game, because that means both games use it, and many other games copy those dynamics too.")
- A mechanic both games share (water + lava makes stone, buckets pick up and place fluids, infinite water from two sources, crafting at a station, etc.) is a genre convention: implement it. Art, names, levels and exact recipes are still never copied.

## Browser runs: time limit after the slot, not before (2026-12-23)
- Use `RUN_TIMEOUT=600 bash browser_slot.sh node <script>` from agents/.scratchpad/tools, NOT `timeout 600 bash browser_slot.sh ...`: an outer timeout also counts the wait for one of the 12 slots, which can be 30+ minutes on this busy machine, and kills runs before the browser starts.

## Models (owner msgs 204-205, 2026-12-23)
- Shared repo (agents allowed to commit): ALWAYS `git commit -m "[C] ..." -- <your paths>` with explicit pathspecs. NEVER `git commit --amend`, `git commit -a`, a commit with no pathspec, `git reset`, `git stash` or `git checkout -- <file>` on shared files: dozens of agents share one index, and on 2026-12-23 an amend over a stale index silently dropped other agents' work (650b955, restored in 54dc2c8). On index.lock, retry in a loop. After every commit, check what you COMMITTED, not your working copy: `git show HEAD:<file> > /tmp/x.mjs && node --check /tmp/x.mjs` for each JS file, and never commit a use of a file that is not committed (HEAD did not build for hours on 2026-12-23 because of misplaced partial hunks and hooks without their files; fixed in 140a811).
- Quality loop (owner msgs 217, 218): medium effort is not skimping. ALWAYS playtest: after a MEDIUM build pass, a HAIKU playtester (model haiku) validates it in the real game (screenshots, walking through it, trying to break it). The second MEDIUM fix pass happens ONLY if the playtest finds bugs; no bugs, no fix pass. One Haiku playtester can cover several features in one playthrough; it does not need to be one per feature. Likewise one Sonnet fix agent may fix several bugs from several features (owner msg 219). Haiku playtesters must also report UNEXPECTED bugs they were not asked about: "if you see something, say something" (owner msg 220). Anything odd counts: items or textures rotated wrong, wrong colours, flicker, floating or buried blocks, clipping, wrong or missing sounds, lag, odd text. Every playtester prompt must say this. This loop is the recommended default and beats one HIGH pass in normal, low-stress work.
- A local pre-commit hook (.git/hooks/pre-commit) refuses any commit whose STAGED JS does not parse. Never bypass it (no --no-verify, no commit-tree tricks to dodge it): fix the staged copy.
- Benchmark trap (found by the LOD agent): `game.manualClock` stops world streaming (game.step calls world.update), so a probe that holds the clock measures a half-loaded world, and the next startWorld never finishes loading. Call world.update each stepped frame and release the clock before starting a new world. Many "never finished loading chunks" bench runs today were this.
- Block and item ids are APPEND-ONLY: add new blocks and items only at the END of their registries; never reorder, insert mid-list or remove one. Ids are saved raw, so a reorder corrupts every existing save.

## Small details (owner msg 211)
- The owner loves small, thoughtful details (the take-a-book/leave-a-book post, the mapmaker's benches): "More of that, but sprinkle it around... If you have too much of something, it stops being cute." Any charming detail you add must be rare, spaced out and placed with thought. Never repeat one so often that it becomes wallpaper.
- GLSL traps: a vite build and the parse hook do NOT catch shader errors (they fail at run time: a3f4d27c broke every world shader until 25ee2958). Never commit a shader hunk with a zero-context patch; if a hunk does not apply with normal context, rebuild the base instead. After any commit that touches shaders/*.js, load the game once in a browser (title screen plus one world frame) and check the console for "ERROR: " lines.

## Coherence (owner msg 261, 2026-12-23: "I'm worried that these Sonnet agents are letting the world fall apart, by all being super siloed and not coordinating")
The world is built by many agents at once, and no single agent sees all of it. A checker now reads the whole world for you. It uses the game's own generator and finds disconnected rails and floating carts, structures that overlap, cut each other or hang in the air, doors and chests nobody can reach, torches and ladders with nothing behind them, creatures spawned inside rock, roads and bridges that do not join, a ship standing on a village, and coaster pillars through the rails.
- Run it: `node apps/voxel/tests/coherence.mjs` (a few minutes; `--quick` is one seed and three areas, about 30 s; `[seed]` for one seed; `--at=SEED,X,Z[,HALF]` re-runs one area and lists every violation, to reproduce a coordinate from a report). Details in `apps/voxel/tests/coherence.mjs` (top comment) and `agents/reports/coherence-261.md`.
- **Before you commit any change to the generator** (structures, villages, towns, rails, mines, vignettes, finds, dungeons, vast sites, space worlds, theme park) run it. It compares each violation kind with `apps/voxel/tests/coherence_baseline.json` and exits 1 when a count went up. **You must not increase a violation count.** If your change makes one worse, fix your change. Do not edit the baseline to hide it.
- When you fix a defect so the count goes down, lower the baseline in the same commit: `node apps/voxel/tests/coherence.mjs --update-baseline`, then check with `git diff` that only counts you meant to lower have changed. (The default run reads a fixed list of seeds and areas, so counts only move when the generator moves.)
- New kind of thing the checker cannot see (a new structure kind with its own rules)? Add a check to `apps/voxel/tests/coherence/` in the same commit. A rule that is not checked will break.
- "If you see something, say something": if you see anything incoherent in the world while you work (a floating block, a cut house, a cart on nothing), add a line to `## Coherence defects` in `agents/todo.md` with the seed and coordinates, even when it is not yours.

### Integration rules (every agent, every change)
1. **One owner per file area.** The area is the folder you were told to work in (`src/game/rails/`, `src/game/structures/villages/`, `src/game/vast/ship/`...). Do not edit another agent's folder. If you need a change there, add a line to `agents/todo.md` under `## Coherence defects`, or ask through the mailbox, and name the folder.
2. **Ids are append-only.** New blocks and items go at the END of their registries. Never insert, reorder or remove one. Saves hold raw ids.
3. **Register new content in the shared registries**: a new structure kind in `structures/kinds.js` (and its density family in `structures/density.js`), a new place in the universe atlas (`universe/`), a new block in `blocks.js` through the feature's own `blockdefs.js`, a new item in `items.js`. Do not draw into the world from a side door: the checker, the Places menu and the density rules only know what is registered.
4. **Name your neighbours.** In the commit message and the report, name every thing you touch or stand next to: rails (cart lines, mines, theme park), villages and towns, ships and landing pads, roads, bridges, arenas. A new structure keeps clear of them the same way the others do (`near(kind, rect)` blockers in `structures/kinds.js`), and a new fixed site keeps clear of every surface structure (see the launch yard, `4c5f211c`).
5. **A structure stands on the ground, whole, and can be walked into.** Ground contact on all sides, every door has floor on both sides, every chest and person can be reached on foot, every ladder has a wall, every torch has a wall or a floor, every cart is on a rail that goes somewhere. The checker tests all of these.
6. **Shared code first.** Before writing your own ground search, door, ladder or rail helper, look in `structures/kit.js`, `rails/lay.js` and the probes of `vignettes/probe.js`. Two agents with two versions of the same helper is how a world falls apart.
7. **Fit into the landscape, gracefully.** (Owner, 2026-12-26: a field of tanks stood on a big flat slab that hovered, cut off from the rest of the world; "any of these structures have to fit in and not demolish any other architecture and gracefully fit into their landscape".) A site that levels ground (a pad, a yard, a platform, a plaza) must be dug into or built up from the real terrain: the leveled ground is joined to the land around it on every side by a slope, steps, a retaining wall or a feathered blend, never a cliff edge with air or void under it, never a slab that is higher or lower than all its neighbours with nothing joining them. Choose sites where the terrain is already close to level, so the leveling is small. Fill under every pad down to solid ground. Never delete or cut an existing structure, road, rail, bridge, tree line or wall to make room: pick another spot instead (`near(kind, rect)` blockers).
8. **Check what you build as a player would see it.** Before you commit a generated site, look at it: a screenshot from the ground and one from the air at several seeds, and the coherence checker. If it floats, shows a hovering slab, a cliff skirt, a cut building or overlaps another site, it does not ship. Add the check for your new kind to `apps/voxel/tests/coherence/` (pad edges: every edge cell of a leveled area has solid ground below it and a walkable step or slope up to the surrounding land, within the stated height step).

## World Profiles: every new content kind must declare which worlds it appears in (owner msg 280, 2026-12-24)
- Owner: "Why does the Moon have those mirror puzzles and even the theme park? It doesn't make any sense. ... Why do they inherit all these things?" The home planners keyed only on the seed and the column, so every world got every home structure as a plan, and each system kept its own half-remembered world check.
- Now there is ONE gate: `apps/voxel/src/game/universe/profiles.js`. `allows(worldId, kind)` is asked at the single entry point of each system (structures.js `planAt`, `places.js placeAllowed`, `Mobs.mayLive`, `finds takeProps`, sound events and beds, music, `weather.active`, `zoneAt`, `lootTable`). The home world allows everything. Every other world has an allow-list, and the default is DENY: a kind nobody listed does not appear outside the home world.
- **Every new content kind (a structure, a place row, a creature, a prop, a sound, a theme, a shop, a banner, a loot table) must declare which worlds it appears in via the World Profile.** Add its name to `DECLARED` in profiles.js, then add it to the profile of each non-home world it belongs in (`list("category", "name")`). `node apps/voxel/tests/profiles.mjs` fails until you do, and it also fails when any non-home world's sample holds a kind its profile denies. Do not add `gen.age`, `lifeless` or `world.id === "moon"` checks: use the profile.
- Run it before you commit a new kind. The report is `agents/reports/profiles-280.md`.

## Structures must be grounded (owner msg 253 and 265, 2026-12-23)
- Every arena, range, gym, chamber, pad, camp or demo platform is built INTO the terrain with the shared helper `structures/grounding.js`: `groundSite` (the fill, cut and apron columns), `gradeSite(painter, heightAt, {rect, level, ground, top, clearTo})` to apply them (painter: `worldPainter(world)`, or the gym `painter`), and `structuresIn(gen, rect)` (structures.js) to keep a site off villages and camps. Never place a slab or cube in the air or dump one on top of the ground.
- Prove it: `groundingReport` (floating base, sheer wall, pit, undercut) and `node tests/grounding.mjs [gyms|others|pads|kinds|sites] [--long]`. A site that floats on purpose (sky island, station) must say so in its docstring and show its support.

**Saves are disposable for now (owner, R301, 2026-12-27: "dont worry about my saves they're CURRENTLY disposeable").** Do NOT era-gate a change only to protect old worlds, and do not keep old behaviour alive for old saves: change generation and formats directly. Keep block/item ids append-only anyway (it is cheap and `tests/registry_ids.mjs` enforces it). Golden-hash tests (`village_golden` etc.) may be re-recorded when a change is intended. This is temporary: the owner will say when saves matter again; until then also keep a note in your report of every place where you dropped compatibility.
