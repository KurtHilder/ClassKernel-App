import { joinFew } from "../../lib/format";
import { whoHas } from "../../lib/sharedRooms";
import { useAppPick } from "../../store/appStore";

/** The room page's title in the top bar: which room it is, and whose. */
export default function RoomTitle() {
  const { classes, currentClass, students, desks, sharedRoom } = useAppPick("classes", "currentClass", "students", "desks", "sharedRoom");
  if (!currentClass) return <>Room layout</>;
  const info = classes.find((c) => c.name === currentClass);
  const all = sharedRoom ? whoHas(sharedRoom, classes, currentClass) : [];
  const count = students.length ? ` · ${students.length} ${students.length === 1 ? "student" : "students"}` : "";
  return (
    <>
      {sharedRoom ?? (desks.length === 0 ? "New room" : info?.room.trim() || "Room layout")}
      <span className="top-bar-detail room-of"> {all.length > 1 ? `One room for ${joinFew(all)}` : `For ${currentClass}${count}`}</span>
    </>
  );
}
