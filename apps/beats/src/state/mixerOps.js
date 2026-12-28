/**
 * Mixer edits: add and remove inserts, effects and sends. Each Command here is one undo step (`edit`).
 */
import {EFFECTS} from "../model/specs.js";
import {MASTER, createMixerTrack, createEffect} from "../model/project.js";
import {app, edit, fixSelection} from "./app.svelte.js";
import {view} from "./views.svelte.js";
import {removeAutomationsWhere} from "./automation.js";

/**
 * Pure function. What removing a mixer track touches: how many channels play through it and how many automations
 * (and their clips) point at it or its effects.
 *
 * Examples:
 *     >>> describeRemoval({channels: [{mixer: "a"}, {mixer: "b"}], automations: [{target: {scope: "mixer", id: "a"}}]}, "a")  // {channels: 1, automations: 1}
 */
export function describeRemoval(project, id) {
  return {
    channels: project.channels.filter(channel => channel.mixer === id).length,
    automations: project.automations.filter(automation => automation.target.id === id && automation.target.scope !== "channel").length,
  };
}

/**
 * Command. Add a new insert after the last one and select it.
 *
 * @returns {string} The new track's id
 */
export function addMixerTrack() {
  const track = createMixerTrack(`Insert ${app.project.mixer.length}`);
  edit(project => { project.mixer.push(track); });
  app.mixerId = track.id;
  app.inspect = "mixer";
  return track.id;
}

/**
 * Command. Remove an insert (never the master). Channels routed to it fall back to the master, sends to it and sidechains
 * keyed by it are cleared, and automations of it or its effects go with their clips. One undo step.
 *
 * @param {string} id - Mixer track id
 */
export function removeMixerTrack(id) {
  if (id === MASTER) throw new Error("The master cannot be removed.");
  edit(project => {
    for (const channel of project.channels) if (channel.mixer === id) channel.mixer = MASTER;
    project.mixer = project.mixer.filter(track => track.id !== id);
    for (const track of project.mixer) {
      track.sends = track.sends.filter(send => send.to !== id);
      for (const effect of track.effects) for (const spec of EFFECTS[effect.type].specs) if (spec.kind === "track" && effect.params[spec.key] === id) effect.params[spec.key] = "";
    }
    removeAutomationsWhere(project, automation => automation.target.id === id && automation.target.scope !== "channel");
    fixSelection();
  });
}

/**
 * Command. Add an effect of a type at the end of a track's chain and show it in the inspector.
 *
 * @param {string} trackId - Mixer track id
 * @param {string} type - EFFECTS key
 */
export function addEffect(trackId, type) {
  const effect = createEffect(type);
  edit(project => { project.mixer.find(track => track.id === trackId).effects.push(effect); });
  app.mixerId = trackId;
  app.inspect = "mixer";
  view.focus = {trackId, effectId: effect.id, nonce: view.focus.nonce + 1};
}

/**
 * Command. Remove an effect from a track's chain. Automations of it go with their clips. One undo step.
 *
 * @param {string} trackId - Mixer track id
 * @param {string} effectId - Effect id
 */
export function removeEffect(trackId, effectId) {
  edit(project => {
    const track = project.mixer.find(each => each.id === trackId);
    track.effects = track.effects.filter(effect => effect.id !== effectId);
    removeAutomationsWhere(project, automation => automation.target.scope === "effect" && automation.target.effect === effectId);
  });
}

/**
 * Command. Move an effect to another place in its chain (one undo step). Does nothing outside the chain.
 *
 * @param {string} trackId - Mixer track id
 * @param {string} effectId - Effect id
 * @param {number} to - New index
 */
export function moveEffect(trackId, effectId, to) {
  const track = app.project.mixer.find(each => each.id === trackId), from = track.effects.findIndex(effect => effect.id === effectId);
  if (from < 0 || to < 0 || to >= track.effects.length || to === from) return;
  edit(() => {
    const [effect] = track.effects.splice(from, 1);
    track.effects.splice(to, 0, effect);
  });
}

/**
 * Pure function. The send amount from one track to another (0 when there is none).
 *
 * Examples:
 *     >>> sendAmount({sends: [{to: "x", amount: 0.3}]}, "x")  // 0.3
 *     >>> sendAmount({sends: []}, "x")                          // 0
 */
export const sendAmount = (track, to) => track.sends.find(send => send.to === to)?.amount ?? 0;

/**
 * Command. Set a send's amount directly on the project (for a gesture): an amount above 0 updates or adds the send, 0
 * removes it. Call inside beginGesture/endGesture or edit.
 *
 * @param {object} track - The sending mixer track (live project object)
 * @param {string} to - Receiving track id
 * @param {number} amount - Send level 0..1
 */
export function setSend(track, to, amount) {
  const existing = track.sends.find(send => send.to === to);
  if (amount <= 0) { if (existing) track.sends = track.sends.filter(send => send.to !== to); }
  else if (existing) existing.amount = amount;
  else track.sends.push({to, amount});
}
