/**
 * Channel commands shared by the rack, the browser and the inspector: add, clone and delete a channel together with
 * the notes, automation and mixer routing that belong to it. Each is one undo step.
 */
import {app, edit} from "./app.svelte.js";
import {createChannel, createMixerTrack, uid, PALETTE} from "../model/project.js";
import {INSTRUMENTS, CHANNEL_SPECS, defaults} from "../model/specs.js";
import {PRESETS} from "../audio/presets.js";
import {skyline} from "../model/lyrics.js";
import {removeAutomationsWhere} from "./automation.js";

/**
 * Command. Add a channel on its own new mixer insert and select it.
 *
 * Args:
 *     name (string), type (string): INSTRUMENTS key, params (object): overrides of the type's defaults
 */
export function addChannel(name, type, params = {}) {
  edit(project => {
    const color = PALETTE[project.channels.length % PALETTE.length];
    const insert = createMixerTrack(name, {color});
    project.mixer.push(insert);
    const channel = createChannel(name, type, {...defaults(INSTRUMENTS[type].specs), ...params}, {color, mixer: insert.id});
    project.channels.push(channel);
    app.channelId = channel.id;
    app.inspect = "channel";
  });
}

/** Command. Copy a channel (settings and its notes in every pattern) right after it, on the same insert, and select the copy. */
export function cloneChannel(channelId) {
  edit(project => {
    const source = project.channels.find(channel => channel.id === channelId);
    const copy = {...structuredClone($state.snapshot(source)), id: uid(), name: `${source.name} copy`};
    project.channels.splice(project.channels.indexOf(source) + 1, 0, copy);
    for (const pattern of project.patterns) {
      const notes = pattern.notes[channelId];
      if (notes) pattern.notes[copy.id] = notes.map(note => ({...$state.snapshot(note), id: uid()}));
    }
    app.channelId = copy.id;
  });
}

/** Command. Delete a channel, its notes, and the automation that targets it (with that automation's playlist clips). Keeps at least one channel. */
export function deleteChannel(channelId) {
  edit(project => {
    if (project.channels.length <= 1) return;
    project.channels = project.channels.filter(channel => channel.id !== channelId);
    for (const pattern of project.patterns) delete pattern.notes[channelId];
    const gone = new Set(project.automations.filter(each => each.target.scope === "channel" && each.target.id === channelId).map(each => each.id));
    project.automations = project.automations.filter(each => !gone.has(each.id));
    project.clips = project.clips.filter(clip => !(clip.type === "automation" && gone.has(clip.ref)));
    app.channelId = project.channels[0].id;
  });
}

/** The voice preset a channel gets when it starts singing. */
const SING_PRESET = "Floe";

/**
 * Command. Make a channel sing: switch it to the Penguin Voice (preset Floe; automation of knobs the voice lacks is removed).
 * A voice sings one note at a time, so where the channel plays chords only the top note of each chord stays and a note that
 * is still sounding when the next one starts is cut short. One undo step.
 *
 * @param {string} channelId
 * @returns {{notes: number, dropped: number}} how many notes the channel has now and how many chord notes were removed
 */
export function singTrack(channelId) {
  let result;
  edit(project => {
    const channel = project.channels.find(each => each.id === channelId);
    if (channel.instrument.type !== "voice") {
      const keys = new Set([...INSTRUMENTS.voice.specs, ...CHANNEL_SPECS].map(spec => spec.key));
      const preset = PRESETS.voice.find(each => each.name === SING_PRESET);
      channel.instrument = {type: "voice", params: {...defaults(INSTRUMENTS.voice.specs), ...preset.params}};
      removeAutomationsWhere(project, automation => automation.target.scope === "channel" && automation.target.id === channelId && !keys.has(automation.target.param));
    }
    let notes = 0, dropped = 0;
    for (const pattern of project.patterns) {
      if (!pattern.notes[channelId]) continue;
      const line = skyline(pattern.notes[channelId]);
      pattern.notes[channelId] = line.notes;
      notes += line.notes.length;
      dropped += line.dropped;
    }
    result = {notes, dropped};
  });
  return result;
}

/** Command. Make a channel sing (singTrack), say so in the status bar, and ask the piano roll to open the Lyrics panel for it. */
export function startSinging(channelId) {
  const {dropped} = singTrack(channelId);
  const name = app.project.channels.find(each => each.id === channelId).name;
  app.status = `${name} now sings${dropped ? `; ${dropped} chord notes removed (a voice sings one note at a time)` : ""}`;
  app.wantLyrics = true;
}
