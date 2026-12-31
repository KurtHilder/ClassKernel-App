// Carries out an import of classes and students (lib/importPlan.ts says what
// it does), and takes it back. Both work on the files as they are at that
// moment, so what has changed since the plan was made, here or on another
// computer, isn't lost.

import { create } from "zustand";
import { FoundClass } from "../lib/classList";
import { joinAnd } from "../lib/format";
import { folderFinds } from "../lib/fs";
import { today } from "../lib/id";
import { Choices, ClassChange, ClassPlan, Classes, changesOf, inWords, isSamePlan, planImport, questionsIn, withChange, withoutChange } from "../lib/importPlan";
import * as repo from "../lib/repo";
import { ClassInfo, SeatAssignment, Student } from "../lib/types";
import { putBackSeats } from "../lib/undo";
import { guarded, inDataFolder, readAgain, useApp } from "./appStore";
import { inTurn } from "./sharedRooms";

const app = () => useApp.getState();

/** Lists to import, with what the teacher has settled about them. */
export interface Import {
  lists: FoundClass[];
  choices: Choices;
  /** They come from ClassKernel's own workbook. */
  isExact: boolean;
  /** The class whose page it was opened from. */
  openClass: string | null;
}

export const planFor = ({ lists, choices, isExact, openClass }: Import, now: Classes): ClassPlan[] => planImport(lists, now, choices, today(), { isExact, openClass });

/** Every class with its students, as the files have them now. */
export async function loadClasses(): Promise<Classes> {
  const { dataDir } = app();
  if (!dataDir) return { classes: [], students: new Map() };
  const classes = await repo.listClasses(dataDir);
  const lists = await Promise.all(
    classes.map(async ({ name }): Promise<Array<[string, Student[]]>> => {
      try {
        const students = await repo.loadStudents(dataDir, name);
        const isHidden = folderFinds().notShown(repo.classDir(dataDir, name)).some((f) => f.endsWith("/students.csv"));
        return isHidden ? [] : [[name, students]];
      } catch (e) {
        console.warn(`Couldn't read the students in ${name}`, e);
        return [];
      }
    }),
  );
  return { classes, students: new Map(lists.flat()) };
}

/** An import that was carried out: enough to take it back. */
export interface Done {
  dataDir: string;
  /** What it did, in a few words, and when. */
  what: string;
  at: Date;
  changes: ClassChange[];
  /** The students of each class that it changed, as they were, and the seats of those who were taken out. */
  before: Map<string, Student[]>;
  seats: Map<string, SeatAssignment[]>;
  /** The class that was open. */
  open: string | null;
}

/** The last import, for as long as ClassKernel is open. */
export const useLastImport = create<{ done: Done | null }>(() => ({ done: null }));

/** "New class 10A 2027, with 24 students", or for several: "3 new classes, 92 new students". */
function summary(changes: ClassChange[]): string {
  const [first, ...more] = changes.filter((c) => c.isNew || c.added.length > 0 || c.changed.length > 0 || c.info);
  if (!first || more.length > 0) return inWords(changes);
  const others = changes.filter((c) => c !== first && c.left.length > 0);
  const n = first.added.length;
  const what = first.isNew ? `New class ${first.name}${n > 0 ? `, with ${n} student${n === 1 ? "" : "s"}` : ""}` : `${first.name}: ${inWords([first])}`;
  return [what, ...others.map((c) => `${c.left.length} taken out of ${c.name}`)].join(", ");
}

/**
 * Import. If the classes aren't any more what they were when the plan on
 * screen (`shown`) was made, nothing is done: then it resolves to what they are
 * now, for a new plan. Null: it's done.
 */
