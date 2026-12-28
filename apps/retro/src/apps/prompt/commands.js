/*
  Floe Prompt commands: a small text-mode shell over the virtual disk. run(line, ctx) executes one command line
  and returns the lines to print. ctx = {os, cwd, setCwd(path), clear(), color(code) -> boolean (false: bad code), exit(), history}.
  Paths: "C:\Documents\a.txt", "..\Music", "Documents", or "/Documents" all work.
*/
import {joinPath, dirname, basename, splitPath, nodeSize, fileType} from "../../os/vfs.js";

/**
 * Pure function. Splits a command line into words; "double quotes" keep spaces.
 *
 * Examples:
 *   words('copy "Read Me.txt" Documents') // ["copy", "Read Me.txt", "Documents"]
 *   words("  dir   ")                     // ["dir"]
 */
export function words(line) {
  return [...line.matchAll(/"([^"]*)"|(\S+)/g)].map(match => match[1] ?? match[2]);
}

/**
 * Pure function. Resolves a typed path against the current folder into an internal path.
 *
 * Examples:
 *   resolvePath("C:\\Music", "/Documents")   // "/Music"
 *   resolvePath("..\\Music", "/Documents")   // "/Music"
 *   resolvePath("Old", "/Documents")         // "/Documents/Old"
 *   resolvePath("\\", "/Documents")          // "/"
 *   resolvePath(".", "/Documents")           // "/Documents"
 */
export function resolvePath(typed, cwd) {
  const clean = typed.replace(/^[a-z]:/i, "").replace(/\\/g, "/");
  const start = clean.startsWith("/") ? [] : splitPath(cwd);
  for (const name of clean.split("/").filter(Boolean)) {
    if (name === "..") start.pop();
    else if (name !== ".") start.push(name);
  }
  return "/" + start.join("/");
}

/**
 * Pure function. A file size with thousands separators, right-aligned in 14 columns.
 *
 * Examples:
 *   sizeColumn(1234)  // "         1,234"
 */
export function sizeColumn(bytes) {
  return bytes.toLocaleString("en-US").padStart(14);
}

/**
 * Pure function. The period date and time columns for a timestamp.
 *
 * Examples:
 *   dateColumns(Date.UTC(1995, 7, 24, 9, 5)).length // 17
 */
export function dateColumns(ms) {
  const d = new Date(ms), pad = n => String(n).padStart(2, "0");
  const hours = d.getHours() % 12 || 12, suffix = d.getHours() < 12 ? "a" : "p";
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${String(d.getFullYear()).slice(2)}  ${String(hours).padStart(2)}:${pad(d.getMinutes())}${suffix}`;
}

const DISK_BYTES = 512 * 1024 * 1024;  // the simulated hard disk's size, for "bytes free"

const PENGUIN = [
  "     .--.",
  "    |o_o |",
  "    |:_/ |",
  "   //   \\ \\",
  "  (|     | )",
  " /'\\_   _/`\\",
  " \\___)=(___/",
];

const HELP = [
  "Floe Prompt commands:",
  "  DIR [path]        list a folder          CD path          change folder",
  "  TYPE file         show a text file       CLS              clear the screen",
  "  MD name           make a folder          RD name          remove an empty folder",
  "  DEL file          move a file to the bin COPY from to      copy a file or folder",
  "  MOVE from to      move a file or folder  REN file name    rename",
  "  EDIT file         open in Jotter         START file|app   open anything",
  "  TREE              folder tree            ECHO text        print text",
  "  DATE, TIME, VER, MEM, COLOR xy, HISTORY, PENGUIN [text], EXIT",
];

/** Command. Runs one command line; returns output lines. Errors become messages, never exceptions. */
export function run(line, ctx) {
  const [rawName, ...args] = words(line);
  if (!rawName) return [];
  const name = rawName.toLowerCase();
  const {os} = ctx;
  const at = typed => resolvePath(typed, ctx.cwd);
  const show = path => os.fs.display(path);
  const command = COMMANDS[name] ?? (/^[a-z]:$/i.test(name) ? COMMANDS.cd : null);
  if (!command) {
    const app = os.apps.find(each => each.id === name || os.appName(each.id).toLowerCase().replace(/\s/g, "") === name);
    if (app) { os.launch(app.id); return []; }
    return [`Bad command or file name`];
  }
  try {
    return command(/^[a-z]:$/i.test(name) ? ["\\"] : args, {...ctx, at, show});  // "C:" alone goes to the drive's root
  } catch (error) {
    return [error.message];
  }
}

