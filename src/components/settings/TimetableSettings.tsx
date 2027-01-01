import { useState } from "react";
import { addDays, weekdayOf } from "../../lib/dates";
import { joinAnd, longDate, shortDate } from "../../lib/format";
import { publicHolidays } from "../../lib/publicHolidays";
import { MAX_CYCLE_DAYS, everyMonday, inOrder, keepsToWeek, nextSchoolDay, schoolDay, withDates, withTerm } from "../../lib/schoolDays";
import { weekdayName } from "../../lib/timetable";
import { SchoolCalendar, Term } from "../../lib/types";
import { useSchoolClock } from "../../hooks/useSchoolClock";
import { useAppPick } from "../../store/appStore";
import Icon from "../Icon";
import Segmented from "../Segmented";
import { DaysOffTable, TermsTable } from "../timetable/DatesTables";

/** Settings › Timetable: how the school's cycle works, the terms, and the days without school. */
export default function TimetableSettings({ onReadCalendar }: { onReadCalendar: () => void }) {
  const { schoolCalendar: cal, setSchoolCalendar, timetable } = useAppPick("schoolCalendar", "setSchoolCalendar", "timetable");
  const { today } = useSchoolClock();
  const [isAllShown, setAllShown] = useState(false);
  const save = (patch: Partial<SchoolCalendar>) => void setSchoolCalendar({ ...cal, ...patch });
  const setTerm = (term: Term, next: Term) => save({ terms: inOrder(cal.terms.map((t) => (t === term ? next : t))) });

  const over = cal.terms.filter((t) => t.to !== "" && t.to < today);
  const shown = isAllShown ? cal.terms : cal.terms.filter((t) => !over.includes(t));
  const beyond = timetable.filter((e) => e.day > cal.cycleDays).length;

  return (
    <div className="tt-settings">
      <div>
        <div className="panel">
          <h3>The cycle</h3>
          <p className="muted lead">After how many school days the timetable starts again. A school with two different weeks has a cycle of 10 days.</p>
          <label className="pref-row">
            <span>Days in the cycle</span>
            <select
              value={cal.cycleDays}
              onChange={(e) => {
                const cycleDays = Number(e.target.value);
                save({ cycleDays, terms: cal.terms.map((t) => ({ ...t, day: ((t.day - 1) % cycleDays) + 1 })) });
              }}
            >
              {Array.from({ length: MAX_CYCLE_DAYS - 1 }, (_, i) => (
                <option key={i} value={i + 2}>
                  {i + 2} days
                </option>
              ))}
            </select>
          </label>
          <div className="pref-row">
            <span>If there&rsquo;s a day off on Day 2, the next school day is</span>
            <Segmented
              label="The day after a day off"
              value={cal.cycleKind}
              onChange={(cycleKind) => save({ cycleKind })}
              options={[
                { value: "week", label: "Day 3" },
                { value: "on", label: "Day 2" },
              ]}
            />
          </div>
          <p className="muted tail">
            {cal.cycleKind === "on"
              ? "The count waits for a day off, and goes on where it stopped. So the days of the cycle move along the week."
              : keepsToWeek(cal)
                ? `A day off takes its own day with it, and the days keep to the week: ${everyMonday(cal.cycleDays / 5)} is Day 1.`
                : "A day off takes its own day with it. The count goes on as if there had been school."}
          </p>
          {beyond > 0 && (
            <p className="import-note warn">
              <Icon name="warning" size={20} />
              <span>
                {beyond === 1 ? "1 lesson is" : `${beyond} lessons are`} on a day after Day {cal.cycleDays}. {beyond === 1 ? "It’s" : "They’re"} kept, but the timetable doesn&rsquo;t show {beyond === 1 ? "it" : "them"}.
              </span>
            </p>
          )}
        </div>

        <div className="panel">
          <h3>Terms and school holidays</h3>
          <p className="muted lead">
            Type each term&rsquo;s first and last day: what&rsquo;s between the terms is a holiday. Then say which day of the cycle the term starts on, as the school gives
            it. If the school has its year calendar as an .ics file, ClassKernel can find the dates in that.
          </p>
          <TermsTable
            terms={shown}
            calendar={cal}
            onDates={(t, { name = t.name, from = t.from, to = t.to }) => setTerm(t, { ...withDates(t, { from, to }, cal), name })}
            onDay={(t, day) => setTerm(t, { ...t, day })}
            onRemove={(t) => save({ terms: cal.terms.filter((x) => x !== t) })}
            onAdd={(t) => void setSchoolCalendar(withTerm(t, cal))}
          />
          <div className="row button-row">
            <button onClick={onReadCalendar}>
              <Icon name="event" size={18} /> Read the school&rsquo;s calendar
            </button>
            {over.length > 0 && (
              <button className="text" onClick={() => setAllShown(!isAllShown)}>
                {isAllShown ? "Hide the terms that are over" : over.length === 1 ? "Show the term that’s over" : `Show the ${over.length} terms that are over`}
              </button>
            )}
          </div>
        </div>

        <div className="panel">
          <h3>Other days off</h3>
          <label className="pref-row">
            <input type="checkbox" className="switch" checked={cal.publicHolidays} onChange={(e) => save({ publicHolidays: e.target.checked })} />
            <span>
              <b>South Africa&rsquo;s public holidays</b> are days off. ClassKernel works them out for every year, with the Monday after one that falls on a Sunday.
            </span>
          </label>
          {cal.publicHolidays && <HolidayList year={Number(today.slice(0, 4))} />}
          <p className="muted">Add the school&rsquo;s own here, such as a mid-term break, and a public holiday that&rsquo;s only declared for one year (an election day).</p>
          <DaysOffTable daysOff={cal.daysOff} onChange={(daysOff) => save({ daysOff })} />
        </div>
      </div>

      <MonthLook calendar={cal} today={today} />
    </div>
  );
}

