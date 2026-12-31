// Filesystem abstraction. In the packaged app every call goes through small
// Rust commands (atomic writes, snapshots). In a plain browser (npm run dev
// without Tauri) and in unit tests, an in-memory implementation is used so the
// whole app remains drivable without a real disk.

import { NOT_COPIED, isEmptied } from "./dataFiles";

export interface DirEntry {
  name: string;
  isDir: boolean;
}

/** Where a refreshing snapshot also writes this computer's copy, unless `guard` exists. */
export interface CopyTarget {
  to: string;
  guard: string;
}

/** A backup that was made. */
export interface Snapshot {
  path: string;
  /** The app's own files that couldn't be read, so aren't in it (a folder ends with a slash), and why. */
  notCopied: Array<{ file: string; error: string }>;
}

export interface AppFS {
  readText(path: string): Promise<string>;
  /** The file's text, or null when it doesn't exist (one call instead of exists + readText). */
  readTextIfExists(path: string): Promise<string | null>;
  /**
   * Write via temp file + rename so cloud-sync clients never see half a file.
   * With a `root`, the write is refused if that folder has gone, rather than
   * re-creating it as a near-empty twin of the data folder.
   */
  writeAtomic(path: string, contents: string, root?: string): Promise<void>;
  /** Same, for generated binaries (spreadsheet exports). */
  writeBinary(path: string, bytes: Uint8Array): Promise<void>;
  exists(path: string): Promise<boolean>;
  mkdirs(path: string): Promise<void>;
  listDir(path: string): Promise<DirEntry[]>;
  rename(from: string, to: string): Promise<void>;
  /**
   * Snapshot the data folder into <backups>/<stamp>/, pruning old snapshots,
   * and (with `copy`) refresh this computer's copy of it in the same pass.
   * The backups go in `backupsDir` (on this computer, inside the app's local
   * folder) when given, otherwise in the data folder's own backups/. A file
   * that can't be read is left out of both, and the others are still copied.
   */
  snapshot(dataDir: string, stamp: string, keep: number, copy?: CopyTarget, backupsDir?: string): Promise<Snapshot>;
  /** Replace `dest` (inside the app's local folder) with a copy of `src`, minus `skip` folders. */
  copyFolder(src: string, dest: string, skip: string[]): Promise<void>;
  /** Delete a file or folder inside the app's local folder; nothing else can be removed. */
  removeLocal(path: string): Promise<void>;
  /** The app's own folder on this computer (for its copy of the data). */
  localDir(): Promise<string>;
  /** Open a native folder picker; null if cancelled or unsupported. */
  pickFolder(): Promise<string | null>;
  /** Open a native "save as" dialog for a generated file; null if cancelled or unsupported. */
  pickSaveFile(defaultName: string, extension: string, label: string): Promise<string | null>;
}

export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

