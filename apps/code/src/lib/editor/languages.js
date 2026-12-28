/*
 * File types: the Monaco language of a path, its display name, and its icon in the explorer and tabs. Pure data + lookups.
 */
import {basename, extname} from "../paths.js";

/* extension -> [Monaco language id, display name, mdi icon, icon hue role]. The hue role names a colour token in
   App.svelte's file-icon palette (so icons follow light/dark mode). */
const BY_EXTENSION = {
  js: ["javascript", "JavaScript", "language-javascript", "yellow"], mjs: ["javascript", "JavaScript", "language-javascript", "yellow"],
  cjs: ["javascript", "JavaScript", "language-javascript", "yellow"], jsx: ["javascript", "JavaScript JSX", "react", "cyan"],
  ts: ["typescript", "TypeScript", "language-typescript", "blue"], tsx: ["typescript", "TypeScript JSX", "react", "blue"],
  mts: ["typescript", "TypeScript", "language-typescript", "blue"], cts: ["typescript", "TypeScript", "language-typescript", "blue"],
  json: ["json", "JSON", "code-json", "yellow"], jsonc: ["json", "JSON with Comments", "code-json", "yellow"],
  html: ["html", "HTML", "language-html5", "orange"], htm: ["html", "HTML", "language-html5", "orange"],
  css: ["css", "CSS", "language-css3", "blue"], scss: ["scss", "SCSS", "sass", "pink"], sass: ["scss", "Sass", "sass", "pink"], less: ["less", "Less", "language-css3", "cyan"],
  md: ["markdown", "Markdown", "language-markdown", "cyan"], markdown: ["markdown", "Markdown", "language-markdown", "cyan"], mdx: ["mdx", "MDX", "language-markdown", "orange"],
  py: ["python", "Python", "language-python", "blue"], pyw: ["python", "Python", "language-python", "blue"],
  rs: ["rust", "Rust", "language-rust", "orange"], go: ["go", "Go", "language-go", "cyan"],
  c: ["c", "C", "language-c", "blue"], h: ["c", "C Header", "language-c", "purple"],
  cpp: ["cpp", "C++", "language-cpp", "blue"], cc: ["cpp", "C++", "language-cpp", "blue"], cxx: ["cpp", "C++", "language-cpp", "blue"], hpp: ["cpp", "C++ Header", "language-cpp", "purple"],
  cs: ["csharp", "C#", "language-csharp", "green"], java: ["java", "Java", "language-java", "red"],
  kt: ["kotlin", "Kotlin", "language-kotlin", "purple"], kts: ["kotlin", "Kotlin", "language-kotlin", "purple"],
  swift: ["swift", "Swift", "language-swift", "orange"], rb: ["ruby", "Ruby", "language-ruby", "red"],
  php: ["php", "PHP", "language-php", "purple"], lua: ["lua", "Lua", "language-lua", "blue"], r: ["r", "R", "language-r", "blue"],
  scala: ["scala", "Scala", "alpha-s-box", "red"], ex: ["elixir", "Elixir", "flask-round-bottom", "purple"], exs: ["elixir", "Elixir", "flask-round-bottom", "purple"],
  dart: ["dart", "Dart", "bullseye", "cyan"], jl: ["julia", "Julia", "circle-multiple", "purple"], pl: ["perl", "Perl", "alpha-p-box", "blue"], pm: ["perl", "Perl", "alpha-p-box", "blue"],
  clj: ["clojure", "Clojure", "lambda", "green"], cljs: ["clojure", "ClojureScript", "lambda", "green"], fs: ["fsharp", "F#", "language-fortran", "cyan"], fsx: ["fsharp", "F#", "language-fortran", "cyan"],
  m: ["objective-c", "Objective-C", "alpha-m-box", "blue"], pas: ["pascal", "Pascal", "alpha-p-box", "yellow"], sol: ["solidity", "Solidity", "ethereum", "muted"],
  proto: ["protobuf", "Protocol Buffers", "file-tree", "green"], tf: ["hcl", "HCL", "terraform", "purple"], hcl: ["hcl", "HCL", "terraform", "purple"],
  sql: ["sql", "SQL", "database", "orange"], graphql: ["graphql", "GraphQL", "graphql", "pink"], gql: ["graphql", "GraphQL", "graphql", "pink"],
  yaml: ["yaml", "YAML", "file-cog", "red"], yml: ["yaml", "YAML", "file-cog", "red"], toml: ["ini", "TOML", "file-cog", "muted"], ini: ["ini", "INI", "file-cog", "muted"],
  cfg: ["ini", "Config", "file-cog", "muted"], env: ["ini", "Environment", "file-key", "yellow"],
  sh: ["shell", "Shell", "console", "green"], bash: ["shell", "Bash", "console", "green"], zsh: ["shell", "Zsh", "console", "green"],
  ps1: ["powershell", "PowerShell", "powershell", "blue"], bat: ["bat", "Batch", "console", "muted"], cmd: ["bat", "Batch", "console", "muted"],
  xml: ["xml", "XML", "xml", "orange"], svg: ["xml", "SVG", "svg", "yellow"], plist: ["xml", "Property List", "xml", "orange"],
  csv: ["plaintext", "CSV", "file-delimited", "green"], tsv: ["plaintext", "TSV", "file-delimited", "green"], txt: ["plaintext", "Plain Text", "file-document-outline", "muted"],
  log: ["plaintext", "Log", "file-document-outline", "muted"], wgsl: ["wgsl", "WGSL", "cube-outline", "purple"], vue: ["html", "Vue", "vuejs", "green"], svelte: ["html", "Svelte", "file-code", "orange"],
  png: ["", "PNG Image", "file-image", "purple"], jpg: ["", "JPEG Image", "file-image", "purple"], jpeg: ["", "JPEG Image", "file-image", "purple"],
  gif: ["", "GIF Image", "file-image", "purple"], webp: ["", "WebP Image", "file-image", "purple"], ico: ["", "Icon", "file-image", "purple"],
  mp3: ["", "Audio", "file-music", "pink"], wav: ["", "Audio", "file-music", "pink"], ogg: ["", "Audio", "file-music", "pink"],
  mp4: ["", "Video", "file-video", "pink"], webm: ["", "Video", "file-video", "pink"], zip: ["", "Zip Archive", "folder-zip", "muted"],
  pdf: ["", "PDF", "file-pdf-box", "red"], woff: ["", "Font", "format-font", "muted"], woff2: ["", "Font", "format-font", "muted"], ttf: ["", "Font", "format-font", "muted"],
};
const BY_NAME = {
  dockerfile: ["dockerfile", "Dockerfile", "docker", "blue"], makefile: ["shell", "Makefile", "hammer-wrench", "muted"],
  "readme.md": ["markdown", "Markdown", "book-open-variant", "cyan"], license: ["plaintext", "License", "certificate-outline", "yellow"],
  "package.json": ["json", "JSON", "nodejs", "green"], ".gitignore": ["ini", "Ignore", "git", "orange"],
};
const PLAIN = ["plaintext", "Plain Text", "file-outline", "muted"];
const IMAGE_MIME = {png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", ico: "image/x-icon", svg: "image/svg+xml"};

/**
 * Pure function. The file-type record of a path.
 *
 * @param {string} path
 * @returns {{language: string, name: string, icon: string, hue: string}} language "" = not text (images, audio...)
 *
 * @example fileType("/src/main.ts") // {language: "typescript", name: "TypeScript", icon: "mdi:language-typescript", hue: "blue"}
 * @example fileType("/Dockerfile").language // "dockerfile"
 * @example fileType("/notes.xyz").language // "plaintext"
 */
export function fileType(path) {
  const [language, name, icon, hue] = BY_NAME[basename(path).toLowerCase()] ?? BY_EXTENSION[extname(path)] ?? PLAIN;
  return {language, name, icon: `mdi:${icon}`, hue};
}

/**
 * Pure function. The image MIME type of a path, or "" when it is not an image the browser shows.
 *
 * @example imageMime("/img/ice.svg") // "image/svg+xml"
 * @example imageMime("/a.txt") // ""
 */
export function imageMime(path) {
  return IMAGE_MIME[extname(path)] ?? "";
}

/** Every language a user can pick for a file in the status bar: [{value: id, label}] sorted by label. */
export const LANGUAGE_CHOICES = [...new Map(Object.values({...BY_EXTENSION, ...BY_NAME}).filter(([id]) => id).reverse().map(([id, name]) => [id, name])).entries()]  // reversed: the first name listed for a language wins ("JavaScript", not "JavaScript JSX")
  .map(([value, label]) => ({value, label})).sort((a, b) => a.label.localeCompare(b.label));

/**
 * Pure function. Whether the explorer and the preview treat the file as an HTML page, a Markdown document or runnable code.
 *
 * @example fileRole("/index.html") // "html"
 * @example fileRole("/README.md") // "markdown"
 * @example fileRole("/analyze.py") // "run"
 * @example fileRole("/style.css") // ""
 */
export function fileRole(path) {
  const ext = extname(path);
  if (ext === "html" || ext === "htm") return "html";
  if (ext === "md" || ext === "markdown") return "markdown";
  if (["js", "mjs", "cjs", "ts", "mts", "cts", "tsx", "jsx", "py"].includes(ext)) return "run";
  return "";
}
