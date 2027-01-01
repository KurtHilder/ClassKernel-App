import { CSSProperties } from "react";
import { minutesOf, timeOf, weekdayOf } from "../../lib/dates";
import { keepsToWeek, nextSchoolDay, schoolDay, weekdayOfDay } from "../../lib/schoolDays";
import { classOf, hasTimes, lessonName, lessonsOfDay, sideBySide } from "../../lib/timetable";
import { SchoolCalendar, TimetableEntry } from "../../lib/types";
import { useApp } from "../../store/appStore";
import Icon from "../Icon";

const SHORT_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

/** The days of the cycle, as they stand side by side: in weeks of five, or all of them if there are no more than eight. */
function weeksOf(cycleDays: number): number[][] {
  const days = Array.from({ length: cycleDays }, (_, i) => i + 1);
  return cycleDays <= 8 ? [days] : Array.from({ length: Math.ceil(cycleDays / 5) }, (_, w) => days.slice(w * 5, w * 5 + 5));
}

/** The whole cycle: a column for each day, with its lessons by the clock. Without `onLesson`, it's only to look at. */
export default function CycleGrid({
  timetable,
  calendar: cal,
  today,
  time,
  onLesson,
  onAdd,
}: {
  timetable: TimetableEntry[];
  calendar: SchoolCalendar;
  today: string;
  time: string;
  onLesson?: (entry: TimetableEntry) => void;
  onAdd?: (day: number) => void;
}) {
  const classes = useApp((s) => s.classes);
  const now = schoolDay(today, cal);
  // (In the holidays, the days of the week are as they'll be in the next term.)
  const term = now.term ?? nextSchoolDay(today, cal)?.term ?? null;

  // From 8 to 2, and as much more as there are lessons.
  const timed = timetable.filter(hasTimes);
  const from = Math.floor(Math.min(8 * 60, ...timed.map((e) => minutesOf(e.start))) / 30) * 30;
  const to = Math.ceil(Math.max(14 * 60, ...timed.map((e) => minutesOf(e.end))) / 30) * 30;
  const at = (minutes: number) => `${(100 * (minutes - from)) / (to - from)}%`;
  const hours = Array.from({ length: Math.floor(to / 60) - Math.ceil(from / 60) + 1 }, (_, i) => Math.ceil(from / 60) * 60 + i * 60).filter((h) => h < to);

  const lesson = ({ entry: e, place, of }: ReturnType<typeof sideBySide>[number]) => {
    const cls = classOf(e, classes);
    const isNow = e.day === now.day && e.start <= time && time < e.end;
    const name = lessonName(e);
    const all = [isNow && "Now", name, `${e.start}–${e.end}`, e.period && (/^\d/.test(e.period) ? `period ${e.period}` : e.period), e.room].filter(Boolean).join(", ");
    const style: CSSProperties = { top: at(minutesOf(e.start)), height: at(from + minutesOf(e.end) - minutesOf(e.start)), left: `${(100 * place) / of}%`, width: `${100 / of}%` };
    const text = (
      <>
        <b>{name}</b>
        <small>{[e.start, e.room].filter(Boolean).join(" · ")}</small>
      </>
    );
    return (
      <div key={`${e.start} ${e.end} ${name}`} className={`tt-block ${cls ? "" : "other"} ${isNow ? "now" : ""}`} style={cls?.color ? ({ ...style, "--class-colour": cls.color } as CSSProperties) : style}>
        {onLesson ? (
          <button title={all} aria-label={`${all}: change it`} onClick={() => onLesson(e)}>
            {text}
          </button>
        ) : (
          <span title={all}>{text}</span>
        )}
      </div>
    );
  };

  return (
    <div className="tt-weeks" style={{ "--tt-minutes": to - from } as CSSProperties}>
      {weeksOf(cal.cycleDays).map((days) => (
        <div key={days[0]} className="tt-week" style={{ "--tt-days": days.length } as CSSProperties}>
          <span />
          {days.map((day) => {
            const weekday = weekdayOfDay(day, term, cal);
            const isToday = day === now.day;
            return (
              <h3 key={day} className={isToday ? "today" : ""}>
                Day {day}
                {(isToday || weekday !== null) && <small>{isToday ? `${SHORT_DAYS[weekdayOf(today)]}, today` : SHORT_DAYS[weekday!]}</small>}
              </h3>
            );
          })}
          <div className="tt-hours" aria-hidden>
            {hours.map((h) => (
              <span key={h} style={{ top: at(h) }}>
                {timeOf(h)}
              </span>
            ))}
          </div>
          {days.map((day) => (
            <div key={day} className={`tt-column ${day === now.day ? "today" : ""}`} role="group" aria-label={`Day ${day}`}>
              {hours.map((h) => (
                <i key={h} style={{ top: at(h) }} />
              ))}
              {sideBySide(lessonsOfDay(day, timetable)).map(lesson)}
              {day === now.day && minutesOf(time) >= from && minutesOf(time) < to && <em style={{ top: at(minutesOf(time)) }} />}
            </div>
          ))}
          {onAdd && (
            <>
              <span />
              {days.map((day) => (
                <button key={day} className="small text tt-add" aria-label={`Add a lesson on Day ${day}`} title={`Add a lesson on Day ${day}`} onClick={() => onAdd(day)}>
                  <Icon name="add" size={18} />
                </button>
              ))}
            </>
          )}
        </div>
      ))}
      {keepsToWeek(cal) && !term && <p className="muted">Say under &ldquo;Day&rdquo; which day of the cycle today is, and the days of the week are here too.</p>}
    </div>
  );
}
