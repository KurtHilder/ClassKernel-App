import { useAppPick } from "../store/appStore";
import { enabledPlugins } from "../plugins/registry";
import Icon from "./Icon";
import { openToolLauncher } from "./ToolLauncher";

// The switcher in the top bar, like a taskbar: the classroom first, then each
// open tool. A tap brings one to the front just as it was left (the tools keep
// running behind, see lib/toolSwitch.ts); the × closes a tool; + opens the
// list of every tool. Ctrl+Tab goes back to whatever was in front before,
// Ctrl+W closes the tool in front and Ctrl+K opens the list (hooks/useAppShortcuts.ts).

export default function AppSwitcher({ classroomPage }: { classroomPage: string }) {
  const { view, activePlugin, openTools, userPrefs, openPlugin, closeTool, goToClassroom } = useAppPick(
    "view",
    "activePlugin",
    "openTools",
    "userPrefs",
    "openPlugin",
    "closeTool",
    "goToClassroom",
  );
  const on = enabledPlugins(userPrefs.enabledPlugins);
  const tools = openTools.map((id) => on.find((p) => p.id === id)).filter((p) => !!p);
  if (tools.length === 0) return null;
  const inClassroom = view !== "plugin";

  return (
    <nav className="app-switcher" aria-label="Switch between the classroom and the open tools">
      <button
        className={`switch-chip classroom ${inClassroom ? "active" : ""}`}
        aria-current={inClassroom ? "page" : undefined}
        onClick={goToClassroom}
        title={`Back to the classroom: ${classroomPage} (Ctrl+Tab)`}
      >
        <Icon name="groups" size={20} filled={inClassroom} />
        <span className="switch-chip-label">Classroom</span>
        <span className="switch-chip-detail">{classroomPage}</span>
      </button>
      {tools.map((p) => {
        const active = view === "plugin" && activePlugin === p.id;
        return (
          <span key={p.id} className={`switch-chip tool ${active ? "active" : ""}`}>
            <button
              className="switch-chip-open"
              aria-current={active ? "page" : undefined}
              onClick={() => openPlugin(p.id)}
              title={p.name}
            >
              <Icon name={p.icon} size={20} />
              <span className="switch-chip-label">{p.name}</span>
            </button>
            <button
              className="switch-chip-close"
              onClick={() => closeTool(p.id)}
              aria-label={`Close ${p.name}`}
              title={active ? `Close ${p.name} (Ctrl+W)` : `Close ${p.name}`}
            >
              <Icon name="close" size={16} />
            </button>
          </span>
        );
      })}
      <button className="icon-btn switch-add" onClick={openToolLauncher} aria-label="Open another tool" title="Open another tool (Ctrl+K)">
        <Icon name="add" />
      </button>
    </nav>
  );
}
