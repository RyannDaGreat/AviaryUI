// The chat log has no line limit, and a post stays cheap however long the log is. No browser.
// Run: node tests/chat_unit.mjs
import assert from "node:assert/strict";
import {Chat} from "../src/game/chat.js";

const LINES = 50000, FORMER_LIMIT = 500, SLOW_POST_MS = 1;  // the average post must stay far below a millisecond even in a long log
const chat = new Chat(() => 0);
let heard = 0;
chat.subscribe(() => { heard++; });
const start = performance.now();
for (let i = 0; i < LINES; i++) chat.post(`line ${i}`);
const perPost = (performance.now() - start) / LINES;
assert.equal(chat.lines.length, LINES);
assert.ok(LINES > FORMER_LIMIT);
assert.equal(chat.lines[0].text, "line 0", "the oldest line is still there");
assert.equal(heard, LINES);
assert.ok(perPost < SLOW_POST_MS, `${perPost.toFixed(4)} ms per post`);
console.log(`ok  ${LINES} lines kept, ${perPost.toFixed(4)} ms per post`);
