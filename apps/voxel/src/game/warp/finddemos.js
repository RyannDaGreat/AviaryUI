/**
 * Demos for places that had a Places row and no demo, so the Demos menu and the Warp search find them (owner msgs 298, 299: "I always go through the demos to find things").
 * Each starts at the atlas row of the same id (fleet/atlas.js, giants/atlas.js); demos.js lists them: the fleet ones in "The Front", the giants in "Big structures".
 */
import {demoSpec, subjectOf} from "../universe/index.js";

/** What a visitor carries: bandages and food for the fights, a torch. */
const KIT = [["bandage", 4], ["trail_loaf", 6], ["torch", 8]];
/** Late morning: the deck and the runway are lit and the planes show. */
const MORNING = 0.2;

/** A demo at the atlas row of its own id; `subject` replaces the row's subject. */
const atRow = (id, name, icon, blurb, subject = null) => ({
  id, name, icon, blurb,
  get spec() { return demoSpec(id, {name, mode: "survival", time: MORNING, give: KIT}); },
  get subject() { return subject ?? subjectOf(id); },
});

export const FLEET_DEMOS = [
  atRow("carrier", "Aircraft Carrier", "mdi:ship-wheel", "Stand on the flight deck of an aircraft carrier moored in a flooded bay: planes and helicopters wait on the deck, the hangar and bridge are open. Right click a pilot console to fly. /mission hunt sends submarines after you, /mission assault sinks the enemy carrier group."),
  atRow("airbase", "Military Airbase", "mdi:airport", "An enemy-held airbase: a runway, hangars, a control tower, a fuel dump and anti-air guns, with planes and helicopters on the apron. /mission capture takes it, then the planes are yours."),
];
export const GIANT_DEMOS = [
  atRow("giants_land", "Land of Giants", "mdi:human-male-height-variant", "A meadow with a hall built for giants: a door five times your height, a pasture with a shepherd giant and his sheep, a reading giant by the hearth. The beanstalk behind the hall climbs to a cloud realm.", {open: true}) // the row's own subject is not a point or an open view (giants/atlas.js),
];

/**
 * Demos for places that had a Places row and no demo (WP3 findability, audit295): each starts at the nearest place of the row in the sample world (`militaryStart`).
 * demos.js lists PLACE_DEMOS in "Danger zones and dungeons" and CALM_PLACE_DEMOS in "The Lantern Lands".
 */
import {militaryStart} from "../universe/home.js";
/** What a visitor of a plague place carries: bandages and food, a torch. */
const PLACE_KIT = [["bandage", 4], ["trail_loaf", 6], ["torch", 8]];
/** A demo at the nearest place of a Places row: the row's arrival is the start, and the row's own view is the subject. */
const atPlace = (id, place, name, icon, blurb, give = PLACE_KIT, time = 0.3) => ({
  id, name, icon, blurb, // not `place`: universe placeOfDemo reads that as an atlas row id and goTo throws for a Places kind
  get spec() { return {name, seed: "penguin", mode: "survival", time, give, player: militaryStart(place).player}; },
  get subject() { return militaryStart(place).subject; },
});
export const PLACE_DEMOS = [
  atPlace("fallen_village", "plague:fallen_village", "Fallen Village", "mdi:skull", "A village the plague took: its people walk as hooded zombies and its doors are webbed. Cure them with Plague Cure."),
  atPlace("blight_patch", "plague:blight", "Blight Patch", "mdi:biohazard", "Sick green soil round a Blight Heart. It spreads slowly; Plague Cure on the heart ends it."),
  atPlace("orc_camp", "wild:orc_camp", "Orc Camp", "mdi:axe", "A ring of stakes on dry rocky ground with a fire, hide tents and three orcs. One shout and the camp comes with axes: raise the sword before they swing.", [...PLACE_KIT, ["iron_sword", 1]]),
  atPlace("meteor_site", "wild:meteor_fall", "Meteor Fall Site", "mdi:meteor", "A crater with asteroid chunks and ore where a meteor came down. Moon Men come to craters after a meteor storm."),
];
export const CALM_PLACE_DEMOS = [
  atPlace("elf_glade", "wild:elf_glade", "Elf Glade", "mdi:tree", "A moss circle in the forest with four lantern posts, a plank platform and two elves. They keep their distance and mind their own business; hit one and they shoot."),
  atPlace("boat_pond", "works:harbour", "Boat Pond", "mdi:sail-boat", "A pond with moored rowboats. Climb in and row."),
  atPlace("fishing_pier", "pier", "Fishing Pier", "mdi:fish", "A pier with moored rowboats and fishing spots. Take a rod and fish.", [...PLACE_KIT, ["fishing_rod", 1]], 0.4),
];
