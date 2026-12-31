import { useEffect } from "react";
import { create } from "zustand";
import { Layout, Listed, ReadTables, joined, readTables, studentsIn } from "../../lib/classList";
import { Choices, Classes, ListChoice, NO_CHOICES } from "../../lib/importPlan";
import { ListFileError, readListFile, rowsOfText } from "../../lib/listFile";
import { fullKey } from "../../lib/names";
import { useApp, useAppPick } from "../../store/appStore";
import { loadClasses } from "../../store/importStudents";

/** Where the teacher came to the page from, for its way back. */
interface Origin {
  name: string;
  go: () => void;
}

interface ImportPage {
  origin: Origin;
  /** The class that it was opened for. */
  openClass: string | null;
  /** What's in the box to paste or type in. */
  text: string;
  isReading: boolean;
  /** Files that can't be used, and why. */
  refused: Array<{ file: string; why: string }>;
  /** The list, once it's been read. */
  list: (ReadTables & { name: string }) | null;
  now: Classes;
  choices: Choices;
  /** The class on screen (`FoundClass.key`). */
  shown: string;
}

const HOME: Origin = { name: "Home", go: () => useApp.getState().setView("home") };
const NOTHING_READ = { isReading: false, refused: [], list: null, choices: NO_CHOICES, shown: "" };

/** The Import page. It's kept as it is until the import is done or cancelled, whichever page is opened meanwhile. */
export const useImportPage = create<ImportPage>(() => ({ ...NOTHING_READ, origin: HOME, openClass: null, text: "", now: { classes: [], students: new Map() } }));
const { getState: page, setState: set } = useImportPage;

/** Open the page to import students, into the class `openClass` as far as the list doesn't say otherwise. */
export function openImportPage(origin: Origin = HOME, openClass: string | null = null): void {
  set({ origin, ...(openClass !== page().openClass && { ...NOTHING_READ, openClass }) });
  useApp.getState().setView("import");
}

/** Back to where it was opened. */
export const leaveImportPage = () => page().origin.go();

/** The same, with nothing left on the page. */
export function closeImportPage(): void {
  set({ ...NOTHING_READ, text: "" });
  leaveImportPage();
}

export const startAgain = () => set(NOTHING_READ);

/** Keeps the classes on the page as they are in the files, while it's open. */
export function useClassesNow(): void {
  const { dataDir, classes, students } = useAppPick("dataDir", "classes", "students");
  useEffect(() => {
    let isLatest = true;
    loadClasses().then(
      (now) => isLatest && set({ now }),
      (e) => console.warn("Couldn't read the classes", e),
    );
    return () => {
      isLatest = false;
    };
  }, [dataDir, classes, students]);
}

// ---------- reading a list ----------

/** The names and ids of the students who are here already: they help to tell a first name from a surname. */
function knownIn({ students }: Classes): [names: Set<string>, ids: Set<string>] {
  const all = [...students.values()].flat();
  return [new Set(all.map((s) => fullKey({ last: s.lastName, first: s.firstName }))), new Set(all.map((s) => s.id))];
}

export const readText = (text: string, now: Classes): ReadTables => readTables([{ name: "", rows: rowsOfText(text) }], "", ...knownIn(now));

let turn = 0;

/** Read a list, and show what's in it. */
async function take(name: string, read: (now: Classes) => Promise<{ list: ReadTables | null; refused: ImportPage["refused"] }>): Promise<void> {
  const mine = ++turn;
  set({ isReading: true, refused: [] });
  try {
    const now = await loadClasses();
    const { list, refused } = await read(now);
    // (Another one was chosen meanwhile.)
    if (mine !== turn) return;
    set({ refused });
    if (!list) return;
    set({ list: { ...list, name }, now, choices: NO_CHOICES, shown: "" });
    // The names were just asked for: the page doesn't cover them until it's left.
    const { view, revealSensitive } = useApp.getState();
    if (view === "import") revealSensitive();
  } catch (e) {
    console.error("Couldn't read the classes", e);
    if (mine === turn) set({ refused: [{ file: name, why: "Your classes can't be read just now. Try again in a moment." }] });
  } finally {
    if (mine === turn) set({ isReading: false });
  }
}

export const takeText = () => take("Your list", async (now) => ({ list: readText(page().text, now), refused: [] }));

export const takeFiles = (files: File[]) =>
  take(files.length === 1 ? files[0].name : `${files.length} files`, async (now) => {
    const known = knownIn(now);
    const lists: Array<{ name: string; read: ReadTables }> = [];
    const refused: ImportPage["refused"] = [];
    for (const file of files) {
      try {
        const read = readTables(await readListFile(file), file.name, ...known);
        if (studentsIn(read).classes.length === 0) throw new ListFileError("No names were found in it.");
        lists.push({ name: file.name, read });
      } catch (e) {
        if (!(e instanceof ListFileError)) console.error(`Couldn't read ${file.name}`, e);
        refused.push({ file: file.name, why: e instanceof ListFileError ? e.message : "It can't be read. Copy the list and paste it here." });
      }
    }
    return { list: lists.length > 0 ? joined(lists) : null, refused };
  });

/** Say what the columns of a table hold. */
export const setLayout = (index: number, patch: Partial<Layout>) =>
  set(({ list }) => ({ list: list && { ...list, layouts: list.layouts.map((l, i) => (i === index ? { ...l, ...patch } : l)) } }));

// ---------- what the teacher settles ----------

const choose = (patch: (now: Choices) => Partial<Choices>) => set(({ choices }) => ({ choices: { ...choices, ...patch(choices) } }));

export const chooseForClass = (key: string, patch: ListChoice) => choose(({ lists }) => ({ lists: { ...lists, [key]: { ...lists[key], ...patch } } }));
export const setWithYear = (withYear: boolean) => choose(() => ({ withYear }));
export const putRight = (key: string, patch: Partial<Listed>) => choose(({ lines }) => ({ lines: { ...lines, [key]: { ...lines[key], ...patch } } }));

/** Say who some students on the list are: somebody in the class, somebody new (""), or not yet (null). */
export const sayWho = (answers: Record<string, string | null>) =>
  choose(({ who }) => ({ who: Object.fromEntries(Object.entries({ ...who, ...answers }).filter((a): a is [string, string] => a[1] !== null)) }));

export const tick = (what: "skipped" | "renamed" | "strangers" | "leaving", keys: string[], isOn: boolean) =>
  choose((now) => {
    const next = new Set(now[what]);
    for (const key of keys) if (isOn) next.add(key);
    else next.delete(key);
    return { [what]: next };
  });
