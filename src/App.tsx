import { CSSProperties, useEffect, useLayoutEffect, useRef, useState } from "react";
import { CLASS_VIEWS, mayClose, saveBeforeClosing, sendBeforeClosing, sendWhileHidden, useApp, useAppPick } from "./store/appStore";
import { isTauri } from "./lib/fs";
import { checkForUpdate, readCheckAtLaunch } from "./lib/updates";
import Onboarding from "./components/Onboarding";
import NavRail from "./components/NavRail";
import TopAppBar from "./components/TopAppBar";
import HomeView from "./components/HomeView";
import TimetableView from "./components/timetable/TimetableView";
import RosterView from "./components/RosterView";
import AttendanceView from "./components/AttendanceView";
import RoomPage from "./components/room/RoomPage";
import SeatingRulesView from "./components/SeatingRulesView";
import ImportPage from "./components/import/ImportPage";
import SeatingView from "./components/SeatingView";
import LessonView from "./components/LessonView";
import TeachingStrip from "./components/TeachingStrip";
import BehaviourLogView from "./components/BehaviourLogView";
import AssessmentsView from "./components/marks/AssessmentsView";
import ClassDetailsView from "./components/ClassDetailsView";
import ClassTabs from "./components/ClassTabs";
import { PageBoundary } from "./components/ErrorBoundary";
import { ToolDeck } from "./components/PluginView";
import ToolLauncher from "./components/ToolLauncher";
import ShortcutsDialog from "./components/ShortcutsDialog";
import { useAppShortcuts } from "./hooks/useAppShortcuts";
import { leaveField } from "./lib/shortcuts";
import { useExplanations } from "./plugins/shared/explanations";
import SettingsView from "./components/settings/SettingsView";
import { openSetting } from "./components/settings/state";
import StudentNotesView from "./components/notes/StudentNotesView";
import WaitingForFolder from "./components/WaitingForFolder";
import EmptyState from "./components/EmptyState";
import { CopyChip, FolderBanner, Notices } from "./components/FolderBanner";
import Overlays from "./components/Overlays";

const NAV_KEY = "classkernel.navExpanded";

function readNavExpanded(): boolean {
  try {
    return localStorage.getItem(NAV_KEY) === "1";
  } catch {
    return false;
  }
}

