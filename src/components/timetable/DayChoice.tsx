import { SchoolCalendar } from "../../lib/types";

/** A menu of the days of the cycle. Null: nobody has said which one it is. */
export default function DayChoice({ day, calendar, label, onChange }: { day: number | null; calendar: SchoolCalendar; label: string; onChange: (day: number) => void }) {
  return (
    <select className="day-choice" aria-label={label} value={day ?? ""} onChange={(e) => onChange(Number(e.target.value))}>
      {day === null && (
        <option value="" disabled>
          Choose the day
        </option>
      )}
      {Array.from({ length: calendar.cycleDays }, (_, i) => (
        <option key={i} value={i + 1}>
          Day {i + 1}
        </option>
      ))}
    </select>
  );
}
