/**
 * AcroForm fields as Penguin PDF sees them (FieldInfo in model.js), read from pdf.js widget annotations.
 */

const WIDGET = 20;  // pdf.js AnnotationType.WIDGET

/**
 * Pure function. The model's field kind of a pdf.js widget annotation.
 *
 * @param {object} a - pdf.js annotation data
 * @returns {string} "text" | "checkbox" | "radio" | "button" | "combo" | "list" | "signature"
 *
 * @example fieldKind({fieldType: "Tx"}) // "text"
 * @example fieldKind({fieldType: "Btn", radioButton: true}) // "radio"
 * @example fieldKind({fieldType: "Ch", combo: true}) // "combo"
 */
export function fieldKind(a) {
  if (a.fieldType === "Tx") return "text";
  if (a.fieldType === "Sig") return "signature";
  if (a.fieldType === "Ch") return a.combo ? "combo" : "list";
  if (a.checkBox) return "checkbox";
  if (a.radioButton) return "radio";
  return "button";
}

/**
 * Pure function. The form value a pdf.js widget shows when the user has not changed it.
 *
 * @param {object} a - pdf.js widget annotation data
 * @param {string} kind - fieldKind(a)
 * @returns {string|boolean|string[]}
 *
 * @example fileValue({fieldValue: "Off", exportValue: "Yes"}, "checkbox") // false
 * @example fileValue({fieldValue: "M", buttonValue: "M"}, "radio") // "M"
 * @example fileValue({fieldValue: ["a", "b"]}, "list") // ["a", "b"]
 */
export function fileValue(a, kind) {
  const value = a.fieldValue;
  if (kind === "checkbox") return value != null && value !== "Off" && value === a.exportValue;
  if (kind === "radio") return value == null || value === "Off" ? "" : String(value);
  if (kind === "list") return Array.isArray(value) ? value.map(String) : value ? [String(value)] : [];
  if (kind === "combo") return Array.isArray(value) ? String(value[0] ?? "") : String(value ?? "");
  return value == null ? "" : String(value);
}

/**
 * Pure function. The FieldInfo of each form widget on one page (see model.js), from that page's pdf.js annotations.
 *
 * @param {object[]} annotations - page.getAnnotations() result
 * @param {number} page - 0-based page index in the source
 * @returns {object[]} FieldInfo[]
 *
 * @example fieldsFromPdfjs([{annotationType: 20, id: "7R", fieldName: "name", fieldType: "Tx", rect: [0, 0, 100, 20], fieldValue: "Ada"}], 0)[0].value // "Ada"
 * @example fieldsFromPdfjs([{annotationType: 2, id: "8R"}], 0) // []
 */
export function fieldsFromPdfjs(annotations, page) {
  return annotations.filter(a => a.annotationType === WIDGET && a.fieldName).map(a => {
    const kind = fieldKind(a);
    return {
      id: a.id, name: a.fieldName, page, rect: [...a.rect], kind,
      options: (a.options ?? []).map(o => ({value: String(o.exportValue ?? o.displayValue), label: String(o.displayValue ?? o.exportValue)})),
      exportValue: kind === "radio" ? String(a.buttonValue) : String(a.exportValue ?? "Yes"),
      multiline: Boolean(a.multiLine), multiSelect: Boolean(a.multiSelect), maxLen: a.maxLen || 0, comb: Boolean(a.comb),
      align: a.textAlignment ?? 0, readOnly: Boolean(a.readOnly), required: Boolean(a.required),
      fontSize: a.defaultAppearanceData?.fontSize ?? 0, password: Boolean(a.password),
      label: a.alternativeText || "", value: fileValue(a, kind),
    };
  });
}
