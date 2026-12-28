/**
 * Crawlers: shells that travel along or under the ground after they land. Rollers use the shared rolling engine (rolling.js);
 * the Gopher moves under the surface by itself.
 */
import {weapon, launch, blast, detonate, groundAt} from "./kit.js";
import {rolling, layMine} from "./rolling.js";
import {GRAVITY} from "../consts.js";

const NEVER_HIT_GROUND = 1e9;      // a "ghost" time so long that a burrowing shell never touches ground again

// Plow Ball
const PLOW_SPEED = 120;            // px/s on landing
const PLOW_LIFE = 7;               // seconds from landing to the forced blast
const PLOW_FRICTION = 20;          // px/s^2 lost on flat ground
const PLOW_SLOPE_PULL = 0.7;       // share of gravity that pulls it down a slope
const PLOW_TOP_SPEED = 360;
const PLOW_STOP_SPEED = 20;        // slower than this and it has stopped (and blows)
const PLOW_FURROW_EVERY = 5;       // px of travel between bites of the furrow
const PLOW_FURROW_BEHIND = 7;      // the bite is taken this far behind the ball, so it never digs its own way
const PLOW_FURROW_RADIUS = 8;

// Gopher
const GOPHER_SPEED = 75;           // px/s underground
const GOPHER_DEPTH = 16;           // px under the surface it tunnels at
const GOPHER_DEPTH_TOLERANCE = 5;  // it only corrects its depth when it is this far off
const GOPHER_DEPTH_SPEED = 60;     // px/s it climbs or sinks to correct its depth
const GOPHER_TUNNEL = 6;           // tunnel radius (px)
const GOPHER_POP_DISTANCE = 16;    // it bursts up when it is this close (sideways) to its target
const GOPHER_LIFE = 12;            // seconds underground before it blows wherever it is
const GOPHER_DUST_EVERY = 10;      // px of tunnel between puffs of dust on the surface

// Scuttlers
const SCUTTLERS = 3;
const SCUTTLER_GAP = 0.25;         // seconds between hatchings
const SCUTTLER_SPEED = 75;
const SCUTTLER_LIFE = 8;
const SCUTTLER_CLIMB = 7;          // tallest step a scuttler climbs (px)
const SCUTTLER_TURN_DEADZONE = 6;  // it only turns when its target is farther than this sideways

// Tumbler
const TUMBLER_START_R = 8;         // px
const TUMBLER_GROWTH = 0.05;       // px of radius per px rolled: 840 px of rolling (its life at full speed) makes a 50 px ball
const TUMBLER_SPEED = 110;
const TUMBLER_LIFE = 6;
const TUMBLER_FRICTION = 10;
const TUMBLER_TOP_SPEED = 380;
const TUMBLER_STOP_SPEED = 12;
const TUMBLER_BLAST_PER_R = 1.6;   // blast radius per px of ball radius
const TUMBLER_DAMAGE_BASE = 26;
const TUMBLER_DAMAGE_PER_R = 1.5;

// Mine Trail
const TRAIL_SPEED = 85;
const TRAIL_MINES = 3;
const TRAIL_SPACING = 30;          // px between mines
const TRAIL_LIFE = 6;
const TRAIL_MINE_BLAST = 40;
const TRAIL_MINE_DAMAGE = 52;
const TRAIL_MINE_TRIGGER = 36;     // a tank this close (px) sets a mine off
const TRAIL_MINE_LIFT = 3;         // a mine sits this far above the ground

/** Command. Takes a bite out of the ground behind a rolling ball and throws up dirt (the Plow Ball's furrow). */
function plowFurrow(g, p) {
  if (p.travel - (p.furrowAt ?? 0) < PLOW_FURROW_EVERY) return;
  p.furrowAt = p.travel;
  const x = p.x - p.dir * PLOW_FURROW_BEHIND, y = p.y + p.lift;
  g.terrain.carveCircle(x, y, PLOW_FURROW_RADIUS, true);
  g.emit({t: "fx", name: "dirtspray", x, y});
}

