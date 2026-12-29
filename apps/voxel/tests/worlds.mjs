// The world store, the parts that need no browser (game/worlds/): the record helpers, the file layout (folder and zip), the store with a Map backend, and the storage folder with a
// fake directory handle that behaves like the browser's (a file is committed when its writer closes; a missing entry throws NotFoundError). The real IndexedDB, the real OPFS handle
// and the screens are checked by tests/worlds.cjs in a real browser.
// Run: node tests/worlds.mjs
import assert from "node:assert/strict";
import {zipSync, strToU8} from "fflate";
import {countCells, metaOf, forkName, forkMeta, newestFirst, agoText, sizeText, continueLabel, slug, folderNameOf} from "../src/game/worlds/record.js";
import {editsPath, toFiles, fromFiles, zipWorld, unzipWorlds, looksLikeZip, REGION_COLUMNS} from "../src/game/worlds/layout.js";
import {WorldStore, memoryBackend, requestPersistence} from "../src/game/worlds/store.js";
import {StorageFolder, folderSupport} from "../src/game/worlds/folder.js";
import {columnKey} from "../src/game/world.js";
import {toSaveObject} from "../src/game/save.js";
import {isWorldId} from "../src/game/net/invite.js";

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

/** A save the way the game writes one: edits in a few columns, some on the negative side and far apart. */
const sampleSave = (name = "Home", extra = {}) => {
  const edits = new Map([[columnKey(0, 0), new Map([[10, 3], [11, 4]])], [columnKey(-1, -1), new Map([[5, 9]])], [columnKey(70, -40), new Map([[1, 2]])]]);
  const obj = toSaveObject({name, seed: "penguin", era: 8, extras: [], mode: "survival", time: 0.3, player: {x: 1}, inventory: [], edits, containers: [], zips: [], ...extra});
  return {obj, text: JSON.stringify(obj)};
};

/** A fake FileSystemDirectoryHandle. `crashOn(n)`: the n-th write from now throws before it commits. */
function fakeDir(name = "root") {
  const dir = {kind: "directory", name, children: new Map(), writes: [], permission: "granted", crashAt: 0};
  const notFound = what => Object.assign(new Error(`${what} not found`), {name: "NotFoundError"});
  dir.getDirectoryHandle = async (n, {create} = {}) => {
    if (!dir.children.has(n)) { if (!create) throw notFound(n); dir.children.set(n, fakeDirChild(n, dir)); }
    return dir.children.get(n);
  };
  dir.getFileHandle = async (n, {create} = {}) => {
    if (!dir.children.has(n)) { if (!create) throw notFound(n); dir.children.set(n, {kind: "file", name: n, text: ""}); }
    const file = dir.children.get(n);
    return {kind: "file", name: n, getFile: async () => ({text: async () => file.text}), createWritable: async () => {
      let buffer = "";
      return {write: async t => { buffer += t; }, close: async () => {
        const root = dir.root ?? dir;
        if (root.crashAt && --root.crashAt === 0) throw new Error("crash in the middle of a write");
        file.text = buffer; (dir.root ?? dir).writes.push(n);
      }};
    }};
  };
  dir.removeEntry = async (n) => { if (!dir.children.delete(n)) throw notFound(n); };
  dir.entries = async function* () { for (const [n, h] of dir.children) yield [n, h.kind === "file" ? {kind: "file", name: n} : h]; };
  dir.queryPermission = async () => dir.permission;
  dir.requestPermission = async () => dir.permission;
  return dir;
}
function fakeDirChild(name, parent) {
  const child = fakeDir(name);
  child.root = parent.root ?? parent;
  return child;
}
/** Every file in a fake directory as path -> text. */
const snapshot = (dir, prefix = "") => Object.fromEntries([...dir.children].flatMap(([n, h]) => h.kind === "file" ? [[prefix + n, h.text]] : Object.entries(snapshot(h, `${prefix}${n}/`))));

const clock = () => { let t = 1000; return () => (t += 1000); };
const ids = () => { let n = 0; return () => `W${String(++n).padStart(21, "0")}`; };
const makeStore = () => new WorldStore(memoryBackend(), {now: clock(), newId: ids()});

