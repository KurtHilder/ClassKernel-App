import Icon from "../Icon";

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Whether the room has a seat for everyone, and in the plan whether everyone has one. */
export default function SeatCount({ seats, students, unseated = 0, live = false }: { seats: number; students: number; unseated?: number; live?: boolean }) {
  const isShort = seats < students;
  const what = students ? `${count(seats, "seat")} for ${count(students, "student")}` : count(seats, "seat");
  const rest = isShort ? `, ${students - seats} too few` : unseated ? ` · ${unseated} without a seat` : "";
  const isGood = students > 0 && !isShort && !unseated;
  return (
    <span className={`room-count ${isShort || unseated ? "short" : isGood ? "good" : ""}`} role={live ? "status" : undefined} title={what + rest}>
      <Icon name={isShort || unseated ? "warning" : isGood ? "check" : "event_seat"} size={20} />
      <span className="room-count-words">{what + rest}</span>
      <span className="room-count-short" aria-hidden>
        {students ? `${seats} / ${students}` : seats}
      </span>
    </span>
  );
}
