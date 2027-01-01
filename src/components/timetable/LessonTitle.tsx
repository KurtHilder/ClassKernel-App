import { classOf, lessonName } from "../../lib/timetable";
import { TimetableEntry } from "../../lib/types";
import { useApp } from "../../store/appStore";

/** A lesson's class, with its colour; or what it is, if it's of no class. */
export default function LessonTitle({ entry }: { entry: TimetableEntry }) {
  const color = useApp((s) => classOf(entry, s.classes)?.color ?? "");
  return (
    <>
      <span className={`class-dot ${color ? "" : "none"}`} style={color ? { background: color } : undefined} aria-hidden />
      {lessonName(entry)}
    </>
  );
}
