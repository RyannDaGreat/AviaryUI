/*
  The map popup of a selected place: its picture, name and note. Built with DOM calls (never as an HTML string), so a note can hold any text.
*/

/**
 * Pure function. Whether a feature has anything to show in a popup.
 * @param {{kind: string, note: string, photo: string|null}} feature
 * @returns {boolean}
 * @example hasPopup({kind: "point", note: "", photo: null}) // false
 * @example hasPopup({kind: "point", note: "Nice", photo: null}) // true
 * @example hasPopup({kind: "line", note: "Long", photo: null}) // false
 */
export function hasPopup(feature) {
  return (feature.kind === "point" || feature.kind === "label") && Boolean(feature.note || feature.photo);
}

/**
 * Query. The popup's content for a feature (builds DOM nodes).
 * @param {{name: string, note: string, photo: string|null}} feature
 * @param {Object<string, string>} photos picture library: id -> data URL
 * @returns {HTMLElement}
 */
export function popupContent(feature, photos) {
  const root = document.createElement("div");
  if (feature.photo && photos[feature.photo]) {
    const image = document.createElement("img");
    image.src = photos[feature.photo];
    image.alt = feature.name || "Photo";
    root.append(image);
  }
  const text = document.createElement("div");
  text.className = "popup-text";
  const title = document.createElement("div");
  title.className = "popup-title";
  title.textContent = feature.name;
  text.append(title);
  if (feature.note) {
    const note = document.createElement("div");
    note.className = "popup-note";
    note.textContent = feature.note;
    text.append(note);
  }
  root.append(text);
  return root;
}