class TauriFS implements AppFS {
  private async invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<T>(cmd, args);
  }
  readText(path: string) {
    return this.invoke<string>("read_text", { path });
  }
  readTextIfExists(path: string) {
    return this.invoke<string | null>("read_text_opt", { path });
  }
  writeAtomic(path: string, contents: string, root?: string) {
    return this.invoke<void>("write_atomic", { path, contents, root });
  }
  writeBinary(path: string, bytes: Uint8Array) {
    // The IPC bridge is JSON, so bytes travel as a plain number array.
    return this.invoke<void>("write_binary", { path, bytes: Array.from(bytes) });
  }
  exists(path: string) {
    return this.invoke<boolean>("path_exists", { path });
  }
  mkdirs(path: string) {
    return this.invoke<void>("mkdirs", { path });
  }
  listDir(path: string) {
    return this.invoke<DirEntry[]>("list_dir", { path });
  }
  rename(from: string, to: string) {
    return this.invoke<void>("rename_path", { from, to });
  }
  snapshot(dataDir: string, stamp: string, keep: number, copy?: CopyTarget, backupsDir?: string) {
    return this.invoke<Snapshot>("snapshot_backup", { dataDir, stamp, keep, copyTo: copy?.to, copyGuard: copy?.guard, backupsDir });
  }
  copyFolder(src: string, dest: string, skip: string[]) {
    return this.invoke<void>("copy_folder", { src, dest, skip });
  }
  removeLocal(path: string) {
    return this.invoke<void>("remove_local", { path });
  }
  async localDir(): Promise<string> {
    const { appLocalDataDir } = await import("@tauri-apps/api/path");
    return (await appLocalDataDir()).replace(/[\\/]+$/, "");
  }
  async pickFolder(): Promise<string | null> {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const picked = await open({ directory: true, multiple: false, title: "Choose your classroom data folder" });
    return typeof picked === "string" ? picked : null;
  }
  async pickSaveFile(defaultName: string, extension: string, label: string): Promise<string | null> {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const picked = await save({ defaultPath: defaultName, filters: [{ name: label, extensions: [extension] }] });
    return typeof picked === "string" ? picked : null;
  }
}

/** In-memory FS used by unit tests and the browser demo mode. */
export class MemFS implements AppFS {
  files = new Map<string, string>();
  /** Generated binaries (spreadsheet exports) kept separately from text files. */
  blobs = new Map<string, Uint8Array>();
  dirs = new Set<string>();
  /** Files that can't be read, as when another program has them open (their full paths). */
  locked = new Set<string>();
  /** Stands in for the app's local folder on this computer. */
  localRoot = "/this-computer";

