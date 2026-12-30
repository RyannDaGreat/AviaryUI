// Frontier v6 speech acts (report section 23): the one conversation API for sim NPCs, later LLM-played NPCs and the player. An act is
// {act, payload (real ids), effect (what changed in the listener)}; the words come from a separate verbalizer (say), so an LLM can
// replace the templates and a human's free text can be parsed into an act. Every act is logged as an adapter event of kind "speech".
import {JOBS} from "./data.js";

/** Why a person talks (report 23.5 M1): a need of the listener, a plan or goal, or a belief the talk corrects. */
export const MOTIVES = ["need", "plan", "belief"];

/** Speech acts v6 uses (the owner's list); payload and effect fields per act are documented in say(). */
export const ACTS = ["inform", "ask", "request", "offer", "warn", "promise", "refuse", "accept", "thank", "threaten"];

/**
 * Pure function. Plain words for a speech act (the template verbalizer). names: {s, n} display names of speaker and listener;
 * towns: town names by id. Payload fields: road {edge, a, b, water}; job {job, told}; town {town, pay}; goal {goal text}; loan {coin, by}.
 * @example say("warn", {topic: "road", a: "Oakfell", b: "Coldfield"}, {s: "Wren", n: "Tam"}) // "Wren warned Tam: the road between Oakfell and Coldfield is held by bandits"
 * @example say("inform", {topic: "pay", job: 7, told: 9.2}, {s: "Wren", n: "Tam"}) // "Tam asked Wren about smith work; Wren said it pays about 9.2 a day"
 */
export function say(act, p, names) {
  const {s, n} = names;
  if (act === "warn" && p.topic === "road") return s + " warned " + n + ": the road between " + p.a + " and " + p.b + " is held by " + (p.water ? "pirates" : "bandits");
  if (act === "inform" && p.topic === "pay") return n + " asked " + s + " about " + JOBS[p.job] + " work; " + s + " said it pays about " + p.told.toFixed(1) + " a day";
  if (act === "inform" && p.topic === "town") return n + " asked " + s + " about other towns; " + s + " said work in " + p.townName + " pays about " + p.pay.toFixed(1) + " a day";
  if (act === "inform" && p.topic === "goal") return s + " told " + n + " " + p.text;
  if (act === "offer" && p.topic === "teach") return s + " offered to teach " + n + " the " + JOBS[p.job] + "'s craft";
  if (act === "request" && p.topic === "loan") return n + " asked " + s + " for " + p.coin + " coin and promised to pay it back within " + p.days + " days; " + s + " agreed";
  if (act === "thank" && p.topic === "repay") return s + " thanked " + n + " for paying back the " + p.coin + " coin on time";
  throw new Error("speech: no words for act " + act + " / " + p.topic);
}

/**
 * Command. Logs a speech act as an adapter event (kind "speech"): actors [speaker, listener], data {act, payload, effect, motive}, text
 * from say(). motive = {kind: "need" | "plan" | "belief", ref} (the need name, the plan's event id, or the belief the talk changes).
 * Returns the event index. Throws on an act outside ACTS, an empty effect or a missing motive (no talk without a reason and an effect).
 */
export function speak(w, log, townId, act, s, n, payload, effect, cause, names, motive) {
  if (!ACTS.includes(act)) throw new Error("speech: unknown act " + act);
  if (!effect || !Object.keys(effect).length) throw new Error("speech: act " + act + " has no effect");
  if (!motive || !MOTIVES.includes(motive.kind) || motive.ref === undefined) throw new Error("speech: act " + act + " has no motive");
  return log(w, "speech", townId, [s.id, n.id], cause, say(act, payload, names), {act, payload, effect, motive});
}
