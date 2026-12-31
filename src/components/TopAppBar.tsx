import { useApp, useAppPick } from "../store/appStore";
import { useSubPageStore } from "../store/subPage";
import { pluginById } from "../plugins/registry";
import { EXPLAINED_TOOLS, ExplanationsSwitch } from "../plugins/shared/explanations";
import Icon from "./Icon";
import ClassPicker from "./ClassPicker";
import AppSwitcher from "./AppSwitcher";
import { SendStatus } from "./FolderBanner";
import { DESTINATIONS, SETTINGS_DESTINATION } from "./NavRail";
import { useRoomPageOrigin } from "./room/origin";
import RoomTitle from "./room/RoomTitle";

// The bar across the top of every page: where you are on the left, the
// switcher between the classroom and the open tools, and which class you are
// working with on the right. Choosing the class here, once, replaces the class
// list the old sidebar carried and the "Editing class" pickers inside Settings.

/** A classroom page's name, as the top bar and the switcher give it. */
export function classroomPageTitle(view: string): string {
  if (view === "home") return "Home";
  if (view === "roster") return "Students";
  if (view === "layout") return "Room layout";
  const d = [...DESTINATIONS, SETTINGS_DESTINATION].find((x) => x.views.includes(view as never));
  return d?.name ?? "";
}

function pageTitle(view: string, activePlugin: string | null): string {
  if (view === "home") return "ClassKernel";
  if (view === "plugin") return (activePlugin && pluginById(activePlugin)?.name) || "Tool";
  return classroomPageTitle(view);
}

export default function TopAppBar() {
  const { view, activePlugin, classroomView, setView, goToClassroom, showToast } = useAppPick(
    "view",
    "activePlugin",
    "classroomView",
    "setView",
    "goToClassroom",
    "showToast",
  );
  const onTool = view === "plugin";
  // A screen opened within the page (the markbook, one test's marks): "← Marks › Markbook".
  // It stays open behind a tool, so only the classroom shows it.
  const sub = useSubPageStore((st) => (onTool ? null : st.page));
  const title = pageTitle(view, activePlugin);
  const classroomPage = classroomPageTitle(classroomView);
  const roomOrigin = useRoomPageOrigin();
  const back = sub
    ? { label: `Back to ${title}`, go: sub.onBack }
    : onTool
      ? { label: `Back to the classroom: ${classroomPage}`, go: goToClassroom }
      : view === "layout"
        ? { label: `Back to ${roomOrigin.name}`, go: roomOrigin.go }
        : view === "roster"
          ? { label: "Back to Settings", go: () => setView("settings") }
          : null;
  const explained = onTool && !!activePlugin && EXPLAINED_TOOLS.has(activePlugin);
  // The title gives up room to the switcher while any tool is open.
  const hasTools = useApp((s) => s.openTools.length > 0);
  return (
    <header className={`top-bar no-print ${hasTools ? "with-switcher" : ""}`}>
      {back && (
        <button className="icon-btn" onClick={back.go} aria-label={back.label} title={back.label}>
          <Icon name="arrow_back" />
        </button>
      )}
      <h1 className="top-bar-title">
        {sub ? (
          <>
            <span className="top-bar-parent">{title}</span>
            <span className="top-bar-sep" aria-hidden>
              ›
            </span>
            {sub.title}
            {sub.detail && <span className="top-bar-detail"> ({sub.detail})</span>}
          </>
        ) : view === "layout" ? (
          <RoomTitle />
        ) : (
          title
        )}
      </h1>
      <AppSwitcher classroomPage={classroomPage} />
      <div className="spacer" />
      {explained && (
        <ExplanationsSwitch onChange={(on) => showToast(on ? "Explanations shown under the settings" : "Explanations hidden")} />
      )}
      <SendStatus />
      <ClassPicker />
    </header>
  );
}
