import { useState } from "react";
import { useSchoolClock } from "../../hooks/useSchoolClock";
import { weekdayOf } from "../../lib/dates";
import { shortDate } from "../../lib/format";
import { publicHolidays } from "../../lib/publicHolidays";
import { MAX_CYCLE_DAYS, everyMonday, keepsToWeek } from "../../lib/schoolDays";
import { weekdayName } from "../../lib/timetable";
import { SchoolCalendar } from "../../lib/types";
import { useApp, useAppPick } from "../../store/appStore";
import Icon from "../Icon";
import { CATALOGUE } from "./catalogue";
import { ChoiceRow, PageRow, SwitchRow } from "./Row";

const save = (patch: Partial<SchoolCalendar>) => void useApp.getState().setSchoolCalendar({ ...useApp.getState().schoolCalendar, ...patch });

export function CycleRow() {
  const { schoolCalendar: cal, timetable } = useAppPick("schoolCalendar", "timetable");
  const beyond = timetable.filter((e) => e.day > cal.cycleDays).length;
  return (
    <ChoiceRow
      id="cycle"
      value={cal.cycleDays}
      options={Array.from({ length: MAX_CYCLE_DAYS - 1 }, (_, i) => [i + 2, `${i + 2} days`] as const)}
      onChange={(cycleDays) => save({ cycleDays, terms: cal.terms.map((t) => ({ ...t, day: ((t.day - 1) % cycleDays) + 1 })) })}
      note={
        beyond > 0 && (
          <p className="import-note warn">
            <Icon name="warning" size={20} />
            <span>
              {beyond === 1 ? "1 lesson is" : `${beyond} lessons are`} on a day after Day {cal.cycleDays}. {beyond === 1 ? "It's" : "They're"} kept, but the
              timetable doesn&rsquo;t show {beyond === 1 ? "it" : "them"}.
            </span>
          </p>
        )
      }
    />
  );
}

export function DayOffRow() {
  const { schoolCalendar: cal } = useAppPick("schoolCalendar");
  return (
    <ChoiceRow
      id="dayOff"
      value={cal.cycleKind}
      onChange={(cycleKind) => save({ cycleKind })}
      line={
        cal.cycleKind === "on"
          ? "The count waits for it, so the days move along the week."
          : keepsToWeek(cal)
            ? `It takes its own day with it: ${everyMonday(cal.cycleDays / 5)} is Day 1.`
            : "It takes its own day with it. The count goes on as if there had been school."
      }
    />
  );
}

export function HolidaysRow() {
  const { schoolCalendar: cal } = useAppPick("schoolCalendar");
  return (
    <SwitchRow
      id="holidays"
      isOn={cal.publicHolidays}
      onChange={(publicHolidays) => save({ publicHolidays })}
      more={
        <>
          {CATALOGUE.holidays.more}
          <HolidayList />
        </>
      }
    />
  );
}

/** A year's public holidays. */
function HolidayList() {
  const { today } = useSchoolClock();
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  return (
    <div className="tt-holidays">
      <div className="row">
        <button className="icon-btn" aria-label="The year before" title="The year before" onClick={() => setYear(year - 1)}>
          <Icon name="chevron_left" />
        </button>
        <b>{year}</b>
        <button className="icon-btn" aria-label="The next year" title="The next year" onClick={() => setYear(year + 1)}>
          <Icon name="chevron_right" />
        </button>
      </div>
      <ul>
        {[...publicHolidays(year)].map(([date, name]) => (
          <li key={date} className={weekdayOf(date) > 4 ? "muted" : ""}>
            <span>{`${weekdayName(date).slice(0, 3)} ${shortDate(date)}`}</span> {name}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TermsRow() {
  const { schoolCalendar: cal } = useAppPick("schoolCalendar");
  const terms = cal.terms.length === 1 ? "1 term" : `${cal.terms.length} terms`;
  const off = cal.daysOff.length;
  return (
    <PageRow
      id="terms"
      line={
        cal.terms.length === 0
          ? "None yet: the days are counted right through the holidays."
          : `${terms}${off > 0 ? `, and ${off === 1 ? "1 other day or break" : `${off} other days or breaks`}` : ""}.`
      }
    />
  );
}