export default function App() {
  const { booted, dataDir, currentClass, view, classroomView, activePlugin, demoMode, focusMode, focusStyle, setFocusMode, boot, folderStatus } =
    useAppPick(
      "booted",
      "dataDir",
      "currentClass",
      "view",
      "classroomView",
      "activePlugin",
      "demoMode",
      "focusMode",
      "focusStyle",
      "setFocusMode",
      "boot",
      "folderStatus",
    );
  const explain = useExplanations((e) => e.shown);
  // The open class's colour underlines the top app bar on its own pages (not
  // Home, the timetable, Settings, importing or the plugins, which aren't about one class).
  const classPage = view !== "home" && view !== "timetable" && view !== "settings" && view !== "import" && view !== "plugin";
  const openClassColour = useApp((s) => s.classes.find((c) => c.name === s.currentClass)?.color ?? "");
  const classColour = classPage ? openClassColour : "";

  useEffect(() => {
    void boot();
  }, [boot]);

  // Changes saved on this computer but not yet sent go to the data folder when
  // the window is hidden, and before it closes (anything left is sent at the
  // next launch, as nothing is lost from this computer). The box being typed in
  // is finished with first, and again at the very end: what's typed until then
  // is on the disk when the app goes.
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden") sendWhileHidden();
    };
    document.addEventListener("visibilitychange", onHidden);
    let unlisten: (() => void) | undefined;
    if (isTauri()) {
      void (async () => {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        const win = getCurrentWindow();
        unlisten = await win.onCloseRequested(async (event) => {
          event.preventDefault();
          let isStaying = false;
          try {
            leaveField();
            await sendBeforeClosing();
            isStaying = !(await mayClose());
            if (isStaying) return;
            leaveField();
            document.body.inert = true;
            await saveBeforeClosing();
          } finally {
            if (!isStaying) await win.destroy();
          }
        });
      })();
    }
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      unlisten?.();
    };
  }, []);

  // A file dropped where nothing takes it would open in the window, in place of the app.
  useEffect(() => {
    const refuse = (e: DragEvent) => {
      if (e.defaultPrevented || !e.dataTransfer?.types.includes("Files")) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "none";
    };
    window.addEventListener("dragover", refuse);
    window.addEventListener("drop", refuse);
    return () => {
      window.removeEventListener("dragover", refuse);
      window.removeEventListener("drop", refuse);
    };
  }, []);

  // Once the data is open: one quiet check for a newer version, if this
  // computer has that switched on (Settings → General → Updates). Off by
  // default, and a failure (no internet, say) is not the teacher's problem.
  const ready = booted && !!dataDir;
  useEffect(() => {
    if (!ready || !isTauri() || !readCheckAtLaunch()) return;
    let live = true;
    checkForUpdate()
      .then((update) => {
        if (!update) return;
        // Only the news is wanted here; Settings checks again before installing.
        update.dismiss();
        if (!live) return;
        useApp.getState().showToast(`ClassKernel ${update.version} is available`, {
          label: "Update",
          run: () => openSetting("updates"),
        });
      })
      .catch((e) => console.warn("Update check failed", e));
    return () => {
      live = false;
    };
  }, [ready]);

  // The rail expands into a drawer with full labels and the teacher's tools;
  // remembered on this computer, since it's about this screen, not the data.
  const [navExpanded, setNavExpanded] = useState(readNavExpanded);
  const toggleNav = () => {
    const next = !navExpanded;
    setNavExpanded(next);
    try {
      localStorage.setItem(NAV_KEY, next ? "1" : "0");
    } catch {
      // Not remembered; still applies for this session.
    }
  };

  // Escape leaves the distraction-free teaching layout, unless something on
  // top took it first: a dialog, a seat's pop-up or the student picker.
  useEffect(() => {
    if (!focusMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !useApp.getState().dialog) setFocusMode(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focusMode, setFocusMode]);

  // The keys that work on every screen: Ctrl+Tab back to whatever was in front
  // before (the classroom page or an open tool, each just as it was left),
  // Alt+1 to 9 for the pages, Ctrl+K for the tools, F1 for the list of them all.
  useAppShortcuts();

  // The classroom page and each tool share the pane's scroll bar: switching
  // between them, each gets its own place back. A new classroom page starts at the top.
  const pane = useRef<HTMLElement>(null);
  const scrollAt = useRef(new Map<string, number>());
  const front = view === "plugin" ? `tool:${activePlugin}` : `page:${classroomView}`;
  const frontRef = useRef(front);
  const lastFront = useRef(front);
  frontRef.current = front;
  useLayoutEffect(() => {
    const switched = front.startsWith("tool:") || lastFront.current.startsWith("tool:");
    lastFront.current = front;
    if (pane.current) pane.current.scrollTop = switched ? (scrollAt.current.get(front) ?? 0) : 0;
  }, [front]);
  // A tool closed and opened again starts afresh, at the top.
  useEffect(
    () =>
      useApp.subscribe((s, before) => {
        if (s.openTools === before.openTools) return;
        for (const id of before.openTools) if (!s.openTools.includes(id)) scrollAt.current.delete(`tool:${id}`);
      }),
    [],
  );

  // Whole-app display scale for large touch panels. `zoom` scales layout,
  // inline px styles and SVG coherently, which a root font-size change can't
  // do with this all-px stylesheet.
  const scale = useApp((s) => s.userPrefs.uiScale);
  useEffect(() => {
    const root = document.documentElement;
    if (scale && scale !== 1) root.style.setProperty("zoom", String(scale));
    else root.style.removeProperty("zoom");
    return () => {
      root.style.removeProperty("zoom");
    };
  }, [scale]);

  if (!booted) return <div className="boot-screen">Loading…</div>;
  if (!dataDir) return folderStatus?.kind === "waiting" ? <WaitingForFolder /> : <Onboarding />;

  // Teaching mode: just the live-lesson seating view, no sidebar or chrome, so
  // it can sit beside notes/slides. LessonView renders its own compact bar;
  // the strip is the narrow table list docked to a screen edge. The app stays
  // underneath, hidden, so the open tools are just as they were afterwards.
  const teaching = focusMode && !!currentClass;
  const onTool = view === "plugin";

  // Each class gets its pages afresh: nothing half done in one (a student picked
  // up to be seated, a date or filter chosen) carries over into the next. Home
  // and the timetable aren't about one class; Settings, Marks and importing stay
  // on the tab or page they were on, and see to this themselves.
  const isOfAll = classroomView === "home" || classroomView === "timetable" || classroomView === "settings" || classroomView === "import";
  const keepsPage = isOfAll || classroomView === "assessments";
  const needsClass = !isOfAll;
  const pageKey = keepsPage ? classroomView : `${classroomView}|${currentClass}`;

  return (
    <>
      {teaching && (
        <div className={`focus-shell ${focusStyle === "strip" ? "strip-mode" : ""}`}>
          <PageBoundary
            key={`${focusStyle}|${currentClass}`}
            name="Teaching mode"
            actions={<button onClick={() => setFocusMode(false)}>Exit teaching mode</button>}
          >
            {focusStyle === "strip" ? <TeachingStrip /> : <LessonView />}
          </PageBoundary>
          <CopyChip />
        </div>
      )}
      <div className={`app-shell ${explain ? "" : "no-explain"}`} style={teaching ? { display: "none" } : undefined}>
        <NavRail expanded={navExpanded} onToggle={toggleNav} />
        <div className="app-body" style={classColour ? ({ "--class-colour": classColour } as CSSProperties) : undefined}>
          <TopAppBar />
          <main
            ref={pane}
            className="main-pane"
            onScroll={(e) => scrollAt.current.set(frontRef.current, e.currentTarget.scrollTop)}
          >
            {demoMode && (
              <div className="demo-banner">
                Demo mode — running in a browser without the desktop backend; data lives in memory only.
              </div>
            )}
            <FolderBanner />
            <Notices />
            {/* The classroom page stays open under the tools, as it was left (a
                test's marks half entered, the seating plan chosen). */}
            <div className="classroom-pane" hidden={onTool}>
              {teaching ? null : !currentClass && needsClass ? (
                <EmptyState icon="group" title="No class selected">
                  Pick a class from the menu at the top right, or create one there.
                </EmptyState>
              ) : (
                <>
                  {CLASS_VIEWS.includes(classroomView) && <ClassTabs />}
                  <PageBoundary key={pageKey} name="This page">
                    {classroomView === "home" && <HomeView />}
                    {classroomView === "timetable" && <TimetableView />}
                    {classroomView === "roster" && <RosterView />}
                    {classroomView === "attendance" && <AttendanceView />}
                    {classroomView === "layout" && <RoomPage />}
                    {classroomView === "seatingRules" && <SeatingRulesView />}
                    {classroomView === "classInfo" && <ClassDetailsView />}
                    {classroomView === "import" && <ImportPage />}
                    {classroomView === "seating" && <SeatingView />}
                    {classroomView === "lesson" && <LessonView />}
                    {classroomView === "behaviourLog" && <BehaviourLogView />}
                    {classroomView === "assessments" && <AssessmentsView />}
                    {classroomView === "notes" && <StudentNotesView />}
                    {classroomView === "settings" && <SettingsView />}
                  </PageBoundary>
                </>
              )}
            </div>
            <ToolDeck hidden={teaching} />
          </main>
        </div>
      </div>
      <ToolLauncher />
      <ShortcutsDialog />
      <Overlays />
    </>
  );
}
