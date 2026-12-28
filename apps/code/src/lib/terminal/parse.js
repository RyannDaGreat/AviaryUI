/*
 * Pure parsing for the shell: tokenizing a command line (quotes, backslashes, $?, ~, comments), grouping tokens into
 * pipelines joined by ; && ||, glob matching and expansion, and Tab-completion candidates. Every function here is pure.
 *
 * A parsed line is a list of steps: {op, pipeline}. `op` joins the step to the one before (";", "&&", "||"; null for the
 * first). A pipeline is a list of commands joined by "|"; a command is {argv: Word[], redirects: [{op, target}]}, where
 * op is ">", ">>", "2>" or "2>>". A Word is {value, glob}: `glob` is true when it holds unquoted * ? or [ to expand.
 */
import {resolve, dirname, basename, relative} from "../paths.js";

const OPERATORS = ["&&", "||", "2>>", ">>", "2>", ";", "|", ">"];  // longest first, so ">>" wins over ">"
const GLOB_CHARS = /[*?[]/;

/** The error for a line that is not finished yet (an open quote, a trailing backslash, |, && or ||): the shell asks for more. */
export class IncompleteInput extends Error {}

/**
 * Pure function. Split a command line into words and operators, removing quotes and expanding `$?`, `$VAR`, and a leading `~`.
 *
 * @param {string} line
 * @param {Record<string, string>} [vars] - Values for $NAME (e.g. {"?": "0", HOME: "/"})
 * @returns {({type: "word", value: string, glob: boolean} | {type: "op", value: string})[]}
 * @throws {IncompleteInput} When a quote is open or the line ends with a backslash
 *
 * @example tokenize(`echo "hi there" 'a b' c\\ d`).map(t => t.value) // ["echo", "hi there", "a b", "c d"]
 * @example tokenize("ls *.js > out.txt && echo $?", {"?": "0"})
 * // [{type: "word", value: "ls", glob: false}, {type: "word", value: "*.js", glob: true}, {type: "op", value: ">"},
 * //  {type: "word", value: "out.txt", glob: false}, {type: "op", value: "&&"}, {type: "word", value: "echo", glob: false},
 * //  {type: "word", value: "0", glob: false}]
 * @example tokenize("cd ~/src # go home").map(t => t.value) // ["cd", "/src"]
 */
export function tokenize(line, vars = {}) {
  const tokens = [];
  let i = 0;
  while (i < line.length) {
    const char = line[i];
    if (char === " " || char === "\t" || char === "\n") { i++; continue; }
    if (char === "#") break;
    const op = OPERATORS.find(candidate => line.startsWith(candidate, i));
    if (op) { tokens.push({type: "op", value: op}); i += op.length; continue; }
    const word = readWord(line, i, vars);
    tokens.push({type: "word", value: word.value, glob: word.glob});
    i = word.end;
  }
  return tokens;
}

/** Pure function. Read one word starting at `start`; see tokenize. Returns {value, glob, end}. */
function readWord(line, start, vars) {
  let value = "", glob = false, quoted = false, i = start;
  const expand = () => {
    const match = /^\$(\?|[A-Za-z_][A-Za-z0-9_]*)/.exec(line.slice(i));
    if (!match) { value += "$"; i++; return; }
    value += vars[match[1]] ?? "";
    i += match[0].length;
  };
  if (line[i] === "~" && (i + 1 === line.length || /[\s/;|&>]/.test(line[i + 1]))) { value = vars.HOME ?? "/"; i++; if (line[i] === "/" && value.endsWith("/")) i++; }
  while (i < line.length) {
    const char = line[i];
    if (/[\s;|>]/.test(char) || (char === "&" && line[i + 1] === "&")) break;  // a lone & is an ordinary character here (no background jobs)
    if (char === "\\") {
      if (i + 1 >= line.length) throw new IncompleteInput("line continues after a backslash");
      value += line[i + 1]; i += 2; quoted = true;
    } else if (char === "'") {
      const end = line.indexOf("'", i + 1);
      if (end < 0) throw new IncompleteInput("unterminated single quote");
      value += line.slice(i + 1, end); i = end + 1; quoted = true;
    } else if (char === '"') {
      i++; quoted = true;
      while (i < line.length && line[i] !== '"') {
        if (line[i] === "\\" && /["\\$`]/.test(line[i + 1] ?? "")) { value += line[i + 1]; i += 2; }
        else if (line[i] === "$") expand();
        else value += line[i++];
      }
      if (i >= line.length) throw new IncompleteInput("unterminated double quote");
      i++;
    } else if (char === "$") {
      expand();
    } else {
      if (GLOB_CHARS.test(char)) glob = true;
      value += char; i++;
    }
  }
  return {value, glob: glob && !quoted, end: i};
}

/**
 * Pure function. Group tokens into steps of pipelines (see the top of this file).
 *
 * @param {ReturnType<typeof tokenize>} tokens
 * @returns {{op: string | null, pipeline: {argv: {value: string, glob: boolean}[], redirects: {op: string, target: string}[]}[]}[]}
 * @throws {IncompleteInput} When the line ends with |, && or ||
 * @throws {SyntaxError} For an operator in the wrong place
 *
 * @example parseLine(tokenize("cat a.txt | grep x > out && echo ok")).map(step => step.pipeline.length) // [2, 1]
 * @example parseLine(tokenize("echo hi >> log.txt"))[0].pipeline[0].redirects // [{op: ">>", target: "log.txt"}]
 */
export function parseLine(tokens) {
  const steps = [];
  let op = null, pipeline = [], command = {argv: [], redirects: []};
  const endCommand = token => {
    if (!command.argv.length) throw new SyntaxError(`syntax error near unexpected token '${token}'`);
    pipeline.push(command);
    command = {argv: [], redirects: []};
  };
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.type === "word") { command.argv.push({value: token.value, glob: token.glob}); continue; }
    if ([">", ">>", "2>", "2>>"].includes(token.value)) {
      const target = tokens[++i];
      if (target?.type !== "word") throw new SyntaxError(`syntax error near unexpected token '${target?.value ?? "newline"}'`);
      command.redirects.push({op: token.value, target: target.value});
    } else if (token.value === "|") {
      endCommand("|");
    } else {
      endCommand(token.value);
      steps.push({op, pipeline});
      op = token.value; pipeline = [];
    }
  }
  if (command.argv.length) pipeline.push(command);
  else if (pipeline.length || (op && op !== ";")) throw new IncompleteInput("the line ends with an operator");
  if (pipeline.length) steps.push({op, pipeline});
  return steps;
}

/**
 * Pure function. A RegExp source for a glob: `*` any run of characters except "/", `?` one, `[abc]` / `[!a-z]` a class.
 *
 * @example new RegExp(`^${globSource("*.js")}$`).test("main.js") // true
 * @example new RegExp(`^${globSource("data?.[ct]sv")}$`).test("data1.csv") // true
 */
export function globSource(glob) {
  let source = "";
  for (let i = 0; i < glob.length; i++) {
    const char = glob[i];
    if (char === "*") source += "[^/]*";
    else if (char === "?") source += "[^/]";
    else if (char === "[" && glob.indexOf("]", i + 2) > 0) {
      const end = glob.indexOf("]", i + 2);
      const body = glob.slice(i + 1, end).replace(/^!/, "^").replace(/\\/g, "\\\\");
      source += `[${body}]`; i = end;
    } else source += char.replace(/[.+^${}()|\\\]]/g, "\\$&");
  }
  return source;
}

