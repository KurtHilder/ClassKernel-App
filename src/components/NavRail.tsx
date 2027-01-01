import { CLASS_VIEWS, View, useApp, useAppPick } from "../store/appStore";
import { pinnedTools } from "../plugins/registry";
import { pageKey, withKey } from "../lib/shortcuts";
import Icon, { IconName } from "./Icon";
import { openSettings } from "./settings/state";
import { openToolLauncher } from "./ToolLauncher";

// The app's main navigation: a Material navigation rail that expands into a
// drawer. Collapsed it is a column of icons with short labels; expanded it
// gives the full names and lists the tools that are pinned to Home. The
// class itself is chosen from the top app bar, so this holds only places.

interface Destination {
  /** The views that count as this destination; it opens the first. */
  views: readonly View[];
  icon: IconName;
  /** Short label under the icon on the rail. */
  label: string;
  /** Full name in the expanded drawer and the page title. */
  name: string;
}

export const DESTINATIONS: Destination[] = [
  { views: ["home"], icon: "home", label: "Home", name: "Home" },
  { views: ["timetable"], icon: "calendar_month", label: "Timetable", name: "Timetable" },
  { views: ["attendance"], icon: "fact_check", label: "Attendance", name: "Attendance" },
  { views: ["seating"], icon: "event_seat", label: "Seats", name: "Seats" },
  { views: ["lesson"], icon: "school", label: "Lesson", name: "Lesson" },
  { views: ["behaviourLog"], icon: "thumbs_up_down", label: "Behaviour", name: "Behaviour log" },
  { views: ["notes"], icon: "sticky_note_2", label: "Notes", name: "Notes" },
  { views: ["assessments"], icon: "grading", label: "Marks", name: "Marks" },
  { views: CLASS_VIEWS, icon: "badge", label: "Class", name: "Class" },
];

export const SETTINGS_DESTINATION: Destination = { views: ["settings"], icon: "settings", label: "Settings", name: "Settings" };

/** Go to a page from the rail, or with its key. Settings opens on its rows, also from a page that one of them opened. */
export const goToPage = (view: View) => (view === "settings" ? openSettings() : useApp.getState().setView(view));

/** A classroom page's name, as the top bar and the switcher give it. */
export function classroomPageTitle(view: string): string {
  if (view === "home") return "Home";
  if (view === "roster") return "Students";
  if (view === "layout") return "Room";
  if (view === "seatingRules") return "Seating rules";
  if (view === "classInfo") return "Class details";
  if (view === "import") return "Import students";
  const d = [...DESTINATIONS, SETTINGS_DESTINATION].find((x) => x.views.includes(view as never));
  return d?.name ?? "";
}

function NavItem({
  icon,
  label,
  active,
  expanded,
  onClick,
  running = false,
  shortcut = "",
}: {
  icon: IconName;
  label: string;
  active: boolean;
  expanded: boolean;
  onClick: () => void;
  /** An open tool, kept running behind: a dot beside it. */
  running?: boolean;
  /** Its key, in the tooltip: "Home (Alt+1)". */
  shortcut?: string;
}) {
  return (
    <button
      className={`nav-item ${active ? "active" : ""} ${running ? "running" : ""}`}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      aria-keyshortcuts={shortcut ? shortcut.replace("Ctrl", "Control") : undefined}
      title={expanded && !shortcut ? undefined : withKey(label, shortcut)}
    >
      <span className="nav-indicator">
        <Icon name={icon} filled={active} />
      </span>
      <span className="nav-label">{label}</span>
    </button>
  );
}

export default function NavRail({ expanded, onToggle }: { expanded: boolean; onToggle: () => void }) {
  const { view, activePlugin, openPlugin, openTools, userPrefs } = useAppPick(
    "view",
    "activePlugin",
    "openPlugin",
    "openTools",
    "userPrefs",
  );
  const tools = pinnedTools(userPrefs.pinnedTools);
  const item = (d: Destination) => (
    <NavItem
      key={d.name}
      icon={d.icon}
      label={expanded ? d.name : d.label}
      active={d.views.includes(view)}
      expanded={expanded}
      onClick={() => goToPage(d.views[0])}
      shortcut={pageKey(d.views[0])}
    />
  );

  return (
    <nav className={`nav-rail no-print ${expanded ? "expanded" : ""}`} aria-label="Main">
      <div className="nav-head">
        <button
          className="icon-btn"
          onClick={onToggle}
          aria-label={expanded ? "Collapse the menu" : "Expand the menu"}
          aria-expanded={expanded}
          title={expanded ? "Collapse the menu" : "Expand the menu"}
        >
          <Icon name={expanded ? "menu_open" : "menu"} />
        </button>
        {expanded && (
          <div className="nav-brand">
            ClassKernel
            <small>fast · offline · portable</small>
          </div>
        )}
      </div>

      {/* The places and tools scroll when they don't fit; Settings stays put at
          the foot, and the list scrolls away behind it. */}
      <div className="nav-scroll">
        <div className="nav-items">
          {DESTINATIONS.map(item)}
          {/* Every tool, from any screen: the tools list. */}
          <NavItem
            icon="apps"
            label={expanded ? "All tools" : "Tools"}
            active={view === "plugin"}
            expanded={expanded}
            onClick={openToolLauncher}
            shortcut="Ctrl+K"
          />
        </div>

        {expanded && tools.length > 0 && (
          <div className="nav-items nav-tools">
            <div className="nav-section">Pinned tools</div>
            {tools.map((p) => (
              <NavItem
                key={p.id}
                icon={p.icon}
                label={p.name}
                active={view === "plugin" && activePlugin === p.id}
                running={openTools.includes(p.id)}
                expanded
                onClick={() => openPlugin(p.id)}
              />
            ))}
          </div>
        )}
      </div>

      <div className="nav-items nav-foot">{item(SETTINGS_DESTINATION)}</div>
    </nav>
  );
}
