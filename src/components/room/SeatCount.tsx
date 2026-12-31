import Icon from "../Icon";

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What's wrong for other classes that share the room, and how many students the largest of them has. */
export interface OthersShort {
  words: string;
  students: number;
}

/** Whether the room has a seat for everyone, and in the plan whether everyone has one. */
export default function SeatCount({
  seats,
  students,
  unseated = 0,
  others = null,
  live = false,
}: {
  seats: number;
  students: number;
  unseated?: number;
  others?: OthersShort | null;
  live?: boolean;
}) {
  const isShort = seats < students;
  const what = students ? `${count(seats, "seat")} for ${count(students, "student")}` : count(seats, "seat");
  // (What's wrong is left when there's no room for both: styles.css.)
  const rest = isShort ? null : unseated ? `${unseated} without a seat` : others?.words;
  const words = isShort ? `${what}, ${students - seats} too few` : what;
  const isWrong = isShort || !!rest;
  const isGood = students > 0 && !isWrong;
  const most = !isShort && !unseated && others ? others.students : students;
  return (
    <span className={`room-count ${isWrong ? "short" : isGood ? "good" : ""}`} role={live ? "status" : undefined} title={rest ? `${words} · ${rest}` : words}>
      <Icon name={isWrong ? "warning" : isGood ? "check" : "event_seat"} size={20} />
      <span className="room-count-words">
        <span className={rest ? "room-count-what" : undefined}>{rest ? `${words} · ` : words}</span>
        {rest}
      </span>
      <span className="room-count-short" aria-hidden>
        {most ? `${seats} / ${most}` : seats}
      </span>
    </span>
  );
}
