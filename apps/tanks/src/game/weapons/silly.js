/** Silly weapons: a gamble and a pie in the face. */
import {weapon, launch, blast, onImpact} from "./kit.js";
import {WEAPONS} from "./index.js";  // circular on purpose: the dip picks from the finished catalogue when it fires, never while loading

// Custard Pie
const PIE_GRAVITY = 0.6;           // floaty
const PIE_WIND = 1.5;              // and the wind carries it
const PIE_REACH = 40;              // every tank this close to the splat gets the pie
const PIE_BLAST = blast(16, 4, {kind: "cream", crater: false, soft: true});

/** Query. The weapons Lucky Dip can pick: shots that aim and fire (no self items, no other dips). */
const dipPool = (self) => WEAPONS.filter((w) => w.id !== self && (w.ai.kind === "ballistic" || w.ai.kind === "beam"));

export default [
  weapon({
    id: "luckydip", name: "Lucky Dip", group: "Silly", icon: "mdi:gift", rating: 3, sfx: "pop",
    desc: "Fires a random weapon from the catalogue. You find out which when it flies.", ai: {r: 45, dmg: 38},
    fire(g, tank, aim) {
      const pick = g.rng.pick(dipPool("luckydip"));
      g.emit({t: "dip", weapon: pick.id, name: pick.name});
      pick.fire(g, tank, aim);
    },
  }),
  weapon({
    id: "custardpie", name: "Custard Pie", group: "Silly", icon: "mdi:cupcake", rating: 1, sfx: "whoopee",
    desc: "A floaty pie. A tank it hits is covered in cream and has less power next turn.", ai: {r: 40, dmg: 20, carrier: {gravMul: PIE_GRAVITY, windMul: PIE_WIND}},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "pie", color: "#fff6e0", r: 5, trail: "none", gravMul: PIE_GRAVITY, windMul: PIE_WIND,
      ...onImpact((game, p, h) => {
        game.explode(h.x, h.y, {...PIE_BLAST, owner: p.owner, weapon: p.weapon});
        for (const t of game.tanksNear(h.x, h.y, PIE_REACH)) game.pie(t);
        game.emit({t: "sfx", name: "splat", x: h.x, y: h.y});
      }),
    }),
  }),
];
