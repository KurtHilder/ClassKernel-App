import { useAppPick } from "../../store/appStore";

/** The room page's title in the top bar: which room it is, and whose. */
export default function RoomTitle() {
  const { classes, currentClass, students, desks } = useAppPick("classes", "currentClass", "students", "desks");
  if (!currentClass) return <>Room layout</>;
  const info = classes.find((c) => c.name === currentClass);
  const count = students.length ? ` · ${students.length} ${students.length === 1 ? "student" : "students"}` : "";
  return (
    <>
      {desks.length === 0 ? "New room" : info?.room.trim() || "Room layout"}
      <span className="top-bar-detail room-of"> For {currentClass}{count}</span>
    </>
  );
}