  private norm(p: string): string {
    return p.replace(/\\/g, "/").replace(/\/+$/, "");
  }
  private inLocal(path: string): boolean {
    const p = this.norm(path);
    return p.startsWith(this.localRoot + "/") && !p.split("/").includes("..");
  }
  /** Every file under `dir` (text and binary), as paths relative to it. */
  private filesUnder(dir: string): Array<{ rel: string; text?: string; blob?: Uint8Array }> {
    const d = this.norm(dir) + "/";
    const out: Array<{ rel: string; text?: string; blob?: Uint8Array }> = [];
    for (const [k, text] of this.files) if (k.startsWith(d)) out.push({ rel: k.slice(d.length), text });
    for (const [k, blob] of this.blobs) if (k.startsWith(d)) out.push({ rel: k.slice(d.length), blob });
    return out;
  }
  private removeTree(dir: string): void {
    const d = this.norm(dir);
    for (const k of [...this.files.keys()]) if (k === d || k.startsWith(d + "/")) this.files.delete(k);
    for (const k of [...this.blobs.keys()]) if (k === d || k.startsWith(d + "/")) this.blobs.delete(k);
    for (const k of [...this.dirs]) if (k === d || k.startsWith(d + "/")) this.dirs.delete(k);
  }
  /** Copy files (not temp files, not under `skip` folders) from src into dest, like the Rust copy_tree. */
  private copyFiles(src: string, dest: string, skip: string[]): Set<string> {
    const copied = new Set<string>();
    for (const f of this.filesUnder(src)) {
      const parts = f.rel.split("/");
      if (parts.slice(0, -1).some((part) => skip.includes(part)) || f.rel.endsWith(".tmp.classkernel")) continue;
      if (this.locked.has(`${this.norm(src)}/${f.rel}`)) continue;
      const to = `${this.norm(dest)}/${f.rel}`;
      void this.mkdirs(to.slice(0, to.lastIndexOf("/")));
      if (f.text !== undefined) this.files.set(to, f.text);
      else if (f.blob) this.blobs.set(to, f.blob);
      copied.add(f.rel);
    }
    return copied;
  }
  async readText(path: string): Promise<string> {
    const p = this.norm(path);
    const f = await this.readTextIfExists(p);
    if (f === null) throw new Error(`File not found: ${p}`);
    return f;
  }
  async readTextIfExists(path: string): Promise<string | null> {
    const p = this.norm(path);
    if (this.locked.has(p)) throw new Error(`${p}: in use by another program`);
    return this.files.get(p) ?? null;
  }
  async writeAtomic(path: string, contents: string, root?: string): Promise<void> {
    const p = this.norm(path);
    if (root !== undefined && !this.dirs.has(this.norm(root))) throw new Error(`The data folder isn't available: ${root}`);
    await this.mkdirs(p.slice(0, p.lastIndexOf("/")));
    this.files.set(p, contents);
  }
  async writeBinary(path: string, bytes: Uint8Array): Promise<void> {
    const p = this.norm(path);
    await this.mkdirs(p.slice(0, p.lastIndexOf("/")));
    this.blobs.set(p, bytes);
  }
  async exists(path: string): Promise<boolean> {
    const p = this.norm(path);
    return this.files.has(p) || this.blobs.has(p) || this.dirs.has(p);
  }
  async mkdirs(path: string): Promise<void> {
    const p = this.norm(path);
    const parts = p.split("/");
    for (let i = 1; i <= parts.length; i++) {
      const dir = parts.slice(0, i).join("/");
      if (dir) this.dirs.add(dir);
    }
  }
  async listDir(path: string): Promise<DirEntry[]> {
    const p = this.norm(path);
    const seen = new Map<string, boolean>();
    for (const f of [...this.files.keys(), ...this.blobs.keys()]) {
      if (f.startsWith(p + "/")) {
        const rest = f.slice(p.length + 1);
        const head = rest.split("/")[0];
        if (rest.includes("/")) seen.set(head, true);
        else if (!seen.has(head)) seen.set(head, false);
      }
    }
    for (const d of this.dirs) {
      if (d.startsWith(p + "/")) {
        const head = d.slice(p.length + 1).split("/")[0];
        seen.set(head, true);
      }
    }
    return [...seen.entries()].map(([name, isDir]) => ({ name, isDir }));
  }
  async rename(from: string, to: string): Promise<void> {
    const f = this.norm(from);
    const t = this.norm(to);
    for (const [k, v] of [...this.files.entries()]) {
      if (k === f || k.startsWith(f + "/")) {
        this.files.delete(k);
        this.files.set(t + k.slice(f.length), v);
      }
    }
    for (const [k, v] of [...this.blobs.entries()]) {
      if (k === f || k.startsWith(f + "/")) {
        this.blobs.delete(k);
        this.blobs.set(t + k.slice(f.length), v);
      }
    }
    for (const d of [...this.dirs]) {
      if (d === f || d.startsWith(f + "/")) {
        this.dirs.delete(d);
        this.dirs.add(t + d.slice(f.length));
      }
    }
  }
  async snapshot(dataDir: string, stamp: string, _keep: number, copy?: CopyTarget, backupsDir?: string): Promise<Snapshot> {
    if (backupsDir !== undefined && !this.inLocal(backupsDir)) throw new Error(`Not in the app's local folder: ${backupsDir}`);
    const dest = `${this.norm(backupsDir ?? `${dataDir}/backups`)}/${stamp}`;
    await this.mkdirs(dest);
    this.copyFiles(dataDir, dest, ["backups"]);
    const root = `${this.norm(dataDir)}/`;
    const notCopied = [...this.locked].filter((p) => p.startsWith(root)).map((p) => ({ file: p.slice(root.length), error: "in use by another program" }));
    if (notCopied.length > 0) this.files.set(`${dest}/${NOT_COPIED}`, notCopied.map(({ file, error }) => `${file}\t${error}\r\n`).join(""));
    if (copy && !(await this.exists(copy.guard))) {
      const kept = this.copyFiles(dataDir, copy.to, ["backups", "exports"]);
      // Remove what the data folder no longer has, as the Rust refresh does.
      for (const f of this.filesUnder(copy.to)) {
        if (!kept.has(f.rel) && f.rel !== ".source.json") {
          this.files.delete(`${this.norm(copy.to)}/${f.rel}`);
          this.blobs.delete(`${this.norm(copy.to)}/${f.rel}`);
        }
      }
    }
    return { path: dest, notCopied };
  }
  async copyFolder(src: string, dest: string, skip: string[]): Promise<void> {
    if (!this.inLocal(dest)) throw new Error(`Not in the app's local folder: ${dest}`);
    const locked = [...this.locked].find((p) => p.startsWith(`${this.norm(src)}/`));
    if (locked) throw new Error(`${locked}: in use by another program`);
    this.removeTree(dest);
    await this.mkdirs(dest);
    this.copyFiles(src, dest, skip);
  }
  async removeLocal(path: string): Promise<void> {
    if (!this.inLocal(path)) throw new Error(`Not in the app's local folder: ${path}`);
    this.removeTree(path);
  }
  async localDir(): Promise<string> {
    return this.localRoot;
  }
  async pickFolder(): Promise<string | null> {
    return null;
  }
  async pickSaveFile(): Promise<string | null> {
    // No native dialog outside the desktop app; callers fall back to a download.
    return null;
  }
}

