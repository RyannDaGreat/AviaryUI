/**
 * The family and friends of a resident, as the sim holds them. Nothing here is invented:
 *  - kin (parents, partner, children) come from the story of their life (storyview.js lifeStory: the "born" and "married" events), dead kin marked;
 *  - friends: the v8 sim keeps a ranked list of the people a person loves (`identity.loved`, kind "friend" for a trust of MIND.friendTie or more); the v7 sim (the demo's default)
 *    keeps only the person's single closest tie (`mind.friend`: id, name, trust) and a count of ties (`mind.ties`), so a v7 card shows that one tie and says it is the only one held.
 * A tie of at least MIND.friendTie counts as a friend (the sim's own bar, v7/data.js); a weaker one is an acquaintance and is worded so.
 */
import {MIND} from "../v7/data.js";

/** lovedOf (v8/mind.js) stores a friend's weight as 0.6 x trust: this undoes it. */
const LOVE_PER_TRUST = 0.6;

/**
 * Pure function. The ties of one resident for their card.
 *
 * @param {{kin: {parents: object[], spouse: object[], children: object[]}}|undefined} story - lifeStory of the person (undefined while the worker has not answered)
 * @param {{mind?: {friend?: {id: number, name: string, trust: number}|null, ties?: number}, identity?: {loved: Array<{id: number, name: string, kind: string, weight: number}>}}} person - the sim's record of them
 * @returns {{kin: Array<{label: string, people: Array<{id: number, name: string, alive: boolean}>}>, friends: Array<{id: number, name: string, trust: number|null, friend: boolean}>, complete: boolean, ties: number|null}}
 *   `complete`: whether `friends` is the sim's whole list (v8) or only the closest tie (v7); `ties`: how many ties the sim counts (v7), or null
 * @example tiesOf({kin: {parents: [{id: 1, name: "Ann", alive: false}], spouse: [], children: []}}, {mind: {friend: {id: 2, name: "Bo Fry", trust: 0.62}, ties: 4}}).friends[0] // {id: 2, name: "Bo Fry", trust: 0.62, friend: true}
 * @example tiesOf(undefined, {mind: {friend: null, ties: 0}}).friends // []
 * @example tiesOf({kin: {parents: [], spouse: [], children: []}}, {identity: {loved: [{id: 3, name: "Cy", kind: "friend", weight: 0.4}, {id: 4, name: "Di", kind: "child", weight: 0.9}]}}).friends.map(f => f.name) // ["Cy"]
 */
export function tiesOf(story, person) {
  const kin = [["Parents", story?.kin.parents], ["Partner", story?.kin.spouse], ["Children", story?.kin.children]].filter(([, list]) => list?.length).map(([label, people]) => ({label, people}));
  const loved = person.identity?.loved;
  if (loved) return {kin, friends: loved.filter(l => l.kind === "friend").map(l => ({id: l.id, name: l.name, trust: +(l.weight / LOVE_PER_TRUST).toFixed(2), friend: true})), complete: true, ties: null}; 
  const f = person.mind?.friend ?? null;
  return {kin, friends: f ? [{id: f.id, name: f.name, trust: f.trust, friend: f.trust >= MIND.friendTie}] : [], complete: false, ties: person.mind?.ties ?? null};
}

/**
 * Pure function. The one line a card says about friends.
 *
 * @param {ReturnType<typeof tiesOf>} t
 * @returns {string}
 * @example friendsText({friends: [{name: "Bo Fry", trust: 0.62, friend: true}], complete: false, ties: 4}) // "Closest friend: Bo Fry (trust 0.62). The sim keeps only the closest of their 4 ties."
 * @example friendsText({friends: [], complete: false, ties: 0}) // "No friends: they know nobody well yet."
 * @example friendsText({friends: [{name: "Cy", trust: 0.1, friend: false}], complete: false, ties: 1}) // "Knows Cy a little (trust 0.1). No friend yet."
 */
export function friendsText(t) {
  const f = t.friends[0];
  if (!f) return "No friends: they know nobody well yet.";
  if (t.complete) return `Friends: ${t.friends.map(x => x.name).join(", ")}.`;
  const rest = t.ties > 1 ? ` The sim keeps only the closest of their ${t.ties} ties.` : "";
  return f.friend ? `Closest friend: ${f.name} (trust ${f.trust}).${rest}` : `Knows ${f.name} a little (trust ${f.trust}). No friend yet.${rest}`;
}
