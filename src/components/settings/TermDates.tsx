import { useState } from "react";
import { useSchoolClock } from "../../hooks/useSchoolClock";
import { inOrder, withDates, withTerm } from "../../lib/schoolDays";
import { SchoolCalendar, Term } from "../../lib/types";
import { useAppPick } from "../../store/appStore";
import Icon from "../Icon";
import { DaysOffTable, TermsTable } from "../timetable/DatesTables";
import { openCalendarPage } from "../timetable/state";
import MonthLook from "./MonthLook";
import { openSettingPage, useSettingsPage } from "./state";

/** Settings › Terms and days off: the school's own dates, and a month to see them in. */
export default function TermDates() {
  const { schoolCalendar: cal, setSchoolCalendar } = useAppPick("schoolCalendar", "setSchoolCalendar");
  const { today } = useSchoolClock();
  const from = useSettingsPage((s) => s.from);
  const [isAllShown, setAllShown] = useState(false);
  const save = (patch: Partial<SchoolCalendar>) => void setSchoolCalendar({ ...cal, ...patch });
  const setTerm = (term: Term, next: Term) => save({ terms: inOrder(cal.terms.map((t) => (t === term ? next : t))) });

  const over = cal.terms.filter((t) => t.to !== "" && t.to < today);
  const shown = isAllShown ? cal.terms : cal.terms.filter((t) => !over.includes(t));

  return (
    <div className="tt-settings">
      <div>
        <div className="sub-head">
          <h2>Terms</h2>
          <p>
            What&rsquo;s between the terms is a holiday. The day that a term starts on is the one the school gives. If the school has its year calendar as an
            .ics file, ClassKernel can find the dates in that.
          </p>
          <button onClick={() => openCalendarPage(() => openSettingPage("terms", from))}>
            <Icon name="event" size={18} /> Read the school&rsquo;s calendar
          </button>
        </div>
        <TermsTable
          terms={shown}
          calendar={cal}
          onDates={(t, { name = t.name, from = t.from, to = t.to }) => setTerm(t, { ...withDates(t, { from, to }, cal), name })}
          onDay={(t, day) => setTerm(t, { ...t, day })}
          onRemove={(t) => save({ terms: cal.terms.filter((x) => x !== t) })}
          onAdd={(t) => void setSchoolCalendar(withTerm(t, cal))}
        />
        {over.length > 0 && (
          <button className="text" onClick={() => setAllShown(!isAllShown)}>
            {isAllShown ? "Hide the terms that are over" : over.length === 1 ? "Show the term that’s over" : `Show the ${over.length} terms that are over`}
          </button>
        )}

        <div className="sub-head">
          <h2>Other days off</h2>
          <p>Such as a mid-term break, or a public holiday that&rsquo;s only declared for one year (an election day).</p>
        </div>
        <DaysOffTable daysOff={cal.daysOff} onChange={(daysOff) => save({ daysOff })} />
      </div>
      <MonthLook />
    </div>
  );
}