const slashes = (p: string) => p.replace(/\\/g, "/").replace(/\/+$/, "");

/**
 * Keeps this computer's copy of the data folder current: every write or
 * rename inside the data folder is repeated in the copy once the real one has
 * succeeded, so if Google Drive isn't there at the next launch, the copy is
 * as recent as the last save. Backups, exports and temp files aren't copied.
 * A failed copy is only logged; the real save is what counts.
 *
 * It also passes the data folder as the `root` of each write inside it, so a
 * cloud folder that has gone away mid-session isn't re-created by a save.
 *
 * While changes are sent to the data folder in batches (`workIn`), every file
 * inside the data folder is read from and written to this computer's copy
 * instead, so a save never touches Google Drive; the sender (batchSync.ts)
 * copies the changed files across every few minutes. Backups and exports
 * still go straight to the data folder.
 *
 * While the app works in the data folder itself, this remembers what it found
 * there: a sync app may not show a file for a moment, which must not be taken
 * for a class without marks.
 */
export class MirrorFS implements AppFS {
  private root: string | null = null;
  private mirrorTo: string | null = null;
  private workIn: string | null = null;
  /** Each file as it was last read or saved in the data folder itself (null: it wasn't there). */
  private found = new Map<string, string | null>();
  /** The files that the data folder is known to hold, or to have held. */
  private held = new Set<string>();
  /** The folders that something new was made in: what a backup has of them is from before that. */
  private afresh = new Set<string>();
  /** Called after each save to the copy while working in it (so the sender knows there's something to send). */
  onWorkWrite: (() => void) | null = null;

  constructor(readonly inner: AppFS) {}

  /** The open data folder, where to mirror it (null: don't), and where to work instead of it (null: in it). */
  setFolder(root: string | null, mirrorTo: string | null, workIn: string | null = null): void {
    this.root = root === null ? null : slashes(root);
    this.mirrorTo = mirrorTo === null ? null : slashes(mirrorTo);
    this.workIn = workIn === null ? null : slashes(workIn);
    this.found.clear();
    this.held.clear();
    this.afresh.clear();
  }

