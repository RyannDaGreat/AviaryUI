# Audio notes

Synthesized with plain Web Audio (no samples, no AudioWorklet, so it works over plain http). Entry point: `audio.js` (`createAudio()`).

## Files
* `audio.js` glue: graph (sfx bus + music bus -> master -> compressor -> destination), settings, game events, per frame update, `debug()`.
* `synth.js` building blocks (`osc`, `noise`, `lfo`, envelopes, `O` `N` `seq` `rep` `bell` layer helpers).
* `sfx.js` recipe registry, spatial gain and pan, voice limits. Recipes: `sfx_terrain.js`, `sfx_player.js`, `sfx_weapons.js`, `sfx_creatures.js`, `sfx_bosses.js`.
* `theory.js` scales, chords, seeded random. `music_tracks.js` the track records and stings. `music_compose.js` bar-by-bar composer. `music_voices.js` instruments.
* `music_select.js` which track fits a game state. `music.js` director: look-ahead scheduler, crossfades, reverb, stings.
* Test: `node tests/audio.mjs` (fake AudioContext). Browser check: `agents/.scratchpad/burrow/audio/steps_audio.js`.

## Add a sound
Add a key to a recipe table in `sfx_*.js` (a list of `O(...)` and `N(...)` layers). `tests/audio.mjs` scans `src` for every emitted key and fails when one has no recipe. At runtime an unknown key is reported once with `console.error` and skipped.

## Add a track
Add a record to `music_tracks.js` (see the field list at the top of that file). Surface biomes need `<biome>_day` and `<biome>_night`; underground biomes use the biome key; bosses use the `music` field of `data/bosses.js`; world events use `event_<key>`.

## What the engine does
`engine.audio.update(game, dt, camera)` each frame and `attach` / `detach`. `attach` also arms a one-shot first-input listener that calls `resume()`.
Not wired yet: `audio.applySettings(settings.audio)` (call it each frame or on change; it is cheap) and `audio.playTitle()` / `audio.stopTitle()` for a title screen with no game.