test("record helpers: cells, names, ago, size, slug", () => {
  assert.equal(countCells([[5, [10, 3, 11, 4]], [6, [1, 1]]]), 3);
  assert.equal(forkName("Home", ["Home"]), "Home fork");
  assert.equal(forkName("Home", ["Home", "Home fork", "Home fork 2"]), "Home fork 3");
  assert.deepEqual(newestFirst([{id: "a", savedAt: 1}, {id: "b", savedAt: 9}]).map(m => m.id), ["b", "a"]);
  assert.equal(agoText(0, 10000), "just now"); assert.equal(agoText(0, 90000), "1 min ago"); assert.equal(agoText(0, 3 * 3600000), "3 h ago"); assert.equal(agoText(0, 2 * 86400000), "2 d ago");
  assert.equal(sizeText(900), "900 B"); assert.equal(sizeText(4608), "4.5 KB"); assert.equal(sizeText(5 * 1024 * 1024), "5.0 MB");
  assert.equal(continueLabel({name: "Kyoto", savedAt: 0}, 3 * 3600000), "Continue Kyoto, saved 3 h ago");
  assert.equal(slug("Home World!"), "home-world"); assert.equal(slug("***"), "world");
  assert.equal(folderNameOf({id: "AbCdEfGhIjKlMnOpQrStUv", name: "Home World"}), "home-world-abcdefgh");
});

test("a record keeps created time, link, parent and folder across saves; a fork keeps none of the link and folder", () => {
  const {obj, text} = sampleSave();
  const first = metaOf({id: "a", save: obj, bytes: text.length, now: 5});
  assert.equal(first.cells, 4); assert.equal(first.era, 8); assert.equal(first.createdAt, 5);
  const again = metaOf({id: "a", save: obj, bytes: 1, now: 9, old: {...first, inviteId: "x", folderName: "home-a", forkedFrom: {id: "p", name: "P"}}});
  assert.equal(again.createdAt, 5); assert.equal(again.savedAt, 9); assert.equal(again.inviteId, "x"); assert.equal(again.folderName, "home-a"); assert.deepEqual(again.forkedFrom, {id: "p", name: "P"});
  const fork = forkMeta({...again, id: "a"}, {id: "c", name: "Home fork", now: 20});
  assert.equal("inviteId" in fork, false); assert.equal("folderName" in fork, false); assert.deepEqual(fork.forkedFrom, {id: "a", name: "Home"}); assert.equal(fork.createdAt, 20);
});

test("edits files: one per square, negative columns round down into their own square", () => {
  assert.equal(editsPath(columnKey(0, 0)), "edits/0_0.json");
  assert.equal(editsPath(columnKey(-1, -1)), "edits/-1_-1.json");
  assert.equal(editsPath(columnKey(REGION_COLUMNS, 0)), "edits/1_0.json");
  assert.equal(editsPath(columnKey(REGION_COLUMNS - 1, REGION_COLUMNS - 1)), "edits/0_0.json");
  assert.equal(editsPath(columnKey(0, -REGION_COLUMNS)), "edits/0_-1.json");
});

test("layout: a world as files and back is the same world; world.json is written last", () => {
  const {obj, text} = sampleSave();
  const meta = metaOf({id: "a", save: obj, bytes: text.length, now: 5});
  const files = toFiles(meta, text);
  assert.deepEqual([...files.keys()], ["state.json", "edits/-1_-1.json", "edits/0_0.json", "edits/2_-2.json", "world.json"]);
  const back = fromFiles(files);
  assert.equal(back.meta.id, "a");
  const sorted = list => [...list].sort((p, q) => p[0] - q[0]);
  assert.deepEqual(sorted(JSON.parse(back.text).edits), sorted(obj.edits));
  assert.deepEqual({...JSON.parse(back.text), edits: 0}, {...obj, edits: 0});
});

test("layout: damaged or foreign folders fail loudly, in words", () => {
  assert.throws(() => fromFiles({}), /no world\.json/);
  assert.throws(() => fromFiles({"world.json": JSON.stringify({format: "other"})}), /not a Penguin Voxel world folder/);
  assert.throws(() => fromFiles({"world.json": JSON.stringify({format: "penguin-voxel-world-folder", version: 99, name: "X"})}), /newer version/);
  assert.throws(() => fromFiles({"world.json": JSON.stringify({format: "penguin-voxel-world-folder", version: 1, name: "X"})}), /no state\.json/);
  assert.throws(() => fromFiles({"world.json": JSON.stringify({format: "penguin-voxel-world-folder", version: 1, name: "X"}), "state.json": "{\"format\":\"nope\"}"}), /not a Penguin Voxel save/);
});