function HolidayList({ year: now }: { year: number }) {
  const [year, setYear] = useState(now);
  return (
    <details className="tt-holidays">
      <summary>See them</summary>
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
    </details>
  );
}

/** A month with the day of the cycle on every date, to see whether the settings are right. */
function MonthLook({ calendar: cal, today }: { calendar: SchoolCalendar; today: string }) {
  const [chosen, setChosen] = useState<string | null>(null);
  // The month that there's school in: this one, or the next one that has some.
  const first = chosen ?? `${(schoolDay(today, cal).day !== null ? today : (nextSchoolDay(today, cal)?.date ?? today)).slice(0, 7)}-01`;
  const go = (by: 1 | -1) => setChosen(`${addDays(first, by === 1 ? 31 : -1).slice(0, 7)}-01`);
  const start = addDays(first, -weekdayOf(first));
  const last = addDays(`${addDays(first, 31).slice(0, 7)}-01`, -1);
  const days = Array.from({ length: Math.ceil((weekdayOf(first) + Number(last.slice(8))) / 7) * 7 }, (_, i) => schoolDay(addDays(start, i), cal));
  const named = days.filter((d) => d.date >= first && d.date <= last && (d.why === "public" || d.why === "off") && weekdayOf(d.date) < 5);
  const names = [...new Set(named.map((d) => d.name))].map((name) => ({ name, dates: named.filter((d) => d.name === name).map((d) => Number(d.date.slice(8))) }));
  const isUnknown = days.every((d) => d.day === null) && days.some((d) => d.why === "unknown");

  return (
    <section className="panel tt-month" aria-label="A month with the days of the cycle">
      <header>
        <h3>{longDate(first).replace(/^1 /, "")}</h3>
        <button className="icon-btn" aria-label="The month before" title="The month before" onClick={() => go(-1)}>
          <Icon name="chevron_left" />
        </button>
        <button className="icon-btn" aria-label="The next month" title="The next month" onClick={() => go(1)}>
          <Icon name="chevron_right" />
        </button>
      </header>
      <table>
        <thead>
          <tr>
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <th key={d}>{d}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: days.length / 7 }, (_, w) => (
            <tr key={w}>
              {days.slice(w * 7, w * 7 + 7).map((d) => (
                <td
                  key={d.date}
                  className={[d.why || "school", d.date < first || d.date > last ? "other" : "", d.date === today ? "today" : ""].join(" ")}
                  title={`${weekdayName(d.date)} ${shortDate(d.date)}: ${d.day === null ? d.name || "not known" : `Day ${d.day}`}`}
                >
                  {Number(d.date.slice(8))}
                  <small>{d.day !== null ? `Day ${d.day}` : ""}</small>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {names.map(({ name, dates }) => (
        <p key={name}>
          <b>{dates.length > 2 && dates[dates.length - 1] - dates[0] === dates.length - 1 ? `${dates[0]}–${dates[dates.length - 1]}` : joinAnd(dates.map(String))}</b> {name}
        </p>
      ))}
      {isUnknown && <p className="muted">There&rsquo;s no term in this month.</p>}
    </section>
  );
}
