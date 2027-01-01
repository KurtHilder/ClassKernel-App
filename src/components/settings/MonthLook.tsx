import { useState } from "react";
import { useSchoolClock } from "../../hooks/useSchoolClock";
import { addDays, weekdayOf } from "../../lib/dates";
import { joinAnd, longDate, shortDate } from "../../lib/format";
import { nextSchoolDay, schoolDay } from "../../lib/schoolDays";
import { weekdayName } from "../../lib/timetable";
import { useAppPick } from "../../store/appStore";
import Icon from "../Icon";

/** A month with the day of the cycle on every date, to see whether the settings are right. */
export default function MonthLook() {
  const { schoolCalendar: cal } = useAppPick("schoolCalendar");
  const { today } = useSchoolClock();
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
