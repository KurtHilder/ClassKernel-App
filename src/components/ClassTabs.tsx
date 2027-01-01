import { joinFew } from "../lib/format";
import { whoHas } from "../lib/sharedRooms";
import { View, useAppPick } from "../store/appStore";
import { openRoomPage } from "./room/origin";

const TABS: Array<{ view: View; label: string }> = [
  { view: "roster", label: "Students" },
  { view: "layout", label: "Room" },
  { view: "seatingRules", label: "Seating rules" },
  { view: "classInfo", label: "Details" },
];

/** The Class page's tabs: everything about the open class. Each tab is a page of its own, under these. */
export default function ClassTabs() {
  const { classroomView, setView } = useAppPick("classroomView", "setView");
  return (
    <div className="md-tabs class-tabs" role="tablist" aria-label="Class">
      {TABS.map(({ view, label }) => (
        <button
          key={view}
          role="tab"
          aria-selected={classroomView === view}
          className={`md-tab ${classroomView === view ? "active" : ""}`}
          // From here the room has no way back, as the tabs are right above it.
          onClick={() => (view === "layout" ? openRoomPage(null) : setView(view))}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** The Class page's title in the top bar. On the Room tab it says so if other classes have the same room, as they get its changes too. */
export function ClassTitle() {
  const { view, classes, currentClass, sharedRoom } = useAppPick("view", "classes", "currentClass", "sharedRoom");
  if (!currentClass) return <>Class</>;
  const all = view === "layout" && sharedRoom ? whoHas(sharedRoom, classes, currentClass) : [];
  return (
    <>
      Class
      <span className="top-bar-sep" aria-hidden>
        ·
      </span>
      {currentClass}
      {all.length > 1 && (
        <span className="top-bar-detail room-of">
          {" "}
          {sharedRoom}: one room for {joinFew(all)}
        </span>
      )}
    </>
  );
}
