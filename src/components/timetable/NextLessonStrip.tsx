import { shortDate } from "../../lib/format";
import { Block, classOf, nowAndNext, roomOf, weekdayName, whenInWords } from "../../lib/timetable";
import { useSchoolClock } from "../../hooks/useSchoolClock";
import { useAppPick } from "../../store/appStore";
import { openLesson } from "../../store/timetable";
import Icon from "../Icon";
import LessonTitle from "./LessonTitle";

/** At the top of Home, once there's a timetable: the day of the cycle, what's on and what's next, and the way to that lesson. */
export default function NextLessonStrip() {
  const { timetable, schoolCalendar, classes, setView } = useAppPick("timetable", "schoolCalendar", "classes", "setView");
  const { today: date, time } = useSchoolClock();
  if (timetable.length === 0) return null;

  const { today, now, next } = nowAndNext(date, time, timetable, schoolCalendar);
  const goesTo = now ?? next?.block;
  const cls = goesTo && classOf(goesTo.lessons[0], classes);
  const lesson = (block: Block, when: string) => (
    <span className="tt-strip-lesson">
      <b>
        <LessonTitle entry={block.lessons[0]} />
      </b>
      <small>{[when, roomOf(block)].filter(Boolean).join(" · ")}</small>
    </span>
  );
  return (
    <section className="tt-strip" aria-label="Your timetable today">
      <button className="tt-strip-day" title="Open the timetable (Alt+0)" onClick={() => setView("timetable")}>
        <Icon name="calendar_month" size={24} />
        <span>
          <b>{today.day !== null ? `Day ${today.day}` : today.name || "Timetable"}</b>
          <small>{`${weekdayName(date)} ${shortDate(date)}`}</small>
        </span>
      </button>
      {now && (
        <>
          <span className="tt-strip-label gold">Now</span>
          {lesson(now, `until ${now.end}`)}
        </>
      )}
      {next && (
        <>
          <span className={`tt-strip-label ${now ? "" : "gold"}`}>Next</span>
          {lesson(next.block, next.on.date === date ? `at ${next.block.start}` : `${whenInWords(next.on.date, date, shortDate)} at ${next.block.start}, Day ${next.on.day}`)}
        </>
      )}
      <span className="spacer" />
      {cls ? (
        <button className="primary" onClick={() => void openLesson(cls.name)}>
          <Icon name="school" size={18} /> Open the lesson
        </button>
      ) : (
        <button onClick={() => setView("timetable")}>Open the timetable</button>
      )}
    </section>
  );
}
