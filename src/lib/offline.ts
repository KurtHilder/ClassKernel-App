// This computer's copy of the data folder, and what is changed in it while the
// folder itself isn't: with Google Drive (or OneDrive) not there yet, or until
// the next send (batchSync.ts). That sends the changes, in both cases.
//
// On this computer, beside the app (AppFS.localDir()):
//   local-copy/            the copy, kept current by every save (MirrorFS) and
//                          refreshed at each normal launch; .source.json last
//   offline-base/          the copy as it was when work in it began, file by
//                          file followed by each send: what joining compares
//                          against
//   offline-session.json   "this computer has changes not yet in the folder";
//                          written last when work in the copy begins, removed
//                          first once everything is sent and it ends
//   state.json             the data folder in use, in case WebView storage
//                          is ever cleared while changes are waiting
//   backups/<stamp>/       the snapshots taken at each launch, while this
//                          computer keeps a copy (so they aren't uploaded)
//
// The changed files are simply those that differ between local-copy/ and
// offline-base/, so nothing has to be tracked per save.

import { diskFS, getFS } from "./fs";
import { isDataFile } from "./dataFiles";
import type { Clash } from "./merge";

export { isDataFile };
import * as repo from "./repo";
import type { Versions } from "./totals";

export interface LocalPaths {
  root: string;
  copy: string;
  base: string;
  session: string;
  state: string;
  source: string;
  /** The launch snapshots, while this computer keeps a copy (see appStore keepLocalCopy). */
  backups: string;
}

export async function localPaths(): Promise<LocalPaths> {
  const root = await getFS().localDir();
  return {
    root,
    copy: `${root}/local-copy`,
    base: `${root}/offline-base`,
    session: `${root}/offline-session.json`,
    state: `${root}/state.json`,
    source: `${root}/local-copy/.source.json`,
    backups: `${root}/backups`,
  };
}

/** Which data folder the copy was last refreshed from, and when. */
export interface CopySource {
  realDir: string;
  refreshedAt: string;
}

/** An offline period: since when, for which data folder, and how old the copy was then. */
export interface OfflineSession {
  realDir: string;
  since: string;
  copyRefreshedAt: string;
}

async function readJson<T>(path: string): Promise<T | null> {
  try {
    const text = await getFS().readTextIfExists(path);
    return text ? (JSON.parse(text) as T) : null;
  } catch {
    return null;
  }
}

export const readSource = (paths: LocalPaths) => readJson<CopySource>(paths.source);
export const readSession = (paths: LocalPaths) => readJson<OfflineSession>(paths.session);
export const readState = (paths: LocalPaths) => readJson<{ dataDir: string }>(paths.state);

export async function writeState(paths: LocalPaths, dataDir: string): Promise<void> {
  await getFS().writeAtomic(paths.state, JSON.stringify({ dataDir }));
}

const slashes = (p: string) => p.replace(/\\/g, "/").replace(/\/+$/, "");

/** Whether two spellings name the same folder (Windows paths ignore case). */
export function sameFolder(a: string, b: string): boolean {
  return slashes(a).toLowerCase() === slashes(b).toLowerCase();
}

/**
 * Whether a data folder can be used: its behaviours.csv (which every data
 * folder has) reads with content within the time allowed. A folder that
 * exists but can't be read, or whose files haven't arrived yet, as with a
 * cloud drive still starting, is not ready.
 */
export async function isReady(dir: string, timeoutMs = 5000): Promise<boolean> {
  // The disk itself: while changes are sent in batches, the app's own reads come from this computer's copy.
  const read = diskFS()
    .readTextIfExists(`${slashes(dir)}/behaviours.csv`)
    .then((t) => !!t && t.trim().length > 0)
    .catch(() => false);
  const timeout = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), timeoutMs));
  return Promise.race([read, timeout]);
}

export type BootPlan =
  | { kind: "onboarding" }
  /**
   * Open the data folder. With changes from last time still waiting on this
   * computer, opening it carries on from the copy and sends them (appStore
   * openFolder), so they're never left behind a "working from the copy" step.
   */
  | { kind: "open"; dir: string }
  /** The folder isn't there yet: wait, then (if `copyAvailable`) open the copy. */
  | { kind: "wait"; realDir: string; copyAvailable: boolean };

export function decideBoot(input: {
  savedDir: string | null;
  session: OfflineSession | null;
  ready: boolean;
  source: CopySource | null;
}): BootPlan {
  const { savedDir, session, ready, source } = input;
  // Changes are waiting for this folder: the copy holds them, so it can always be opened.
  if (session) return ready ? { kind: "open", dir: session.realDir } : { kind: "wait", realDir: session.realDir, copyAvailable: true };
  if (!savedDir) return { kind: "onboarding" };
  if (ready) return { kind: "open", dir: savedDir };
  return { kind: "wait", realDir: savedDir, copyAvailable: !!source && sameFolder(source.realDir, savedDir) };
}

/**
 * Begin (or carry on) working from the copy. The first time, the copy is
 * kept as it is now in offline-base/, and only then is the marker written,
 * so a crash in between simply starts again. An existing marker means the
 * offline period is already under way: its starting point is never retaken.
 */
export async function startOfflineSession(paths: LocalPaths, realDir: string): Promise<OfflineSession> {
  const existing = await readSession(paths);
  if (existing) return existing;
  const fs = getFS();
  await fs.copyFolder(paths.copy, paths.base, []);
  const source = await readSource(paths);
  const session: OfflineSession = { realDir, since: new Date().toISOString(), copyRefreshedAt: source?.refreshedAt ?? "" };
  await fs.writeAtomic(paths.session, JSON.stringify(session));
  return session;
}

