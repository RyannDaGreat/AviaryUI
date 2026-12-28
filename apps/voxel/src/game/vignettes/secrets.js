/** Every secret type (things found by looking closely), gathered from the secret files. See plan.js for the shape of a type. */
import {NATURE_SECRETS} from "./secrets_nature.js";
import {HUMAN_SECRETS} from "./secrets_human.js";
import {LAND_SECRETS} from "./details_secrets.js";

export const SECRETS = [...NATURE_SECRETS, ...HUMAN_SECRETS, ...LAND_SECRETS];
