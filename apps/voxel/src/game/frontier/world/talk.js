/**
 * The two figures of one person telling another something, in ONE place: the mending agent (mendrun.js, who tells the owner of a broken wall) and known places (knownplaces.js, who tells a neighbour where the meadow is)
 * use the same ones, so that a telling costs the same moment wherever it happens. Both are invented, not approved by owner.
 */

/** Seconds a person takes to say what they saw to another (a short sentence). Not approved by owner. */
export const TELL_SECONDS = 4;
/** Blocks within which a person standing by another is heard (chat.js PAIR_RADIUS: the same reach as a talk). Not approved by owner. */
export const TALK_RANGE = 5;
