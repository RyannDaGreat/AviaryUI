// Building blocks for the demo projects (demos/index.js). Every demo is plain project JSON built from generated media
// only: GLSL generator scenes, titles, solids, adjustment clips and synthesized music. The music's beat grid
// (engine/music.js structure) gives the cut points, so the edits land on the beat. Nothing here renders: music renders
// lazily when the media pool loads the project.

import {newProject, newTrack, newMedia, newClip, newEffect, clipEnd} from "../model/project.js";
import {setKey} from "../model/anim.js";
import {effectSpec} from "../engine/effects.js";
import {transitionSpec} from "../engine/transitions.js";
import {generatorSpec, generatorDefaults} from "../engine/generators.js";
import {defaultTitle} from "../engine/titles.js";
import {RECIPES, structure} from "../engine/music.js";

const TIME_EPSILON = 1e-6;  // seconds: float slack when comparing clip edges (far below one frame)

/**
 * Near-pure function (new ids). An empty project with named tracks in display order (video top-first, then audio).
 *
 * @param {string} name
 * @param {string[]} videoNames - Top first, e.g. ["Titles", "Look", "Shots"]
 * @param {string[]} audioNames - e.g. ["Music"]
 * @returns {{project: object, track: Object<string, string>}} The project and a name -> track id map
 *
 * @example demoProject("Intro", ["Titles", "Shots"], ["Music"]).project.tracks.map(t => t.name) // ["Titles", "Shots", "Music"]
 */
export function demoProject(name, videoNames, audioNames) {
  const project = newProject({name});
  project.tracks = [...videoNames.map(trackName => newTrack("video", trackName)), ...audioNames.map(trackName => newTrack("audio", trackName))];
  const track = Object.fromEntries(project.tracks.map(entry => [entry.name, entry.id]));
  return {project, track};
}

/**
 * Command (adds to project.media). A generator scene with params over the generator's defaults.
 *
 * @param {object} project
 * @param {string} generator - engine/generators.js id
 * @param {object} [params]
 * @param {{name?: string, seed?: number}} [options]
 * @returns {object} Media
 *
 * @example addGenerator(project, "aurora", {intensity: 1.4}).source.params.intensity // 1.4
 */
export function addGenerator(project, generator, params = {}, {name, seed} = {}) {
  const spec = generatorSpec(generator);
  const unknown = Object.keys(params).filter(key => !spec.params.some(param => param.key === key));
  if (unknown.length) throw new Error(`Generator "${generator}" has no params ${unknown.join(", ")}`);
  const source = {type: "generator", generator, params: {...generatorDefaults(spec), ...params}, ...(seed === undefined ? {} : {seed})};
  const media = newMedia({name: name ?? spec.name, kind: "generator", source});
  project.media[media.id] = media;
  return media;
}

/**
 * Command (adds to project.media). A synthesized music piece of a whole number of bars.
 *
 * @param {object} project
 * @param {string} recipe - engine/music.js RECIPES id
 * @param {{seed?: number, bpm?: number, duration?: number}} [options] - duration is rounded to whole bars
 * @returns {{media: object, plan: object}} The media and its structure (beat grid and sections)
 *
 * @example addMusic(project, "neon-sting", {duration: 10}).plan.barTimes // [0, 2, 4, 6, 8]
 */
export function addMusic(project, recipe, {seed = 1, bpm, duration} = {}) {
  const entry = RECIPES.find(candidate => candidate.id === recipe);
  if (!entry) throw new Error(`Unknown music recipe "${recipe}"`);
  const plan = structure(recipe, bpm ?? entry.defaultBpm, duration ?? entry.defaultDuration);
  const media = newMedia({name: entry.name, kind: "music", duration: plan.duration, hasAudio: true, width: 0, height: 0,
    source: {type: "music", recipe, seed, bpm: plan.bpm, duration: plan.duration}});
  project.media[media.id] = media;
  return {media, plan};
}

/**
 * Command (adds to project.clips). Places a clip; `fields` overrides newClip defaults.
 *
 * @param {object} project
 * @param {object} fields - At least trackId, kind, start, duration
 * @returns {object} Clip
 *
 * @example addClip(project, {trackId, kind: "solid", solid: {color: [0, 0, 0]}, start: 9, duration: 1}).id // "clip-…"
 */
