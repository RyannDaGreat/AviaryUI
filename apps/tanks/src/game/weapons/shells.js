/** Shells: the plain damage shot and the two big-splash bombs. One projectile, one blast. */
import {weapon, launch, blast} from "./kit.js";

const LANCER_SPEED = 1.35;        // launch speed multiplier: fast, so it flies nearly straight
const LANCER_GRAVITY = 0.35;      // share of gravity that bends it
const LANCER_WIND = 0.2;          // share of the wind that pushes it
const LANCER_HIT_STOP = [0.3, 0.22];   // slow-motion on a direct hit: [time scale, real seconds]

const ORB_SPEED = 0.85;           // the Wrecking Orb is heavy and slow
const ORB_RADIUS = 90;            // crater radius (px)
const ORB_DAMAGE = 90;
const ORB_SHAKE = 26;
const ORB_HIT_STOP = [0.35, 0.5];

const CLAP_POP_HEIGHT = 46;       // the Thunderclap goes off this far above the ground (px)
const CLAP_RADIUS = 130;          // reach of the shockwave (px)
const CLAP_DAMAGE = 48;
const CLAP_KNOCK = 3;             // push on tanks, in the units of Game.explode's `knock`
const CLAP_SCOUR_STEPS = 9;       // small bites taken out of the ground under the wave ...
const CLAP_SCOUR_SPAN = 90;       // ... spread over this half-width (px) ...
const CLAP_SCOUR_RADIUS = 12;     // ... each this big, so the surface is scoured, not cratered
const CLAP_SCOUR_DEPTH = 4;       // px under the surface the bites are centred

export default [
  weapon({
    id: "lancer", name: "Lancer", group: "Shells", icon: "mdi:needle", rating: 3, sfx: "zap",
    desc: "A very fast, nearly straight bolt. Small crater, hard hit.", ai: {r: 20, dmg: 60, carrier: {speed: LANCER_SPEED, gravMul: LANCER_GRAVITY, windMul: LANCER_WIND}},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "lance", color: "#ffffff", halo: "#7fe8ff", r: 2, trail: "streak", speed: LANCER_SPEED, gravMul: LANCER_GRAVITY, windMul: LANCER_WIND,
      blast: blast(20, 60, {kind: "zap", knock: 1.4, shake: 7}),
      hit(game, p, h) { game.explode(h.x, h.y, {...p.blast, owner: p.owner, weapon: p.weapon, slow: h.kind === "tank" ? LANCER_HIT_STOP : undefined, punch: h.kind === "tank" ? 0.6 : 0}); return false; },
    }),
  }),
  weapon({
    id: "wreckingorb", name: "Wrecking Orb", group: "Shells", icon: "mdi:sphere", rating: 5, sfx: "heavy",
    desc: "A huge, slow iron ball. Giant crater. It hurts you if you stand close.", ai: {r: ORB_RADIUS, dmg: ORB_DAMAGE, carrier: {speed: ORB_SPEED}},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "ironorb", color: "#2b2e38", halo: "#ff6a2a", r: 9, trail: "smoke", speed: ORB_SPEED,
      blast: blast(ORB_RADIUS, ORB_DAMAGE, {kind: "rock", style: "crown", shake: ORB_SHAKE, punch: 1, slow: ORB_HIT_STOP, knock: 1.6}),
    }),
  }),
  weapon({
    id: "thunderclap", name: "Thunderclap", group: "Shells", icon: "mdi:waveform", rating: 4, sfx: "whoosh",
    desc: "Pops just above the ground. A shockwave throws tanks, no crater.", ai: {r: CLAP_RADIUS, dmg: CLAP_DAMAGE},
    fire: (g, tank, aim) => {
      /** Command. The pop: a wide shockwave in the air, a scoured surface and a push on every tank in reach. */
      const pop = (game, p) => {
        const ground = game.terrain.floorBelow(p.x, p.y);
        for (let i = 0; i < CLAP_SCOUR_STEPS; i++) {
          const x = p.x + (i / (CLAP_SCOUR_STEPS - 1) * 2 - 1) * CLAP_SCOUR_SPAN;
          game.terrain.carveCircle(x, game.terrain.floorBelow(x, ground - CLAP_SCOUR_SPAN) + CLAP_SCOUR_DEPTH, CLAP_SCOUR_RADIUS, true);
        }
        game.explode(p.x, p.y, {...p.blast, owner: p.owner, weapon: p.weapon});
        p.dead = true;
      };
      launch(g, tank, aim, {
        look: "ball", color: "#e8f6ff", halo: "#bfe8ff", r: 6, trail: "frost",
        blast: blast(CLAP_RADIUS, CLAP_DAMAGE, {kind: "wind", style: "shock", crater: false, knock: CLAP_KNOCK, shake: 20, punch: 0.7, slow: [0.4, 0.3]}),
        tick(game, p) { if (p.vy > 0 && p.age > 0.3 && game.terrain.floorBelow(p.x, p.y) - p.y < CLAP_POP_HEIGHT) pop(game, p); },
        hit(game, p) { pop(game, p); return false; },
      });
    },
  }),
];
