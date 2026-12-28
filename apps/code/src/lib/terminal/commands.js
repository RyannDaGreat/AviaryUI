/*
 * The shell's built-in commands. Each is {group, usage, summary, run(sh, args, io)}; `run` returns an exit status (0 = ok)
 * or a promise of one. `sh` is the shell (vfs, cwd, resolve, chdir, history, openFile, runProgram, startRepl, clearScreen);
 * `io` is {stdin, tty, cols, out(text), err(text), fail(message)}: output goes to the terminal, a pipe or a file.
 */
import {paint, layoutColumns, padVisible, humanSize} from "./text.js";
import {globMatch} from "./parse.js";
import {basename, dirname, extname, join, relative, isInside} from "../paths.js";

/** Extensions the JS runtime runs; the rest of "runnable" is Python. */
export const JS_EXTENSIONS = ["js", "mjs", "cjs", "ts", "mts", "cts", "tsx", "jsx"];
const CODE_EXTENSIONS = [...JS_EXTENSIONS, "py", "sh"];
const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "gif", "svg", "webp", "ico", "bmp", "avif"];
const ARCHIVE_EXTENSIONS = ["zip", "gz", "tgz", "tar", "7z"];
const DEFAULT_LINES = 10;  // head and tail show ten lines by default, as in coreutils

/**
 * Pure function. Split command arguments into flags, flag values and operands. Combined flags ("-rf") and "--" work;
 * "-5" sets the numeric value when `spec.numeric` names it (head -5).
 *
 * @param {string[]} args
 * @param {{flags?: string, values?: string, numeric?: string}} spec - single-letter flags; letters that take a value
 * @returns {{flags: Set<string>, values: Record<string, string>, operands: string[], unknown: string[]}}
 *
 * @example parseArgs(["-rf", "build", "--", "-odd"], {flags: "rf"}) // {flags: new Set(["r", "f"]), values: {}, operands: ["build", "-odd"], unknown: []}
 * @example parseArgs(["-n", "3", "log.txt"], {values: "n"}).values // {n: "3"}
 * @example parseArgs(["-20", "a.txt"], {values: "n", numeric: "n"}).values // {n: "20"}
 */
export function parseArgs(args, spec = {}) {
  const flags = new Set(), values = {}, operands = [], unknown = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--") { operands.push(...args.slice(i + 1)); break; }
    if (!arg.startsWith("-") || arg === "-") { operands.push(arg); continue; }
    if (spec.numeric && /^-\d+$/.test(arg)) { values[spec.numeric] = arg.slice(1); continue; }
    for (let k = 1; k < arg.length; k++) {
      const letter = arg[k];
      if (spec.values?.includes(letter)) { values[letter] = arg.slice(k + 1) || args[++i] || ""; break; }
      if (spec.flags?.includes(letter)) flags.add(letter); else unknown.push(`-${letter}`);
    }
  }
  return {flags, values, operands, unknown};
}

/**
 * Pure function. The colour of a file name in listings: directories bold blue, code green, images magenta, archives red.
 *
 * @example nameStyle("src", "dir") // ["bold", "blue"]
 * @example nameStyle("main.py", "file") // ["green"]
 * @example nameStyle("notes.txt", "file") // []
 */
export function nameStyle(name, kind) {
  if (kind === "dir") return ["bold", "blue"];
  const ext = extname(name);
  if (CODE_EXTENSIONS.includes(ext)) return ["green"];
  if (IMAGE_EXTENSIONS.includes(ext)) return ["magenta"];
  if (ARCHIVE_EXTENSIONS.includes(ext)) return ["red"];
  return [];
}

/** Pure function. A listing name, coloured on a terminal, with "/" after directories. */
function showName(name, kind, tty) {
  const text = name + (kind === "dir" ? "/" : "");
  return tty ? paint(text, ...nameStyle(name, kind)) : text;
}

/** Pure function. Text split into lines without the final newline's empty line. */
function linesOf(text) {
  const lines = text.split("\n");
  if (lines.at(-1) === "") lines.pop();
  return lines;
}

