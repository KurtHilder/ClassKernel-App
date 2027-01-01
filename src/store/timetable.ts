// What the timetable's pages do: go from a lesson to its class, and change the
// timetable or the school's calendar with a way back.

import { inOrder } from "../lib/schoolDays";
import { inTimeOrder } from "../lib/timetable";
import { SchoolCalendar, TimetableEntry } from "../lib/types";
import { takeBackRows } from "../lib/undo";
import { useApp } from "./appStore";

/** Open a class on its Lesson page. */
export async function openLesson(className: string): Promise<void> {
  const { currentClass, openClass, setView } = useApp.getState();
  // (The open class is in memory already.)
  if (className !== currentClass) await openClass(className);
  // One that couldn't be opened says so, and the timetable stays.
  if (useApp.getState().currentClass === className) setView("lesson");
}

interface Change {
  timetable?: TimetableEntry[];
  calendar?: SchoolCalendar;
}

async function save({ timetable, calendar }: Change): Promise<void> {
  const { setTimetable, setSchoolCalendar } = useApp.getState();
  if (calendar) await setSchoolCalendar(calendar);
  if (timetable) await setTimetable(timetable);
}

/** Save a change and say so, with Undo. What has changed since stays as it is then. */
export async function changeTimetable(made: Change, message: string): Promise<void> {
  const { timetable, schoolCalendar: before, dataDir, showToast } = useApp.getState();
  await save(made);
  const takeBack = () => {
    const app = useApp.getState();
    if (app.dataDir !== dataDir) return;
    const now = app.schoolCalendar;
    const back = made.calendar;
    const was = <K extends "cycleDays" | "cycleKind" | "publicHolidays">(what: K) => (now[what] === back![what] ? before[what] : now[what]);
    void save({
      timetable: made.timetable && inTimeOrder(takeBackRows(app.timetable, made.timetable, timetable)),
      calendar: back && {
        cycleDays: was("cycleDays"),
        cycleKind: was("cycleKind"),
        publicHolidays: was("publicHolidays"),
        terms: inOrder(takeBackRows(now.terms, back.terms, before.terms)),
        daysOff: takeBackRows(now.daysOff, back.daysOff, before.daysOff).sort((a, b) => a.from.localeCompare(b.from)),
      },
    });
  };
  showToast(message, { label: "Undo", run: takeBack });
}
