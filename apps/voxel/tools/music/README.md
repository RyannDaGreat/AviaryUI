# Song files: music made with Penguin Beats

Original songs for Penguin Voxel, composed in Penguin Beats (`apps/beats`), rendered to opus and played by the game next to its generated music. A theme (meadow, cave, boss...) can have song files in its day and night pools; the music engine picks among all of them.

## Layout, one song = four files

```
apps/voxel/tools/music/<theme>/<name>.pbeats        the source (a Beats project), or <name>.mjs: export default build() -> project
apps/voxel/public/audio/music/<theme>/<name>.opus    the shipped audio (written by render.mjs, never by hand)
apps/voxel/src/game/music/songs/<theme>/<name>.json  the sidecar (below): the only file the game reads to know the song exists
```

`<theme>` is a theme id from `src/game/music/themes.js`: title, meadow, forest, snow, desert, ocean, swamp, mushroom, crystal, cave, deep, castle, dungeon, glassCity, town, age, sky, mountain, storm, boss, fireworks, underworld.

The themes of the places added in 2.3.8 to 2.3.11 are made of song files only (`src/game/music/places.js`: `songsOnly`, one pool, `pool` is always `day`). Every one of them needs at least one song (`tests/music_files.mjs` fails otherwise: a theme with nothing to play would throw in the engine). Which place plays which theme is `src/game/music/rules.js` (the priority list) and `situations.js` (what is read from the game).

| Theme id | Where it plays | Chosen by |
|---|---|---|
| front, frontAlert, frontCombat | The Front (its Age and the Front inside the shared world) | calm / soldiers within 90 blocks / a soldier fighting within 70 (`situations.js frontStance`); alert and combat loop |
| carrier | flying a plane, on or beside a carrier | `fleet.piloted`, `atCarrier` |
| dogfight | enemy aircraft within 450 blocks, a harbour strike | `airEnemyNear`; loops, starts at once |
| dinoland | Dinosaur Valley | a dinosaur within 45 blocks |
| cinder | the Cinderlands (not the Keep) | the biome rows' music mood |
| meteor | a meteor storm falling (outdoors) | `meteors.skyActive()`; loops |
| fallen | a village the plague took | a fallen citizen within 40 blocks |
| coaster | riding a coaster | `rails.ride` on a coaster track; loops |
| wild | a wild place | the plan of the wild place under the player |
| nookWater, nookCrystal, nookRoots, nookWorks, nookBone | cave nooks, by family | the deep biome probe (`places.js NOOK_FAMILY`) |

These themes have no music box (a recorded box would be one more block id); right click on a blank box in their place says so. `<name>` is lowercase words joined by `-`. Nothing else is edited to add a song: Vite finds every sidecar with `import.meta.glob` (`songs_registry.js`), so two composers never touch the same file.

## The sidecar

```json
{
  "title": "Morning Fields",
  "theme": "meadow",
  "pool": "day"
}
```

| Field | Required | Meaning |
|---|---|---|
| `title` | yes | Shown in Settings, About ("Morning Fields (Meadow): original, made with Penguin Beats."). Plain words, no trademarks. |
| `theme` | yes | A theme id. Must equal the folder name. |
| `pool` | yes | `"day"` or `"night"`: the pool of the theme the song joins. For themes with `pick: "chance"` the two pools are simply the two sets. |
| `file` | no | The opus path under `public/audio/music/`. Default `<theme>/<name>.opus`. |
| `loop` | no | `{"start": s, "end": s}` in seconds, used only when the song loops (a music box, "always loop" wishes). Default: the whole file, looped by the browser's own loop. A loop with its own points seeks back once per frame, so the seam can be up to one frame (about 16 ms) late: render the song so the whole file loops and leave this out. |
| `gain` | no | Linear loudness trim, default 1. Songs are rendered to -18 LUFS, so this stays 1 unless a measurement says otherwise. |
| `world` | no | Play only in that world (`"moon"`), and then alone with the other songs for that world. Default: every world. |
| `exclusive` | no | `true`: the generated pieces of this theme and pool are not played, only the songs (and the scored Clair de Lune, which always stays). Default `false`: songs and generated pieces alternate. |
| `credit` | no | Replaces the credit line in Settings, About. |

Any other field is an error (a typo must not pass quietly). A bad sidecar throws at startup with its path.

## Render one command

```
node apps/voxel/tools/music/render.mjs <theme>/<name> [--tail=6] [--lufs=-18] [--mono] [--bitrate=96k] [--skip-render] [--source=FILE]
```

