// Typings for the Node-like modules the terminal's JavaScript runtime provides (fs, path, process, util, events), so
// IntelliSense knows them in workspace scripts. Only what the runtime implements is declared.
declare module "fs" {
  interface Stats { size: number; mtimeMs: number; isFile(): boolean; isDirectory(): boolean; }
  interface Dirent { name: string; isFile(): boolean; isDirectory(): boolean; }
  export function readFileSync(path: string): Uint8Array;
  export function readFileSync(path: string, encoding: "utf8" | "utf-8" | { encoding: "utf8" | "utf-8" }): string;
  export function writeFileSync(path: string, data: string | Uint8Array): void;
  export function appendFileSync(path: string, data: string): void;
  export function existsSync(path: string): boolean;
  export function readdirSync(path: string): string[];
  export function readdirSync(path: string, options: { withFileTypes: true }): Dirent[];
  export function mkdirSync(path: string, options?: { recursive?: boolean }): void;
  export function statSync(path: string): Stats;
  export function unlinkSync(path: string): void;
  export function rmSync(path: string, options?: { recursive?: boolean; force?: boolean }): void;
  export const promises: {
    readFile(path: string, encoding: "utf8" | "utf-8"): Promise<string>;
    readFile(path: string): Promise<Uint8Array>;
    writeFile(path: string, data: string | Uint8Array): Promise<void>;
    readdir(path: string): Promise<string[]>;
    mkdir(path: string, options?: { recursive?: boolean }): Promise<void>;
  };
}
declare module "node:fs" { export * from "fs"; }
declare module "path" {
  export function join(...parts: string[]): string;
  export function resolve(...parts: string[]): string;
  export function dirname(path: string): string;
  export function basename(path: string, ext?: string): string;
  export function extname(path: string): string;
  export function relative(from: string, to: string): string;
  export function normalize(path: string): string;
  export const sep: "/";
}
declare module "node:path" { export * from "path"; }
declare module "util" {
  export function inspect(value: unknown, options?: { depth?: number; colors?: boolean }): string;
  export function format(format: string, ...args: unknown[]): string;
}
declare module "events" {
  export class EventEmitter {
    on(event: string, listener: (...args: any[]) => void): this;
    once(event: string, listener: (...args: any[]) => void): this;
    off(event: string, listener: (...args: any[]) => void): this;
    emit(event: string, ...args: any[]): boolean;
  }
  export default EventEmitter;
}
declare const process: {
  argv: string[];
  env: Record<string, string | undefined>;
  platform: string;
  cwd(): string;
  exit(code?: number): never;
  hrtime: { bigint(): bigint };
  stdout: { write(text: string): void };
  stderr: { write(text: string): void };
};
declare function require(id: string): any;
declare const module: { exports: any };
declare const __dirname: string;
declare const __filename: string;
