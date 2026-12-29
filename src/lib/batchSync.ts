// Sending changes to the data folder in batches. While the app works in this
// computer's copy (MirrorFS `workIn`), saves never touch Google Drive; this
// copies the changed files across every few minutes and at natural pauses.
//
// It works off two folders on this computer (offline.ts):
//   local-copy/    what the app reads and saves
//   offline-base/  what the data folder held, file by file, when last sent
// A file that differs between the two has changed here. Sending it:
//   - the data folder still holds the base version (the usual case): it is
//     written there, and the base follows it;
//   - the data folder changed too (another computer): at a pause it is joined
//     row by row (merge.ts), in both places; between pauses it waits, so the
//     app's data never changes under a teacher mid-lesson;
//   - the data folder doesn't show it any more: it waits, as Google Drive may
//     only be hiding it for a moment. Once it's clear that it was removed on
//     another computer, or its class renamed (findRemoved), it is kept aside in
//     the backups at a pause, and is gone here too;
//   - it's there with nothing in it: damaged, or still on its way. It waits as
//     well, and what this computer has goes there only if the teacher says so
//     (putBack).
// At a pause it also takes in files changed only in the data folder.
//
// The teacher can type while all this goes on, and the app saves a file as a
// whole, from what it has in memory. So:
//   - what was saved here since a file was read stays. The other computer's
//     version isn't put over it, but joined with it at the next pause;
//   - the base follows a version that came in only once the app has read it. A
//     save made just before that still lacks what came in, and measured from the
//     new version it would look like taking that back;
//   - a class's test files go together (groups). If another computer changed one
//     of them they all wait for the pause, and are made to agree (totals.ts)
//     before any is written. So the data folder's agree too, at whichever step
//     something is typed.

import { nameClashes } from "./clashes";
import { parseCsv } from "./csv";
import { isEmptied } from "./dataFiles";
import { diskFS, getFS } from "./fs";
import { mergeFile } from "./merge";
import { LocalPaths, SyncReport, changedFiles, describeError, noteConflictCopies, noteLikelyDuplicates, walk } from "./offline";
import { settleTests, testFiles, Versions } from "./totals";

export interface SendReport extends SyncReport {
  /** Waiting for the next pause, to be joined with what another computer changed, or for the data folder to show it again. */
  held: string[];
  /** Taken in from the data folder (changed only there). */
  pulled: string[];
  /** Classes that the data folder has stopped showing. They count as removed after REMOVED_AFTER_MS, or LOTS_REMOVED_AFTER_MS if `isLot`. */
  missing: { classes: string[]; isLot: boolean };
  /** Files that have nothing in them in the data folder, though they had. This computer's version is kept. */
  emptied: string[];
}

/** Since when a class (by its folder) or a file has been missing from the data folder, and since when with the rest there. */
export type Missing = Map<string, { since: number; alone: number }>;
/**
 * How long one has to be missing, with the rest there, before it counts as removed. A sync app may not show one for a
 * moment, for example while it puts another computer's version in its place.
 */
export const REMOVED_AFTER_MS = 10 * 60_000;
/** The same with a lot missing: a cloud drive that is still catching up can list next to nothing for a while. */
const LOTS_REMOVED_AFTER_MS = 60 * 60_000;

const slashes = (p: string) => p.replace(/\\/g, "/").replace(/\/+$/, "");

