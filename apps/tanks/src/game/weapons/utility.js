/** Utility: weapons you use on your own tank. A jump, a brick bunker, a mirror. The computer player rates them with `ai.selfValue`. */
import {weapon, dome} from "./kit.js";
import {BRICK} from "../terrain.js";

// Boosters
const JET_SPEED = 0.65;            // launch speed of the tank, as a share of the shot speed at the same power
const JET_MIN_LIFT = 140;          // px/s: even a flat aim lifts the tank, or it lands again at once
const JET_USES = 2;
const JET_WANTED_BELOW = 50;       // the computer player jumps only when its hit points are at or below this
const JET_VALUE = 10;

// Pillbox
const BOX_OUTER = 34;              // px: outer radius of the brick
const BOX_INNER = 23;              // px: the room inside (the barrel is 19 px long)
const BOX_SLIT = 7;                // px: half width of the opening on top; shells can only be fired through it
const BOX_VALUE_BASE = 8;
const BOX_VALUE_PER_HP = 0.3;      // the more hurt the computer player is, the more it wants cover

// Mirror Ward
const WARD_VALUE = 12;

/** Command. A ring flash at a tank, plus a sound. */
function selfEffect(g, tank, sound) {
  g.emit({t: "fx", name: "ring", x: tank.x, y: tank.cy, r: 36});
  g.emit({t: "sfx", name: sound, x: tank.x, y: tank.cy});
}

export default [
  weapon({
    id: "boosters", name: "Boosters", group: "Utility", icon: "mdi:rocket-launch", rating: 2, uses: JET_USES, sfx: "whoosh",
    desc: "Throws your own tank along the barrel. More power, longer jump.",
    ai: {kind: "self", selfValue: (g, tank) => tank.hp <= JET_WANTED_BELOW ? JET_VALUE : 0},
    fire(g, tank, aim) {
      g.pushTank(tank, aim.vx * JET_SPEED, Math.min(aim.vy * JET_SPEED, -JET_MIN_LIFT));
      g.emit({t: "fx", name: "jet", x: tank.x, y: tank.y, r: 30});
      g.emit({t: "sfx", name: "whoosh", x: tank.x, y: tank.cy});
    },
  }),
  weapon({
    id: "pillbox", name: "Pillbox", group: "Utility", icon: "mdi:castle", rating: 3, sfx: "stoneup",
    desc: "A brick bunker round your tank, open on top. You fire out through the slit.",
    ai: {kind: "self", selfValue: (g, tank) => BOX_VALUE_BASE + (tank.maxHp - tank.hp) * BOX_VALUE_PER_HP},
    fire(g, tank) {
      dome(g.terrain, tank.x, tank.cy, BOX_OUTER, BOX_INNER, BRICK);
      g.terrain.carveRect(tank.x - BOX_SLIT, tank.cy - BOX_OUTER - 1, tank.x + BOX_SLIT, tank.cy - BOX_INNER);
      g.emit({t: "fx", name: "dust", x: tank.x, y: tank.cy - BOX_OUTER});
      selfEffect(g, tank, "stoneup");
    },
  }),
  weapon({
    id: "mirrorward", name: "Mirror Ward", group: "Utility", icon: "mdi:mirror", rating: 2, sfx: "shield",
    desc: "The next shell that hits your tank flies back at its owner.",
    ai: {kind: "self", selfValue: (g, tank) => tank.reflect > 0 ? 0 : WARD_VALUE},
    fire(g, tank) { tank.reflect = 1; selfEffect(g, tank, "chime"); },
  }),
];