  /** What was read or saved in the data folder itself since it was opened there: each file's text (null: it wasn't there). */
  asFound(): Map<string, string | null> {
    return new Map(this.found);
  }
  /** The files that the data folder holds, as far as is known. */
  expected(): string[] {
    return [...this.held];
  }
  /** Files that it's known to hold from elsewhere (from a backup of it, say). */
  expect(files: Iterable<string>): void {
    for (const rel of files) if (![...this.afresh].some((dir) => rel.startsWith(`${dir}/`))) this.held.add(rel);
  }
  /** Nothing that was in `dir` is expected there any more: something new is made under its name. */
  startAfresh(dir: string): void {
    for (const rel of this.heldIn(dir)) this.held.delete(rel);
    this.afresh.add(this.rel(dir)!);
  }
  /** The files in `dir` that the data folder held, but that weren't there, or had nothing in them, when they were last read. */
  notShown(dir: string): string[] {
    return this.heldIn(dir).filter((rel) => this.found.get(rel) === null || isEmptied(this.found.get(rel) ?? null));
  }
  private heldIn(dir: string): string[] {
    const under = `${this.rel(dir)}/`;
    return [...this.held].filter((rel) => rel.startsWith(under));
  }
  private note(path: string, text: string | null): void {
    const rel = this.workIn === null ? this.own(path) : null;
    if (rel === null) return;
    this.found.set(rel, text);
    if (text !== null && !isEmptied(text)) this.held.add(rel);
  }

  /** Where a path really is: in this computer's copy while working there, except backups and exports. */
  private at(path: string): string {
    if (this.workIn === null || this.root === null) return path;
    const p = slashes(path);
    if (p === this.root) return this.workIn;
    const rel = this.rel(p);
    if (rel === null) return path;
    const top = rel.split("/")[0];
    if (top === "backups" || top === "exports") return path;
    return `${this.workIn}/${rel}`;
  }

  private worked(path: string): boolean {
    return this.at(path) !== path;
  }

  /** The path relative to the open data folder, or null if it's outside it. */
  private rel(path: string): string | null {
    if (this.root === null) return null;
    const p = slashes(path);
    return p.startsWith(this.root + "/") ? p.slice(this.root.length + 1) : null;
  }

  /** The same for the app's own files there: not backups, exports or temp files. */
  private own(path: string): string | null {
    const rel = this.rel(path);
    const top = rel?.split("/")[0];
    return top === "backups" || top === "exports" || rel?.endsWith(".tmp.classkernel") ? null : rel;
  }

  private mirrorPath(path: string): string | null {
    const rel = this.own(path);
    return rel === null || this.mirrorTo === null ? null : `${this.mirrorTo}/${rel}`;
  }

  async writeAtomic(path: string, contents: string, root?: string) {
    if (this.worked(path)) {
      await this.inner.writeAtomic(this.at(path), contents);
      this.onWorkWrite?.();
      return;
    }
    const inRoot = this.rel(path) !== null;
    const copyPath = this.mirrorPath(path);
    await this.inner.writeAtomic(path, contents, inRoot && this.root !== null ? this.root : root);
    this.note(path, contents);
    if (copyPath) {
      try {
        await this.inner.writeAtomic(copyPath, contents);
      } catch (e) {
        console.warn("Couldn't update this computer's copy", e);
      }
    }
  }
  async rename(from: string, to: string) {
    if (this.worked(from) || this.worked(to)) {
      await this.inner.rename(this.at(from), this.at(to));
      this.onWorkWrite?.();
      return;
    }
    const copyFrom = this.mirrorPath(from);
    const copyTo = this.mirrorPath(to);
    await this.inner.rename(from, to);
    const moved = this.heldIn(from).map((rel) => `${this.rel(to)}${rel.slice(this.rel(from)!.length)}`);
    this.startAfresh(from);
    this.afresh.delete(this.rel(to)!);
    this.expect(moved);
    if (copyFrom && copyTo) {
      try {
        if (await this.inner.exists(copyFrom)) await this.inner.rename(copyFrom, copyTo);
      } catch (e) {
        console.warn("Couldn't update this computer's copy", e);
      }
    }
  }
  readText(path: string) {
    return this.inner.readText(this.at(path));
  }
  async readTextIfExists(path: string): Promise<string | null> {
    const from = this.at(path);
    const text = await this.inner.readTextIfExists(from);
    // Work in the copy began (or ended) meanwhile: what counts is what's there.
    if (this.at(path) !== from) return this.readTextIfExists(path);
    this.note(path, text);
    return text;
  }
  writeBinary(path: string, bytes: Uint8Array) {
    return this.inner.writeBinary(this.at(path), bytes);
  }
  exists(path: string) {
    return this.inner.exists(this.at(path));
  }
  mkdirs(path: string) {
    return this.inner.mkdirs(this.at(path));
  }
  listDir(path: string) {
    return this.inner.listDir(this.at(path));
  }
  snapshot(dataDir: string, stamp: string, keep: number, copy?: CopyTarget, backupsDir?: string) {
    return this.inner.snapshot(dataDir, stamp, keep, copy, backupsDir);
  }
  copyFolder(src: string, dest: string, skip: string[]) {
    return this.inner.copyFolder(src, dest, skip);
  }
  removeLocal(path: string) {
    return this.inner.removeLocal(this.at(path));
  }
  localDir() {
    return this.inner.localDir();
  }
  pickFolder() {
    return this.inner.pickFolder();
  }
  pickSaveFile(defaultName: string, extension: string, label: string) {
    return this.inner.pickSaveFile(defaultName, extension, label);
  }
}

