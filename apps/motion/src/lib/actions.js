// Editing commands used by menus, shortcuts and the timeline (README "Commands"). Each one is a Command over the store:
// it reads app.selection / app.time, runs pure operations from model/edit.js and records one undo step with commit().
// Clips on locked tracks are never edited.
import {RECIPES} from "./engine/music.js";
import {app, commit, setStatus, snapshot} from "./store.svelte.js";
import {seek, refreshPlayback} from "./player.svelte.js";
import {newClip, newMedia, newEffect, newTrack, uid, clipEnd, snapToFrame, STILL_DURATION} from "./model/project.js";
import * as edit from "./model/edit.js";
import {view, zoomView} from "./components/timeline/view.svelte.js";
import {nextTrackName} from "./components/timeline/layout.js";
import {generatorSpec, generatorDefaults} from "./engine/generators.js";
import {defaultTitle, TITLE_PRESETS} from "./engine/titles.js";
import {effectSpec} from "./engine/effects.js";
import {DEFAULT_TRANSITION_DURATION} from "./engine/transitions.js";

const DEFAULT_SOLID_COLOR = [0.16, 0.36, 0.62];  // a calm mid blue: visible against black and white backgrounds alike
let clipboard = [];  // copied clips (deep copies), pasted at the playhead

/** Query. The track of a clip. */
const trackOf = clip => app.project.tracks.find(track => track.id === clip.trackId);
/** Query. Ids among `ids` whose clips exist and sit on unlocked tracks. */
const editable = ids => ids.filter(id => app.project.clips[id] && !trackOf(app.project.clips[id]).locked);
/** Query. The selection plus linked partners, editable only. */
const selectedGroup = () => editable(edit.withLinked(app.project, app.selection));
/** Query. One frame in seconds: the shortest clip and the nudge step. */
const frame = () => 1 / app.project.fps;
/** Command. Finishes an edit: restarts audio from the playhead if playing, so the change is heard. */
const after = () => refreshPlayback();

/** Command. Splits the selected clips under the playhead, or every clip under it when none of those is selected. */
export function splitAtPlayhead() {
  const t = app.time;
  const under = editable(Object.values(app.project.clips).filter(clip => clip.start < t && t < clipEnd(clip)).map(clip => clip.id));
  const chosen = under.filter(id => app.selection.includes(id));
  const ids = editable(edit.withLinked(app.project, chosen.length ? chosen : under)).filter(id => under.includes(id));
  if (!ids.length) { setStatus("Nothing to split at the playhead"); return; }
  commit("Split", project => splitGroup(project, ids, t));
  after();
}

/**
 * Near-pure function (new ids). Splits clips at t; right halves of a linked group share one new link id.
 *
 * @param {object} project
 * @param {string[]} ids
 * @param {number} t
 * @returns {object} Project
 *
 * @example splitGroup(project, ["video-1", "audio-1"], 2) // both split at 2 s, the right halves linked together
 */
export function splitGroup(project, ids, t) {
  const links = new Map();
  let next = project;
  for (const id of ids) {
    const clip = next.clips[id];
    const rightId = uid("clip");
    next = edit.splitClip(next, id, t, rightId);
    if (!next.clips[rightId] || !clip.linkId) continue;
    if (!links.has(clip.linkId)) links.set(clip.linkId, uid("link"));
    next = edit.putClips(next, [{...next.clips[rightId], linkId: links.get(clip.linkId)}]);
  }
  return next;
}

/** Command. Splits one clip (and its linked partners under t) at timeline second t: the blade tool. */
export function bladeAt(clipId, t) {
  const ids = editable(edit.withLinked(app.project, [clipId])).filter(id => {
    const clip = app.project.clips[id];
    return clip.start < t && t < clipEnd(clip);
  });
  if (!ids.length) return;
  commit("Blade", project => splitGroup(project, ids, t));
  after();
}

/** Command. Deletes the selected clips (with linked partners), leaving gaps. */
export function deleteSelection() {
  const ids = selectedGroup();
  if (!ids.length) return;
  commit(ids.length > 1 ? "Delete clips" : "Delete clip", project => edit.deleteClips(project, ids));
  app.selection = [];
  after();
}

/** Command. Deletes the selected clips (with linked partners) and closes the gaps on their tracks. */
export function rippleDeleteSelection() {
  const ids = selectedGroup();
  if (!ids.length) return;
  commit("Ripple delete", project => edit.rippleDelete(project, ids));
  app.selection = [];
  after();
}

