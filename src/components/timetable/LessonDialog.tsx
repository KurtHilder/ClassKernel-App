import { useState } from "react";
import { linkLessons } from "../../lib/calendarLessons";
import { nextSchoolDay, schoolDay, weekdayOfDay } from "../../lib/schoolDays";
import { clashWith, inTimeOrder, lessonName, lessonProblem, usualTimes } from "../../lib/timetable";
import { TimetableEntry } from "../../lib/types";
import { dateInZone } from "../../lib/time";
import { useAppPick } from "../../store/appStore";
import { changeTimetable } from "../../store/timetable";
import Icon from "../Icon";
import Modal from "../Modal";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

export const newLesson = (day: number): TimetableEntry => ({ day, start: "", end: "", className: "", name: "", room: "", period: "", calendarTitle: "" });

/** Change a lesson of the timetable, or add one. (`entry` is added if it isn't in the timetable.) */
export default function LessonDialog({ entry, onClose }: { entry: TimetableEntry; onClose: () => void }) {
  const { timetable, schoolCalendar: cal, classes } = useAppPick("timetable", "schoolCalendar", "classes");
  const isNew = !timetable.includes(entry);
  const inUse = classes.filter((c) => !c.archived);
  const [now, setNow] = useState(entry);
  // (A class that was archived, or is no longer there, is still in the menu, or it would seem to be another.)
  const isGone = now.className !== "" && !inUse.some((c) => c.name === now.className);
  // A lesson of no class has a name of its own.
  const [isOther, setOther] = useState(!isNew && !entry.className);
  // Given a class, the others of its name can go with it.
  const alike = entry.name && now.className ? timetable.filter((e) => e !== entry && !e.className && e.name === entry.name).length : 0;
  const [isForAll, setForAll] = useState(true);
  const [problem, setProblem] = useState("");
  const change = (patch: Partial<TimetableEntry>) => {
    setNow({ ...now, ...patch });
    setProblem("");
  };

  const others = timetable.filter((e) => e !== entry);
  const clash = clashWith(now, others);
  const today = dateInZone(new Date());
  const term = schoolDay(today, cal).term ?? nextSchoolDay(today, cal)?.term ?? null;
  const times = usualTimes(timetable);

  const save = () => {
    const wrong = !isOther && !now.className ? "Choose the class." : lessonProblem(now);
    if (wrong) return setProblem(wrong);
    onClose();
    const saved = { ...now, name: now.className ? "" : now.name.trim(), room: now.room.trim(), period: now.period.trim() };
    if (alike > 0 && isForAll) {
      const all = linkLessons(others, new Map([[entry.name, now.className]]));
      return void changeTimetable({ timetable: inTimeOrder([...all, saved]) }, `${entry.name} is ${now.className} now, in all ${alike + 1} lessons`);
    }
    void changeTimetable({ timetable: inTimeOrder([...others, saved]) }, `${lessonName(saved)} on Day ${saved.day}: ${isNew ? "added" : "changed"}`);
  };
  const remove = () => {
    onClose();
    void changeTimetable({ timetable: others }, `${lessonName(entry)} on Day ${entry.day}: removed`);
  };

  return (
    <Modal title={isNew ? "Add a lesson" : "Change a lesson"} onClose={onClose} className="tt-dialog">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="form-grid">
          <label htmlFor="tt-class">Class</label>
          <select
            id="tt-class"
            autoFocus
            value={isOther ? "other" : now.className ? `class ${now.className}` : ""}
            onChange={(e) => {
              const value = e.target.value;
              setOther(value === "other");
              const className = value === "other" ? "" : value.slice(6);
              // The class's own room, until another one is typed.
              change({ className, room: now.room || (classes.find((c) => c.name === className)?.room ?? "") });
            }}
          >
            {!isOther && !now.className && (
              <option value="" disabled>
                Choose the class
              </option>
            )}
            {isGone && <option value={`class ${now.className}`}>{now.className} (not in use)</option>}
            {inUse.map((c) => (
              <option key={c.name} value={`class ${c.name}`}>
                {c.name}
              </option>
            ))}
            <option value="other">Something else, without a class</option>
          </select>
          {isOther && (
            <>
              <label htmlFor="tt-name">What it is</label>
              <input id="tt-name" value={now.name} placeholder="e.g. Break duty" onChange={(e) => change({ name: e.target.value })} />
            </>
          )}
          {alike > 0 && (
            <>
              <span />
              <label className="import-tick">
                <input type="checkbox" checked={isForAll} onChange={(e) => setForAll(e.target.checked)} />
                {alike === 1 ? `The other lesson called ${entry.name} too` : `The other ${alike} lessons called ${entry.name} too`}
              </label>
            </>
          )}
          <label htmlFor="tt-day">Day</label>
          <select id="tt-day" value={now.day} onChange={(e) => change({ day: Number(e.target.value) })}>
            {Array.from({ length: Math.max(cal.cycleDays, now.day) }, (_, i) => {
              const weekday = weekdayOfDay(i + 1, term, cal);
              return (
                <option key={i} value={i + 1}>
                  Day {i + 1}
                  {weekday !== null && ` (${WEEKDAYS[weekday]})`}
                </option>
              );
            })}
          </select>
          <label htmlFor="tt-start">Time</label>
          <div className="tt-times">
            <div className="row">
              <input id="tt-start" type="time" aria-label="Starts at" value={now.start} onChange={(e) => change({ start: e.target.value })} />
              to
              <input type="time" aria-label="Ends at" value={now.end} onChange={(e) => change({ end: e.target.value })} />
            </div>
            {times.length > 0 && (
              <div className="tt-usual" role="group" aria-label="Times that other lessons have">
                {times.map((t) => (
                  <button
                    key={`${t.start} ${t.end}`}
                    type="button"
                    className="small"
                    aria-pressed={t.start === now.start && t.end === now.end}
                    onClick={() => change({ start: t.start, end: t.end, period: t.period || now.period })}
                  >
                    {t.period && <b>{/^\d/.test(t.period) ? `P${t.period}` : t.period}</b>} {t.start}–{t.end}
                  </button>
                ))}
              </div>
            )}
          </div>
          <label htmlFor="tt-period">Period</label>
          <input id="tt-period" value={now.period} placeholder="e.g. 3" onChange={(e) => change({ period: e.target.value })} />
          <label htmlFor="tt-room">Room</label>
          <input id="tt-room" value={now.room} onChange={(e) => change({ room: e.target.value })} />
        </div>
        {clash && (
          <p className="import-note">
            <Icon name="info" size={20} />
            <span>
              {lessonName(clash)} is at that time too ({clash.start}–{clash.end}).
            </span>
          </p>
        )}
        {problem && (
          <p className="import-note warn" role="alert">
            <Icon name="warning" size={20} />
            <span>{problem}</span>
          </p>
        )}
        <div className="actions">
          {!isNew && (
            <button type="button" className="text danger tt-remove" onClick={remove}>
              <Icon name="delete" size={20} /> Remove
            </button>
          )}
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary">
            {isNew ? "Add" : "Save"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
