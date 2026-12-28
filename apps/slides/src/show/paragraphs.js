/**
 * The byParagraph hook: TextBody draws each paragraph as a `.tb-p` child of its content box (src/lib/text/richtext.js);
 * this gives each one its own animation look.
 */

/**
 * Command. Style each drawn paragraph from its look, or clear the styles when there are none.
 *
 * @param {HTMLElement|undefined} content - TextBody's .tb-content
 * @param {{[index: number]: {visible: boolean, opacity?, transform?, clipPath?, filter?}}|null} looks - by paragraph index
 *
 * @example // applyParagraphLooks(content, {0: {visible: true, opacity: 0.5}, 1: {visible: false}})
 */
export function applyParagraphLooks(content, looks) {
  if (!content) return;
  [...content.children].forEach((line, i) => {
    const look = looks?.[i];
    line.style.visibility = look && !look.visible ? "hidden" : "";
    line.style.opacity = look?.opacity ?? "";
    line.style.transform = look?.transform ?? "";
    line.style.clipPath = look?.clipPath ?? "";
    line.style.filter = look?.filter ?? "";
  });
}