/** Command. Copies the selected clips (with linked partners) to the clipboard. */
export function copySelection() {
  const ids = edit.withLinked(app.project, app.selection);
  if (!ids.length) return;
  clipboard = ids.map(id => snapshot(app.project.clips[id]));
  setStatus(`Copied ${ids.length} clip${ids.length > 1 ? "s" : ""}`);
}

/** Command. Copies, then deletes, the selection. */
export function cutSelection() {
  copySelection();
  deleteSelection();
}

/** Query. The paste target: the selected track, else the track of the first clipboard clip. */
const pasteTrack = () => view.trackId && app.project.tracks.some(track => track.id === view.trackId) ? view.trackId : null;

/** Command. Pastes the clipboard at the playhead on the selected track (overwriting what it lands on). */
export function paste() {
  if (!clipboard.length) { setStatus("Clipboard is empty"); return; }
  let ids = [];
  commit("Paste", project => {
    const result = edit.pasteClips(project, clipboard, app.time, pasteTrack());
    ids = result.ids;
    return result.project;
  });
  app.selection = ids;
  after();
}

/** Command. Copies the selection to right after itself on the same tracks. */
export function duplicateSelection() {
  const ids = edit.withLinked(app.project, app.selection);
  if (!ids.length) return;
  const clips = ids.map(id => snapshot(app.project.clips[id]));
  const [, end] = edit.clipsSpan(clips);
  let placed = [];
  commit("Duplicate", project => {
    const result = edit.pasteClips(project, clips, end, null);
    placed = result.ids;
    return result.project;
  });
  app.selection = placed;
  after();
}

/** Command. Selects every clip. */
export function selectAll() {
  app.selection = Object.keys(app.project.clips);
}

/**
 * Command. Moves the selected clips (with linked partners) by whole frames.
 *
 * @param {number} frames - Negative moves left
 */
export function nudgeSelection(frames) {
  const ids = selectedGroup();
  if (!ids.length) return;
  commit("Nudge", project => edit.moveClips(project, ids, frames * frame()));
  after();
}

/**
 * Command. Moves the playhead to the previous or next edit point (any clip start or end).
 *
 * @param {-1|1} direction
 */
export function jumpToEdit(direction) {
  // on frames, as the playhead lands: an edit between two frames would otherwise pull the paused playhead back onto
  // the frame it just left, and the jump would stick there
  const frames = edit.uniqueSorted(edit.editPoints(app.project).map(t => snapToFrame(t, app.project.fps)));
  const point = edit.nextPoint(frames, snapToFrame(app.time, app.project.fps), direction);
  if (point !== undefined) seek(point);
}

/** Query. The first track of a kind, or throws (every project has both kinds, but a document could lack one). */
function firstTrack(kind) {
  const track = app.project.tracks.find(entry => entry.kind === kind);
  if (!track) throw new Error(`The project has no ${kind} track`);
  return track;
}

/** Query. trackId if it is of `kind`, else the first track of that kind. */
const trackFor = (trackId, kind) => app.project.tracks.find(track => track.id === trackId && track.kind === kind)?.id ?? firstTrack(kind).id;

/** Query. Track kind a media kind goes on. */
const mediaTrackKind = media => media.kind === "audio" || media.kind === "music" ? "audio" : "video";

/**
 * Command. Turns a drag payload (README "Drag and drop") into clips at timeline second t: media, generator, title, solid
 * or adjustment. A video with sound also places a linked audio clip on the first audio track. Selects the new clips.
 *
 * @param {{kind: string, mediaId?: string, generator?: string, preset?: string}} payload
 * @param {string|null} trackId - Track under the drop (the right kind is chosen if it does not fit)
 * @param {number} t
 * @returns {string[]} New clip ids
 */