/** Query. The text of each input: the named files, or stdin when none. Calls io.fail for unreadable ones. */
function readInputs(sh, operands, io, name) {
  if (!operands.length) return [{label: null, text: io.stdin ?? ""}];
  const inputs = [];
  for (const operand of operands) {
    const path = sh.resolve(operand);
    if (sh.vfs.isDir(path)) io.fail(`${name}: ${operand}: Is a directory`);
    else if (!sh.vfs.isFile(path)) io.fail(`${name}: ${operand}: No such file or directory`);
    else inputs.push({label: operand, text: sh.vfs.read(path)});
  }
  return inputs;
}

/** Pure function. "Dec 21 14:03" for a modification time (ms), "" for none. */
function shortDate(mtime) {
  if (!mtime) return "".padEnd(12);
  const date = new Date(mtime);
  const month = date.toLocaleString("en", {month: "short"});
  return `${month} ${String(date.getDate()).padStart(2)} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/** Command. List names in columns (terminal) or one per line (pipe, file). */
function printNames(entries, io) {
  if (!entries.length) return;
  if (!io.tty) { io.out(entries.map(entry => entry.name + (entry.kind === "dir" ? "/" : "")).join("\n") + "\n"); return; }
  const plain = entries.map(entry => entry.name + (entry.kind === "dir" ? "/" : ""));
  const {rows, colWidths} = layoutColumns(plain, io.cols);
  const text = rows.map(row => row.map((index, c) => {
    const shown = showName(entries[index].name, entries[index].kind, true);
    return c === row.length - 1 ? shown : padVisible(shown, colWidths[c] + 2);
  }).join("")).join("\n");
  io.out(text + "\n");
}

/** Command. Copy a file or a directory tree inside the Vfs. */
function copyTree(vfs, from, to) {
  if (vfs.isFile(from)) { vfs.write(to, vfs.raw(from)); return; }
  vfs.mkdir(to);
  for (const entry of vfs.list(from)) copyTree(vfs, entry.path, join(to, entry.name));
}

/** Query. A target path for mv/cp: inside `dest` when it is a directory. */
function intoTarget(vfs, source, dest) {
  return vfs.isDir(dest) ? join(dest, basename(source)) : dest;
}

/** Command. Report unknown flags; returns true when there were any. */
function rejectUnknown(name, parsed, io) {
  if (!parsed.unknown.length) return false;
  io.fail(`${name}: unknown option ${parsed.unknown.join(" ")} (try 'help')`);
  return true;
}

export const COMMANDS = {
  help: {group: "Shell", usage: "help", summary: "show this list", run(sh, args, io) {
    const shown = Object.values(COMMANDS).filter(command => !command.hidden);
    const groups = [...new Set(shown.map(command => command.group))];
    const width = Math.max(...shown.map(command => command.usage.length));
    const lines = [paint("Penguin shell", "bold") + paint("  — commands work on the workspace files", "gray"), ""];
    for (const group of groups) {
      lines.push(paint(group, "bold", "cyan"));
      for (const command of shown.filter(entry => entry.group === group)) {
        const [name, ...rest] = command.usage.split(" ");
        const usage = paint(name, "green") + (rest.length ? " " + paint(rest.join(" "), "yellow") : "");
        lines.push(`  ${padVisible(usage, width + 2)}${command.summary}`);
      }
      lines.push("");
    }
    lines.push(paint("Keys", "bold", "cyan"));
    lines.push(`  ${paint("Tab", "green")} completes · ${paint("↑ ↓", "green")} history · ${paint("Ctrl+C", "green")} stops a program · ${paint("Ctrl+L", "green")} clears`);
    lines.push(`  ${paint("a ; b", "yellow")} runs both · ${paint("a && b", "yellow")} runs b if a worked · ${paint("a | b", "yellow")} pipes · ${paint("> file", "yellow")} ${paint(">> file", "yellow")} redirect`);
    io.out((io.tty ? lines.join("\n") : lines.join("\n").replace(/\x1b\[[0-9;]*m/g, "")) + "\n");
    return 0;
  }},

  ls: {group: "Files", usage: "ls [-l] [-a] [path…]", summary: "list a directory", run(sh, args, io) {
    const parsed = parseArgs(args, {flags: "la1"});
    if (rejectUnknown("ls", parsed, io)) return 2;
    const all = parsed.flags.has("a"), long = parsed.flags.has("l");
    const operands = parsed.operands.length ? parsed.operands : ["."];
    let status = 0;
    const show = entries => {
      if (!long) return printNames(entries, parsed.flags.has("1") ? {...io, tty: false} : io);
      const sizes = entries.map(entry => entry.kind === "dir" ? "-" : humanSize(sh.vfs.stat(entry.path).size));
      const sizeWidth = Math.max(...sizes.map(size => size.length));
      io.out(entries.map((entry, i) => {
        const stat = sh.vfs.stat(entry.path);
        const kind = entry.kind === "dir" ? (io.tty ? paint("d", "blue") : "d") : "-";
        return `${kind}  ${sizes[i].padStart(sizeWidth)}  ${shortDate(stat.mtime)}  ${showName(entry.name, entry.kind, io.tty)}`;
      }).join("\n") + (entries.length ? "\n" : ""));
    };
    const files = operands.filter(operand => sh.vfs.isFile(sh.resolve(operand)));
    const dirs = operands.filter(operand => sh.vfs.isDir(sh.resolve(operand)));
    for (const operand of operands) if (!sh.vfs.exists(sh.resolve(operand))) { io.fail(`ls: cannot access '${operand}': No such file or directory`); status = 2; }
    if (files.length) show(files.map(operand => ({name: operand, path: sh.resolve(operand), kind: "file"})));
    dirs.forEach((operand, i) => {
      if (operands.length > 1) io.out(`${files.length || i ? "\n" : ""}${operand}:\n`);
      show(sh.vfs.list(sh.resolve(operand)).filter(entry => all || !entry.name.startsWith(".")));
    });
    return status;
  }},

  cd: {group: "Files", usage: "cd [dir|-|~]", summary: "change directory (- = previous, ~ = /)", run(sh, args, io) {
    const target = args[0] === "-" ? sh.prevCwd : sh.resolve(args[0] ?? "/");
    if (!sh.vfs.isDir(target)) { io.fail(`cd: ${args[0]}: ${sh.vfs.exists(target) ? "Not a directory" : "No such file or directory"}`); return 1; }
    if (args[0] === "-") io.out(target + "\n");
    sh.chdir(target);
    return 0;
  }},

  pwd: {group: "Files", usage: "pwd", summary: "print the current directory", run(sh, args, io) { io.out(sh.cwd + "\n"); return 0; }},

  tree: {group: "Files", usage: "tree [-a] [dir]", summary: "draw a directory tree", run(sh, args, io) {
    const parsed = parseArgs(args, {flags: "a"});
    if (rejectUnknown("tree", parsed, io)) return 2;
    const root = sh.resolve(parsed.operands[0] ?? ".");
    if (!sh.vfs.isDir(root)) { io.fail(`tree: ${parsed.operands[0]}: not a directory`); return 2; }
    let dirCount = 0, fileCount = 0;
    const lines = [io.tty ? paint(parsed.operands[0] ?? ".", "bold", "blue") : parsed.operands[0] ?? "."];
    const walk = (dir, prefix) => {
      const entries = sh.vfs.list(dir).filter(entry => parsed.flags.has("a") || !entry.name.startsWith("."));
      entries.forEach((entry, i) => {
        const last = i === entries.length - 1;
        lines.push(`${prefix}${last ? "└── " : "├── "}${showName(entry.name, entry.kind, io.tty).replace(/\/(\x1b\[0m)?$/, "$1")}`);
        if (entry.kind === "dir") { dirCount++; walk(entry.path, prefix + (last ? "    " : "│   ")); } else fileCount++;
      });
    };
    walk(root, "");
    io.out(`${lines.join("\n")}\n\n${dirCount} director${dirCount === 1 ? "y" : "ies"}, ${fileCount} file${fileCount === 1 ? "" : "s"}\n`);
    return 0;
  }},

  mkdir: {group: "Files", usage: "mkdir [-p] dir…", summary: "make directories", run(sh, args, io) {
    const parsed = parseArgs(args, {flags: "p"});
    if (rejectUnknown("mkdir", parsed, io)) return 2;
    if (!parsed.operands.length) { io.fail("mkdir: missing operand"); return 1; }
    let status = 0;
    for (const operand of parsed.operands) {
      const path = sh.resolve(operand);
      if (sh.vfs.exists(path) && !(parsed.flags.has("p") && sh.vfs.isDir(path))) { io.fail(`mkdir: cannot create directory '${operand}': File exists`); status = 1; }
      else if (!parsed.flags.has("p") && !sh.vfs.isDir(dirname(path))) { io.fail(`mkdir: cannot create directory '${operand}': No such file or directory`); status = 1; }
      else sh.vfs.mkdir(path);
    }
    return status;
  }},

  touch: {group: "Files", usage: "touch file…", summary: "create empty files (or update their time)", run(sh, args, io) {
    if (!args.length) { io.fail("touch: missing file operand"); return 1; }
    let status = 0;
    for (const operand of args) {
      const path = sh.resolve(operand);
      if (sh.vfs.isDir(path)) continue;
      if (!sh.vfs.isDir(dirname(path))) { io.fail(`touch: cannot touch '${operand}': No such file or directory`); status = 1; continue; }
      sh.vfs.write(path, sh.vfs.isFile(path) ? sh.vfs.raw(path) : "");
    }
    return status;
  }},

  rm: {group: "Files", usage: "rm [-r] [-f] path…", summary: "remove files (-r: directories too)", run(sh, args, io) {
    const parsed = parseArgs(args, {flags: "rRf"});
    if (rejectUnknown("rm", parsed, io)) return 2;
    const recursive = parsed.flags.has("r") || parsed.flags.has("R"), force = parsed.flags.has("f");
    if (!parsed.operands.length && !force) { io.fail("rm: missing operand"); return 1; }
    let status = 0;
    for (const operand of parsed.operands) {
      const path = sh.resolve(operand);
      if (!sh.vfs.exists(path)) { if (!force) { io.fail(`rm: cannot remove '${operand}': No such file or directory`); status = 1; } continue; }
      if (sh.vfs.isDir(path) && !recursive) { io.fail(`rm: cannot remove '${operand}': Is a directory (use rm -r)`); status = 1; continue; }
      if (path === "/") { for (const entry of sh.vfs.list("/")) sh.vfs.remove(entry.path); continue; }  // the root itself stays: the Vfs needs it
      sh.vfs.remove(path);
    }
    return status;
  }},

  mv: {group: "Files", usage: "mv source… dest", summary: "move or rename", run(sh, args, io) {
    if (args.length < 2) { io.fail("mv: missing destination"); return 1; }
    const dest = sh.resolve(args.at(-1)), sources = args.slice(0, -1);
    if (sources.length > 1 && !sh.vfs.isDir(dest)) { io.fail(`mv: target '${args.at(-1)}' is not a directory`); return 1; }
    let status = 0;
    for (const operand of sources) {
      const from = sh.resolve(operand), to = intoTarget(sh.vfs, from, dest);
      if (!sh.vfs.exists(from)) { io.fail(`mv: cannot stat '${operand}': No such file or directory`); status = 1; continue; }
      if (isInside(to, from)) { io.fail(`mv: cannot move '${operand}' into itself`); status = 1; continue; }
      if (from === to) continue;
      if (sh.vfs.isFile(to)) sh.vfs.remove(to);
      else if (sh.vfs.isDir(to)) { io.fail(`mv: cannot overwrite directory '${relative(sh.cwd, to)}'`); status = 1; continue; }
      sh.vfs.rename(from, to);
    }
    return status;
  }},

  cp: {group: "Files", usage: "cp [-r] source… dest", summary: "copy files (-r: directories too)", run(sh, args, io) {
    const parsed = parseArgs(args, {flags: "rR"});
    if (rejectUnknown("cp", parsed, io)) return 2;
    if (parsed.operands.length < 2) { io.fail("cp: missing destination"); return 1; }
    const dest = sh.resolve(parsed.operands.at(-1)), sources = parsed.operands.slice(0, -1);
    if (sources.length > 1 && !sh.vfs.isDir(dest)) { io.fail(`cp: target '${parsed.operands.at(-1)}' is not a directory`); return 1; }
    let status = 0;
    for (const operand of sources) {
      const from = sh.resolve(operand), to = intoTarget(sh.vfs, from, dest);
      if (!sh.vfs.exists(from)) { io.fail(`cp: cannot stat '${operand}': No such file or directory`); status = 1; continue; }
      if (sh.vfs.isDir(from) && !(parsed.flags.has("r") || parsed.flags.has("R"))) { io.fail(`cp: -r not specified; omitting directory '${operand}'`); status = 1; continue; }
      if (isInside(to, from)) { io.fail(`cp: cannot copy '${operand}' into itself`); status = 1; continue; }
      copyTree(sh.vfs, from, to);
    }
    return status;
  }},

  find: {group: "Files", usage: "find [path] [-name glob] [-type f|d]", summary: "find files by name", run(sh, args, io) {
    const starts = [], tests = [];
    for (let i = 0; i < args.length; i++) {
      if (["-name", "-iname", "-type"].includes(args[i])) { tests.push([args[i], args[++i] ?? ""]); continue; }
      if (args[i].startsWith("-")) { io.fail(`find: unknown predicate '${args[i]}'`); return 1; }
      starts.push(args[i]);
    }
    let status = 0;
    const found = [];
    for (const start of starts.length ? starts : ["."]) {
      const root = sh.resolve(start);
      if (!sh.vfs.exists(root)) { io.fail(`find: '${start}': No such file or directory`); status = 1; continue; }
      const paths = [root, ...sh.vfs.dirs(), ...sh.vfs.files()].filter((path, i, all) => isInside(path, root) && all.indexOf(path) === i).sort();
      for (const path of paths) {
        const name = path === "/" ? "/" : basename(path), kind = sh.vfs.isDir(path) ? "d" : "f";
        const ok = tests.every(([test, value]) => test === "-type" ? value === kind : test === "-iname" ? globMatch(value.toLowerCase(), name.toLowerCase()) : globMatch(value, name));
        if (ok) found.push(path === root ? start : `${start.replace(/\/$/, "")}/${relative(root, path)}`);
      }
    }
    if (found.length) io.out(found.join("\n") + "\n");
    return status;
  }},

  cat: {group: "Text", usage: "cat [file…]", summary: "print files (or stdin)", run(sh, args, io) {
    let status = 0;
    for (const operand of args.length ? args : [null]) {
      if (operand === null) { io.out(io.stdin ?? ""); continue; }
      const path = sh.resolve(operand);
      if (sh.vfs.isDir(path)) { io.fail(`cat: ${operand}: Is a directory`); status = 1; }
      else if (!sh.vfs.isFile(path)) { io.fail(`cat: ${operand}: No such file or directory`); status = 1; }
      else if (!sh.vfs.isText(path)) { io.fail(`cat: ${operand}: binary file (${humanSize(sh.vfs.stat(path).size)} bytes) not shown`); status = 1; }
      else io.out(sh.vfs.read(path));
    }
    return status;
  }},

  echo: {group: "Text", usage: "echo [-n] text…", summary: "print text", run(sh, args, io) {
    const noNewline = args[0] === "-n";
    io.out((noNewline ? args.slice(1) : args).join(" ") + (noNewline ? "" : "\n"));
    return 0;
  }},

  head: {group: "Text", usage: "head [-n N] [file…]", summary: "first lines", run(sh, args, io) { return headTail(sh, args, io, "head"); }},
  tail: {group: "Text", usage: "tail [-n N] [file…]", summary: "last lines", run(sh, args, io) { return headTail(sh, args, io, "tail"); }},

  wc: {group: "Text", usage: "wc [-l] [-w] [-c] [file…]", summary: "count lines, words and bytes", run(sh, args, io) {
    const parsed = parseArgs(args, {flags: "lwc"});
    if (rejectUnknown("wc", parsed, io)) return 2;
    const show = parsed.flags.size ? ["l", "w", "c"].filter(flag => parsed.flags.has(flag)) : ["l", "w", "c"];
    const inputs = readInputs(sh, parsed.operands, io, "wc");
    const counts = inputs.map(({label, text}) => ({label, l: (text.match(/\n/g) ?? []).length, w: (text.match(/\S+/g) ?? []).length, c: new TextEncoder().encode(text).length}));
    if (counts.length > 1) counts.push({label: "total", ...Object.fromEntries(["l", "w", "c"].map(key => [key, counts.reduce((sum, count) => sum + count[key], 0)]))});
    const width = Math.max(...counts.flatMap(count => show.map(key => String(count[key]).length)));
    io.out(counts.map(count => show.map(key => String(count[key]).padStart(width)).join(" ") + (count.label ? ` ${count.label}` : "")).join("\n") + (counts.length ? "\n" : ""));
    return inputs.length === Math.max(parsed.operands.length, 1) ? 0 : 1;
  }},

  grep: {group: "Text", usage: "grep [-r] [-n] [-i] [-v] pattern [path…]", summary: "search text (a JS regular expression)", run(sh, args, io) {
    const parsed = parseArgs(args, {flags: "rRnivlc"});
    if (rejectUnknown("grep", parsed, io)) return 2;
    const [pattern, ...operands] = parsed.operands;
    if (pattern === undefined) { io.fail("grep: missing pattern"); return 2; }
    let regex;
    try { regex = new RegExp(pattern, parsed.flags.has("i") ? "gi" : "g"); }
    catch (error) { io.fail(`grep: ${error.message}`); return 2; }
    const recursive = parsed.flags.has("r") || parsed.flags.has("R");
    const targets = [];
    for (const operand of operands.length ? operands : recursive ? ["."] : []) {
      const path = sh.resolve(operand);
      if (sh.vfs.isFile(path)) targets.push({label: operand, path});
      else if (sh.vfs.isDir(path)) {
        if (!recursive) { io.fail(`grep: ${operand}: Is a directory`); continue; }
        for (const file of sh.vfs.files().filter(file => isInside(file, path) && sh.vfs.isText(file))) targets.push({label: operand === "." ? relative(sh.cwd, file) : join(operand, relative(path, file)).replace(/^\//, operand.startsWith("/") ? "/" : ""), path: file});
      } else io.fail(`grep: ${operand}: No such file or directory`);
    }
    const inputs = targets.length || operands.length || recursive ? targets.map(target => ({label: target.label, text: sh.vfs.read(target.path)})) : [{label: null, text: io.stdin ?? ""}];
    const named = inputs.length > 1 || recursive;
    let matched = false;
    for (const {label, text} of inputs) {
      let count = 0;
      linesOf(text).forEach((line, i) => {
        regex.lastIndex = 0;
        const hit = regex.test(line) !== parsed.flags.has("v");
        if (!hit) return;
        matched = true; count++;
        if (parsed.flags.has("l") || parsed.flags.has("c")) return;
        const shown = io.tty && !parsed.flags.has("v") ? line.replace(regex, match => paint(match, "bold", "red")) : line;
        const prefix = (named ? (io.tty ? paint(label, "magenta") : label) + ":" : "") + (parsed.flags.has("n") ? (io.tty ? paint(String(i + 1), "green") : String(i + 1)) + ":" : "");
        io.out(prefix + shown + "\n");
      });
      if (parsed.flags.has("l") && count) io.out(label + "\n");
      if (parsed.flags.has("c")) io.out((named ? label + ":" : "") + count + "\n");
    }
    return matched ? 0 : 1;
  }},

  run: {group: "Programs", usage: "run file [args…]", summary: "run a .js/.ts/.jsx/.tsx (JS) or .py (Python) file", run(sh, args, io) {
    if (!args.length) { io.fail("run: which file? e.g. run src/main.py"); return 2; }
    const ext = extname(args[0]);
    const kind = JS_EXTENSIONS.includes(ext) ? "js" : ext === "py" ? "py" : null;
    if (!kind) { io.fail(`run: cannot run '.${ext || basename(args[0])}' files; use .js .mjs .cjs .ts .tsx .jsx or .py`); return 2; }
    return sh.runProgram(kind, args[0], args.slice(1), io);
  }},
  node: {group: "Programs", usage: "node [file] [args…]", summary: "run JavaScript/TypeScript, or start a JS REPL", run(sh, args, io) {
    return args.length ? sh.runProgram("js", args[0], args.slice(1), io) : sh.startRepl("js", io);
  }},
  python: {group: "Programs", usage: "python [file] [args…]", summary: "run Python, or start a Python REPL (also python3)", run(sh, args, io) {
    return args.length ? sh.runProgram("py", args[0], args.slice(1), io) : sh.startRepl("py", io);
  }},
  open: {group: "Programs", usage: "open file…", summary: "open files in the editor (also code)", run(sh, args, io) {
    if (!args.length) { io.fail("open: which file?"); return 2; }
    let status = 0;
    for (const operand of args) {
      const path = sh.resolve(operand);
      if (sh.vfs.isDir(path)) { io.fail(`open: ${operand}: Is a directory`); status = 1; continue; }
      if (!sh.vfs.isDir(dirname(path))) { io.fail(`open: ${operand}: No such directory`); status = 1; continue; }
      if (!sh.vfs.exists(path)) sh.vfs.write(path, "");  // like an editor's "code newfile": open it empty
      sh.openFile(path);
    }
    return status;
  }},

  clear: {group: "Shell", usage: "clear", summary: "clear the screen", run(sh) { sh.clearScreen(); return 0; }},
  history: {group: "Shell", usage: "history [-c]", summary: "show (or clear) the command history", run(sh, args, io) {
    if (args[0] === "-c") { sh.history.length = 0; return 0; }
    const width = String(sh.history.length).length;
    io.out(sh.history.map((line, i) => `${(io.tty ? paint(String(i + 1).padStart(width), "gray") : String(i + 1).padStart(width))}  ${line}`).join("\n") + (sh.history.length ? "\n" : ""));
    return 0;
  }},
  true: {group: "Shell", usage: "true", summary: "do nothing, successfully", run: () => 0},
  false: {group: "Shell", usage: "false", summary: "do nothing, unsuccessfully", run: () => 1},
};
COMMANDS.code = {...COMMANDS.open, hidden: true};
COMMANDS.python3 = {...COMMANDS.python, hidden: true};

/** Command. head and tail. */
function headTail(sh, args, io, name) {
  const parsed = parseArgs(args, {values: "n", numeric: "n"});
  if (rejectUnknown(name, parsed, io)) return 2;
  const count = Number(parsed.values.n ?? DEFAULT_LINES);
  if (!Number.isInteger(count) || count < 0) { io.fail(`${name}: invalid number of lines: '${parsed.values.n}'`); return 1; }
  const inputs = readInputs(sh, parsed.operands, io, name);
  inputs.forEach(({label, text}, i) => {
    if (inputs.length > 1) io.out(`${i ? "\n" : ""}==> ${label} <==\n`);
    const lines = linesOf(text);
    const picked = name === "head" ? lines.slice(0, count) : lines.slice(Math.max(0, lines.length - count));
    if (picked.length) io.out(picked.join("\n") + "\n");
  });
  return inputs.length === Math.max(parsed.operands.length, 1) ? 0 : 1;
}

/**
 * Pure function. Every command name, sorted (for Tab completion).
 *
 * @example commandNames().includes("grep") // true
 */
export function commandNames() {
  return Object.keys(COMMANDS).sort();
}

