/**
 * What a click does at the spots of the small details, beyond the acts runtime.js knows (sit, read, talk, take, inspect, toss): sign a register,
 * read a log that goes on from day to day, leave something and get an answer a day later, ring a bell, pay a coin. runtime.js calls
 * `EXTRA_ACTS[e.act](vg, e, target, held)`; every function gets the Vignettes object `vg` and reads or writes only its saved `flags`
 * (the save keeps them), `vg.g.finds.day` (the saved calendar day), the inventory and `vg.g.say`.
 *
 * A flag is "detail:<what>:<type>:<x>,<z>" (the plan's place, so two copies of one detail in the world never share a flag).
 */
import {ITEM} from "../items.js";
import {PLAYER} from "../player.js";
import {defaultName} from "../net/codec.js";
import {nextLine, dueLine} from "./campfire_tales.js";
import {SHOPS} from "../trades.js";

/** Hints under the crosshair for the extra acts. */
export const EXTRA_HINTS = {sign: "Right click to sign the book", serial: "Right click to read", post: "Right click to leave something", ring: "Right click to ring it", tell: "Right click to hear the next line", trade: "Right click to pay a coin", shop: "Right click to trade"};

/** Seconds from ringing the buoy bell to the answer, how far away the answering bell is (blocks) and how loud, in 0..1. */
const ANSWER_DELAY = 4.5, ANSWER_DISTANCE = 120, ANSWER_VOLUME = 0.35;
/** Seconds a person must sit at night in a stargazer's chair before the star falls, and how bright the sky must be below (0 day, 1 night) at the start. */
const STAR_WAIT = 18, STAR_NIGHT = 0.6;

/** Pure function. The flag name for a thing at a spot. @example flagOf("sign", {plan: {type: "summit_register", x: 4, z: 9}}) // "detail:sign:summit_register:4,9" */
export const flagOf = (what, e) => `detail:${what}:${e.plan.type}:${e.plan.x},${e.plan.z}`;

/**
 * Pure function. The text of a register page: the climbers who came before, then the signatures of this save, each on a line.
 *
 * @param {string[]} before - lines of earlier entries @param {string[]} signed - "name, day N" of this save's signatures
 * @returns {string}
 * @example registerText(["Rue: Cold. Worth it."], ["Pip, day 3"]) // "Rue: Cold. Worth it.\nPip, day 3"
 */
export const registerText = (before, signed) => [...before, ...signed].join("\n");

/**
 * Pure function. Which page of a log to show: one more for every day it has been read on, never past the last.
 *
 * @param {number} pageCount @param {number} daysRead - how many different days it was read on before now
 * @example logPage(5, 0) // 0
 * @example logPage(5, 2) // 2
 * @example logPage(5, 9) // 4
 */
export const logPage = (pageCount, daysRead) => Math.min(pageCount - 1, daysRead);

/** Command. The player's name for signatures: the multiplayer name when there is one, else a made-up name that this save keeps. */
function signerName(vg) {
  const me = vg.g.net?.me?.display;
  if (me) return me;
  const kept = [...vg.flags].find(f => f.startsWith("signer:"));
  if (kept) return kept.slice("signer:".length);
  const name = defaultName();
  vg.flags.add(`signer:${name}`);
  return name;
}

/** Command. Opens a note with a title and a text, counted as read. */
const showNote = (vg, key, title, text) => vg.openNote({key, title, text});