export function addClip(project, fields) {
  const clip = newClip(fields);
  project.clips[clip.id] = clip;
  return clip;
}

/**
 * Command (adds to project.clips). A clip showing a media from start for duration (source from `in`).
 *
 * @param {object} project
 * @param {string} trackId
 * @param {object} media
 * @param {number} start
 * @param {number} duration
 * @param {object} [fields] - Any clip field (in, transform, effects, transition, volume…)
 * @returns {object} Clip
 *
 * @example addMediaClip(project, track.Shots, aurora, 2, 3).mediaId === aurora.id // true
 */
export const addMediaClip = (project, trackId, media, start, duration, fields = {}) =>
  addClip(project, {trackId, kind: "media", mediaId: media.id, name: media.name, start, duration, ...fields});

/**
 * Command (adds to project.clips). A title clip: a preset's look with `look` fields over it.
 *
 * @param {object} project
 * @param {string} trackId
 * @param {string} preset - engine/titles.js TITLE_PRESETS id
 * @param {object} look - Title fields (text, subtitle, font, size, x, y, colours, durations…)
 * @param {number} start
 * @param {number} duration
 * @param {object} [fields] - Clip fields (transform, effects, transition…)
 * @returns {object} Clip
 *
 * @example addTitle(project, track.Titles, "lowerThird", {text: "Halvard Ridge"}, 6, 2.5).title.align // "left"
 */
export function addTitle(project, trackId, preset, look, start, duration, fields = {}) {
  const title = {...defaultTitle(preset), ...look};
  return addClip(project, {trackId, kind: "title", title, name: title.text.replace(/\n/g, " "), start, duration, ...fields});
}

/**
 * Near-pure function (new id). An effect instance: registry defaults with `params` over them.
 *
 * @param {string} type - engine/effects.js EFFECTS type
 * @param {object} [params]
 * @returns {object} Effect
 *
 * @example fx("vignette", {amount: 0.4}).params // {amount: 0.4, radius: 0.75, softness: 0.45, color: [0, 0, 0]}
 */
export function fx(type, params = {}) {
  const spec = effectSpec(type);
  const unknown = Object.keys(params).filter(key => !spec.params.some(param => param.key === key));
  if (unknown.length) throw new Error(`Effect "${type}" has no params ${unknown.join(", ")}`);
  return newEffect(spec, params);
}

/**
 * Pure function. A clip transition; throws on an unknown type.
 *
 * @param {string} type - engine/transitions.js TRANSITIONS type
 * @param {number} duration - Seconds
 * @param {object} [params]
 * @param {string} [ease]
 * @returns {{type: string, duration: number, ease: string, params: object}}
 *
 * @example transition("push", 0.4, {direction: "right"}) // {type: "push", duration: 0.4, ease: "easeInOut", params: {direction: "right"}}
 */
export function transition(type, duration, params = {}, ease = "easeInOut") {
  transitionSpec(type);
  return {type, duration, ease, params};
}

/**
 * Pure function. A keyframed track through [t, v, ease] points (t in clip seconds).
 *
 * @param {Array<[number, number|number[], string?]>} points
 * @returns {{keys: Array}}
 *
 * @example keys([[0, 1, "expoOut"], [0.4, 1.2]]).keys // [{t: 0, v: 1, ease: "expoOut"}, {t: 0.4, v: 1.2, ease: "easeInOut"}]
 */
export const keys = points => points.reduce((param, [t, v, ease]) => setKey(param, t, v, ease ?? "easeInOut"), null);

/**
 * Pure function. A transform with any field overridden (static numbers or keyframed tracks).
 *
 * @param {object} [fields] - x, y, scale, rotation, anchorX, anchorY
 * @returns {object}
 *
 * @example transform({scale: 1.1}) // {x: 0, y: 0, scale: 1.1, rotation: 0, anchorX: 0, anchorY: 0}
 */
export const transform = (fields = {}) => ({x: 0, y: 0, scale: 1, rotation: 0, anchorX: 0, anchorY: 0, ...fields});

/**
 * Pure function. A slow push-in over a shot: scale from `from` to `to` and a horizontal drift, linear so cuts never
 * stall the move. Keep `from` above 1 by at least the drift so the frame edge never shows.
 *
 * @param {number} duration - Clip seconds
 * @param {{from?: number, to?: number, drift?: number}} [options] - drift: project pixels moved left (negative: right)
 * @returns {object} Transform
 *
 * @example pushIn(3).scale.keys.map(key => key.v) // [1.04, 1.12]
 */