/** Command. Hatches one scuttler at a point; it runs towards the nearest enemy and blows on touch. */
function hatch(g, from) {
  g.spawn({
    x: from.x, y: from.y - 5, vx: 0, vy: 0, owner: from.owner, weapon: from.weapon, look: "crab", color: "#e0553a", r: 4, trail: "none",
    ...rolling({
      blast: blast(26, 28, {kind: "pop"}), speed: SCUTTLER_SPEED, life: SCUTTLER_LIFE, lift: 4, climb: SCUTTLER_CLIMB, wall: "turn", gap: "fall",
      steer(game, q) { const prey = game.nearestTank(q.x, q.y, game.tanks[q.owner]); if (prey && Math.abs(prey.x - q.x) > SCUTTLER_TURN_DEADZONE) q.dir = Math.sign(prey.x - q.x); },
    }),
  });
  g.emit({t: "sfx", name: "chirp", x: from.x, y: from.y});
}

/** Command. The Gopher bursts up: a blast at its position and a plume. */
function popGopher(g, p) {
  g.emit({t: "fx", name: "dirtspray", x: p.x, y: p.y - GOPHER_DEPTH});
  detonate(g, p);
}

/** Command. One step of the Gopher under the ground: towards the nearest enemy, at a steady depth, digging a tunnel. */
function gopherTick(g, p, h) {
  if (!p.burrowing) return;
  const prey = g.nearestTank(p.x, p.y, g.tanks[p.owner]);
  if (!prey || Math.abs(prey.x - p.x) < GOPHER_POP_DISTANCE) { popGopher(g, p); return; }
  p.x += Math.sign(prey.x - p.x) * GOPHER_SPEED * h; p.travel += GOPHER_SPEED * h;
  let top = Math.floor(p.y); while (top > 0 && g.terrain.solid(p.x, top - 1)) top--;
  const depth = p.y - top;
  if (depth < GOPHER_DEPTH - GOPHER_DEPTH_TOLERANCE) p.y += GOPHER_DEPTH_SPEED * h;
  else if (depth > GOPHER_DEPTH + GOPHER_DEPTH_TOLERANCE) p.y -= GOPHER_DEPTH_SPEED * h;
  if (Math.hypot(p.x - p.lastX, p.y - p.lastY) >= GOPHER_TUNNEL * 0.5) { g.terrain.carveCapsule(p.lastX, p.lastY, p.x, p.y, GOPHER_TUNNEL); p.lastX = p.x; p.lastY = p.y; }
  if (p.travel - (p.dustAt ?? 0) >= GOPHER_DUST_EVERY) { p.dustAt = p.travel; g.emit({t: "fx", name: "dust", x: p.x, y: top}); }
}

