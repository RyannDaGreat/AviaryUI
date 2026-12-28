/** The weapon catalogue: every weapon file's list, checked for unique ids. */
import shells from "./shells.js";
import clusters from "./clusters.js";
import crawlers from "./crawlers.js";
import terraform from "./terraform.js";
import seekers from "./seekers.js";
import bouncers from "./bouncers.js";
import arcs from "./arcs.js";
import fire from "./fire.js";
import status from "./status.js";
import sky from "./sky.js";
import utility from "./utility.js";
import silly from "./silly.js";

export const WEAPONS = [...shells, ...clusters, ...crawlers, ...terraform, ...seekers, ...bouncers, ...arcs, ...fire, ...status, ...sky, ...utility, ...silly];

/** Group names in display order, with an icon for the weapon browser. */
export const GROUPS = [
  {id: "Shells", icon: "mdi:circle-slice-8"}, {id: "Clusters", icon: "mdi:dots-hexagon"}, {id: "Crawlers", icon: "mdi:tire"},
  {id: "Terraform", icon: "mdi:shovel"}, {id: "Seekers", icon: "mdi:target-variant"}, {id: "Bouncers", icon: "mdi:basketball"},
  {id: "Arcs", icon: "mdi:lightning-bolt"}, {id: "Fire", icon: "mdi:fire"}, {id: "Status", icon: "mdi:snowflake"},
  {id: "Sky", icon: "mdi:weather-lightning"}, {id: "Utility", icon: "mdi:toolbox-outline"}, {id: "Silly", icon: "mdi:party-popper"},
];

const BY_ID = new Map();
for (const w of WEAPONS) {
  if (BY_ID.has(w.id)) throw new Error("Duplicate weapon id: " + w.id);
  if (!GROUPS.some((gr) => gr.id === w.group)) throw new Error("Weapon " + w.id + " has unknown group " + w.group);
  BY_ID.set(w.id, w);
}

/**
 * Query. A weapon by id. Throws for an unknown id (a save file from another version).
 *
 * @example weaponById("lancer").name // "Lancer"
 */
export function weaponById(id) {
  const w = BY_ID.get(id);
  if (!w) throw new Error("Unknown weapon: " + id);
  return w;
}
