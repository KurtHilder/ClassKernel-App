import { useMemo, useState } from "react";
import { isWithoutDetails } from "../../lib/calendarLessons";
import { GroupPlan, planCalendar, readingOf } from "../../lib/calendarPlan";
import { joinAnd, longDate, shortDate } from "../../lib/format";
import { mondaysInWords, termOn } from "../../lib/schoolDays";
import { weekdayName } from "../../lib/timetable";
import { DayOff, Term } from "../../lib/types";
import { useSchoolClock } from "../../hooks/useSchoolClock";
import { useAppPick } from "../../store/appStore";
import { changeTimetable } from "../../store/timetable";
import Icon from "../Icon";
import { ChooseFiles, RefusedFiles } from "./CalendarPage";
import CycleGrid from "./CycleGrid";
import { DaysOffTable, TermsTable } from "./DatesTables";
import DayChoice from "./DayChoice";
import { closeCalendarPage, settle, useCalendarPage } from "./state";

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const onDay = (date: string) => `${weekdayName(date)} ${shortDate(date)}`;

/** What's in the calendar, and the timetable that would come of it. */
export default function CalendarReview() {
  const { files, choices } = useCalendarPage();
  const { classes, timetable, schoolCalendar } = useAppPick("classes", "timetable", "schoolCalendar");
  const { today, time } = useSchoolClock();
  const [isSaving, setSaving] = useState(false);

  const now = useMemo(() => ({ classes, timetable, calendar: schoolCalendar }), [classes, timetable, schoolCalendar]);
  const reading = useMemo(() => readingOf(files.flatMap((f) => f.events), now, today), [files, now, today]);
  const plan = useMemo(() => planCalendar(reading, now, choices, today), [reading, now, choices, today]);

  const isShown = (g: GroupPlan) => g.group.isLesson || g.choice !== null;
  const lessons = plan.groups.filter(isShown);
  const others = plan.groups.filter((g) => !isShown(g));
  const hasLessons = plan.lessons > 0;
  const hasDates = reading.found.terms.length + reading.found.daysOff.length > 0;
  const isUsingDates = plan.terms.some((t) => t.isFound) || plan.daysOff.length > 0;

  // ---------- the dates ----------
  const found = plan.terms.filter((t) => t.isFound).map((t) => t.term);
  /** The terms, put right. As long as nobody gave them one, their first day's number is as the lessons have it. */
  const setTerms = (next: Term[]) => settle(({ days }) => ({ terms: next.map((t) => (days[t.from] === undefined ? { ...t, day: 0 } : t)), daysOff: plan.daysOff }));
  const setDaysOff = (next: DayOff[]) => settle(({ days }) => ({ terms: found.map((t) => (days[t.from] === undefined ? { ...t, day: 0 } : t)), daysOff: next }));
  /** Another day for a date. What the lessons say by themselves isn't kept as a choice: then the term goes on following them. */
  const setDay = (date: string, day: number) =>
    settle(({ days: { [date]: _, ...days }, terms }) =>
      plan.terms.some((t) => t.isFound && t.term.from === date && t.says === day)
        ? { days, terms: terms?.map((t) => (t.from === date ? { ...t, day: 0 } : t)) }
        : { days: { ...days, [date]: day } },
    );
  const askedTerm = plan.ask && termOn(plan.ask.date, plan.calendar);
  const mondays = askedTerm && mondaysInWords(askedTerm, plan.ask!.date, plan.calendar);

  const use = async () => {
    setSaving(true);
    const message = hasLessons ? `Your timetable is in: ${count(plan.lessons, "lesson")} in a cycle of ${plan.calendar.cycleDays} days` : "The school’s dates are in";
    await changeTimetable({ calendar: plan.calendar, ...(hasLessons && { timetable: plan.timetable }) }, message);
    closeCalendarPage();
  };

  const choice = ({ group, choice: is, perCycle }: GroupPlan) => {
    const next = group.events.find((e) => e.date >= today);
    const { date, start } = next ?? group.events[group.events.length - 1];
    return (
      <tr key={group.key} className={is === null ? "out" : ""}>
        <td>
          <b>{group.title || "(no title)"}</b>
          <small className="muted">
            {group.others > 0 && `and ${count(group.others, "other title")}, `}
            {`${count(group.events.length, "time")}, ${next ? "next" : "last"} ${shortDate(date)}, ${start}`}
          </small>
        </td>
        <td>
          <select
            aria-label={`Class of ${group.title}`}
            value={is === null ? "out" : `class ${is}`}
            onChange={(e) => settle(({ groups }) => ({ groups: { ...groups, [group.key]: e.target.value === "out" ? null : e.target.value.slice(6) } }))}
          >
            {classes
              .filter((c) => !c.archived || c.name === is)
              .map((c) => (
                <option key={c.name} value={`class ${c.name}`}>
                  {c.name}
                </option>
              ))}
            <option value="class ">{group.isLesson ? "No class here yet" : "Keep it, no class"}</option>
            <option value="out">Leave it out</option>
          </select>
        </td>
        <td className="num">{is === null ? "" : perCycle}</td>
      </tr>
    );
  };

  return (
    <div className="tt-review">
      <div className="view-header">
        <p>
          From <b>{joinAnd(files.map((f) => f.name))}</b>
        </p>
        <div className="spacer" />
        <ChooseFiles label="Add another calendar…" />
      </div>
      <RefusedFiles />
      {isWithoutDetails(reading.events) ? (
        <p className="import-note warn">
          <Icon name="warning" size={20} />
          <span>This calendar was saved without its details: it only says when you&rsquo;re busy. Save it again with the full details, and read that one.</span>
        </p>
      ) : (
        lessons.length === 0 &&
        !hasDates && (
          <p className="import-note warn">
            <Icon name="warning" size={20} />
            <span>Nothing in this calendar has the name of a class or the dates of a term. If your lessons have other names, choose them below.</span>
          </p>
        )
      )}
      {plan.lastLesson && (
        <p className="import-note warn">
          <Icon name="warning" size={20} />
          <span>The last lesson in this calendar was on {longDate(plan.lastLesson)}. Is it the right one? This may be an old timetable.</span>
        </p>
      )}
      {hasLessons && plan.regular < 0.8 && (
        <p className="import-note warn">
          <Icon name="warning" size={20} />
          <span>
            Many of the lessons don&rsquo;t come back on the same day of a cycle of {plan.calendar.cycleDays} days. Perhaps your cycle is another, or there were days off that
            aren&rsquo;t in the settings. Put that right there first, and come back to this page.
          </span>
        </p>
      )}

      <div className="tt-review-parts">
        {plan.groups.length > 0 && (
          <section className="panel">
            <h2>Your lessons</h2>
            {lessons.length > 0 && (
              <table className="data tt-groups">
                <thead>
                  <tr>
                    <th>In the calendar</th>
                    <th>Class</th>
                    <th className="num" title="How many there are in a cycle">
                      Lessons
                    </th>
                  </tr>
                </thead>
                <tbody>{lessons.map(choice)}</tbody>
              </table>
            )}
            {others.length > 0 && (
              <details open={lessons.length === 0 && !hasDates}>
                <summary>{count(others.length, "other thing")} left out</summary>
                <p className="muted">These don&rsquo;t look like lessons, and aren&rsquo;t kept. If one is, say what it is.</p>
                <table className="data tt-groups">
                  <tbody>{others.map(choice)}</tbody>
                </table>
              </details>
            )}
          </section>
        )}

        <div>
          {plan.ask && (
            <section className="panel tt-ask">
              <h2>Which day of the cycle is it?</h2>
              <label>
                <span>
                  {onDay(plan.ask.date)}
                  {plan.ask.date === today && ", today,"} is
                </span>
                <DayChoice day={plan.ask.day} calendar={plan.calendar} label={`The day of the cycle that ${onDay(plan.ask.date)} is`} onChange={(day) => setDay(plan.ask!.date, day)} />
              </label>
              <p className="muted">
                {mondays && `Then ${mondays}. `}
                All the other days follow from this one, so look at your school&rsquo;s own timetable if you aren&rsquo;t sure.
              </p>
            </section>
          )}
          {(plan.terms.length > 0 || hasDates) && (
            <section className="panel">
              <h2>{plan.terms.length > 0 ? "The terms" : "The school’s dates"}</h2>
              {plan.terms.length > 0 && (
                <>
                  <p className="muted">
                    Which day of the cycle a term starts on is up to the school.
                    {plan.terms.some((t) => t.isGuess) && " Where it’s a guess, check it: the other days follow from it."}
                  </p>
                  <TermsTable
                    terms={plan.terms.map((t) => t.term)}
                    calendar={plan.calendar}
                    says={(t) => plan.terms.find((p) => p.term === t)?.says ?? null}
                    isGuess={(t) => plan.terms.some((p) => p.term === t && p.isGuess)}
                    isFixed={(t) => !found.includes(t)}
                    onDay={(t, day) => setDay(t.from, day)}
                    onDates={(t, patch) => setTerms(found.map((x) => (x === t ? { ...t, ...patch } : x)))}
                    onRemove={(t) => setTerms(found.filter((x) => x !== t))}
                  />
                </>
              )}
              {plan.daysOff.length > 0 && (
                <>
                  <h3>Days off in the terms</h3>
                  <DaysOffTable daysOff={plan.daysOff} onChange={setDaysOff} />
                </>
              )}
              {hasDates && (
                <label className="pref-row">
                  <input type="checkbox" checked={!choices.isWithoutDates} onChange={(e) => settle(() => ({ isWithoutDates: !e.target.checked }))} />
                  <span>Use the school&rsquo;s dates that are in this calendar</span>
                </label>
              )}
            </section>
          )}
        </div>
      </div>

      {hasLessons && (
        <section className="panel">
          <h2>Your timetable, as it will be</h2>
          <CycleGrid timetable={plan.timetable} calendar={plan.calendar} today={today} time={time} />
        </section>
      )}

      <div className="import-foot">
        <p>
          {hasLessons ? (
            <>
              <b>{count(plan.lessons, "lesson")}</b> in a cycle of {plan.calendar.cycleDays} days.
              {timetable.some((e) => e.calendarTitle) && " They take the place of the ones that you have now."}
            </>
          ) : isUsingDates ? (
            timetable.length > 0 && "Your timetable stays as it is."
          ) : (
            "Nothing to take over yet."
          )}
          {plan.typed.length > 0 && (
            <label className="import-tick">
              <input type="checkbox" checked={!choices.isWithoutTyped} onChange={(e) => settle(() => ({ isWithoutTyped: !e.target.checked }))} />
              Keep the {count(plan.typed.length, "lesson")} that you typed yourself
            </label>
          )}
        </p>
        <button onClick={closeCalendarPage}>Cancel</button>
        <button className="primary" disabled={isSaving || !(hasLessons || isUsingDates)} onClick={() => void use()}>
          {hasLessons || !isUsingDates ? "Use this timetable" : "Use these dates"}
        </button>
      </div>
    </div>
  );
}