export const EXTRA_ACTS = {
  /** A register on a summit: signs it once (the name and the day are kept in the save) and shows the page. e.before: lines of earlier climbers. */
  sign(vg, e) {
    const key = flagOf("sign", e), mine = [...vg.flags].filter(f => f.startsWith(`${key}:`));
    if (!mine.length) { vg.flags.add(`${key}:${signerName(vg)}, day ${vg.g.finds.day + 1}`); vg.g.say("You sign the book."); }
    const signed = [...vg.flags].filter(f => f.startsWith(`${key}:`)).map(f => f.slice(key.length + 1));
    showNote(vg, `${e.plan.type}:${e.plan.x},${e.plan.z}`, e.title, registerText(e.before, signed));
    vg.discover(e);
  },

  /** A log with pages: the next page for every new day you read it on, and the page you last read on the same day. e.pages: the texts. */
  serial(vg, e) {
    const key = flagOf("serial", e), today = vg.g.finds.day, days = [...vg.flags].filter(f => f.startsWith(`${key}:d`)).map(f => +f.slice(key.length + 2));
    if (!days.includes(today)) vg.flags.add(`${key}:d${today}`);
    const page = logPage(e.pages.length, [...new Set(days.concat(today))].length - 1);
    showNote(vg, `${e.plan.type}:${e.plan.x},${e.plan.z}:p${page}`, `${e.title} (page ${page + 1} of ${e.pages.length})`, e.pages[page]);
    vg.discover(e);
  },

  /** A hollow where you leave something: the first time with something in hand you leave one; after a day a reply and a small gift are there. */
  post(vg, e, target, held) {
    const key = flagOf("post", e), g = vg.g, left = [...vg.flags].find(f => f.startsWith(`${key}:left`));
    if (!left) {
      if (!held?.key) { showNote(vg, `${key}:letter`, e.title, e.letter); vg.discover(e); return; }
      g.inventory.remove(held.key, 1);
      vg.flags.add(`${key}:left${g.finds.day}`);
      g.say(`You leave the ${held.name.toLowerCase()} in the hollow.`);
      g.sound("pickup");
      return;
    }
    if (vg.flags.has(`${key}:answered`)) { showNote(vg, `${key}:reply`, e.replyTitle, e.reply); return; }
    if (g.finds.day <= +left.slice(key.length + 5)) { g.say("Nothing yet. A letter takes a day."); return; }
    vg.flags.add(`${key}:answered`);
    showNote(vg, `${key}:reply`, e.replyTitle, e.reply);
    const [item, n] = e.gift, rest = g.inventory.add(ITEM[item], n);
    if (rest) g.drop(item, rest, e.x, e.y + 0.5, e.z);
    g.sound("pickup");
    vg.discover(e);
  },

  /** A buoy bell: it rings here, and a few seconds later another bell answers from far away, in a direction that is the same every time. */
  ring(vg, e) {
    const g = vg.g;
    g.sound("bell_toll", e.x, e.y, e.z, {volume: 0.8});
    vg.later(ANSWER_DELAY, () => {
      const angle = ((Math.abs(Math.floor(e.x * 31 + e.z * 17)) % 360) * Math.PI) / 180;
      g.sound("bell_small", e.x + Math.cos(angle) * ANSWER_DISTANCE, e.y, e.z + Math.sin(angle) * ANSWER_DISTANCE, {volume: ANSWER_VOLUME});
      g.say("Far off, a bell answers.");
    });
    vg.discover(e);
  },

  /** The storyteller of a campfire: each click is the next line of the tale (e.story), going round when it is over. Counted in memory only: the tale comes from the place. */
  tell(vg, e) {
    const heard = vg.heard.get(e.id) ?? 0;
    vg.heard.set(e.id, heard + 1);
    vg.g.say(nextLine(e.story, heard));
    vg.discover(e);
  },

  /** A person who trades: opens the shop `e.shop` of trades.js SHOPS (the card shows `e.title` and the lines `e.lines`). */
  shop(vg, e) {
    const shop = SHOPS[e.shop];
    if (!shop) throw new Error(`vignettes: unknown shop "${e.shop}"`);
    vg.g.emit("trade", {mob: null, offers: [...shop.sells, ...shop.buys], shop: shop.name, card: {title: e.title, lines: e.lines}});
    vg.discover(e);
  },

  /** A stall on trust: one brass coin for the goods (`e.give`), once per stall and day; without a coin it only reads the sign. */
  trade(vg, e) {
    const g = vg.g, key = flagOf("trade", e), today = g.finds.day;
    if (g.inventory.count("gnome_coin") < 1) { vg.openNote({key: `${key}:sign`, title: e.title, text: e.sign}); vg.discover(e); return; }
    if (vg.flags.has(`${key}:d${today}`)) { g.say(e.after); return; }
    g.inventory.remove("gnome_coin", 1);
    vg.flags.add(`${key}:d${today}`);
    const [item, n] = e.give, rest = g.inventory.add(ITEM[item], n);
    if (rest) g.drop(item, rest, e.x, e.y + 0.5, e.z);
    g.say(e.say);
    g.sound("pickup");
    vg.discover(e);
  },
};

/** Things that happen after the base act of a spot (`e.hook`): a warm cup heals a little. */
export const HOOKS = {
  tea(vg, e) {
    const g = vg.g, key = flagOf("tea", e), today = g.finds.day;
    if (vg.flags.has(`${key}:d${today}`)) return;
    vg.flags.add(`${key}:d${today}`);
    g.player.health = Math.min(PLAYER.maxHealth, g.player.health + e.heal);
  },
};

/**
 * Command. Per frame while somebody sits at a spot with a `hook` of a seat tick: a stargazer's chair lets a star fall through the gap when you have
 * sat there long enough at night.
 */
export const SEAT_TICKS = {
  /** A log by a fire with a storyteller: the tale goes on, a line every few seconds, while you sit (seat.told counts the lines said). */
  story(vg, seat) {
    seat.told ??= 0;
    const line = dueLine(seat.e.story, seat.told, seat.t);
    if (line) { vg.g.say(line); seat.told++; }
  },

  stargaze(vg, seat) {
    if (seat.fell || seat.t < STAR_WAIT || vg.night < STAR_NIGHT) return;
    seat.fell = true;
    vg.g.say(seat.e.star);
    vg.g.sound("wind_chime", seat.e.x, seat.e.y + 4, seat.e.z, {volume: 0.3});
  },
};
