import { ReactNode } from "react";
import { isWaiting } from "../../lib/calendarLessons";
import { minutesOf } from "../../lib/dates";
import { shortDate } from "../../lib/format";
import { nextSchoolDay, withDayOn } from "../../lib/schoolDays";
import { Block, classOf, lengthInWords, lessonsOfDay, nowAndNext, periodsOf, roomOf, weekdayName, whenInWords } from "../../lib/timetable";
import { TimetableEntry } from "../../lib/types";
import { useAppPick } from "../../store/appStore";
import { changeTimetable, openLesson } from "../../store/timetable";
import Icon from "../Icon";
import DayChoice from "./DayChoice";
import LessonTitle from "./LessonTitle";

/** What's on at the moment, and the next lesson. The one that the teacher is to go to is in gold, with the button to its Lesson page. */
export default function NowAndNext({ today, time, onEdit }: { today: string; time: string; onEdit: (entry: TimetableEntry) => void }) {
  const { timetable, schoolCalendar: cal, classes } = useAppPick("timetable", "schoolCalendar", "classes");
  const { today: day, now, next } = nowAndNext(today, time, timetable, cal);

  const lesson = (block: Block, isLoud: boolean, when: ReactNode, more = "") => {
    const [entry] = block.lessons;
    return (
      <>
        <h2>
          <LessonTitle entry={entry} />
        </h2>
        <p>{[more, `${block.start}–${block.end}`, periodsOf(block), roomOf(block)].filter(Boolean).join(" · ")}</p>
        {when}
        {classOf(entry, classes) ? (
          <button className={isLoud ? "primary" : ""} onClick={() => void openLesson(entry.className)}>
            <Icon name="school" size={20} /> Open the lesson
          </button>
        ) : (
          (entry.className || isWaiting(entry)) && (
            <button className="text small" onClick={() => onEdit(entry)}>
              Link it to a class
            </button>
          )
        )}
      </>
    );
  };

  /** What's on when there's no lesson. */
  const between = (): ReactNode => {
    if (day.why === "unknown" && cal.terms.length === 0) {
      return (
        <>
          <h2>Which day is it?</h2>
          <p>Say which day of the cycle {weekdayName(today)} is at school, and all the others follow.</p>
          <DayChoice day={null} calendar={cal} label={`The day of the cycle that ${weekdayName(today)} is`} onChange={(n) => void changeTimetable({ calendar: withDayOn(today, n, cal) }, `Today is Day ${n}`)} />
        </>
      );
    }
    if (day.day === null) {
      const back = nextSchoolDay(today, cal);
      return (
        <>
          <h2>{day.name || "The term dates have ended"}</h2>
          {back && (
            <p>
              School is back {whenInWords(back.date, today, shortDate)}: Day {back.day}.
            </p>
          )}
        </>
      );
    }
    const lessons = lessonsOfDay(day.day, timetable);
    if (lessons.length === 0) return <h2>No lessons on Day {day.day}</h2>;
    if (next?.on.date === today) return <h2>{lessons[0].start > time ? `Your day starts at ${next.block.start}` : `Free until ${next.block.start}`}</h2>;
    return <h2>No more lessons today</h2>;
  };

  const left = now ? minutesOf(now.end) - minutesOf(time) : 0;
  const isToday = next?.on.date === today;
  return (
    <div className="tt-now-next">
      <section className={`tt-card ${now ? "gold" : ""}`} aria-label="Now">
        <h3>
          Now
          {now && <span>{lengthInWords(left)} left</span>}
        </h3>
        {now
          ? lesson(
              now,
              true,
              <div className="tt-progress" aria-hidden>
                <span style={{ width: `${(100 * (minutesOf(time) - minutesOf(now.start))) / (minutesOf(now.end) - minutesOf(now.start))}%` }} />
              </div>,
            )
          : between()}
      </section>
      {next && (
        <section className={`tt-card ${now ? "" : "gold"}`} aria-label="Next">
          <h3>
            Next
            <span>{isToday ? `in ${lengthInWords(minutesOf(next.block.start) - minutesOf(time))}` : whenInWords(next.on.date, today, shortDate)}</span>
          </h3>
          {lesson(next.block, !now, null, isToday ? "" : `Day ${next.on.day}`)}
        </section>
      )}
    </div>
  );
}
