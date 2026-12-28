/**
 * How the two people of the Tardis look: the Doctor (an old man of the 1960s: tall, white swept-back hair, dark frock coat, cravat, check trousers, a stick and a ring) and the
 * Schoolteacher (a young woman of the 1960s: cardigan, tweed skirt, bouffant hair, handbag and notebook). Both are records of the people designer (people/appearance.js) with
 * fixed seeds, so each is the same person in every world and nothing needs saving. The outfits and parts are in people/outfits.js and people/parts.js.
 */
import {makeAppearance} from "../people/appearance.js";

/** The Doctor's hair, a white that is not the grey of an ordinary elder. */
const WHITE_HAIR = "#f2f0ea";
/** Skin of the two (a character of the 1960s series is the same person every time: not drawn from the seed). */
const DOCTOR_SKIN = "#f1c9a5", TEACHER_SKIN = "#f6d6bc";
/** Brown hair of the Schoolteacher. */
const TEACHER_HAIR = "#5a3a22";

/**
 * Pure function. The Doctor's appearance record: masculine, elder, lean, human proportions (the tall 1.7 block template), no beard, only the ring as a quirk.
 *
 * @returns {object} appearance record (people/appearance.js)
 * @example doctorAppearance().outfit // "first_doctor"
 * @example doctorAppearance().presentation // "masculine"
 * @example doctorAppearance().hair.style // "swept_back"
 */
export const doctorAppearance = () => makeAppearance({seed: "tardis:doctor", kind: "doctor", template: "human", role: "tardis_doctor", presentation: "masculine", age: "elder", build: "lean", personality: "fussy", wealth: 0.5, hairColour: WHITE_HAIR, skin: DOCTOR_SKIN, onlyQuirks: ["signet_ring"]});

/**
 * Pure function. The Schoolteacher's appearance record: feminine, adult, average build, human proportions, pearls as the only quirk.
 *
 * @returns {object} appearance record (people/appearance.js)
 * @example teacherAppearance().outfit // "tardis_teacher"
 * @example teacherAppearance().presentation // "feminine"
 * @example teacherAppearance().hair.style // "bouffant"
 */
export const teacherAppearance = () => makeAppearance({seed: "tardis:schoolteacher", kind: "schoolteacher", template: "human", role: "tardis_teacher", presentation: "feminine", age: "adult", build: "average", personality: "practical", wealth: 0.45, hairColour: TEACHER_HAIR, skin: TEACHER_SKIN, onlyQuirks: ["pearls"]});