/** A promise, and what settles it. */
function signal(): { given: Promise<void>; give: () => void } {
  let give = () => {};
  const given = new Promise<void>((resolve) => (give = resolve));
  return { given, give };
}

/** One or more files that a save didn't reach. QueuedFS keeps what was to be in them. */
export class NotSaved extends Error {
  constructor(
    readonly paths: string[],
    cause: unknown,
  ) {
    super(cause instanceof Error ? cause.message : String(cause));
  }
}

/** A write waiting its turn; a newer write to the same file replaces its contents. */
interface QueuedWrite {
  run: () => Promise<void>;
  done: Promise<void>;
}

/**
 * Puts writes to the same file in order, one at a time, and collapses a burst.
 * The Rust commands run off the UI thread, so without this two saves of one
 * file could overlap or land out of order. While a file is being written, the
 * next write waits; any newer one replaces the contents of that waiting write,
 * so typing a row of marks costs at most two disk writes per file, not two per
 * keystroke. Every caller's promise settles once its contents (or newer) are
 * on disk, so a failure still reaches the save-error banner.
 *
 * Reads wait for the file's pending writes; rename, listing and snapshots wait
 * for all of them, so nothing ever reads a file older than what's in memory.
 * Writes and renames made while a backup snapshot runs wait for it (whileHeld),
 * so the copy is the folder exactly as it was opened and no file is replaced
 * mid-copy (which Windows refuses). The edit itself shows at once; only its
 * disk write waits.
 *
 * What the teacher changed is written with `save`. If that fails, the file's
 * new contents are kept here until they are on the disk (saveAgain), or a newer
 * save of the same file is. Until then reading the file gives them, so a class
 * opened again shows them, and nothing older is saved over them.
 */
export class QueuedFS implements AppFS {
  private tails = new Map<string, Promise<void>>();
  private waiting = new Map<string, QueuedWrite>();
  private asked = new Map<string, number>();
  private unsaved = new Map<string, { path: string; contents: string }>();
  /** Settles when what holds writes back (whileHeld) has finished. */
  private gate: Promise<void> = Promise.resolve();
  /** Settles when writes are let go before that (letGo). */
  private early = signal();

  constructor(readonly inner: AppFS) {}

  private key(path: string): string {
    return path.replace(/[\\/]+/g, "/");
  }

  private enqueue(path: string, run: () => Promise<void>): Promise<void> {
    const key = this.key(path);
    this.asked.set(key, (this.asked.get(key) ?? 0) + 1);
    const queued = this.waiting.get(key);
    if (queued) {
      queued.run = run;
      return queued.done;
    }
    const prev = Promise.all([this.tails.get(key), this.gate]);
    const write = { run } as QueuedWrite;
    write.done = prev.then(() => {
      // Started: anything newer queues behind this write.
      this.waiting.delete(key);
      return write.run();
    });
    this.waiting.set(key, write);
    const tail = write.done.catch(() => {});
    this.tails.set(key, tail);
    void tail.then(() => {
      if (this.tails.get(key) === tail) this.tails.delete(key);
    });
    return write.done;
  }