const classOf = (rel: string) => rel.match(/^classes\/([^/]+)\//)?.[1];
/** The folder of a file's class (for a file of no class, one that isn't there). */
const classFolder = (rel: string) => `classes/${classOf(rel) ?? ""}`;

/**
 * Which files go together. A mark is saved in more than one of a class's test
 * files (totals.ts), so those are one group, with the marks before the totals
 * they add up to. Any other file is on its own.
 */
function groups(files: Iterable<string>): string[][] {
  const out = new Map<string, string[]>();
  for (const rel of files) {
    const tests = testFiles(classOf(rel) ?? "");
    const group = tests.includes(rel) ? tests : [rel];
    out.set(group[0], group);
  }
  return [...out.values()];
}

/** Whether a folder holds the data that this computer's copy came from, as when the data folder has moved: most of the same files. */
export async function holdsSameData(paths: LocalPaths, dir: string): Promise<boolean> {
  const files = new Set(await walk(slashes(dir), "", diskFS()));
  const held = await walk(paths.base);
  return held.filter((rel) => files.has(rel)).length >= held.length / 2;
}

/**
 * Bring part of this computer's copy up to date before the app reads it. At
 * the start, the copy can be from before what another computer changed since.
 * `cls`: a class's files; null: the files of no class, and every class's
 * details. The first send takes in the rest, and whatever isn't simply newer
 * in the data folder: what was changed here too or isn't shown there just now,
 * with the files that go with it. The app waits for this, so it ends at
 * `deadline` (a time in ms), however slow the data folder is to answer.
 */
export async function takeInFirst(paths: LocalPaths, realDir: string, cls: string | null, deadline: number): Promise<void> {
  if (Date.now() >= deadline) return;
  const fs = getFS();
  const disk = diskFS();
  const dir = slashes(realDir);
  let isOver = false;
  const takeIn = async (files: string[]) => {
    const read = await Promise.all(
      files.map(async (rel) => {
        const [ours, base, theirs] = await Promise.all([
          fs.readTextIfExists(`${paths.copy}/${rel}`),
          fs.readTextIfExists(`${paths.base}/${rel}`),
          disk.readTextIfExists(`${dir}/${rel}`),
        ]);
        return { rel, ours, base, theirs };
      }),
    );
    if (read.some(({ ours, base, theirs }) => ours !== base || (theirs === null && base !== null) || (isEmptied(theirs) && theirs !== base))) return;
    for (const { rel, base, theirs } of read) {
      if (theirs === null || theirs === base || isOver) continue;
      if (await fs.replace(`${dir}/${rel}`, base, theirs)) await fs.writeAtomic(`${paths.base}/${rel}`, theirs);
    }
  };
  const couldnt = (e: unknown) => console.warn("Couldn't bring this computer's copy up to date yet", e);
  const part = cls === null ? "" : `classes/${cls}`;
  const all = walk(part ? `${dir}/${part}` : dir, part, disk).then((files) => {
    const wanted = cls === null ? files.filter((rel) => !classOf(rel) || rel.endsWith("/class.md")) : files;
    return Promise.all(groups(wanted).map((group) => takeIn(group).catch(couldnt)));
  });
  await Promise.race([all.catch(couldnt), new Promise((resolve) => setTimeout(resolve, deadline - Date.now()))]);
  // From here on the app reads the copy: nothing may change in it behind its back.
  isOver = true;
}

/** The data folder itself can't be reached: nothing can be sent until it's back. */
export class FolderAway extends Error {
  /** What had been done by then. The teacher still has to see what was joined. */
  report?: SendReport;
}

/**
 * Send this computer's changes to the data folder. `atPause`: also join files
 * changed in both places, keep aside ones removed from the folder, and take in
 * files changed only there; otherwise those wait. Saves made while it runs
 * are simply sent next time. `readAgain` has the app read this computer's copy
 * again, once something came in. `missing` is what the folder has stopped
 * showing: the same map for every send to it. `putBack`: files to write there
 * again if they're empty.
 */
export async function sendChanges(
  paths: LocalPaths,
  realDir: string,
  stamp: string,
  atPause: boolean,
  readAgain: () => Promise<void> = async () => {},
  missing: Missing = new Map(),
  putBack: ReadonlySet<string> = new Set(),
): Promise<SendReport> {
  const fs = getFS();
  const disk = diskFS();
  const dir = slashes(realDir);
  const backupDir = `${dir}/backups/.sync/${stamp}`;
  const report: SendReport = {
    heading: "Sent to your data folder, joined with changes made on another computer",
    copied: [],
    joined: [],
    clashes: [],
    keptAside: [],
    notes: [],
    failed: [],
    backupDir,
    held: [],
    pulled: [],
    missing: { classes: [], isLot: false },
    emptied: [],
  };
  const baseFile = (rel: string) => `${paths.base}/${rel}`;
  const keep = async (side: "drive" | "this-computer", rel: string, text: string | null) => {
    if (text !== null) await disk.writeAtomic(`${backupDir}/${side}/${rel}`, text, dir);
  };
  /** The files as they were read. */
  const before = new Map<string, Versions>();
  /** What the data folder holds: as read, or as written here since. */
  const inFolder = new Map<string, string | null>();
  /** What a file is to be, in both places (null: it has gone). */
  const next = new Map<string, string | null>();
  /** Files, and classes by their folder, that were removed from the data folder: see findRemoved. */
  const removed = new Set<string>();
  const isRemoved = (rel: string) => removed.has(rel) || removed.has(classFolder(rel));

  const notFailed = (rel: string) => !report.failed.some((f) => f.file === rel);
  /**
   * One file that can't be read or written just now (open in Excel, or not
   * yet downloaded by the sync app) is left for next time; the others still
   * go. If the folder itself has gone, though, there's no point carrying on.
   */
  const attempt = async <T>(rel: string, work: (rel: string) => Promise<T>): Promise<T | undefined> => {
    try {
      return await work(rel);
    } catch (e) {
      if (!(await disk.exists(dir))) throw new FolderAway(describeError(e));
      if (notFailed(rel)) report.failed.push({ file: rel, error: describeError(e) });
    }
  };
  const eachFile = async (files: Iterable<string>, work: (rel: string) => Promise<void>) => {
    for (const rel of files) await attempt(rel, work);
  };

  const keptAside = (rel: string, reason: string) => {
    report.keptAside = [...report.keptAside.filter(({ file }) => file !== rel), { file: rel, reason }];
  };
  /** Take back what was made of a file. */
  const forget = (rel: string) => {
    next.delete(rel);
    report.held = report.held.filter((f) => f !== rel);
    report.joined = report.joined.filter((f) => f !== rel);
    report.clashes = report.clashes.filter(({ file }) => file !== rel);
  };

  /** Whether the data folder held a file's class and doesn't show it now. */
  const isClassMissing = async (rel: string): Promise<boolean> => {
    const details = `${classFolder(rel)}/class.md`;
    return (await fs.readTextIfExists(baseFile(details))) !== null && (await disk.readTextIfExists(`${dir}/${details}`)) === null;
  };

  /** Work out what a file is to be. `wait`: one changed on another computer is left for the next pause. */
  const sort = async (rel: string, wait: boolean) => {
    const [ours, base, theirs] = await Promise.all([
      fs.readTextIfExists(`${paths.copy}/${rel}`),
      fs.readTextIfExists(baseFile(rel)),
      disk.readTextIfExists(`${dir}/${rel}`),
    ]);
    forget(rel);
    before.set(rel, { base, ours, theirs });
    inFolder.set(rel, theirs);
    if (theirs === null) {
      if (ours === null) return;
      if (isRemoved(rel)) {
        if (ours !== base) {
          await keep("this-computer", rel, ours);
          keptAside(rel, `${removed.has(rel) ? "it was" : `the class "${classOf(rel)}" was renamed or`} removed on another computer`);
        }
        next.set(rel, null);
      } else if (base === null && !(await isClassMissing(rel))) {
        next.set(rel, ours); // new here
      } else {
        // Hidden for the moment, as far as anyone can tell. (A new file would make its class's folder a second time.)
        if (!wait) throw new Error(`${base === null ? "its class" : "it"} isn't in the data folder just now`);
        if (ours !== base) report.held.push(rel);
      }
      return;
    }
    for (const part of [rel, classFolder(rel)]) missing.delete(part);
    if (isEmptied(theirs) && theirs !== base) {
      const hadSomething = base !== null && !isEmptied(base);
      if (ours !== null && (!hadSomething || putBack.has(rel))) {
        // As if nobody had touched it there. (There's nothing in it to join with.)
        before.set(rel, { base, ours, theirs: base });
        next.set(rel, ours);
      } else if (hadSomething) {
        if (!report.emptied.includes(rel)) report.emptied.push(rel);
        if (!wait) throw new Error("it's empty in the data folder just now");
        if (ours !== base) report.held.push(rel);
      }
      return;
    }
    if (ours === base) {
      if (theirs !== base) next.set(rel, theirs);
      return;
    }
    if (ours === null) return;
    if (theirs === base) {
      next.set(rel, ours);
      return;
    }
    if (theirs === ours) {
      await fs.writeAtomic(baseFile(rel), ours);
      report.copied.push(rel);
      return;
    }
    if (wait) {
      report.held.push(rel);
      return;
    }
    const result = mergeFile(rel, base, ours, theirs);
    await keep("drive", rel, theirs);
    await keep("this-computer", rel, ours);
    if (result.status === "refused") {
      // The data folder's version stands, here too; this computer's is in the backups.
      next.set(rel, theirs);
      keptAside(rel, result.reason);
      return;
    }
    next.set(rel, result.text);
    report.joined.push(rel);
    for (const clash of result.clashes) report.clashes.push({ file: rel, clash });
  };

  /**
   * Work out what a group's files are to be, from versions that belong
   * together: one that was saved, here or there, since it was read is read
   * again. If that goes on and on, or one can't be read just now, they all wait
   * for next time.
   */
  const sortGroup = async (files: string[], wait = false) => {
    let toRead = files;
    for (let tries = 0; tries < 5 && files.every(notFailed); tries++) {
      await eachFile(toRead, (rel) => sort(rel, wait));
      if (files.length === 1) return;
      toRead = [];
      await fs.flush();
      await eachFile(files.filter(notFailed), async (rel) => {
        const [here, there] = await Promise.all([fs.readTextIfExists(`${paths.copy}/${rel}`), disk.readTextIfExists(`${dir}/${rel}`)]);
        if (here !== before.get(rel)!.ours || there !== inFolder.get(rel)) toRead.push(rel);
      });
      if (toRead.length === 0 && files.every(notFailed)) return;
    }
    files.forEach(forget);
  };

  /** Joined one by one, a class's test files can disagree about a test's marks: put that right. */
  const settle = (files: string[]) => {
    if (files.length === 1 || !files.some((rel) => next.has(rel))) return;
    const joined = new Map(files.map((rel) => [rel, next.has(rel) ? next.get(rel)! : before.get(rel)!.ours]));
    for (const { file, text } of settleTests(classOf(files[0])!, joined, before, report)) next.set(file, text);
  };

  /** Write what a file is to be in the data folder. Not if it was changed there again since it was read. */
  const write = async (rel: string): Promise<boolean> => {
    const text = next.get(rel) ?? null;
    if (text === null || text === inFolder.get(rel)) return true;
    if ((await disk.readTextIfExists(`${dir}/${rel}`)) !== inFolder.get(rel)) return false;
    await disk.writeAtomic(`${dir}/${rel}`, text, dir);
    inFolder.set(rel, text);
    // This computer's changes are there now, and the other computer's are taken in like any it has made since.
    const { ours } = before.get(rel)!;
    if (ours !== null) await fs.writeAtomic(baseFile(rel), ours);
    if (text === ours) report.copied.push(rel);
    return true;
  };
  /** Once one can't be written, the rest of its group waits with it for next time. */
  const writeGroup = async (files: string[]) => {
    for (const rel of files) if (!(await attempt(rel, write))) return;
  };

  /**
   * The files that were removed from the data folder. What it held and doesn't show now may only be hidden for a moment.
   * So a file counts as removed, and so does a class that shows none of its files, once it's been missing for a while with
   * the rest of the folder there, or for much longer if a lot is missing. A class counts at once if there is a new one with
   * the very same students: then it was renamed.
   */
  const findRemoved = async (files: Set<string>): Promise<string[]> => {
    const held = await walk(paths.base);
    const [now, then] = [[...files], held].map((rels) => new Set(rels.map(classFolder)));
    const newLists = new Set<string | null>();
    await eachFile(
      [...now].filter((folder) => !then.has(folder)).map((folder) => `${folder}/students.csv`),
      async (rel) => {
        const list = await disk.readTextIfExists(`${dir}/${rel}`);
        if (list !== null && parseCsv(list).length > 0) newLists.add(list);
      },
    );

    const gone = held.filter((rel) => !files.has(rel));
    const parts = new Map<string, string[]>();
    for (const rel of gone) {
      const part = classOf(rel) && !now.has(classFolder(rel)) ? classFolder(rel) : rel;
      parts.set(part, [...(parts.get(part) ?? []), rel]);
    }
    for (const part of [...missing.keys()]) if (!parts.has(part)) missing.delete(part);
    const time = Date.now();
    const out: string[] = [];
    for (const [part, rels] of parts) {
      const isRenamed = newLists.has(await fs.readTextIfExists(baseFile(`${part}/students.csv`)));
      const was = missing.get(part) ?? { since: time, alone: Infinity };
      // Not counting this, most of the folder has to be there.
      const isAlone = files.has("behaviours.csv") && gone.length - rels.length <= (held.length - rels.length) / 4;
      const { since, alone } = { since: isRenamed ? 0 : was.since, alone: isAlone ? Math.min(was.alone, time) : Infinity };
      missing.set(part, { since, alone });
      if (time - since < LOTS_REMOVED_AFTER_MS && time - alone < REMOVED_AFTER_MS) {
        if (part === classFolder(rels[0])) report.missing.classes.push(classOf(rels[0])!);
        report.missing.isLot ||= !isAlone;
        continue;
      }
      removed.add(part);
      out.push(...rels);
    }
    return out;
  };

  /** What differs in the data folder: files that another computer changed, and those that were removed. */
  const lookThere = async (changedHere: string[]): Promise<string[]> => {
    const changed: string[] = [];
    const files = new Set(await walk(dir, "", disk));
    await eachFile(
      [...files].filter((rel) => !changedHere.includes(rel)),
      async (rel) => {
        const [theirs, base] = await Promise.all([disk.readTextIfExists(`${dir}/${rel}`), fs.readTextIfExists(baseFile(rel))]);
        if (theirs === null || theirs === base) return;
        // Not a change to take in: what was in it is still here.
        if (isEmptied(theirs) && !putBack.has(rel)) {
          if (!isEmptied(base ?? "") && !report.emptied.includes(rel)) report.emptied.push(rel);
        } else changed.push(rel);
      },
    );
    return [...changed, ...(await findRemoved(files))];
  };

  // This computer's copy as the app sees it: through the data folder's own paths, in step with its saves.
  const copyFile = (rel: string) => `${dir}/${rel}`;
  /** Files put in this computer's copy, with the number of writes to each by then. */
  const takenIn = new Map<string, number>();
  /** Put a file in this computer's copy, unless something was saved there since it was read. */
  const takeIn = async (rel: string) => {
    const { base, ours, theirs } = before.get(rel)!;
    const text = next.get(rel) ?? null;
    if (text === ours) return;
    const writes = fs.writes(copyFile(rel));
    if (!(await fs.replace(copyFile(rel), ours, text))) return;
    takenIn.set(rel, writes + 1);
    if (ours === base && theirs !== base) report.pulled.push(rel);
  };

  /** Have the app read what came in. The base follows, except for a file that was saved again before the app had read it. */
  const follow = async () => {
    if (takenIn.size === 0) return;
    try {
      await readAgain();
    } catch (e) {
      // The app still has what it had, so its copy has to as well: then all of this comes in next time.
      for (const rel of takenIn.keys()) {
        await fs.replace(copyFile(rel), next.get(rel) ?? null, before.get(rel)!.ours).catch(() => {});
        if (notFailed(rel)) report.failed.push({ file: rel, error: describeError(e) });
      }
      takenIn.clear();
    }
    const read = [...takenIn].filter(([rel, writes]) => fs.writes(copyFile(rel)) === writes).map(([rel]) => rel);
    await eachFile(read, async (rel) => {
      const text = inFolder.get(rel) ?? null;
      await (text === null ? fs.removeLocal(baseFile(rel)) : fs.writeAtomic(baseFile(rel), text));
    });
  };

  const send = async () => {
    // What changed only here goes first, whatever comes of the rest.
    await fs.flush();
    for (const files of groups(await changedFiles(paths))) {
      await sortGroup(files, true);
      const changedThere = files.some((rel) => report.held.includes(rel) || before.get(rel)?.theirs !== before.get(rel)?.base);
      if (changedThere) report.held.push(...files.filter((rel) => next.has(rel)));
      else await writeGroup(files);
    }
    if (!atPause) return;

    // Then what had to wait or was saved here since, and what changed only there.
    const changedHere = await changedFiles(paths);
    for (const files of groups([...(await lookThere(changedHere)), ...changedHere])) {
      await sortGroup(files);
      settle(files);
      await writeGroup(files);
    }
    await eachFile(next.keys(), takeIn);
  };
  try {
    await send();
  } catch (e) {
    if (e instanceof FolderAway) e.report = report;
    throw e;
  } finally {
    // Also when the data folder goes away halfway: the app has to know what did come in.
    await follow();
    // What was joined but got to neither place is joined again next time, and listed then.
    const joined = report.joined.filter((rel) => takenIn.has(rel) || inFolder.get(rel) === next.get(rel));
    report.joined = joined;
    report.clashes = report.clashes.filter(({ file }) => joined.includes(file));
    for (const rel of joined) {
      noteLikelyDuplicates(rel, before.get(rel)!, next.get(rel) ?? null, report);
      await noteConflictCopies(dir, rel, report);
    }
    await nameClashes(dir, before, report);
  }
  return report;
}

/** Count these classes as removed from the data folder with the next send at a pause: the teacher knows that they were. */
export function countAsRemoved(missing: Missing, classes: string[]): void {
  for (const name of classes) missing.set(`classes/${name}`, { since: 0, alone: Infinity });
}

/** Whether a send needs the teacher's attention (shown in the banner). */
export function needsALook(report: SyncReport): boolean {
  return report.clashes.length > 0 || report.keptAside.length > 0 || report.notes.length > 0;
}