export const importStudents = (what: Import, shown: ClassPlan[]): Promise<Classes | null> => inTurn(() => carryOut(what, shown));
async function carryOut(what: Import, shown: ClassPlan[]): Promise<Classes | null> {
  const { dataDir, currentClass, showToast } = app();
  if (!dataDir) return null;
  const now = await loadClasses();
  const plan = planFor(what, now);
  const isOpen = questionsIn(plan) > 0 || plan.some((p) => !p.isOut && p.problem);
  if (isOpen || !isSamePlan(plan, shown)) return now;

  const changes = changesOf(plan, now, what.choices.leaving);
  const before = new Map(changes.map((c) => [c.name, now.students.get(c.name) ?? []]));
  const seating = new Map(await Promise.all(changes.filter((c) => c.left.length > 0).map(async (c) => [c.name, await repo.loadSeating(dataDir, c.name)] as const)));
  const isLeaving = (c: ClassChange, seat: SeatAssignment) => c.left.some((s) => s.id === seat.studentId);
  for (const c of changes) if (c.isNew) folderFinds().startAfresh(repo.classDir(dataDir, c.name));
  await guarded("classes and students", () =>
    repo.allSaved(
      changes.flatMap((c) => {
        const seats = seating.get(c.name) ?? [];
        return [
          ...(c.info ? [repo.saveClassInfo(dataDir, c.info.after)] : []),
          ...(c.isNew || c.added.length + c.changed.length + c.left.length > 0 ? [repo.saveStudents(dataDir, c.name, withChange(before.get(c.name) ?? [], c))] : []),
          // Their marks stay, but nobody else could have their seats.
          ...(seats.some((s) => isLeaving(c, s)) ? [repo.saveSeating(dataDir, c.name, seats.filter((s) => !isLeaving(c, s)))] : []),
        ];
      }),
    ),
  );
  await readAgain();
  // To what was imported, if that's one class. (Before the message: an Undo goes when another class opens.)
  const into = [...new Set(plan.filter((p) => !p.isOut).map((p) => p.info.name))];
  if (into.length === 1 ? into[0] !== currentClass : !currentClass && into.length > 0) await app().openClass(into[0]);
  const done: Done = {
    dataDir,
    what: summary(changes),
    at: new Date(),
    changes,
    before,
    seats: new Map(changes.map((c) => [c.name, (seating.get(c.name) ?? []).filter((s) => isLeaving(c, s))])),
    open: currentClass,
  };
  useLastImport.setState({ done });
  showToast(done.what, { label: "Undo", run: () => void takeBackImport(done) });
  return null;
}

/** A class's details with an import's changes to them taken back, but for what has been changed again since. */
function detailsBack(now: ClassInfo, { info }: ClassChange): ClassInfo {
  const back = { ...now };
  if (info?.before) for (const key of ["year", "subject", "room"] as const) if (now[key] === info.after[key]) back[key] = info.before[key];
  return back;
}

/**
 * Take an import back, whatever has been done since: who came in goes out
 * again, who was taken out comes back, and a class that was made for it goes,
 * unless there's more in it by now.
 */
export const takeBackImport = (done: Done): Promise<void> => inTurn(() => takeBack(done));
async function takeBack({ dataDir, changes, before, seats, open }: Done): Promise<void> {
  // (Another folder can have been opened since, and it can have been taken back already.)
  if (app().dataDir !== dataDir || useLastImport.getState().done?.changes !== changes) return;
  const now = await loadClasses();
  const found = changes.filter((c) => now.students.has(c.name));
  /** New classes, with nothing in them but what was imported. */
  const going: string[] = [];
  const saves = await Promise.all(
    found.map(async (c) => {
      const info = now.classes.find((x) => x.name === c.name)!;
      const students = withoutChange(now.students.get(c.name)!, c, before.get(c.name) ?? []);
      if (c.isNew && students.length === 0 && !info.notes.trim() && (await repo.isOnlyList(dataDir, c.name).catch(() => false))) {
        going.push(c.name);
        return () => [];
      }
      const seated = await repo.loadSeating(dataDir, c.name);
      const next = putBackSeats(seated.filter((s) => !c.added.some((a) => a.id === s.studentId)), seats.get(c.name) ?? []);
      return () => [
        repo.saveStudents(dataDir, c.name, students),
        ...(c.info?.before ? [repo.saveClassInfo(dataDir, detailsBack(info, c))] : []),
        ...(next.length !== seated.length || next.some((s, i) => s !== seated[i]) ? [repo.saveSeating(dataDir, c.name, next)] : []),
      ];
    }),
  );
  await guarded("classes and students", () => repo.allSaved(saves.flatMap((save) => save())));
  useLastImport.setState({ done: null });
  await readAgain();

  const { currentClass } = app();
  if (currentClass && going.includes(currentClass) && open && now.classes.some((c) => c.name === open)) await app().openClass(open);
  if (going.length > 0) {
    const isAway = app().folderStatus?.kind === "copy";
    // Moves folders: done in the data folder itself, not sent file by file.
    if (!isAway) {
      await inDataFolder(async () => {
        for (const name of [...going]) {
          await repo.deleteClass(dataDir, name).then(
            () => going.splice(going.indexOf(name), 1),
            (e) => console.error(`Couldn't remove the class ${name}`, e),
          );
        }
      });
    }
    // One that can't be moved just now stays, without its students.
    if (going.length > 0) await guarded("classes and students", () => repo.allSaved(going.map((name) => repo.saveStudents(dataDir, name, []))));
    await readAgain();
  }
  const lost = changes.filter((c) => !found.includes(c)).map((c) => c.name);
  app().showToast(
    [
      "The import is taken back",
      going.length > 0 && `${joinAnd(going)} ${going.length === 1 ? "is" : "are"} still there, without students`,
      lost.length > 0 && `Not in ${joinAnd(lost)}, which can't be found any more`,
    ]
      .filter(Boolean)
      .join(". "),
  );
}