  private async settled(path: string): Promise<void> {
    await this.tails.get(this.key(path));
  }

  private async allSettled(): Promise<void> {
    await Promise.all([...this.tails.values()]);
  }

  async readText(path: string) {
    await this.settled(path);
    return this.unsaved.get(this.key(path))?.contents ?? this.inner.readText(path);
  }
  async readTextIfExists(path: string) {
    await this.settled(path);
    return this.unsaved.get(this.key(path))?.contents ?? this.inner.readTextIfExists(path);
  }
  writeAtomic(path: string, contents: string, root?: string) {
    return this.enqueue(path, async () => {
      await this.inner.writeAtomic(path, contents, root);
      this.unsaved.delete(this.key(path));
    });
  }
  /** Write what the teacher changed: kept if it can't be, and then it throws NotSaved. */
  save(path: string, contents: string): Promise<void> {
    return this.enqueue(path, async () => {
      try {
        await this.inner.writeAtomic(path, contents);
        this.unsaved.delete(this.key(path));
      } catch (e) {
        this.unsaved.set(this.key(path), { path, contents });
        throw new NotSaved([path], e);
      }
    });
  }
  /** Try the saves that failed once more. Returns whether everything is on the disk now. */
  async saveAgain(): Promise<boolean> {
    await Promise.all(
      [...this.unsaved].map(async ([key, kept]) => {
        // A newer save of it is on its way.
        if (this.waiting.has(key)) return this.tails.get(key);
        await this.enqueue(kept.path, async () => {
          if (this.unsaved.get(key) !== kept) return;
          await this.inner.writeAtomic(kept.path, kept.contents);
          this.unsaved.delete(key);
        }).catch((e) => console.warn(`Still couldn't save ${kept.path}`, e));
      }),
    );
    return this.unsaved.size === 0;
  }
  /** The files with a save that failed, and hasn't been made since. */
  notSaved(): string[] {
    return [...this.unsaved.values()].map(({ path }) => path);
  }
  /** Don't keep what couldn't be saved in `dir` (or anywhere else: `isOutside`), as when another data folder is opened. */
  forgetUnsaved(dir: string, isOutside = false): void {
    for (const key of [...this.unsaved.keys()]) if (key.startsWith(`${this.key(dir)}/`) !== isOutside) this.unsaved.delete(key);
  }
  writeBinary(path: string, bytes: Uint8Array) {
    return this.enqueue(path, () => this.inner.writeBinary(path, bytes));
  }
  /**
   * Put something else in a file (null: remove it), but only if it still holds
   * `was`: a save made meanwhile stays, also one that is yet to reach the disk.
   * Returns whether it did.
   */
  async replace(path: string, was: string | null, contents: string | null): Promise<boolean> {
    if (this.waiting.has(this.key(path)) || this.unsaved.has(this.key(path))) return false;
    let replaced = false;
    // A save asked for before this one's turn takes its place (enqueue).
    await this.enqueue(path, async () => {
      if (this.unsaved.has(this.key(path)) || (await this.inner.readTextIfExists(path)) !== was) return;
      await (contents === null ? this.inner.removeLocal(path) : this.inner.writeAtomic(path, contents));
      replaced = true;
    });
    return replaced;
  }
  /** How many writes to a file have been asked for. If that's the same as before, it wasn't saved since. */
  writes(path: string): number {
    return this.asked.get(this.key(path)) ?? 0;
  }
  /** Settles once every write queued so far has reached the disk (or failed). */
  async flush(): Promise<void> {
    await this.allSettled();
  }
  async exists(path: string) {
    await this.settled(path);
    return this.unsaved.has(this.key(path)) || this.inner.exists(path);
  }
  mkdirs(path: string) {
    return this.inner.mkdirs(path);
  }
  async listDir(path: string) {
    await this.allSettled();
    return this.inner.listDir(path);
  }
  async rename(from: string, to: string) {
    await this.allSettled();
    await this.gate;
    await this.inner.rename(from, to);
    for (const [key, { path, contents }] of [...this.unsaved]) {
      if (!key.startsWith(`${this.key(from)}/`)) continue;
      this.unsaved.delete(key);
      if (to.slice(to.lastIndexOf("/") + 1).startsWith(".")) continue; // thrown away
      const moved = `${to}${path.slice(from.length)}`;
      this.unsaved.set(this.key(moved), { path: moved, contents });
    }
  }
  /**
   * Do something once every write so far is done, with any made meanwhile waiting until it is. It has to use the disk
   * itself (diskFS): a write of its own in this queue would wait for it too.
   */
  whileHeld<T>(work: () => Promise<T>): Promise<T> {
    // The gate goes up at once, so even a write queued right after this call waits.
    const done = Promise.all([this.allSettled(), this.gate]).then(work);
    const isOver = done.then(
      () => {},
      () => {},
    );
    this.gate = Promise.race([isOver, this.early.given]);
    return done;
  }
  /** The app is closing: what's held back goes to the disk now. */
  letGo(): void {
    this.early.give();
    this.early = signal();
  }
  snapshot(dataDir: string, stamp: string, keep: number, copy?: CopyTarget, backupsDir?: string) {
    return this.whileHeld(() => this.inner.snapshot(dataDir, stamp, keep, copy, backupsDir));
  }
  async copyFolder(src: string, dest: string, skip: string[]) {
    await this.allSettled();
    return this.inner.copyFolder(src, dest, skip);
  }
  async removeLocal(path: string) {
    await this.allSettled();
    return this.inner.removeLocal(path);
  }
  localDir() {
    return this.inner.localDir();
  }
  pickFolder() {
    return this.inner.pickFolder();
  }
  pickSaveFile(defaultName: string, extension: string, label: string) {
    return this.inner.pickSaveFile(defaultName, extension, label);
  }
}

