import { ReactNode, useState } from "react";
import { shortDate } from "../../lib/format";
import { datesProblem, firstMonday, isMakeshift } from "../../lib/schoolDays";
import { weekdayName } from "../../lib/timetable";
import { DayOff, SchoolCalendar, Term } from "../../lib/types";
import Icon from "../Icon";
import SavedInput from "../marks/SavedInput";
import DayChoice from "./DayChoice";

// The school's dates, to look at and to put right: the terms, and the other
// days without school. In the settings they're saved as they're changed; on
// the page that reads a calendar they're a part of what's read.

type Dates = Pick<Term, "name" | "from" | "to">;

/** What a row has in the boxes: its name, its first day and its last. */
function DateCells({ row, what, onChange }: { row: Dates; what: string; onChange: (patch: Partial<Dates>) => void }) {
  const about = row.name || what;
  return (
    <>
      <td>
        <SavedInput saved={row.name} aria-label={`Name of ${about}`} placeholder={what} onLeave={(name) => onChange({ name: name.trim() })} />
      </td>
      <td>
        <SavedInput saved={row.from} type="date" aria-label={`First day of ${about}`} onLeave={(from) => from && onChange({ from })} />
      </td>
      <td>
        <SavedInput saved={row.to} type="date" aria-label={`Last day of ${about}`} onLeave={(to) => onChange({ to })} />
      </td>
    </>
  );
}

/** The row under the others, for one more. */
function AddRow({ name, what, onAdd }: { name: string; what: string; onAdd: (row: Dates) => void }) {
  const [row, setRow] = useState<Dates>({ name: "", from: "", to: "" });
  const change = (patch: Partial<Dates>) => setRow({ ...row, ...patch });
  const wrong = row.from && datesProblem({ ...row, day: 1 }, []);
  const add = () => {
    if (!row.from || wrong) return;
    onAdd({ ...row, name: row.name.trim() || name });
    setRow({ name: "", from: "", to: "" });
  };
  return (
    <tr className="tt-add-row" onKeyDown={(e) => e.key === "Enter" && e.target instanceof HTMLInputElement && add()}>
      <td>
        <input value={row.name} aria-label={`Name of a new ${what}`} placeholder={name} onChange={(e) => change({ name: e.target.value })} />
      </td>
      <td>
        <input type="date" value={row.from} aria-label={`First day of a new ${what}`} onChange={(e) => change({ from: e.target.value })} />
      </td>
      <td>
        <input type="date" value={row.to} min={row.from || undefined} aria-label={`Last day of a new ${what}`} onChange={(e) => change({ to: e.target.value })} />
      </td>
      <td colSpan={2}>
        <button className="tonal small" disabled={!row.from || !!wrong} onClick={add}>
          <Icon name="add" size={18} /> Add
        </button>
        {wrong && <small className="tt-wrong">{wrong}</small>}
      </td>
    </tr>
  );
}

function Problem({ text, columns }: { text: ReactNode; columns: number }) {
  return (
    <tr className="tt-row-note">
      <td colSpan={columns}>{text}</td>
    </tr>
  );
}

