import { CSSProperties, Fragment, useState } from "react";
import { minutesOf } from "../../lib/dates";
import { shortDate } from "../../lib/format";
import { nextSchoolDay, schoolDay, stepDay, withDayOn } from "../../lib/schoolDays";
import { classOf, lengthInWords, lessonName, lessonsOfDay, weekdayName, whenInWords } from "../../lib/timetable";
import { TimetableEntry } from "../../lib/types";
import { useAppPick } from "../../store/appStore";
import { changeTimetable, openLesson } from "../../store/timetable";
import Icon from "../Icon";
import Popover from "../Popover";
import DayChoice from "./DayChoice";

/** The lessons of a date: today's, or the next school day's if there's no school today, until another one is chosen. Each goes to its class's Lesson page. */
export default function DayList({ today, time, onEdit }: { today: string; time: string; onEdit: (entry: TimetableEntry) => void }) {
  const { timetable, schoolCalendar: cal, classes } = useAppPick("timetable", "schoolCalendar", "classes");
  const [chosen, setChosen] = useState<string | null>(null);
  const first = schoolDay(today, cal).day !== null ? today : (nextSchoolDay(today, cal)?.date ?? today);
  const date = chosen ?? first;
  const day = schoolDay(date, cal);
  const lessons = lessonsOfDay(day.day, timetable);
  const name = `${weekdayName(date)} ${shortDate(date)}`;
  const go = (to: string) => setChosen(to === first ? null : to);
  const back = day.day === null && nextSchoolDay(date, cal);

  const row = (e: TimetableEntry) => {
    const cls = classOf(e, classes);
    const isNow = date === today && e.start <= time && time < e.end;
    const detail = [cls?.subject, e.room, e.period && (/^\d/.test(e.period) ? `Period ${e.period}` : e.period)].filter(Boolean).join(" · ");
    const text = (
      <>
        <span className="tt-time">
          {e.start}
          <small>{e.end}</small>
        </span>
        <span className="tt-what">
          <b>{lessonName(e)}</b>
          {detail && <small>{detail}</small>}
        </span>
      </>
    );
    return (
      <li
        className={`tt-lesson ${isNow ? "now" : ""} ${date < today || (date === today && e.end <= time) ? "past" : ""}`}
        style={cls?.color ? ({ "--class-colour": cls.color } as CSSProperties) : undefined}
      >
        {cls ? (
          <button className="tt-open" title={`Open the Lesson page of ${cls.name}`} onClick={() => void openLesson(cls.name)}>
            {text}
            <span className="tt-go">
              {isNow ? "Now" : "Lesson"} <Icon name="chevron_right" size={20} />
            </span>
          </button>
        ) : (
          <div className="tt-open">
            {text}
            {isNow && <span className="tt-go">Now</span>}
          </div>
        )}
        <button className="icon-btn" title="Change this lesson" aria-label={`Change ${lessonName(e)} at ${e.start}`} onClick={() => onEdit(e)}>
          <Icon name="edit" size={18} />
        </button>
      </li>
    );
  };

  return (
    <section className="panel tt-list" aria-label={name}>
      <header>
        <button className="icon-btn" aria-label="The day before" title="The day before" onClick={() => go(stepDay(date, -1, cal))}>
          <Icon name="chevron_left" />
        </button>
        <button className="icon-btn" aria-label="The next day" title="The next day" onClick={() => go(stepDay(date, 1, cal))}>
          <Icon name="chevron_right" />
        </button>
        <h2>{name}</h2>
        {day.day !== null && (
          <Popover label={`Day ${day.day}`} title="Does the school have another number for it?" buttonClassName="tonal small" panelClassName="tt-number">
            {(close) => (
              <>
                <label className="popover-label">What does the school call this day?</label>
                <DayChoice
                  day={day.day}
                  calendar={cal}
                  label={`The day of the cycle that ${name} is`}
                  onChange={(n) => {
                    close();
                    void changeTimetable({ calendar: withDayOn(date, n, cal) }, `${name} is Day ${n}`);
                  }}
                />
                <p className="muted">{day.term?.name ? `The other days of ${day.term.name} go along with it.` : "The other days go along with it."}</p>
              </>
            )}
          </Popover>
        )}
        {day.term?.name && <span className="muted">{day.term.name}</span>}
        <div className="spacer" />
        {date !== first && (
          <button className="text small" onClick={() => setChosen(null)}>
            {first === today ? "Today" : "Next school day"}
          </button>
        )}
      </header>
      {day.day === null ? (
        <p className="tt-none">
          <Icon name="event_busy" size={32} />
          <b>{day.name || "It isn't known yet which day of the cycle this is"}</b>
          {back && `School is back ${whenInWords(back.date, today, shortDate)}: Day ${back.day}.`}
        </p>
      ) : lessons.length === 0 ? (
        <p className="tt-none">
          <Icon name="event" size={32} />
          <b>No lessons on Day {day.day}</b>
        </p>
      ) : (
        <ul>
          {lessons.map((e, i) => {
            const gap = i > 0 ? minutesOf(e.start) - minutesOf(lessons[i - 1].end) : 0;
            return (
              <Fragment key={`${e.start} ${e.end} ${lessonName(e)}`}>
                {gap >= 10 && <li className="tt-gap">{lengthInWords(gap)}</li>}
                {row(e)}
              </Fragment>
            );
          })}
        </ul>
      )}
    </section>
  );
}