let fsInstance: QueuedFS | null = null;
let mirror: MirrorFS | null = null;

function build(base: AppFS): QueuedFS {
  mirror = new MirrorFS(base);
  return new QueuedFS(mirror);
}

export function getFS(): QueuedFS {
  if (!fsInstance) fsInstance = build(isTauri() ? new TauriFS() : new MemFS());
  return fsInstance;
}

/** Swap the backend (tests); it is mirrored and queued the same way as the real one. */
export function setFS(fs: AppFS): void {
  fsInstance = build(fs);
}

/**
 * Tell the file layer which data folder is open (its writes are refused if it
 * goes missing), where to keep this computer's copy of it (null: nowhere),
 * and, while changes are sent in batches, to work in that copy instead.
 */
export function setFolder(root: string | null, mirrorTo: string | null, workIn: string | null = null): void {
  getFS();
  mirror?.setFolder(root, mirrorTo, workIn);
}

/** What the app has found in the data folder itself since it was opened there (MirrorFS). */
export function folderFinds(): Pick<MirrorFS, "asFound" | "expected" | "expect" | "notShown" | "startAfresh"> {
  getFS();
  return mirror!;
}

/** Be told of each save while working in this computer's copy (null: stop). */
export function onWorkWrite(listener: (() => void) | null): void {
  getFS();
  if (mirror) mirror.onWorkWrite = listener;
}

/**
 * The disk itself: no queue, no copy, no mirroring. What the sender and the
 * folder checks use to see the data folder as it really is.
 */
export function diskFS(): AppFS {
  getFS();
  return mirror!.inner;
}