export function addFromPayload(payload, trackId, t) {
  const start = Math.max(0, t);
  const clips = [];
  let media = null;
  if (payload.kind === "media") {
    const source = app.project.media[payload.mediaId];
    if (!source) throw new Error(`No media "${payload.mediaId}" in the project`);
    const kind = mediaTrackKind(source);
    const duration = source.duration ?? STILL_DURATION;
    const linkId = source.kind === "video" && source.hasAudio ? uid("link") : null;
    clips.push(newClip({trackId: trackFor(trackId, kind), kind: "media", mediaId: source.id, name: source.name, start, duration, linkId}));
    if (linkId) clips.push(newClip({trackId: firstTrack("audio").id, kind: "media", mediaId: source.id, name: source.name, start, duration, linkId}));
  } else if (payload.kind === "generator") {
    const spec = generatorSpec(payload.generator);
    media = newMedia({name: spec.name, kind: "generator", source: {type: "generator", generator: spec.id, params: generatorDefaults(spec)}});
    clips.push(newClip({trackId: trackFor(trackId, "video"), kind: "media", mediaId: media.id, name: spec.name, start, duration: STILL_DURATION}));
  } else if (payload.kind === "music") {  // (main agent) synthesized music from engine/music.js RECIPES
    const recipe = RECIPES.find(entry => entry.id === payload.recipe);
    if (!recipe) throw new Error(`Unknown music recipe "${payload.recipe}"`);
    media = newMedia({name: recipe.name, kind: "music", duration: recipe.defaultDuration, hasAudio: true, width: 0, height: 0,
      source: {type: "music", recipe: recipe.id, seed: 1, bpm: recipe.defaultBpm, duration: recipe.defaultDuration}});
    clips.push(newClip({trackId: trackFor(trackId, "audio"), kind: "media", mediaId: media.id, name: recipe.name, start, duration: recipe.defaultDuration}));
  } else if (payload.kind === "title") {
    const title = defaultTitle(payload.preset);
    const name = TITLE_PRESETS.find(preset => preset.id === payload.preset)?.name ?? title.text;
    clips.push(newClip({trackId: trackFor(trackId, "video"), kind: "title", title, name, start, duration: STILL_DURATION}));
  } else if (payload.kind === "solid") {
    clips.push(newClip({trackId: trackFor(trackId, "video"), kind: "solid", solid: {color: DEFAULT_SOLID_COLOR}, name: "Solid", start, duration: STILL_DURATION}));
  } else if (payload.kind === "adjustment") {
    clips.push(newClip({trackId: trackFor(trackId, "video"), kind: "adjustment", name: "Adjustment", start, duration: STILL_DURATION}));
  } else throw new Error(`Cannot place a "${payload.kind}" payload as a clip`);
  if (clips.some(clip => app.project.tracks.find(track => track.id === clip.trackId).locked)) { setStatus("That track is locked"); return []; }
  commit(clips.length > 1 ? "Add clips" : "Add clip", project => {
    const withMedia = media ? {...project, media: {...project.media, [media.id]: media}} : project;
    return edit.insertClips(withMedia, clips);
  });
  app.selection = clips.map(clip => clip.id);
  view.trackId = clips[0].trackId;
  after();
  return app.selection;
}

/**
 * Command. Adds an effect with its defaults to a clip (an effect dropped on a clip).
 *
 * @param {string} clipId
 * @param {string} type - EFFECTS type
 */
export function addEffect(clipId, type) {
  const effect = newEffect(effectSpec(type));
  commit("Add effect", project => { project.clips[clipId].effects.push(effect); });
  app.selection = [clipId];
  app.selectedEffect = effect.id;
}

/**
 * Command. Puts a transition at a clip's head (a transition dropped on a clip).
 *
 * @param {string} clipId
 * @param {string} type - TRANSITIONS type
 */
export function setTransition(clipId, type) {
  commit("Add transition", project => {
    const clip = project.clips[clipId];
    clip.transition = {type, duration: Math.min(DEFAULT_TRANSITION_DURATION, clip.duration), ease: "easeInOut"};
  });
  app.selection = [clipId];
}

/**
 * Command. Zooms the timeline about the playhead.
 *
 * @param {number} factor - > 1 zooms in; 0 fits the whole project
 */
export function zoomTimeline(factor) {
  zoomView(factor);
}

/**
 * Command. Adds an empty track: video tracks go on top (they composite last), audio tracks at the bottom. The new track
 * becomes the target for paste and drops.
 *
 * @param {"video"|"audio"} kind
 */
export function addTrack(kind) {
  const track = newTrack(kind, nextTrackName(app.project.tracks, kind));
  commit(`Add ${kind} track`, draft => { if (kind === "video") draft.tracks.unshift(track); else draft.tracks.push(track); });
  view.trackId = track.id;
}

/** Command. Adds a marker at the playhead (says so in the status line when one is already there). */
export function addMarker() {
  const {project} = app;
  const t = snapToFrame(app.time, project.fps);
  if ((project.markers ?? []).some(marker => Math.abs(marker.t - t) < 1 / project.fps / 2)) { setStatus("A marker is already here"); return; }
  commit("Add marker", draft => { draft.markers = [...(draft.markers ?? []), {id: uid("marker"), t, label: ""}]; });
}