/**
 * Pure function. Whether a name matches a glob. A leading "." in a name must be matched by a literal "." (hidden files).
 *
 * @example globMatch("*.py", "stats.py") // true
 * @example globMatch("*", ".hidden") // false
 */
export function globMatch(glob, name) {
  if (name.startsWith(".") && !glob.startsWith(".")) return false;
  return new RegExp(`^${globSource(glob)}$`).test(name);
}

/**
 * Pure function. Expand a glob word against the workspace paths. Relative patterns give relative results; no match gives [].
 *
 * @param {string} pattern - e.g. "src/*.js" or "/data/*.csv"
 * @param {string} cwd
 * @param {string[]} paths - Every file and directory path in the workspace
 * @returns {string[]} Sorted matches
 *
 * @example expandGlob("*.js", "/src", ["/src", "/src/a.js", "/src/b.ts", "/src/lib/c.js"]) // ["a.js"]
 * @example expandGlob("/src/*", "/", ["/src", "/src/a.js", "/src/lib"]) // ["/src/a.js", "/src/lib"]
 */
export function expandGlob(pattern, cwd, paths) {
  const absolute = resolve(cwd, pattern);
  const segments = absolute.split("/").filter(Boolean);
  const matches = paths.filter(path => {
    const parts = path.split("/").filter(Boolean);
    return parts.length === segments.length && segments.every((segment, k) => GLOB_CHARS.test(segment) ? globMatch(segment, parts[k]) : segment === parts[k]);
  });
  const shown = pattern.startsWith("/") ? matches : matches.map(path => relative(cwd, path));
  return shown.sort();
}

/**
 * Pure function. The longest common prefix of strings.
 *
 * @example commonPrefix(["src/", "styles.css", "stats.py"]) // "s"
 * @example commonPrefix([]) // ""
 */
export function commonPrefix(strings) {
  if (!strings.length) return "";
  let prefix = strings[0];
  for (const text of strings) while (!text.startsWith(prefix)) prefix = prefix.slice(0, -1);
  return prefix;
}

/**
 * Pure function. The word being completed at the cursor: where it starts, its text, and whether it is in command position.
 *
 * @example completionContext("cat sr", 6) // {start: 4, word: "sr", isCommand: false}
 * @example completionContext("ls && py", 8) // {start: 6, word: "py", isCommand: true}
 */
export function completionContext(line, cursor) {
  const before = line.slice(0, cursor);
  const start = Math.max(...[" ", "\t", ";", "|", "&", ">"].map(sep => before.lastIndexOf(sep))) + 1;
  const head = before.slice(0, start).replace(/\s+$/, "");
  const isCommand = head === "" || /(&&|\|\||[;|])$/.test(head);
  return {start, word: before.slice(start), isCommand};
}

/**
 * Pure function. Path completions for a partial word: each is the full replacement word, directories ending in "/".
 * Hidden names are offered only when the partial name starts with ".".
 *
 * @param {string} word - e.g. "src/ma"
 * @param {string} cwd
 * @param {{path: string, kind: "dir" | "file"}[]} entries - Every workspace entry
 * @returns {string[]}
 *
 * @example pathCompletions("src/ma", "/", [{path: "/src", kind: "dir"}, {path: "/src/main.py", kind: "file"}, {path: "/src/maps", kind: "dir"}])
 * // ["src/main.py", "src/maps/"]
 */
export function pathCompletions(word, cwd, entries) {
  const slash = word.lastIndexOf("/");
  const dirPart = word.slice(0, slash + 1), namePart = word.slice(slash + 1);
  const dir = dirPart ? resolve(cwd, dirPart) : cwd;
  return entries
    .filter(entry => entry.path !== "/" && dirname(entry.path) === dir)
    .filter(entry => basename(entry.path).startsWith(namePart) && (namePart.startsWith(".") || !basename(entry.path).startsWith(".")))
    .map(entry => dirPart + basename(entry.path) + (entry.kind === "dir" ? "/" : ""))
    .sort();
}
