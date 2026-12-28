/**
 * The items of the Survey (survey/story.js): Amber Water, the reel fragments and the medal. Item ids are append-only: new ones go at the end of this list, and
 * summon/register.js calls `registerSurveyItems` last.
 */

/**
 * Command. Registers the survey items.
 * @param {Function} item - the registry's `item(key, name, kind, options)`
 */
export function registerSurveyItems(item) {
  item("amber_water", "Amber Water", "food", {hunger: 8, icon: {kind: "amber_water", c1: "#d8a22a"}, desc: "Warm, faintly sweet water in a glass bottle. It tastes of nothing you can name, and you feel less far from home."});
  item("reel_fragment", "Survey Reel", "material", {stack: 16, icon: {kind: "survey_reel", c1: "#3a3a3a", c2: "#d8a22a"}, desc: "A small reel of film. Five of them fit the slots of a white door."});
  item("survey_medal", "Surveyor's Medal", "material", {stack: 1, icon: {kind: "survey_medal", c1: "#d8a22a", c2: "#3a3a3a"}, desc: "Brass, on a faded ribbon. Given to whoever shows the door a whole picture."});
}
