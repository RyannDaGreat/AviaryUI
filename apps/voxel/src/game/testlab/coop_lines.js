/**
 * What SADOS says in the co-op wing (coop.js), chamber by chamber, in the same shape as lines.js CHAMBER_LINES (merged into it there). SADOS
 * has opinions about teamwork. It has never had a team. Every line is original, plain, one thing, at most 12 words (the lines are also spoken).
 */

export const COOP_LINES = {
  16: {
    name: "Hold the Door",
    enter: ["Chamber sixteen. Co-op wing. The door opens while its button is held.", "This wing is for teams. You are a team of one."],
    win: ["Through. The cube held the door and asked for nothing.", "Correct. A door is a wall that agreed to something."],
    fail: ["You fell. There is no pit here. I am impressed."],
    wander: ["The button and the cube are on your side of the glass.", "Doors open while their button is held. Let go and they close."],
    idle: ["Put the cube on the button. Walk through. Delegation."],
  },
  17: {
    name: "Two Doors, One Cube",
    enter: ["Chamber seventeen. Two doors, two buttons, one cube.", "Each door listens to its own button. You cannot stand on both."],
    win: ["Both doors, one cube. One shortcut: the portals.", "The gate is open. The cube passed a wall without opening it."],
    fail: ["The cube fell. It will be back. It is their one skill."],
    wander: ["The second button needs the cube. Use the white panels.", "White panel here, white panel past the first wall. Connect them."],
    idle: ["Carry the cube through a portal onto the second button."],
  },
  18: {
    name: "Bridge Freight",
    enter: ["Chamber eighteen. The bridge is on but points at a wall.", "Bend the bridge over the pit with portals. Carry the cube across."],
    win: ["Bridge, cube, door, done. You are ready for other people.", "The gate is open. The rest of the wing needs friends."],
    fail: ["The bridge goes where portals send it. The pit goes down."],
    wander: ["The bridge hits the south wall. Let it out the west wall.", "The far button holds the door open. You cannot also walk through."],
    idle: ["Portal at the bridge's end, portal on the west wall."],
  },
  19: {
    name: "Hold It Open",
    enter: ["Chamber nineteen. Two of you, finally. One holds the door, one goes.", "Each side of the door has a button. You need each other."],
    win: ["Both of you, both buttons. I am moved. I have no face.", "The gate is open. You took turns. Nobody does that."],
    fail: ["You fell. There is no pit. You are both creative."],
    wander: ["Someone stands on the near button. Someone else walks through.", "The far button opens the same door. Stand on it."],
    idle: ["One holds, one goes. Then swap. A short dance."],
  },
  20: {
    name: "Two Bridges",
    enter: ["Chamber twenty. Each bridge is lit by the other person's button.", "Near button lights the bridge out. Far button lights it back."],
    win: ["Over and back, each on the other's light. That was trust.", "The gate is open. Nobody fell. I prepared a speech anyway."],
    fail: ["A bridge went out because somebody stepped off. I know who."],
    wander: ["Whoever is on the near button stays until the other is across.", "The far button is also the exit button. Stand on it."],
    idle: ["The first one across lights the second bridge."],
  },
  21: {
    name: "Keep the Alcove Open",
    enter: ["Chamber twenty-one. Portals over the pit lead to a glass alcove.", "One holds the near button. The other uses the portals."],
    win: ["Two people, one pair of portals, one door. Efficient.", "The gate is open. You shared your portals like adults."],
    fail: ["The pit lies under the alcove's open side. Do not lean."],
    wander: ["The alcove door opens from either outer button, never from inside.", "Both of you can use the same portals. Take turns."],
    idle: ["Near button first, then portals, then the far button."],
  },
  22: {
    name: "Everybody Across",
    enter: ["Chamber twenty-two. A pad, an island, two bridges, two of you.", "Island button lights the long bridge. Far button lights the short one."],
    win: ["Nobody was left on the island. I wrote it down.", "The gate is open. One flew, one walked. Both arrived."],
    fail: ["You missed. The island is still there, very patient."],
    wander: ["The pad goes to the island. The island button helps the other.", "Whoever crosses the long bridge should stand on the far button."],
    idle: ["Pad, island button, long bridge, far button, short bridge. Share them."],
  },
  23: {
    name: "Three Keys",
    enter: ["Chamber twenty-three. Three of you, two doors, three exit buttons.", "Holding a door is a job. Everyone gets a turn."],
    win: ["All three of you, all three buttons. A committee finished something.", "The gate is open. Nobody was left in the middle."],
    fail: ["No pits. You fell anyway. Filed under group dynamics."],
    wander: ["First door: one holds near, two go through, one holds middle.", "The second door works the same way."],
    idle: ["Hold, pass, hold from the other side, pass. Twice."],
  },
  24: {
    name: "Bridge Chain",
    enter: ["Chamber twenty-four. Two pits, four bridges, three of you.", "Near, middle, two far buttons. Most orders fail. One works."],
    win: ["That is the whole wing. Nobody left behind. I have feelings now.", "The gate is open. You built a chain out of each other."],
    fail: ["A bridge went out under somebody. The floor has seen a lot."],
    wander: ["The first one across stands on a far button.", "Whoever started crosses on that light, then the middle bridge."],
    idle: ["Near holds, two cross. Middle holds, one crosses. Far lights back."],
  },
};
