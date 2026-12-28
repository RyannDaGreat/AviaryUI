/**
 * Words of the storm places: the notes of the laboratory, the tower and the rod field. Plain text, no imports. Every note is a few short lines in the
 * voice of the person who left it, and the field's note teaches the real rules (lightning hits the tallest thing, stay low and indoors, count the seconds).
 */

/** The notes of a laboratory, a storm tower and a rod field: [title, text]. */
export const NOTES = {
  labBench: ["Bench note", "Day 41. The seams hold. Two sacks, a bucket, one good boot and a lot of thread. He needs only a spark. The mast is up. Now we wait for weather."],
  labDoor: ["Left by the door", "Do not knock during a storm. I will be busy. Do not knock after a storm either. I will be asleep."],
  tower: ["Stormcaller's note", "The orb on the plinth drinks the lightning that the rod catches. For a minute and a half it glows. Take the charge while it burns. A dark orb is only a stone."],
  field: ["Field keeper's note", "Lightning goes for the tallest thing. Rods give it one safe place to land. Stand in the hut or far away, never under a rod, never in the open. Count the seconds between flash and thunder: about three seconds for every kilometre."],
};

/** Display names of the three places (not approved by the owner). */
export const NAMES = {lab: "Scientist's Laboratory", stormtower: "Stormcaller's Tower", rodfield: "Lightning Field"};

/** One line for the Places menu of each. */
export const BLURBS = {
  lab: "A gnome scientist's laboratory with a tall rod on the roof. A patched figure waits on the table for a lightning strike.",
  stormtower: "A tower with a lightning rod on top and a crystal orb inside that fills with light when the rod is struck.",
  rodfield: "A field of lightning rods of every height. In a storm the bolts land on them one after another. A small hut to watch from.",
};