const COMMANDS = {
  help: () => HELP,
  "?": () => HELP,
  ver: ({}, {os}) => ["", `${os.def.name} [Version ${os.def.era.slice(2)}.0.${os.def.era}]`, ""],
  cls: (args, {clear}) => { clear(); return []; },
  exit: (args, {exit}) => { exit(); return []; },
  echo: args => [args.join(" ")],
  date: (args, {os}) => [`The current date is: ${os.now.toLocaleDateString([], {weekday: "short", year: "numeric", month: "2-digit", day: "2-digit"})}`],
  time: (args, {os}) => [`The current time is: ${os.now.toLocaleTimeString()}`],
  history: (args, {history}) => history.map((entry, i) => `${String(i + 1).padStart(4)}  ${entry}`),
  color: (args, {color}) => color(args[0] ?? "07") ? [] : ["Invalid color. Use COLOR xy: two hex digits (0-F), background then text, that differ. Example: COLOR 1F"],
  penguin: args => {
    const text = args.join(" ") || "Hello from the ice!";
    return [` ${"_".repeat(text.length + 2)}`, `< ${text} >`, ` ${"-".repeat(text.length + 2)}`, "     \\", ...PENGUIN];
  },
  mem: (args, {os}) => {
    const used = nodeSize(os.volume);
    return ["", "Memory Type        Total       Used       Free", "----------------  --------   --------   --------",
      "Conventional          640K        92K       548K", "Extended (XMS)     15,360K     4,096K    11,264K", "",
      `Files on disk use ${used.toLocaleString("en-US")} bytes.`, ""];
  },
  cd: (args, {os, cwd, setCwd, at, show}) => {
    if (!args[0]) return [show(cwd)];
    const target = at(args[0]);
    if (os.fs.read(target)?.kind !== "dir") return ["Invalid directory"];
    setCwd(target);
    return [];
  },
  dir: (args, {os, cwd, at, show}) => {
    const target = args[0] ? at(args[0]) : cwd;
    const node = os.fs.read(target);
    if (!node) return ["File Not Found"];
    const list = node.kind === "dir" ? os.fs.list(target) : [node];
    const lines = ["", ` Volume in drive C is ${os.def.name.toUpperCase().replace(/ /g, "")}`, ` Directory of ${show(node.kind === "dir" ? target : dirname(target))}`, ""];
    if (node.kind === "dir" && target !== "/") lines.push(`.            <DIR>        ${dateColumns(node.created)}`, `..           <DIR>        ${dateColumns(node.created)}`);
    let files = 0, bytes = 0;
    for (const item of list) {
      if (item.kind === "dir") lines.push(`${item.name.padEnd(12).slice(0, 12)} <DIR>        ${dateColumns(item.modified)}  ${item.name}`);
      else { const size = nodeSize(item); files++; bytes += size; lines.push(`${item.name.padEnd(12).slice(0, 12)} ${sizeColumn(size).slice(2)} ${dateColumns(item.modified)}  ${item.name}`); }
    }
    lines.push(`${String(files).padStart(9)} file(s) ${sizeColumn(bytes)} bytes`, `${String(list.length - files).padStart(9)} dir(s)  ${sizeColumn(DISK_BYTES - nodeSize(os.volume))} bytes free`, "");
    return lines;
  },
  type: (args, {os, at}) => {
    if (!args[0]) return ["Required parameter missing"];
    const node = os.fs.read(at(args[0]));
    if (!node || node.kind !== "file") return ["File not found"];
    if (fileType(node) === "image") return ["(This is a picture. Try: START " + args[0] + ")"];
    return node.data.split("\n");
  },
  md: (args, {os, at}) => {
    if (!args[0]) return ["Required parameter missing"];
    const target = at(args[0]);
    if (os.fs.exists(target)) return ["A subdirectory or file " + args[0] + " already exists."];
    os.fs.mkdir(dirname(target), basename(target));
    return [];
  },
  rd: (args, {os, at}) => {
    const target = at(args[0] ?? "");
    const node = os.fs.read(target);
    if (!node || node.kind !== "dir" || target === "/") return ["Invalid path, not directory,", "or directory not empty"];
    if (node.children.length) return ["Invalid path, not directory,", "or directory not empty"];
    os.fs.destroy(target);
    return [];
  },
  del: (args, {os, at}) => {
    const target = at(args[0] ?? "");
    if (!os.fs.read(target) || os.fs.read(target).kind === "dir") return ["File not found"];
    os.fs.remove(target);
    return [];
  },
  copy: (args, {os, at}) => {
    if (args.length < 2) return ["Required parameter missing"];
    const from = at(args[0]), to = at(args[1]);
    if (!os.fs.exists(from)) return ["File not found - " + args[0]];
    if (os.fs.read(to)?.kind === "dir") os.fs.copy(from, to);
    else os.fs.write(to, os.fs.readText(from));
    return ["        1 file(s) copied"];
  },
  move: (args, {os, at}) => {
    if (args.length < 2) return ["Required parameter missing"];
    const from = at(args[0]), to = at(args[1]);
    if (!os.fs.exists(from)) return ["File not found - " + args[0]];
    if (os.fs.read(to)?.kind !== "dir") return ["Cannot move to " + args[1]];
    os.fs.move(from, to);
    return [];
  },
  ren: (args, {os, at}) => {
    if (args.length < 2) return ["Required parameter missing"];
    os.fs.rename(at(args[0]), args[1]);
    return [];
  },
  edit: (args, {os, at}) => { os.launch("jotter", args[0] ? {path: at(args[0])} : {}); return []; },
  start: (args, {os, at}) => {
    if (!args[0]) return ["Required parameter missing"];
    const target = at(args[0]);
    if (os.fs.exists(target)) { os.open(target); return []; }
    const app = os.apps.find(each => each.id === args[0].toLowerCase());
    if (app) { os.launch(app.id); return []; }
    return ["The system cannot find the file " + args[0] + "."];
  },
  tree: (args, {os, cwd, show}) => {
    const lines = [show(cwd)];
    const walk = (path, prefix) => {
      const dirs = os.fs.list(path).filter(node => node.kind === "dir");
      dirs.forEach((dir, i) => {
        const last = i === dirs.length - 1;
        lines.push(`${prefix}${last ? "└───" : "├───"}${dir.name}`);
        walk(joinPath(path, dir.name), prefix + (last ? "    " : "│   "));
      });
    };
    walk(cwd, "");
    return lines;
  },
};
COMMANDS.mkdir = COMMANDS.md; COMMANDS.rmdir = COMMANDS.rd; COMMANDS.erase = COMMANDS.del; COMMANDS.rename = COMMANDS.ren;
COMMANDS.ls = COMMANDS.dir; COMMANDS.cat = COMMANDS.type; COMMANDS.clear = COMMANDS.cls;

/** Pure function. Command names, for Tab completion. Example: COMMAND_NAMES.includes("dir") // true */
export const COMMAND_NAMES = Object.keys(COMMANDS);
