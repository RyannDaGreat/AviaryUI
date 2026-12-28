/*
  Scripted proof of Needle's rules. Events are fired the way the physics would fire them (a letter target hit, a ramp
  shot, a ball dropping into a vault), and the test checks what the rules did. Run: node tests/needle.mjs
*/
import {needle} from "../src/game/tables/needle.js";
import {Game} from "../src/game/game.js";

const FPS = 60;
let failures = 0;
const check = (ok, message) => { if (!ok) { failures++; console.log("FAIL:", message); } else console.log("ok:  ", message); };

/** Command. Starts a game and puts one ball in play so the rules run as in a real ball. */
function freshGame() {
  const game = new Game(needle, {seed: 1});
  game.start();
  for (let i = 0; i < FPS; i++) game.update(1 / FPS, {});
  for (const ball of [...game.world.balls]) game.world.removeBall(ball);
  game.world.addBall(300, 700);
  game.phase = "play";
  return game;
}
const fire = (game, ...names) => { for (const name of names) game.fire(name, {x: 239, y: 400}); game.flush(); };
const step = (game, seconds) => { for (let i = 0; i < seconds * FPS; i++) game.update(1 / FPS, {}); };

// Letters: six hits start the wizard mode and make the letters blink fast.
let game = freshGame();
fire(game, "target:letter1", "target:letter2", "target:letter3", "target:letter4", "target:letter5");
check(!game.modes.has("wizard"), "five letters: no wizard yet");
fire(game, "target:letter6");
check(game.modes.has("wizard") && game.lights.get("letterLight1") === "fast", "six letters: the wizard mode starts and the letters blink");
const before = game.score;
fire(game, "ramp:spike");
check(game.score - before >= 50000, `wizard: a spike shot pays a 50,000 jackpot (+${game.score - before})`);
step(game, needle.rules.modes.find(mode => mode.id === "wizard").seconds + 1);
check(!game.modes.has("wizard") && game.lights.get("letterLight1") === "off", "wizard: it ends on time and the letters go dark");

// Spike shots: the third starts the thread mode, whose shots pay 25,000.
game = freshGame();
fire(game, "ramp:spike", "ramp:spike", "ramp:spike");
check(game.modes.has("thread"), "three spike shots start thread the needle");
const beforeThread = game.score;
fire(game, "ramp:spike");
check(game.score - beforeThread >= 25000, `thread: a spike shot pays a jackpot (+${game.score - beforeThread})`);
check(game.combo >= 2, `combo: quick shots raise the combo (${game.combo})`);

// Lanes: all four raise the multiplier.
game = freshGame();
fire(game, "rollover:lane1", "rollover:lane2", "rollover:lane3", "rollover:lane4");
check(game.mult === 2, `lanes: four lit lanes raise the multiplier to 2 (got ${game.mult})`);

// Orbits: six pay an extra ball.
game = freshGame();
fire(game, ...Array(6).fill("ramp:orbitL"));
check(game.extra === 1, `orbits: six orbit shots award an extra ball (extra ${game.extra})`);

// Vaults: the first ball locks, the second starts a three-ball multiball.
game = freshGame();
game.onSaucer({id: "vaultL", x: 84, y: 190}, 0); game.flush();
check(game.locked === 1, `vault: the first ball is locked (locked ${game.locked})`);
game.onSaucer({id: "vaultR", x: 394, y: 190}, 0); game.flush();
check(game.multiball, "vault: the second visit starts the multiball");
check(game.pendingServes + game.world.balls.length === 3, `multiball: three balls are in play or queued (${game.world.balls.length} + ${game.pendingServes})`);

console.log(failures === 0 ? "\nALL OK" : `\n${failures} FAILED`);
process.exit(failures ? 1 : 0);