export function pushIn(duration, {from = 1.04, to = 1.12, drift = 0} = {}) {
  return transform({scale: keys([[0, from, "linear"], [duration, to]]), x: drift ? keys([[0, drift / 2, "linear"], [duration, -drift / 2]]) : 0});
}

/**
 * Pure function. A list of clip spans that tile a range back to back from cut times.
 *
 * @param {number[]} cuts - Ascending times; the last one is the end
 * @returns {Array<{start: number, duration: number}>}
 *
 * @example spans([0, 2, 5]) // [{start: 0, duration: 2}, {start: 2, duration: 3}]
 */
export const spans = cuts => cuts.slice(0, -1).map((start, i) => ({start, duration: cuts[i + 1] - start}));

/**
 * Near-pure function (new id). A timeline marker.
 *
 * @param {number} t
 * @param {string} label
 * @returns {{id: string, t: number, label: string}}
 *
 * @example marker(2, "Drop").label // "Drop"
 */
export const marker = (t, label) => ({id: `marker-${label.toLowerCase().replace(/\W+/g, "-")}-${Math.round(t * 1000)}`, t, label});

/**
 * Pure function. Markers at the start of each music section (skipping the first, which is at zero).
 *
 * @param {object} plan - engine/music.js structure()
 * @returns {Array<{id: string, t: number, label: string}>}
 *
 * @example sectionMarkers(structure("neon-sting", 120, 10)).map(m => m.label) // ["Drop", "Outro"]
 */
export const sectionMarkers = plan => plan.sections.slice(1).map(section => marker(section.start, section.name[0].toUpperCase() + section.name.slice(1)));

/**
 * Pure function. Every problem that would make a project load wrong: clips on missing tracks or of the wrong track
 * kind, missing media, overlapping clips on one track, unknown effect types, zero-length clips. Empty when sound.
 *
 * @param {object} project
 * @returns {string[]}
 *
 * @example projectProblems({tracks: [{id: "v", kind: "video"}], media: {}, clips: {a: {id: "a", trackId: "v", kind: "solid", start: 0, duration: 2, effects: []},
 *   b: {id: "b", trackId: "v", kind: "solid", start: 1, duration: 2, effects: []}}}) // ['"" overlaps "" on track v']
 */
export function projectProblems(project) {
  const problems = [];
  const tracks = Object.fromEntries(project.tracks.map(entry => [entry.id, entry]));
  const clips = Object.values(project.clips);
  for (const clip of clips) {
    const track = tracks[clip.trackId];
    if (!track) problems.push(`"${clip.name}" is on missing track ${clip.trackId}`);
    if (!(clip.duration > 0)) problems.push(`"${clip.name}" has no length`);
    const media = clip.kind === "media" ? project.media[clip.mediaId] : null;
    if (clip.kind === "media" && !media) problems.push(`"${clip.name}" uses missing media ${clip.mediaId}`);
    const wantsAudio = media?.kind === "music" || media?.kind === "audio";
    if (track && media && (track.kind === "audio") !== wantsAudio) problems.push(`"${clip.name}" is on a ${track.kind} track`);
    if (track && !media && track.kind === "audio") problems.push(`"${clip.name}" (${clip.kind}) is on an audio track`);
    for (const effect of clip.effects ?? []) {
      try { effectSpec(effect.type); } catch (error) { problems.push(`"${clip.name}": ${error.message}`); }
    }
  }
  for (const track of project.tracks) {
    const onTrack = clips.filter(clip => clip.trackId === track.id).sort((a, b) => a.start - b.start);
    onTrack.slice(1).forEach((clip, i) => {
      if (clip.start < clipEnd(onTrack[i]) - TIME_EPSILON) problems.push(`"${clip.name}" overlaps "${onTrack[i].name}" on track ${track.id}`);
    });
  }
  return problems;
}

/**
 * Pure function. The project itself, after checking it has no problems (throws listing them otherwise).
 *
 * @param {object} project
 * @returns {object} The same project
 *
 * @example checked(project) === project // true for a sound project
 */
export function checked(project) {
  const problems = projectProblems(project);
  if (problems.length) throw new Error(`Demo "${project.name}" is broken:\n${problems.join("\n")}`);
  return project;
}
