/** Reader and writer for GNU `ar` archives (static libraries), including the symbol index the linker requires. Pure. */

const MAGIC = '!<arch>\n';
const HEADER_SIZE = 60;
const NAME_WIDTH = 16;
const NAME_MAX = NAME_WIDTH - 1; // one character is the trailing '/'
const HEADER_END = '`\n';
/** Header field widths after the name: mtime, uid, gid, mode, size. */
const MTIME_WIDTH = 12;
const ID_WIDTH = 6;
const MODE_WIDTH = 8;
const SIZE_FIELD_WIDTH = 10;
const SIZE_FIELD_START = NAME_WIDTH + MTIME_WIDTH + 2 * ID_WIDTH + MODE_WIDTH;
const SYMBOL_INDEX_NAME = '/';
const LONG_NAMES_NAME = '//';
const U32_BYTES = 4;
const PLAIN_MODE = '100644';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/**
 * Pure function. Pads text with spaces on the right to a fixed width.
 *
 * @param {string} text
 * @param {number} width
 * @returns {string}
 *
 * @example padRight('644', 8) // '644     '
 */
const padRight = (text, width) => text.padEnd(width, ' ');

/**
 * Pure function. Reads archive members; skips the symbol index, resolves long names.
 *
 * @param {Uint8Array} bytes - whole `.a` file
 * @returns {{name:string, data:Uint8Array}[]}
 *
 * @example readArchive(libcBytes).map(m => m.name).slice(0, 2) // ['abort.o', 'abs.o']
 */
export function readArchive(bytes) {
  if (decoder.decode(bytes.subarray(0, MAGIC.length)) !== MAGIC) throw new Error('Not an ar archive (bad magic)');
  const members = [];
  let longNames = '';
  for (let at = MAGIC.length; at < bytes.length; ) {
    const header = decoder.decode(bytes.subarray(at, at + HEADER_SIZE));
    if (header.slice(HEADER_SIZE - HEADER_END.length) !== HEADER_END) throw new Error(`Corrupt ar header at byte ${at}`);
    const rawName = header.slice(0, NAME_WIDTH).trimEnd();
    const size = Number(header.slice(SIZE_FIELD_START, SIZE_FIELD_START + SIZE_FIELD_WIDTH));
    const data = bytes.subarray(at + HEADER_SIZE, at + HEADER_SIZE + size);
    if (rawName === LONG_NAMES_NAME) longNames = decoder.decode(data);
    else if (rawName !== SYMBOL_INDEX_NAME) members.push({ name: resolveName(rawName, longNames), data });
    at += HEADER_SIZE + size + (size % 2);
  }
  return members;
}

/**
 * Pure function. Turns an on-disk member name into the real name.
 *
 * @param {string} rawName - e.g. 'abs.o/' or '/12'
 * @param {string} longNames - contents of the '//' member
 * @returns {string}
 *
 * @example resolveName('abs.o/', '') // 'abs.o'
 * @example resolveName('/0', 'a_very_long_member_name.o/\n') // 'a_very_long_member_name.o'
 */
function resolveName(rawName, longNames) {
  if (/^\/\d+$/.test(rawName)) {
    const start = Number(rawName.slice(1));
    return longNames.slice(start, longNames.indexOf('/\n', start));
  }
  if (!rawName.endsWith('/')) throw new Error(`Unsupported ar member name '${rawName}'`);
  return rawName.slice(0, -1);
}

/**
 * Pure function. Builds a 60-byte member header.
 *
 * @param {string} name - already encoded ('x.o/' or '/12')
 * @param {number} size
 * @param {string} mode
 * @returns {Uint8Array}
 *
 * @example memberHeader('x.o/', 10, '100644').length // 60
 */
function memberHeader(name, size, mode) {
  const fields = [padRight(name, NAME_WIDTH), padRight('0', MTIME_WIDTH), padRight('0', ID_WIDTH), padRight('0', ID_WIDTH), padRight(mode, MODE_WIDTH), padRight(String(size), SIZE_FIELD_WIDTH), HEADER_END];
  return encoder.encode(fields.join(''));
}

/**
 * Pure function. Concatenates byte arrays.
 *
 * @param {Uint8Array[]} parts
 * @returns {Uint8Array}
 *
 * @example concat([new Uint8Array([1]), new Uint8Array([2, 3])]) // Uint8Array [1, 2, 3]
 */
function concat(parts) {
  const out = new Uint8Array(parts.reduce((total, p) => total + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/**
 * Pure function. Pads a member's data to an even length (ar requires 2-byte alignment).
 *
 * @param {Uint8Array} data
 * @returns {Uint8Array}
 *
 * @example evenPadded(new Uint8Array(3)).length // 4
 */
const evenPadded = (data) => (data.length % 2 ? concat([data, encoder.encode('\n')]) : data);

/**
 * Pure function. Writes a GNU-format archive with a symbol index so `ld -lname` accepts it.
 *
 * @param {{name:string, data:Uint8Array}[]} members
 * @param {(data:Uint8Array) => string[]} symbolsOf - defined global symbols of one member (see elfDefinedSymbols)
 * @returns {Uint8Array}
 *
 * @example writeArchive([{name: 'a.o', data: objBytes}], elfDefinedSymbols) // bytes of a valid libX.a
 */
export function writeArchive(members, symbolsOf) {
  let longNamesText = '';
  const encodedNames = members.map(({ name }) => {
    if (name.length <= NAME_MAX) return `${name}/`;
    const reference = `/${longNamesText.length}`;
    longNamesText += `${name}/\n`;
    return reference;
  });
  const longNamesMember = longNamesText ? [memberHeader(LONG_NAMES_NAME, longNamesText.length, ''), evenPadded(encoder.encode(longNamesText))] : [];

  const symbols = members.flatMap((m, index) => symbolsOf(m.data).map((symbol) => ({ symbol, index })));
  const symbolText = encoder.encode(symbols.map((s) => `${s.symbol}\0`).join(''));
  const indexSize = U32_BYTES + U32_BYTES * symbols.length + symbolText.length;
  const indexBlockSize = HEADER_SIZE + indexSize + (indexSize % 2);
  const longNamesBlockSize = longNamesMember.reduce((total, p) => total + p.length, 0);

  const offsets = [];
  let at = MAGIC.length + indexBlockSize + longNamesBlockSize;
  for (const { data } of members) {
    offsets.push(at);
    at += HEADER_SIZE + data.length + (data.length % 2);
  }
  const indexData = new Uint8Array(indexSize);
  const view = new DataView(indexData.buffer);
  view.setUint32(0, symbols.length, false);
  symbols.forEach((s, i) => view.setUint32(U32_BYTES + U32_BYTES * i, offsets[s.index], false));
  indexData.set(symbolText, U32_BYTES + U32_BYTES * symbols.length);

  const body = members.flatMap(({ data }, i) => [memberHeader(encodedNames[i], data.length, PLAIN_MODE), evenPadded(data)]);
  return concat([encoder.encode(MAGIC), memberHeader(SYMBOL_INDEX_NAME, indexSize, ''), evenPadded(indexData), ...longNamesMember, ...body]);
}