1. Starts the Beats dev server (a free port in 33000 to 38999) and headless Chromium (puppeteer from `apps/beats`), and renders the project with `__engine.renderWav` (the render behind File > Export WAV, an `OfflineAudioContext`). Beats renders **in the browser only**; there is no Node renderer. Needs `apps/beats/node_modules`.
2. `finish.py`: the render is the song followed by `--tail` seconds of ringing; the tail is added onto the first seconds and cut off, so the last sample flows into the first (a loop). Then the gain brings it to -18 LUFS (held back so the true peak stays under -1.5 dBFS), and ffmpeg writes opus (48 kHz, 96 kbps VBR, `--mono` for one channel).
3. `analyze.py` measures the opus and prints PASS/FAIL lines; the exit code is 1 when one fails (the opus is still written).

`--skip-render` runs steps 2 and 3 on the WAV already in `agents/.scratchpad/music/<theme>/<name>.wav`. On the shared build machine run the command through `agents/.scratchpad/tools/browser_slot.sh` (a RAM limiter for Chromium). A song with many WebSurge channels renders for many minutes.

Check any opus alone: `python3 apps/voxel/tools/music/analyze.py <file.opus>` or `--all`.

## The checks (analyze.py), with the reasons

| Check | Limit | Why |
|---|---|---|
| Duration | 30 to 240 s | The owner's brief: songs are 2 to 4 minutes; the sung songs that gnome performers sing are 40 to 90 s (music295). |
| Integrated loudness | -18 LUFS +- 1.5 | One level for all songs; opus coding and a held-back peak move it a little. |
| True peak (4x oversampled) | at most -1.0 dBFS | The owner's ceiling; inter-sample peaks count because players resample. |
| Loop seam | jump from the last sample to the first at most 2x the file's own p99.9 sample-to-sample jump | A bigger jump is a click. About 1x is a continuous waveform. |
| Silence | no 100 ms window below -60 dBFS RMS lasting over 2 s | Dead air in the middle of a loop. |
| Bands | printed only | Energy per band relative to the loudest band, for eyeballing the balance (sub, bass, low-mid, mid, high-mid, air). |

**Nobody listens to these songs while making them.** The numbers prove: no clicks at the seam, no clipping, one loudness, no silence, a sane spectrum. They do not prove the music is good.

## How the game plays a song file

- The pool of a theme and pool name is the generated arrangements plus the songs (`songs.js mergePool`); the engine alternates through it as before. `exclusive` songs replace the generated pieces; Clair de Lune always stays.
- A song loads when the theme is wished and the song is picked, never at world load: an `<audio>` element streams the file (`filesong.js`), connected through Web Audio into the same music bus as the generated music, so the music volume, mute, the master compressor and the crossfade (3.5 s in, 6 s out) apply. Nothing is decoded into memory as a whole.
- It starts when enough is buffered (until then nothing plays and nothing else is fetched). One performance is one play-through, then the usual silence of the "Music frequency" setting. A loop wish (a music box) loops it.
- A suspended audio context pauses the song; a running one resumes it. A file that fails to load or play is reported like any load failure and thrown by the engine (no silent fallback).

## Tests

- `node apps/voxel/tests/music_files.mjs`: every sidecar parses and points at an existing opus (with duration and loop points checked by ffprobe), every opus has a sidecar, every theme and pool resolves, and the engine plays a song file with stub audio.
- `python3 -m doctest apps/voxel/tools/music/analyze.py` and `finish.py`.

## Compositions: songs as plain data, played by a sampled sound bank (music295)

A composition is `src/game/music/compositions/<theme>/<name>.js` exporting `SONG`, a JSON-like object (tracks, instrument names, notes with beat/dur/pitch/vel, tempo, key, sung syllables with phonemes; format in `compositions/schema.js`, writing helpers in `compositions/author.js`). It holds no playback code, so Penguin Beats (or anything else) can import it. Rendering:

```
bash apps/voxel/tools/music/get_sound_bank.sh            # once: downloads GeneralUser GS (30 MB, never shipped)
node apps/voxel/tools/music/bake_words.mjs <theme>/<name>        # sung songs: words file -> phonemes (<name>_tokens.js)
node apps/voxel/tools/music/voice_stem.mjs <theme>/<name>         # sung songs: the Penguin Voice stem (Chromium; use browser_slot.sh)
node apps/voxel/tools/music/compose_render.mjs <theme>/<name> [--voice=agents/.scratchpad/music/<theme>/<name>/voice.wav]
```

`compose_render.mjs` plays each instrument track with spessasynth_core (a SoundFont synth) and the sound bank, and `master.py` mixes (per-family EQ, pan, a convolution room per `room`: hall, cave, open, chapel, chamber; tape wow and soft saturation; a bus compressor; a limiter; -18 LUFS) and writes `public/audio/music/<theme>/<name>.opus`, a small preview copy and the measured numbers into `agents/reports/music295_audio/`. The sidecar `songs/<theme>/<name>.json` is written by hand (`moods` lists the words of the moment the song suits: dawn, day, dusk, night, rain, snow, tense). `node apps/voxel/tests/compositions295.mjs` checks every composition.