export default [
  weapon({
    id: "plowball", name: "Plow Ball", group: "Crawlers", icon: "mdi:tire", rating: 3, sfx: "cannon",
    desc: "An iron wheel that rolls on, plowing a deep furrow, and blows when it stops.", ai: {r: 60, dmg: 52, offset: 60},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "wheel", color: "#8a90a0", r: 8, trail: "dust",
      ...rolling({
        blast: blast(42, 52, {kind: "rock", shake: 14}), speed: PLOW_SPEED, life: PLOW_LIFE, lift: 8, wall: "stop",
        accel: GRAVITY * PLOW_SLOPE_PULL, friction: PLOW_FRICTION, maxSpeed: PLOW_TOP_SPEED, minSpeed: PLOW_STOP_SPEED, steer: plowFurrow,
      }),
    }),
  }),
  weapon({
    id: "gopher", name: "Gopher", group: "Crawlers", icon: "mdi:rodent", rating: 4, sfx: "pop",
    desc: "Digs in, tunnels under the ground to the nearest enemy, and bursts up.", ai: {r: 46, dmg: 56, offset: 40},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "gopher", color: "#c9ccd6", r: 5, trail: "smoke", blast: blast(46, 56, {kind: "rock", shake: 12}),
      hit(game, p, h) {
        if (h.kind === "tank") return game.explodeProjectile(p);
        Object.assign(p, {burrowing: true, fixed: true, ghost: NEVER_HIT_GROUND, noTanks: true, vx: 0, vy: 0, travel: 0, life: GOPHER_LIFE, expire: popGopher, trail: "none", look: "drill", r: 3});
        p.y += GOPHER_DEPTH / 2; p.lastX = p.x; p.lastY = p.y;
        game.emit({t: "sfx", name: "dig", x: p.x, y: p.y});
        return true;
      },
      tick: gopherTick,
    }),
  }),
  weapon({
    id: "scuttlers", name: "Scuttlers", group: "Crawlers", icon: "mdi:bug", rating: 3, sfx: "pop",
    desc: "Hatches three little crab bots that run at the nearest enemy and blow on touch.", ai: {r: 70, dmg: 52, offset: 60},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "pot", color: "#e0553a", r: 5, trail: "smoke", blast: blast(26, 28, {kind: "pop"}),
      hit(game, p, h) {
        if (h.kind === "tank") return game.explodeProjectile(p);
        const at = {x: h.x, y: h.y, owner: p.owner, weapon: p.weapon};
        for (let i = 0; i < SCUTTLERS; i++) game.later(i * SCUTTLER_GAP, (game2) => hatch(game2, at));
        game.emit({t: "split", x: h.x, y: h.y, color: "#ff8a6a", size: 30});
        return false;
      },
    }),
  }),
  weapon({
    id: "tumbler", name: "Tumbler", group: "Crawlers", icon: "mdi:snowman", rating: 4, sfx: "thunk",
    desc: "A snowball that grows as it rolls. The bigger it gets, the bigger the blast.", ai: {r: 70, dmg: 58, offset: 80},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "tumbler", color: "#e8f2f8", r: TUMBLER_START_R, trail: "frost",
      ...rolling({
        blast: blast(TUMBLER_START_R * TUMBLER_BLAST_PER_R, TUMBLER_DAMAGE_BASE, {kind: "rock"}), speed: TUMBLER_SPEED, life: TUMBLER_LIFE, lift: TUMBLER_START_R, wall: "stop",
        accel: GRAVITY * PLOW_SLOPE_PULL, friction: TUMBLER_FRICTION, maxSpeed: TUMBLER_TOP_SPEED, minSpeed: TUMBLER_STOP_SPEED,
        steer(game, p) {
          p.r = TUMBLER_START_R + p.travel * TUMBLER_GROWTH; p.lift = p.r;
          p.blast = blast(p.r * TUMBLER_BLAST_PER_R, TUMBLER_DAMAGE_BASE + p.r * TUMBLER_DAMAGE_PER_R, {kind: "rock", style: p.r > TUMBLER_START_R * 3 ? "crown" : undefined, shake: p.r * 0.5, punch: p.r / 60});
        },
      }),
    }),
  }),
  weapon({
    id: "minetrail", name: "Mine Trail", group: "Crawlers", icon: "mdi:mine", rating: 3, sfx: "thunk",
    desc: "Rolls a short way and drops three mines. They stay until a tank comes close.", ai: {r: 70, dmg: 62, offset: 60},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "mine", color: "#d9c04a", r: 5, trail: "none",
      ...rolling({
        blast: blast(24, 20, {kind: "pop"}), speed: TRAIL_SPEED, life: TRAIL_LIFE, lift: 4, wall: "stop", range: TRAIL_MINES * TRAIL_SPACING + 4,
        stop: (game, p) => { p.dead = true; },
        steer(game, p) {
          const n = Math.floor(p.travel / TRAIL_SPACING);
          if (n > (p.laid ?? 0) && n <= TRAIL_MINES) {
            p.laid = n;
            layMine(game, {x: p.x, y: p.y + p.lift - TRAIL_MINE_LIFT, owner: p.owner, weapon: p.weapon}, {r: TRAIL_MINE_BLAST, dmg: TRAIL_MINE_DAMAGE, trigger: TRAIL_MINE_TRIGGER});
            game.emit({t: "sfx", name: "beep", x: p.x, y: p.y});
          }
        },
      }),
    }),
  }),
];
