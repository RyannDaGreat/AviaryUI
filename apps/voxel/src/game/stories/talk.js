/** Every dialogue tree, by the key a person's entity carries in `who`. Main thread only (the generator never reads the words). */
import {PEOPLE} from "./talk_people.js";
import {WIZARDS} from "./talk_wizards.js";
import {DOCTOR_TALK, TEACHER_TALK} from "../tardis/crewtalk.js"; // the Tardis crew

export const DIALOGUES = {...PEOPLE, ...WIZARDS, ...DOCTOR_TALK, ...TEACHER_TALK};