/** The terms, each with the number of its first day. */
export function TermsTable({
  terms,
  calendar: cal,
  says = () => null,
  isGuess = () => false,
  isFixed = () => false,
  onDates,
  onDay,
  onRemove,
  onAdd,
}: {
  terms: Term[];
  calendar: SchoolCalendar;
  /** The day that a term starts on by the lessons in a calendar, if that's another one. */
  says?: (term: Term) => number | null;
  /** Of these, nothing says which day they start on. */
  isGuess?: (term: Term) => boolean;
  /** Of these, only the number of the first day can be changed. */
  isFixed?: (term: Term) => boolean;
  onDates: (term: Term, patch: Partial<Dates>) => void;
  onDay: (term: Term, day: number) => void;
  onRemove: (term: Term) => void;
  onAdd?: (term: Dates) => void;
}) {
  const monday = (t: Term) => {
    const first = firstMonday(t, cal);
    return first && first.date !== t.from ? `First Monday: Day ${first.day}` : "";
  };
  return (
    <div className="table-scroll">
      <table className="data tt-dates">
        <thead>
          <tr>
            <th>Term</th>
            <th>First day</th>
            <th>Last day</th>
            <th>The first day is</th>
            <th aria-label="Remove" />
          </tr>
        </thead>
        <tbody>
          {terms.map((t, i) => {
            const wrong = datesProblem(t, terms);
            const other = says(t);
            return [
              <tr key={i}>
                {!isFixed(t) ? (
                  <DateCells row={t} what={isMakeshift(t) ? "Counted from here" : "Term"} onChange={(patch) => onDates(t, patch)} />
                ) : (
                  <>
                    <td>{t.name || "From then on"}</td>
                    <td>{`${weekdayName(t.from).slice(0, 3)} ${shortDate(t.from)}`}</td>
                    <td>{t.to ? `${weekdayName(t.to).slice(0, 3)} ${shortDate(t.to)}` : ""}</td>
                  </>
                )}
                <td className="tt-first-day">
                  <DayChoice day={t.day} calendar={cal} label={`The day of the cycle that ${t.name || "it"} starts with`} onChange={(day) => onDay(t, day)} />
                  <small className="muted">{monday(t)}</small>
                  {isGuess(t) && (
                    <small className="tt-guess" title="Nothing in the calendar says which day it is. Check it with the school’s own timetable.">
                      A guess: check it
                    </small>
                  )}
                </td>
                <td>
                  {!isFixed(t) && (
                    <button className="icon-btn" aria-label={`Remove ${t.name || "these dates"}`} title="Remove" onClick={() => onRemove(t)}>
                      <Icon name="delete" size={20} />
                    </button>
                  )}
                </td>
              </tr>,
              wrong && <Problem key={`${i} wrong`} text={<span className="tt-wrong">{wrong}</span>} columns={5} />,
              other !== null && (
                <Problem
                  key={`${i} says`}
                  columns={5}
                  text={
                    <>
                      The lessons in the calendar fit better if {t.name || "it"} starts on Day {other}.{" "}
                      <button className="small" onClick={() => onDay(t, other)}>
                        Make it Day {other}
                      </button>
                    </>
                  }
                />
              ),
            ];
          })}
          {onAdd && <AddRow name={`Term ${(terms.filter((t) => t.name).length % 4) + 1}`} what="term" onAdd={onAdd} />}
        </tbody>
      </table>
    </div>
  );
}

/** Days without school in a term, apart from the public holidays. */
export function DaysOffTable({ daysOff, onChange }: { daysOff: DayOff[]; onChange: (daysOff: DayOff[]) => void }) {
  const inOrder = (all: DayOff[]) => [...all].sort((a, b) => a.from.localeCompare(b.from));
  return (
    <div className="table-scroll">
      <table className="data tt-dates">
        <thead>
          <tr>
            <th>Day off</th>
            <th>First day</th>
            <th>Last day, if it&rsquo;s more than one</th>
            <th />
            <th aria-label="Remove" />
          </tr>
        </thead>
        <tbody>
          {daysOff.map((d, i) => {
            const wrong = datesProblem(d, []);
            return [
              <tr key={i}>
                <DateCells row={d} what="No school" onChange={(patch) => onChange(inOrder(daysOff.map((x) => (x === d ? { ...d, ...patch, to: patch.to ?? (patch.from && d.to < patch.from ? patch.from : d.to) } : x))))} />
                <td />
                <td>
                  <button className="icon-btn" aria-label={`Remove ${d.name || "this day off"}`} title="Remove" onClick={() => onChange(daysOff.filter((x) => x !== d))}>
                    <Icon name="delete" size={20} />
                  </button>
                </td>
              </tr>,
              wrong && <Problem key={`${i} wrong`} text={<span className="tt-wrong">{wrong}</span>} columns={5} />,
            ];
          })}
          <AddRow name="No school" what="day off" onAdd={(d) => onChange(inOrder([...daysOff, { ...d, to: d.to || d.from }]))} />
        </tbody>
      </table>
    </div>
  );
}