/** ClassKernel's data files under `dir`, relative to it (see isDataFile). */
export async function walk(dir: string, prefix = ""): Promise<string[]> {
  const fs = getFS();
  if (!(await fs.exists(dir))) return [];
  const out: string[] = [];
  for (const e of await fs.listDir(dir)) {
    const rel = prefix ? `${prefix}/${e.name}` : e.name;
    if (e.isDir) {
      if (!e.name.startsWith(".")) out.push(...(await walk(`${dir}/${e.name}`, rel)));
    } else if (isDataFile(rel)) out.push(rel);
  }
  return out;
}

/**
 * Files that differ between the copy and its starting point: added or
 * changed here since. One that can't be read just now counts as changed,
 * so whoever sends it finds out why (and the others still go).
 */
export async function changedFiles(paths: LocalPaths): Promise<string[]> {
  const fs = getFS();
  const changed: string[] = [];
  for (const rel of (await walk(paths.copy)).sort()) {
    try {
      const [ours, base] = await Promise.all([fs.readTextIfExists(`${paths.copy}/${rel}`), fs.readTextIfExists(`${paths.base}/${rel}`)]);
      if (ours !== base) changed.push(rel);
    } catch {
      changed.push(rel);
    }
  }
  return changed;
}

export interface SyncReport {
  /** The banner's heading. */
  heading: string;
  /** Files copied across as they were (only this computer had changed them). */
  copied: string[];
  /** Files joined with changes made elsewhere. */
  joined: string[];
  clashes: Array<{ file: string; clash: Clash }>;
  /** Files not written, with why; both versions are in the backup folder. */
  keptAside: Array<{ file: string; reason: string }>;
  /** Things worth a look: likely duplicates, a sync client's conflict copies. */
  notes: string[];
  /** Files that couldn't be read or written just now (open in another program, say): tried again next time. */
  failed: Array<{ file: string; error: string }>;
  /** Where the originals were saved (inside the data folder). */
  backupDir: string;
}

/** An error as a short line for the teacher (the Rust side sends plain strings). */
export function describeError(e: unknown): string {
  if (e instanceof Error) return e.message;
  return typeof e === "string" ? e : String(e);
}

/** Sync clients keep a version they couldn't reconcile beside the file, e.g. "marks (1).csv" or "marks-LAPTOP.csv". */
export async function noteConflictCopies(dir: string, rel: string, report: SyncReport): Promise<void> {
  const slash = rel.lastIndexOf("/");
  const folder = slash < 0 ? dir : `${dir}/${rel.slice(0, slash)}`;
  const file = rel.slice(slash + 1);
  const dot = file.lastIndexOf(".");
  const [stem, ext] = dot < 0 ? [file, ""] : [file.slice(0, dot), file.slice(dot)];
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`^${esc(stem)}( \\(\\d+\\)|-[^.]+)${esc(ext)}$`);
  try {
    // The folder as it really is, not this computer's copy of it.
    for (const e of await diskFS().listDir(folder)) {
      if (!e.isDir && pattern.test(e.name)) {
        report.notes.push(`"${e.name}" next to ${rel} looks like a copy your sync app kept from a clash — check it by hand.`);
      }
    }
  } catch {
    // Listing is only for the note.
  }
}

/** A student or test added on both computers is there twice once the two are joined, under two ids: say so. */
export function noteLikelyDuplicates(rel: string, { ours, theirs }: Versions, joined: string | null, report: SyncReport): void {
  const [, cls, list] = rel.match(/^classes\/([^/]+)\/(students|assessments)\.csv$/) ?? [];
  /** The ones that only this computer had, and those that only the other one had. */
  const bySide = <T extends { id: string }>(parse: (text: string | null) => T[]) =>
    [theirs, ours].map((text) => {
      const other = new Set(parse(text).map((x) => x.id));
      return parse(joined).filter((x) => !other.has(x.id));
    });
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  if (list === "students") {
    const [here, there] = bySide(repo.parseStudents);
    for (const s of here) {
      const twice = there.some((o) => (same(s.firstName, o.firstName) && same(s.lastName, o.lastName)) || (s.adamNo.trim() !== "" && same(s.adamNo, o.adamNo)));
      if (twice) report.notes.push(`${cls}: ${s.firstName} ${s.lastName} appears twice in the class list — remove one in Settings → Students.`);
    }
  } else if (list === "assessments") {
    const [here, there] = bySide(repo.parseAssessments);
    for (const a of here) {
      if (there.some((o) => same(a.title, o.title) && a.date === o.date)) report.notes.push(`${cls}: "${a.title}" (${a.date}) appears twice on the Marks page.`);
    }
  }
}

/**
 * Two polls at least `settleMs` apart must both find the folder ready before
 * going back to it: a cloud drive shows what it had cached first and catches up
 * on changes from other computers over the next minute or so.
 */
export class SettleTracker {
  private firstReadyAt: number | null = null;

  constructor(private settleMs = 30_000) {}

  /** Record a poll; true once the folder has stayed ready for long enough. */
  poll(ready: boolean, now: number): boolean {
    if (!ready) {
      this.firstReadyAt = null;
      return false;
    }
    this.firstReadyAt ??= now;
    return now - this.firstReadyAt >= this.settleMs;
  }
}
