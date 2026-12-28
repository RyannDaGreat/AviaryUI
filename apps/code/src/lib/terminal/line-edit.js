/*
 * Pure line editing: decoding the bytes a terminal sends for keys into key events, and applying an editing key to a line
 * {text, cursor}. The shell keeps the line, history and the drawing; these functions only compute.
 */

const CONTROL_KEYS = {
  "\r": "enter", "\n": "enter", "\t": "tab", "\x7f": "backspace", "\b": "backspace",
  "\x01": "home", "\x05": "end", "\x02": "left", "\x06": "right", "\x10": "up", "\x0e": "down",
  "\x15": "killStart", "\x0b": "killEnd", "\x17": "killWordBack", "\x0c": "clear", "\x03": "interrupt", "\x04": "eof",
};
const ESCAPE_KEYS = {
  "[A": "up", "[B": "down", "[C": "right", "[D": "left", "[H": "home", "[F": "end", "OH": "home", "OF": "end",
  "[1~": "home", "[4~": "end", "[7~": "home", "[8~": "end", "[3~": "delete",
  "[1;5C": "wordRight", "[1;5D": "wordLeft", "[1;3C": "wordRight", "[1;3D": "wordLeft", "f": "wordRight", "b": "wordLeft",
  "\x7f": "killWordBack", "d": "deleteWordForward",
};
const ESCAPE_PATTERN = /^\x1b(\[[0-9;]*[A-Za-z~]|O[A-Za-z]|[\x7fbdf])/;

/**
 * Pure function. Decode terminal input (typed keys or pasted text) into key events. Runs of printable text become one
 * insert; "\r\n" is one enter; unknown escape sequences are dropped.
 *
 * @param {string} data
 * @returns {({key: "insert", text: string} | {key: string})[]}
 *
 * @example decodeKeys("ls\r") // [{key: "insert", text: "ls"}, {key: "enter"}]
 * @example decodeKeys("\x1b[D\x1b[3~\x03") // [{key: "left"}, {key: "delete"}, {key: "interrupt"}]
 * @example decodeKeys("a\r\nb") // [{key: "insert", text: "a"}, {key: "enter"}, {key: "insert", text: "b"}]
 */
export function decodeKeys(data) {
  const events = [];
  let i = 0;
  while (i < data.length) {
    const char = data[i];
    if (char === "\x1b") {
      const match = ESCAPE_PATTERN.exec(data.slice(i));
      if (!match) { i++; continue; }
      if (ESCAPE_KEYS[match[1]]) events.push({key: ESCAPE_KEYS[match[1]]});
      i += match[0].length;
    } else if (CONTROL_KEYS[char]) {
      events.push({key: CONTROL_KEYS[char]});
      i += char === "\r" && data[i + 1] === "\n" ? 2 : 1;
    } else if (char < " ") {
      i++;  // other control characters have no meaning here
    } else {
      let end = i;
      while (end < data.length && data[end] >= " " && data[end] !== "\x7f") end++;
      events.push({key: "insert", text: data.slice(i, end)});
      i = end;
    }
  }
  return events;
}

/**
 * Pure function. The index where the word before `cursor` starts (words are runs of non-space characters, like Ctrl+W).
 *
 * @example wordStart("cat src/main.py", 15) // 4
 * @example wordStart("cat   ", 6) // 0
 */
export function wordStart(text, cursor) {
  let i = cursor;
  while (i > 0 && text[i - 1] === " ") i--;
  while (i > 0 && text[i - 1] !== " ") i--;
  return i;
}

/**
 * Pure function. The index just after the word at or after `cursor`.
 *
 * @example wordEnd("cat src/main.py", 3) // 15
 */
export function wordEnd(text, cursor) {
  let i = cursor;
  while (i < text.length && text[i] === " ") i++;
  while (i < text.length && text[i] !== " ") i++;
  return i;
}

/**
 * Pure function. Apply an editing key to a line. Keys that are not edits (enter, tab, up, …) return the line unchanged.
 *
 * @param {{text: string, cursor: number}} line
 * @param {{key: string, text?: string}} event
 * @returns {{text: string, cursor: number}}
 *
 * @example editLine({text: "ech", cursor: 3}, {key: "insert", text: "o"}) // {text: "echo", cursor: 4}
 * @example editLine({text: "echo hi", cursor: 7}, {key: "killWordBack"}) // {text: "echo ", cursor: 5}
 * @example editLine({text: "echo hi", cursor: 2}, {key: "killStart"}) // {text: "ho hi", cursor: 0}
 */
export function editLine({text, cursor}, event) {
  const cut = (from, to, at) => ({text: text.slice(0, from) + text.slice(to), cursor: at});
  switch (event.key) {
    case "insert": return {text: text.slice(0, cursor) + event.text + text.slice(cursor), cursor: cursor + event.text.length};
    case "backspace": return cursor > 0 ? cut(cursor - 1, cursor, cursor - 1) : {text, cursor};
    case "delete": return cut(cursor, cursor + 1, cursor);
    case "left": return {text, cursor: Math.max(0, cursor - 1)};
    case "right": return {text, cursor: Math.min(text.length, cursor + 1)};
    case "home": return {text, cursor: 0};
    case "end": return {text, cursor: text.length};
    case "wordLeft": return {text, cursor: wordStart(text, cursor)};
    case "wordRight": return {text, cursor: wordEnd(text, cursor)};
    case "killStart": return cut(0, cursor, 0);
    case "killEnd": return cut(cursor, text.length, cursor);
    case "killWordBack": { const start = wordStart(text, cursor); return cut(start, cursor, start); }
    case "deleteWordForward": return cut(cursor, wordEnd(text, cursor), cursor);
    default: return {text, cursor};
  }
}

/**
 * Pure function. Where a cell of the prompt line sits on screen when it wraps at `cols`: `index` counts cells from the
 * prompt's start; row 0 is the prompt's row.
 *
 * @example screenPosition(10, 80) // {row: 0, col: 10}
 * @example screenPosition(85, 80) // {row: 1, col: 5}
 */
export function screenPosition(index, cols) {
  return {row: Math.floor(index / cols), col: index % cols};
}
