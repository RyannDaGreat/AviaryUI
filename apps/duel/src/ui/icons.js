/**
 * The icons the app uses, imported one by one (the full mdi set is 3 MB). Names are `mdi:<name>` in `<iconify-icon>`.
 */
import {addIcon} from 'iconify-icon';
import penguin from '@iconify-icons/mdi/penguin.js';
import play from '@iconify-icons/mdi/play.js';
import pause from '@iconify-icons/mdi/pause.js';
import skipNext from '@iconify-icons/mdi/skip-next.js';
import stepForward from '@iconify-icons/mdi/step-forward.js';
import undo from '@iconify-icons/mdi/undo.js';
import redo from '@iconify-icons/mdi/redo.js';
import folderOpen from '@iconify-icons/mdi/folder-open.js';
import contentSave from '@iconify-icons/mdi/content-save.js';
import download from '@iconify-icons/mdi/download.js';
import upload from '@iconify-icons/mdi/upload.js';
import themeLightDark from '@iconify-icons/mdi/theme-light-dark.js';
import weatherSunny from '@iconify-icons/mdi/weather-sunny.js';
import weatherNight from '@iconify-icons/mdi/weather-night.js';
import consoleLine from '@iconify-icons/mdi/console-line.js';
import cardsPlayingOutline from '@iconify-icons/mdi/cards-playing-outline.js';
import hammerWrench from '@iconify-icons/mdi/hammer-wrench.js';
import bookOpenVariant from '@iconify-icons/mdi/book-open-variant.js';
import school from '@iconify-icons/mdi/school.js';
import puzzle from '@iconify-icons/mdi/puzzle.js';
import robot from '@iconify-icons/mdi/robot.js';
import account from '@iconify-icons/mdi/account.js';
import accountMultiple from '@iconify-icons/mdi/account-multiple.js';
import magnify from '@iconify-icons/mdi/magnify.js';
import close from '@iconify-icons/mdi/close.js';
import check from '@iconify-icons/mdi/check.js';
import chevronLeft from '@iconify-icons/mdi/chevron-left.js';
import chevronRight from '@iconify-icons/mdi/chevron-right.js';
import informationOutline from '@iconify-icons/mdi/information-outline.js';
import fastForward from '@iconify-icons/mdi/fast-forward.js';
import rewind from '@iconify-icons/mdi/rewind.js';
import history from '@iconify-icons/mdi/history.js';
import deleteIcon from '@iconify-icons/mdi/delete.js';
import plus from '@iconify-icons/mdi/plus.js';
import minus from '@iconify-icons/mdi/minus.js';
import swordCross from '@iconify-icons/mdi/sword-cross.js';
import heart from '@iconify-icons/mdi/heart.js';
import layersOutline from '@iconify-icons/mdi/layers-outline.js';
import helpCircleOutline from '@iconify-icons/mdi/help-circle-outline.js';
import eye from '@iconify-icons/mdi/eye.js';
import restart from '@iconify-icons/mdi/restart.js';
import flagOutline from '@iconify-icons/mdi/flag-outline.js';
import dice from '@iconify-icons/mdi/dice-multiple.js';
import contentCopy from '@iconify-icons/mdi/content-copy.js';
import keyboardOutline from '@iconify-icons/mdi/keyboard-outline.js';
import formatListBulleted from '@iconify-icons/mdi/format-list-bulleted.js';
import chartBar from '@iconify-icons/mdi/chart-bar.js';
import filterVariant from '@iconify-icons/mdi/filter-variant.js';
import arrowRight from '@iconify-icons/mdi/arrow-right.js';
import rotateRight from '@iconify-icons/mdi/rotate-right.js';
import cardsOutline from '@iconify-icons/mdi/cards-outline.js';
import lightbulb from '@iconify-icons/mdi/lightbulb-on-outline.js';
import checkCircle from '@iconify-icons/mdi/check-circle.js';
import circleOutline from '@iconify-icons/mdi/circle-outline.js';
import compass from '@iconify-icons/mdi/compass-outline.js';
import accountSwitch from '@iconify-icons/mdi/account-switch.js';

const ICONS = {
  penguin, play, pause, 'skip-next': skipNext, 'step-forward': stepForward, undo, redo, 'folder-open': folderOpen,
  'content-save': contentSave, download, upload, 'theme-light-dark': themeLightDark, 'weather-sunny': weatherSunny,
  'weather-night': weatherNight, 'console-line': consoleLine, 'cards-playing-outline': cardsPlayingOutline,
  'hammer-wrench': hammerWrench, 'book-open-variant': bookOpenVariant, school, puzzle, robot, account,
  'account-multiple': accountMultiple, magnify, close, check, 'chevron-left': chevronLeft, 'chevron-right': chevronRight,
  'information-outline': informationOutline, 'fast-forward': fastForward, rewind, history, delete: deleteIcon, plus, minus,
  'sword-cross': swordCross, heart, 'layers-outline': layersOutline, 'help-circle-outline': helpCircleOutline, eye, restart,
  'flag-outline': flagOutline, 'dice-multiple': dice, 'content-copy': contentCopy, 'keyboard-outline': keyboardOutline,
  'format-list-bulleted': formatListBulleted, 'chart-bar': chartBar, 'filter-variant': filterVariant, 'arrow-right': arrowRight,
  'cards-outline': cardsOutline, 'rotate-right': rotateRight, 'lightbulb-on-outline': lightbulb, 'check-circle': checkCircle,
  'circle-outline': circleOutline, 'compass-outline': compass, 'account-switch': accountSwitch,
};

/** Command. Registers every icon above with iconify-icon (offline, no API requests). */
export function registerIcons() {
  for (const [name, data] of Object.entries(ICONS)) addIcon('mdi:' + name, data);
}
