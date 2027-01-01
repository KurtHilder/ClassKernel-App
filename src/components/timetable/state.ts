import { create } from "zustand";
import { CalendarChoices, NO_CALENDAR_CHOICES } from "../../lib/calendarPlan";
import { readCalendarFile } from "../../lib/calendarFile";
import { addDays } from "../../lib/dates";
import { CalendarEvent } from "../../lib/ics";
import { ListFileError } from "../../lib/listFile";
import { currentTimeZone, dateInZone } from "../../lib/time";
import { useApp } from "../../store/appStore";

interface CalendarPage {
  isOpen: boolean;
  /** Back to another page than the timetable, if the teacher came from there. */
  goBack: (() => void) | null;
  isReading: boolean;
  /** Files that can't be used, and why. */
  refused: Array<{ file: string; why: string }>;
  /** What's in the calendars. It's only kept until the page is closed, and nowhere but here: there may be anything in them. */
  files: Array<{ name: string; events: CalendarEvent[] }>;
  choices: CalendarChoices;
}

const NOTHING_READ = { isReading: false, refused: [], files: [], choices: NO_CALENDAR_CHOICES };

/** The page that reads a calendar, a part of the Timetable page. It's kept until it's done or cancelled, whichever page is opened meanwhile. */
export const useCalendarPage = create<CalendarPage>(() => ({ ...NOTHING_READ, isOpen: false, goBack: null }));
const { getState: page, setState: set } = useCalendarPage;

export function openCalendarPage(goBack: CalendarPage["goBack"] = null): void {
  set({ isOpen: true, goBack });
  useApp.getState().setView("timetable");
}

/** Back to where it was opened, with nothing of the calendars kept. */
export function closeCalendarPage(): void {
  const { goBack } = page();
  set({ ...NOTHING_READ, isOpen: false, goBack: null });
  goBack?.();
}

let turn = 0;

/** Read calendar files, along with those that were read already. */
export async function takeCalendars(files: File[]): Promise<void> {
  const mine = ++turn;
  set({ isReading: true, refused: [] });
  const today = dateInZone(new Date());
  // From the term before this one to the end of next year's first.
  const when = { from: addDays(today, -200), to: addDays(today, 400), zone: currentTimeZone() };
  const read: CalendarPage["files"] = [];
  const refused: CalendarPage["refused"] = [];
  for (const file of files) {
    try {
      const { events } = await readCalendarFile(file, when);
      if (events.length === 0) throw new ListFileError("There's nothing in it for this year. It may be an old calendar, or an empty one.");
      read.push({ name: file.name, events });
    } catch (e) {
      if (!(e instanceof ListFileError)) console.error(`Couldn't read ${file.name}`, e);
      refused.push({ file: file.name, why: e instanceof ListFileError ? e.message : "It can't be read. Save the calendar again, and try once more." });
    }
  }
  // (Others were chosen meanwhile, or the page was closed.)
  if (mine !== turn || !page().isOpen) return;
  set({ isReading: false, refused, files: [...page().files.filter((f) => !read.some((r) => r.name === f.name)), ...read] });
}

export const settle = (patch: (now: CalendarChoices) => Partial<CalendarChoices>) => set(({ choices }) => ({ choices: { ...choices, ...patch(choices) } }));
