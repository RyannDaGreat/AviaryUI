// What a talk is about, in plain words (src/game/frontier/world/chat.js topicWords, speechTopic): every reason and every speech topic the chat knows has words, none says undefined.
// Run: node tests/frontier_talk.mjs     Exit code 1 on a failure.
import {topicWords, speechTopic, lineIndex} from "../src/game/frontier/world/chat.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
for (const reason of ["warning", "haggle", "meal", "work"]) check(/^[a-z]/.test(topicWords({reason})) && !/undefined/.test(topicWords({reason})), `reason ${reason}: "${topicWords({reason})}"`);
for (const topic of ["pay", "town", "goal", "road", "loan", "repay"]) check(typeof speechTopic({data: {payload: {topic}}}) === "string", `speech topic ${topic}: "${speechTopic({data: {payload: {topic}}})}"`);
check(topicWords({reason: "inform: x", topic: "what the work pays"}) === "what the work pays", "a speech event's own topic wins");
check(topicWords({reason: "zzz"}) === "something on their minds", "an unknown reason still has words");
check(lineIndex(7, 7) === 1 && lineIndex(4, 4) === 0 && lineIndex(10, 10) === 2, "x1: the game clock gives the line (5 s a line)");
check(lineIndex(70, 7) === 2 && lineIndex(1000, 1) === 0, "x10 and x100: a line stays 3 real seconds at least");
check(lineIndex(0, 100) === 0 && lineIndex(-1, 5) < 0, "paused: the line stays; a clock set back is below 0");
console.log(failed ? `${failed} failed` : "frontier talk: ok");
process.exit(failed ? 1 : 0);