test("zip: round trip, several worlds in one zip, the invite link is left out, a zip without a world fails", () => {
  const a = sampleSave("Alpha");
  const zipA = zipWorld({id: "a", name: "Alpha", inviteId: "secret", savedAt: 3}, a.text, "alpha-a");
  assert.ok(looksLikeZip(zipA)); assert.equal(looksLikeZip(new TextEncoder().encode("{}")), false);
  const [world] = unzipWorlds(zipA);
  assert.equal(world.meta.name, "Alpha"); assert.equal("inviteId" in world.meta, false); assert.equal(JSON.parse(world.text).edits.length, 3);
  const both = unzipWorlds(zipWorld({id: "a", name: "Alpha"}, a.text, "alpha-a")); assert.equal(both.length, 1);
  assert.throws(() => unzipWorlds(zipSync({"x/readme.txt": strToU8("hi")})), /no world/);
});

test("store: save makes a record, list is newest first, the second save keeps what the first made", async () => {
  const store = makeStore();
  const {obj, text} = sampleSave("Home");
  const meta = await store.save({id: "A", save: obj, text});
  assert.equal(meta.name, "Home"); assert.equal(meta.cells, 4);
  await store.setInvite("A", "invite-1");
  const b = sampleSave("Other");
  await store.save({id: "B", save: b.obj, text: b.text});
  await store.save({id: "A", save: obj, text});
  const list = await store.list();
  assert.deepEqual(list.map(m => m.id), ["A", "B"]);
  assert.equal(list[0].inviteId, "invite-1"); assert.equal(list[0].createdAt, meta.createdAt); assert.ok(list[0].savedAt > meta.savedAt);
  const {spec} = await store.spec("A");
  assert.equal(spec.seed, "penguin"); assert.equal(spec.edits.size, 3);
  await assert.rejects(store.get("nope"), /not on this device/);
});

test("store: rename changes the name the game starts with; an empty name is refused; delete removes", async () => {
  const store = makeStore();
  const {obj, text} = sampleSave("Home");
  await store.save({id: "A", save: obj, text});
  await store.rename("A", "  My   island ");
  assert.equal((await store.spec("A")).spec.name, "My island");
  await assert.rejects(store.rename("A", "   "), /needs a name/);
  await store.remove("A");
  assert.deepEqual(await store.list(), []);
});

test("store: FORK copies the world with its edits and state, diverges from then on, remembers its parent, and gets no link or folder", async () => {
  const store = makeStore();
  const {obj, text} = sampleSave("Home");
  await store.save({id: "A", save: obj, text}); await store.setInvite("A", "invite-1");
  const fork = await store.fork("A"), again = await store.fork("A");
  assert.notEqual(fork.id, "A"); assert.equal(fork.name, "Home fork"); assert.equal(again.name, "Home fork 2");
  assert.equal(fork.inviteId, undefined); assert.deepEqual(fork.forkedFrom, {id: "A", name: "Home"});
  const copy = await store.get(fork.id), parent = await store.get("A");
  assert.equal(copy.text, parent.text);
  const changed = sampleSave("Home", {edits: new Map([[columnKey(0, 0), new Map([[10, 77]])]])});
  await store.save({id: fork.id, save: changed.obj, text: changed.text});
  assert.equal((await store.get("A")).text, text, "the parent did not change");
  assert.notEqual((await store.get(fork.id)).text, text);
  assert.equal((await store.list()).find(m => m.id === "A").inviteId, "invite-1", "the parent keeps its link");
});

test("store: add from a zip; the same world twice is a second world with a new id and a plain name; a damaged world adds nothing", async () => {
  const store = makeStore();
  const {obj, text} = sampleSave("Home");
  await store.save({id: "W" + "1".repeat(21), save: obj, text});
  const {fileName, bytes} = await store.zip("W" + "1".repeat(21));
  assert.equal(fileName, "home.penguin-world.zip");
  const [one] = await store.addFile(bytes);
  assert.equal(one.copied, true); assert.equal(one.meta.name, "Home (imported)"); assert.ok(isWorldId(one.meta.id)); assert.notEqual(one.meta.id, "W" + "1".repeat(21));
  const empty = makeStore(), [fresh] = await empty.addFile(bytes);
  assert.equal(fresh.copied, false); assert.equal(fresh.meta.id, "W" + "1".repeat(21)); assert.equal(fresh.meta.name, "Home");
  const [plain] = await empty.addFile(new TextEncoder().encode(text));
  assert.equal(plain.copied, false); assert.ok(isWorldId(plain.meta.id)); assert.equal(plain.meta.name, "Home");
  const damaged = JSON.stringify({...obj, edits: [[0, [999999999, 1]]]});
  await assert.rejects(empty.addFile(new TextEncoder().encode(damaged)), /damaged edit/);
  await assert.rejects(empty.addFile(new TextEncoder().encode("{\"format\":\"x\"}")), /not a Penguin Voxel world/);
  await assert.rejects(empty.addFile(new TextEncoder().encode("not json")), /JSON/);
  assert.equal((await empty.list()).length, 2, "nothing was added by the failures");
});

