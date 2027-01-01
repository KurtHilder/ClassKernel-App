import { useState } from "react";
import { lastDayOf, isMakeshift } from "../../lib/schoolDays";
import { shortDate } from "../../lib/format";
import { TimetableEntry } from "../../lib/types";
import { useSchoolClock } from "../../hooks/useSchoolClock";
import { useApp, useAppPick } from "../../store/appStore";
import EmptyState from "../EmptyState";
import Icon from "../Icon";
import Segmented from "../Segmented";
import { openSettingPage, openSettings } from "../settings/state";
import CalendarPage from "./CalendarPage";
import CycleGrid from "./CycleGrid";
import DayList from "./DayList";
import LessonDialog, { newLesson } from "./LessonDialog";
import LooseLessons from "./LooseLessons";
import NowAndNext from "./NowAndNext";
import { openCalendarPage, useCalendarPage } from "./state";

const addTermDates = () => openSettingPage("terms", { name: "Timetable", go: () => useApp.getState().setView("timetable") });

/** Timetable: what's on now and what's next, the lessons of a day, and the whole cycle. */
export default function TimetableView() {
  const isReading = useCalendarPage((s) => s.isOpen);
  return isReading ? <CalendarPage /> : <Timetable />;
}

function Timetable() {
  const { timetable, schoolCalendar: cal } = useAppPick("timetable", "schoolCalendar");
  const { today, time } = useSchoolClock();
  const [shows, setShows] = useState<"day" | "cycle">("day");
  const [edited, setEdited] = useState<TimetableEntry | null>(null);

  if (timetable.length === 0 && shows === "day") {
    return (
      <EmptyState icon="calendar_month" title="Your timetable isn't here yet">
        Read it from your calendar (an .ics file from Adam, Outlook or Google), or type it in. Then you see here what&rsquo;s on now and what&rsquo;s
        next, and one click takes you to that class&rsquo;s lesson.
        <span className="tt-start">
          <button className="primary" onClick={() => openCalendarPage()}>
            <Icon name="event" size={20} /> Read it from a calendar
          </button>
          <button onClick={() => setShows("cycle")}>
            <Icon name="edit" size={20} /> Type it yourself
          </button>
        </span>
      </EmptyState>
    );
  }

  const until = lastDayOf(cal);
  return (
    <div className="tt-page">
      <div className="view-header">
        <Segmented
          label="What to show"
          value={shows}
          onChange={setShows}
          options={[
            { value: "day", label: "Day", icon: "event" },
            { value: "cycle", label: "Whole cycle", icon: "calendar_month" },
          ]}
        />
        <div className="spacer" />
        <button onClick={() => openCalendarPage()}>
          <Icon name="event" size={18} /> Read a calendar
        </button>
        <button onClick={() => openSettings("timetable")}>
          <Icon name="tune" size={18} /> Cycle and term dates
        </button>
      </div>

      <LooseLessons today={today} />
      {/* Until there are term dates, the count goes straight through the holidays. */}
      {cal.terms.length > 0 && cal.terms.every(isMakeshift) && (
        <div className="import-note">
          <Icon name="info" size={20} />
          <span>There are no term dates yet, so the days are counted right through the school holidays.</span>
          <button className="small" onClick={addTermDates}>
            Add the term dates
          </button>
        </div>
      )}
      {until && until < today && (
        <div className="import-note warn" role="status">
          <Icon name="event_busy" size={20} />
          <span>The last term that has dates ended on {shortDate(until)}. Add the next ones, and the timetable goes on.</span>
          <button className="small" onClick={addTermDates}>
            Add the term dates
          </button>
        </div>
      )}

      {shows === "day" ? (
        <div className="tt-day">
          <NowAndNext today={today} time={time} onEdit={setEdited} />
          <DayList today={today} time={time} onEdit={setEdited} />
        </div>
      ) : (
        <>
          <p className="muted tt-hint">
            Press a lesson to change it, or <b>+</b> under a day to add one.
          </p>
          <CycleGrid timetable={timetable} calendar={cal} today={today} time={time} onLesson={setEdited} onAdd={(day) => setEdited(newLesson(day))} />
        </>
      )}
      {edited && <LessonDialog entry={edited} onClose={() => setEdited(null)} />}
    </div>
  );
}
