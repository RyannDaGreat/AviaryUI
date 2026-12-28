# Penguin Suite

**The original point of this repo: test how good the `aviary-ui-style` skill is.** Every app here was built by an AI agent from that skill alone, at the skill's "perfection" level, and each had to be good enough that someone would really use it. Next to them is a **control group**: the same kind of apps built with no style guidance at all (`apps-noskill/`), so the two can be compared side by side. The apps are the experiment's results; the hub page is where you look at them.

The skill is vendored here as a snapshot in `skill/aviary-ui-style/` (see `skill/README.md`).

Live site (built from the same source by the owner's own release flow): https://ryanndagreat.github.io/AviaryUI/

## What is in the repo

| Folder | What |
|---|---|
| `apps/<id>/` | 41 apps, each its own Vite + Svelte 5 project with its own `package.json` and lockfile. The big one is `apps/voxel` (Penguin Voxel, a voxel sandbox game). |
| `apps-noskill/<id>/` | 15 control-group apps built with no style guidance. |
| `hub/` | The landing page with a preview card per app. |
| `skill/aviary-ui-style/` | Vendored copy of the skill under test (snapshot). |
| `scripts/` | Every setup, build, run, test and preview tool. |
| `setup.sh` | One-time setup of a fresh computer. |
| `agents/` | Notes for AI agents: `systems-map.md` (which Voxel system owns what), `brief.md` (the brief every app agent got), `HANDOFF.md` (development state when this source was made public). |
| `docs/` | **Not in git.** Build output: `./scripts/build.sh all` writes it, CI builds it and deploys it to GitHub Pages. |

Not in git, fetched or made by setup: `node_modules/` of every project, and the Whisper speech-recognition weights of the two Transcribe apps (`scripts/fetch_models.sh` downloads them from Hugging Face at a pinned revision and checks each file's sha256; the biggest is 68 MB).

## Clone, set up, build, run

Needs: Linux (tested on Ubuntu 22.04; apt-based), `git`, `curl`, `python3` with `pip`, root or `sudo` for the apt packages, internet, about 13 GB of disk (`node_modules` of the 57 projects is about 10 GB), and 16 GB of RAM or more for Voxel.

```bash
git clone https://github.com/RyannDaGreat/PenguinSuite.git
cd PenguinSuite
./setup.sh                    # apt packages, nvm + Node (.nvmrc), pip packages, Whisper weights, `npm ci` in every project, pinned Chrome for the browser checks
./scripts/build.sh all        # every app, the control group and the hub into docs/ (Voxel needs about 8 GB of heap)
./scripts/run.sh              # serves docs/ and prints the address to open, for example http://192.0.2.10:28880/ ; Ctrl-C stops it
```

- `./setup.sh hub arcade` installs only those projects (ids: `hub`, `<app>`, `noskill:<app>`). It is safe to run again: a project whose lockfile did not change is skipped. Env: `SETUP_JOBS` (parallel installs, default 4), `SKIP_APT=1`, `SKIP_BROWSER=1`.
- `./scripts/build.sh <id> [outDir]` builds one project (default output `docs/<id>`). `./scripts/build.sh all [docsRoot]` builds all (default `docs/`). `BUILD_SKIP=voxel` skips Voxel, `BUILD_JOBS` sets parallel builds (default 4), `NODE_HEAP_MB` overrides Voxel's 8192 MB heap.
- The pinned toolchain: Node 24.14.1 and npm 11.11.0 (`.nvmrc`, `package.json` `engines`; the scripts stop with a clear message when Node is not that version), every dependency by lockfile (`npm ci`), Chrome by the pinned Puppeteer 26.3.0 (`scripts/browser/`).
- Build output is deterministic: the same commit gives byte-identical files. The build date stamped into Voxel comes from `SOURCE_DATE_EPOCH` (default: the commit time of `HEAD`).
- The Fonts app builds offline from the font set it shipped with, kept in `apps/fonts/seed/` (about 97 MB of Google Fonts files from Fontsource). `cd apps/fonts && npm run fonts` fetches the live Fontsource catalogue instead (network; the result changes whenever Fontsource does).

## Run

- `./scripts/run.sh` serves `docs/` (or `DOCS_DIR`) over http (`PORT`, default 28880) and https (`HTTPS_PORT`, default 28890, self-signed certificate: accept the browser warning once; the microphone, camera and file pickers need https on a LAN). It prints `lan_ip:port` and stays in the foreground.
- `./scripts/run.sh <id>` starts the dev server of one app with hot reload (port from `apps/<id>/package.json`).

## Test

- `./scripts/test.sh <app>`: the app's `npm test`, or for Voxel the fast core list in `scripts/voxel_core_tests.txt`. `./scripts/test.sh voxel --all` runs all of Voxel's node tests (several hundred; some fail today, see `agents/HANDOFF.md`).
- `./scripts/smoke.sh [docsDir] [demo,demo]`: opens Voxel and its demos (a demo is a ready-made scene started by `?demo=<id>`; the ids are in `apps/voxel/src/game/demos.js`, for example `crossing`, `summit`) in headless Chrome and fails on page errors. Software WebGL is about 1 frame per second: it finds crashes and blank pages, not performance.
- `./scripts/probe.sh <docsDir> <demo> ...`: loads demos for 80 seconds each and fails on a crash or error text in the log.
- `./scripts/previews.sh [app ...]`: captures the hub's preview thumbnails into `docs/previews/` (the hub shows cards without pictures until this has run).

## Deploy (CI) and releases

- **`docs/` is CI output.** `.github/workflows/site.yml` runs on every push to `main`: `./setup.sh`, `./scripts/build.sh all` (Voxel included), `./scripts/previews.sh`, `scripts/dedupe_shared.py docs` (one copy of fonts that many apps ship, for size), then deploys `docs/` to GitHub Pages. It also runs Voxel's core tests. Turn it on once: Settings > Pages > Source: "GitHub Actions".
- A release of this repo is a push to `main`; the deployed site is whatever that commit builds. GitHub Pages refuses a site over 1 GB.
- The live site linked above is published separately by the owner from a private development repository (same source, its own release flow that commits built files). This repository's CI does not publish there.

## Multiplayer relay

Penguin Voxel's online play and the Video Chat app connect browsers directly (WebRTC, found through public Nostr relays) and fall back to a TURN relay. The relay login in `apps/voxel/src/game/net/transport.js` and `apps/videochat/src/lib/transport-real.js` is a free-tier ExpressTURN login that every visitor's browser receives anyway. If you fork this, use your own TURN login and replace both.

## License

No license file has been added to this repository.

## What is not verified

- **CI has never run.** The workflow was written on a machine without GitHub Actions. Not known: whether Voxel builds within a standard runner's 16 GB and time limit, how long the preview capture takes there, and whether the built site stays under the Pages 1 GB cap.
- `./setup.sh` on a computer with nothing installed (the apt, nvm and Chrome downloads) has not been run end to end; it was run on a machine that already had most of them.
- About 50 of Voxel's several hundred node tests fail today and a dozen take longer than 10 minutes (see `agents/HANDOFF.md`); the core list passes.
- Many source comments name helper scripts under `agents/.scratchpad/` or reports under `agents/reports/`. Those were the developers' throwaway tools and notes and are not in this repository.

## Glossary

- **App**: one Vite + Svelte project in `apps/<id>/`, built alone to a static site.
- **Hub**: `hub/`, the landing page that links every app and shows a preview card for each.
- **Control group / no-skill apps**: `apps-noskill/`, built with no style guidance, to compare against the skill-built apps.
- **The skill / `aviary-ui-style`**: the written style guide plus code kit that the apps were built from; the thing under test. Vendored in `skill/`. Each app carries its own copy of the kit in `src/aviary/`.
- **Aviary UI style**: square button unit, strict grid, one-pixel borders, theme tokens.
- **Penguin Voxel (Voxel)**: `apps/voxel`, the big voxel sandbox game.
- **`docs/`**: the built site; build output here, made by `scripts/build.sh` and by CI.
- **Demo**: a ready-made scene or document of an app (in Voxel started with `?demo=<id>`; the app's Demos menu lists them). Every app ships several.
- **`npm ci` / lockfile**: `package-lock.json` pins every dependency to an exact version and file hash; `npm ci` installs exactly that.
- **nvm**: Node Version Manager; installs the Node version named in `.nvmrc`.
- **Puppeteer / headless Chrome**: a library that drives a Chrome without a window, used for thumbnails and smoke tests. **Software WebGL**: 3D drawn on the CPU (no GPU), about 1 frame per second.
- **`SOURCE_DATE_EPOCH`**: a standard variable (seconds since 1970) that fixes the build date stamped into a build, so builds repeat exactly.
- **Dev server / hot reload**: `scripts/run.sh <id>` starts an app from source and refreshes the browser on every edit.
- **Block and item ids**: the numbers Voxel's saved worlds store for blocks and items; append-only, never reordered (`apps/voxel/tests/registry_ids.mjs` checks).
- **Era**: a version number of Voxel's world generator; a saved world keeps its era so old worlds do not change.
- **TURN relay**: a server that forwards WebRTC traffic when two browsers cannot connect directly.
- **Pages cap**: GitHub Pages refuses a site over 1 GB.
- **Agent**: an AI coding agent (the apps were written by them); `agents/` holds the notes written for and by them.