test("store: the zip of a hosted world has no invite link, the world keeps it", async () => {
  const store = makeStore();
  const {obj, text} = sampleSave("Home");
  await store.save({id: "A", save: obj, text}); await store.setInvite("A", "invite-1");
  const [shared] = unzipWorlds((await store.zip("A")).bytes);
  assert.equal("inviteId" in shared.meta, false);
  assert.equal((await store.get("A")).meta.inviteId, "invite-1");
  await store.setInvite("A", undefined);
  assert.equal("inviteId" in (await store.get("A")).meta, false);
});

test("folder support says why, in words, when it is missing", () => {
  assert.deepEqual(folderSupport({isSecureContext: true, showDirectoryPicker() {}}), {ok: true, why: ""});
  assert.match(folderSupport({isSecureContext: false, showDirectoryPicker() {}}).why, /secure page \(https or localhost\).*plain http.*Export/);
  assert.match(folderSupport({isSecureContext: true}).why, /no folder access \(Chrome, Edge and Opera have it\).*Export/);
});

test("persistence request: asked once, reported both ways", async () => {
  assert.deepEqual(await requestPersistence(undefined), {supported: false, persisted: false});
  assert.deepEqual(await requestPersistence({persisted: async () => false, persist: async () => true}), {supported: true, persisted: true});
  assert.deepEqual(await requestPersistence({persisted: async () => false, persist: async () => false}), {supported: true, persisted: false});
});

test("folder: a world is written as files, an unchanged world writes only world.json, a removed square's file goes away", async () => {
  const root = fakeDir("worlds"), folder = new StorageFolder(root);
  const {obj, text} = sampleSave("Home"), meta = metaOf({id: "A".repeat(22), save: obj, bytes: text.length, now: 5});
  meta.folderName = "home-aaaaaaaa";
  assert.equal(await folder.write(meta, text), 5);
  assert.deepEqual(Object.keys(snapshot(root)).sort(), ["home-aaaaaaaa/edits/-1_-1.json", "home-aaaaaaaa/edits/0_0.json", "home-aaaaaaaa/edits/2_-2.json", "home-aaaaaaaa/state.json", "home-aaaaaaaa/world.json"]);
  assert.equal(root.writes.at(-1), "world.json", "world.json is the last file written");
  const before = root.writes.length;
  assert.equal(await folder.write({...meta, savedAt: 9}, text), 1, "only world.json changed");
  assert.equal(root.writes.length, before + 1);
  const smaller = JSON.stringify({...obj, edits: obj.edits.filter(([k]) => k === columnKey(0, 0))});
  assert.equal(await folder.write({...meta, savedAt: 10}, smaller), 1 + 2, "world.json, and the two squares that were removed");
  assert.deepEqual(Object.keys(snapshot(root)).filter(p => p.includes("edits/")), ["home-aaaaaaaa/edits/0_0.json"]);
  const read = await folder.read("home-aaaaaaaa");
  assert.equal(JSON.parse(read.text).edits.length, 1); assert.equal(read.meta.folderName, "home-aaaaaaaa");
});

test("folder: a crash in the middle of a write leaves the older file whole, and the error is not swallowed", async () => {
  const root = fakeDir("worlds"), folder = new StorageFolder(root);
  const first = sampleSave("Home"), meta = {...metaOf({id: "A".repeat(22), save: first.obj, bytes: 1, now: 5}), folderName: "home-a"};
  await folder.write(meta, first.text);
  const second = sampleSave("Home", {edits: new Map([[columnKey(0, 0), new Map([[10, 77]])]])});
  root.crashAt = 2; // the second file of the next write dies before it commits
  await assert.rejects(folder.write({...meta, savedAt: 9}, second.text), /crash in the middle/);
  const files = snapshot(root);
  assert.equal(JSON.parse(files["home-a/world.json"]).savedAt, 5, "world.json still says the older save: it is written last");
  const back = await new StorageFolder(root).read("home-a");
  assert.ok(JSON.parse(back.text).edits.length >= 1, "the world still reads");
});

