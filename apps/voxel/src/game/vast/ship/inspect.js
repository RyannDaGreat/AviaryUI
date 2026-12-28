/**
 * Narration of the ship ("look closer", inspect/registry.js): the beam pad, every kind of room aboard the Hesper, her hull seen from
 * outside, and the beam station on the ground. A room is found from the block aimed at (site.js roomAt).
 */
import {block, where} from "../../inspect/registry.js";
import {roomAt} from "./site.js";
import {stationRect, stationTop} from "./station.js";

/**
 * Query. The Hesper site whose box holds an aimed block, or null.
 *
 * @param {object} game @param {{x: number, y: number, z: number}} t
 */
const shipOf = (game, t) => game.world?.terrain?.vast?.sitesAt(t.x, t.z, t.y).find(([kind]) => kind === "ship")?.[1] ?? null;

/**
 * Query. What part of a Hesper site an aimed block belongs to: a room type, "hull" (the ship outside any room), "station", or null.
 */
function partOf(game, t) {
  const site = shipOf(game, t);
  if (!site) return null;
  if (t.y < site.keel) { const [x0, z0, x1, z1] = stationRect(site.station); return t.x >= x0 && t.x <= x1 && t.z >= z0 && t.z <= z1 && t.y <= stationTop(site.station) ? "station" : null; }
  return roomAt(site, t.x, t.y, t.z)?.type ?? "hull";
}

block("ship_beam_pad", ["A beam pad. Stand still on it and it sends you to the pad at the other end.", "The pad hums under your boots, like a cat deciding."]);

/** Lines by part of the ship, in the order the rules are tried. */
const PARTS = {
  bridge: ["The bridge. The whole window is sky, and under the sky, the land.", "Every console here has a seat worn smooth by one particular person.", "The captain's chair faces forward. It has never once been turned round."],
  lantern: ["The Lantern. Glass all round and glass underfoot. Three hundred blocks of nothing, then fields.", "Crew come here off watch to count villages and say nothing.", "Look down. The clouds pass under you here."],
  engineering: ["Engineering. The core fills the room with a slow blue light and a hum you feel in your teeth.", "The galleries let the crew tend the core at every deck. The rails are warm.", "Somebody chalked a tally on this panel: days without a fault. It is a long tally."],
  hangar: ["The hangar. Glass across the stern door, and the land sliding past behind it.", "Guide lights in the floor lead the shuttle in. They never stop blinking."],
  shuttle: ["A small shuttle, two seats and a dashboard of screens. It smells of new seat covers.", "The pilot keeps it polished, in case."],
  beam: ["The beam room. The pad in the floor glows a little brighter when someone is coming.", "A console keeps a list of every trip down and up. Most of them are the cook, fetching bread."],
  mess: ["The mess hall. Long tables, a galley at the back, and the smell of soup.", "The chairs are bolted to nothing. Nobody has ever needed them to be."],
  lab: ["The science lab. Jars of soil from a hundred places, each with a careful label.", "Screens show rainfall maps of the land below, updated every pass."],
  survey: ["The survey room. The map table shows the strip of land flown over today.", "Pins on the wall mark hills the surveyors have named. The small ones have the best names."],
  sick: ["The sickbay. Clean, quiet, and smelling faintly of mint.", "Most visits are bumped heads from the ladders."],
  lounge: ["The crew lounge. Soft sofas and low glass tables, for the hours between shifts.", "Someone left a game of cards half played. Nobody will touch it until they come back."],
  ready: ["The captain's office. A tidy desk, two chairs for visitors, a sofa for long talks.", "A shelf of logbooks, one for every year the ship has flown."],
  briefing: ["The briefing room. One long table and a wall of screens.", "The chairs at this table have heard every plan the ship has made."],
  captain: ["The captain's cabin. A wide bed made with corners you could cut paper on.", "A small window, and a chair turned toward it."],
  workshop: ["The workshop. Benches, screens and a smell of warm metal.", "Every tool hangs in its own outline. One outline is empty."],
  stores: ["Stores. Shelf after shelf, everything labelled, nothing out of place.", "Spare plates, spare lamps, spare blankets. A ship far from home keeps two of everything."],
  lockers: ["The suit room. Tall lockers for work suits, each with a name plate.", "A console here checks every suit before it leaves the ship."],
  office: ["The hangar office. A desk, a deck console and a chair that swivels too much.", "A list of shuttle trips is pinned by the door. The last one was a month ago."],
  cabin: ["A crew cabin. A bed, a desk, a shelf, and a small window on the sky.", "Somebody has stuck a drawing of home above the desk."],
  bunks: ["A bunk room. Two beds high, close together, a curtain on every bunk.", "The lower bunks are the good ones. Everyone knows it."],
  core: ["The ladder well. Ladders run between the decks here; hold on, and look up.", "Every deck's door opens onto this well. It is the busiest square metre on the ship."],
  hull: ["The hull of the Hesper: slate plates, a dark trim, cyan lights along her edges.", "She is a survey ship, built to hang still over the land and look at it.", "Her name and her crest are on her back, where only the sky can read them."],
  station: ["The beam station. A small house with a pad in its floor, under a ship in the sky.", "Look up through the glass in the roof: the Hesper is right overhead.", "The mast light tells the crew above that the station is awake."],
};
for (const [part, lines] of Object.entries(PARTS)) where(`ship:${part}`, (t, game) => partOf(game, t) === part, lines);