test("folder: list finds worlds, reports a damaged world.json instead of skipping it, ignores other folders", async () => {
  const root = fakeDir("worlds"), folder = new StorageFolder(root);
  const {obj, text} = sampleSave("Home");
  await folder.write({...metaOf({id: "A".repeat(22), save: obj, bytes: 1, now: 5}), folderName: "home-a"}, text);
  await (await root.getDirectoryHandle("photos", {create: true})).getFileHandle("cat.jpg", {create: true});
  const bad = await root.getDirectoryHandle("bad", {create: true});
  const w = await (await bad.getFileHandle("world.json", {create: true})).createWritable(); await w.write("{not json"); await w.close();
  const {worlds, broken} = await folder.list();
  assert.deepEqual(worlds.map(x => x.folderName), ["home-a"]);
  assert.equal(broken.length, 1); assert.equal(broken[0].folderName, "bad"); assert.ok(broken[0].error);
  await folder.remove("home-a"); await folder.remove("home-a"); // removing twice is fine
  assert.equal((await folder.list()).worlds.length, 0);
});

test("store with a folder: put a world in, every save mirrors, a wipe of the browser copy loses nothing, load brings it back with its id", async () => {
  const root = fakeDir("worlds"), store = makeStore();
  await store.useFolder(root);
  const {obj, text} = sampleSave("Home"), id = "A".repeat(22);
  await store.save({id, save: obj, text});
  const meta = await store.putInFolder(id);
  assert.equal(meta.folderName, "home-aaaaaaaa"); assert.ok(snapshot(root)["home-aaaaaaaa/world.json"]);
  const more = sampleSave("Home", {edits: new Map([[columnKey(3, 3), new Map([[1, 1]])]])});
  await store.save({id, save: more.obj, text: more.text});
  assert.equal(JSON.parse(snapshot(root)["home-aaaaaaaa/edits/0_0.json"]).length, 1, "the save was mirrored");
  const wiped = makeStore();                        // a browser wipe: a new empty store; the same folder
  await wiped.useFolder(root);
  const loaded = await wiped.loadFolder();
  assert.equal(loaded.added.length, 1); assert.equal(loaded.added[0].id, id); assert.equal(loaded.added[0].folderName, "home-aaaaaaaa");
  assert.equal((await wiped.spec(id)).spec.edits.size, 1);
  assert.deepEqual(await wiped.loadFolder().then(r => [r.added.length, r.already]), [0, 1], "a world that is here is left as it is");
});

test("store with a folder: a lapsed permission is reported (folderIssue), the browser copy is saved, and the world goes to the folder once allowed", async () => {
  const root = fakeDir("worlds"), store = makeStore();
  const log = console.error; const seen = []; console.error = m => seen.push(m);
  try {
    await store.useFolder(root);
    const {obj, text} = sampleSave("Home"), id = "A".repeat(22);
    await store.save({id, save: obj, text}); await store.putInFolder(id);
    root.permission = "prompt";
    await store.save({id, save: obj, text});
    assert.match(store.folderIssue, /needs your permission again.*Allow folder access/); assert.equal(seen.length, 1);
    assert.equal(store.folderState, "prompt");
    await assert.rejects(store.putInFolder(id), /has not given this page access/);
    await assert.rejects(store.remove(id), /has not given this page access/);
    assert.equal((await store.list()).length, 1, "the world was not deleted when its folder could not be reached");
    root.permission = "granted"; await store.refreshFolder();
    assert.equal(await store.syncFolder(), 1); assert.equal(store.folderIssue, "");
  } finally { console.error = log; }
});

test("store with a folder: delete removes the world's folder too, forgetting the folder keeps the files", async () => {
  const root = fakeDir("worlds"), store = makeStore();
  await store.useFolder(root);
  const {obj, text} = sampleSave("Home");
  for (const id of ["A".repeat(22), "B".repeat(22)]) { await store.save({id, save: obj, text}); await store.putInFolder(id); }
  await store.remove("A".repeat(22));
  assert.deepEqual([...root.children.keys()], ["home-bbbbbbbb"]);
  await store.forgetFolder();
  assert.equal(store.folderState, "none"); assert.equal((await store.list())[0].folderName, undefined); assert.deepEqual([...root.children.keys()], ["home-bbbbbbbb"]);
});

test("a hosted world's link stays with its id: the same id after more saves, not in a fork", async () => {
  const store = makeStore();
  const {obj, text} = sampleSave("Home");
  await store.save({id: "A", save: obj, text}); await store.setInvite("A", "link-1");
  await store.save({id: "A", save: obj, text}); await store.save({id: "A", save: obj, text});
  assert.equal((await store.get("A")).meta.inviteId, "link-1");
  await store.setInvite("A", "link-2");
  assert.equal((await store.get("A")).meta.inviteId, "link-2");
  const fork = await store.fork("A");
  assert.equal((await store.get(fork.id)).meta.inviteId, undefined);
  await assert.rejects(store.setInvite("missing", "x"), /not on this device/);
});

for (const [name, fn] of tests) { await fn(); passed++; console.log(`ok ${name}`); }
console.log(`${passed} world store tests passed`);
