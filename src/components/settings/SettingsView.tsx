import { Fragment, useEffect, useMemo, useState } from "react";
import { create } from "zustand";
import { useApp, useAppPick } from "../../store/appStore";
import RosterView from "../RosterView";
import ExportView from "../ExportView";
import { openRoomPage } from "../room/origin";
import { openCalendarPage } from "../timetable/state";
import Icon, { IconName } from "../Icon";
import GeneralTab from "./GeneralTab";
import BehaviourButtonsTab from "./BehaviourButtonsTab";
import TeachingModeSettings from "./TeachingModeSettings";
import AssessmentSettings from "./AssessmentSettings";
import PluginSettings from "./PluginSettings";
import SeatingRulesEditor from "./SeatingRulesEditor";
import TimetableSettings from "./TimetableSettings";

export type SettingsTab = "general" | "timetable" | "students" | "layout" | "seating" | "assessments" | "tools" | "export" | "behaviour" | "teaching";

// App-wide tabs first, then the ones that belong to the class chosen in the
// app bar, so it is clear which settings follow the class and which don't.
const TABS: Array<{ id: SettingsTab; label: string; icon: IconName; perClass: boolean }> = [
  { id: "general", label: "General", icon: "tune", perClass: false },
  { id: "timetable", label: "Timetable", icon: "calendar_month", perClass: false },
  { id: "behaviour", label: "Behaviour", icon: "thumbs_up_down", perClass: false },
  { id: "teaching", label: "Teaching mode", icon: "co_present", perClass: false },
  { id: "assessments", label: "Assessments", icon: "quiz", perClass: false },
  { id: "tools", label: "Tools", icon: "build", perClass: false },
  { id: "export", label: "Export", icon: "download", perClass: false },
  { id: "students", label: "Students", icon: "group", perClass: true },
  { id: "layout", label: "Room layout", icon: "grid_view", perClass: true },
  { id: "seating", label: "Seating rules", icon: "rule", perClass: true },
];

const useSettingsTabRequest = create<{ tab: SettingsTab | null }>(() => ({ tab: null }));

/** Open Settings on one tab (the tools list's "Switch tools on or off"). */
export function openSettingsTab(tab: SettingsTab) {
  useSettingsTabRequest.setState({ tab });
  useApp.getState().setView("settings");
}

export default function SettingsView() {
  const { classes, currentClass } = useAppPick("classes", "currentClass");
  const active = useMemo(() => classes.filter((c) => !c.archived), [classes]);
  const [tab, setTab] = useState<SettingsTab>("general");
  // Asked to show one tab (openSettingsTab): it does, even if Settings was already open.
  const asked = useSettingsTabRequest((r) => r.tab);
  useEffect(() => {
    if (!asked) return;
    setTab(asked);
    useSettingsTabRequest.setState({ tab: null });
  }, [asked]);
  const perClass = TABS.find((t) => t.id === tab)?.perClass;

  // The tabs stay put; only the open tab's page scrolls, under them.
  return (
    <div className="settings-view">
      <div className="settings-head">
        <div className="md-tabs" role="tablist" aria-label="Settings">
          {TABS.map((t, i) => (
            <Fragment key={t.id}>
              {t.perClass && !TABS[i - 1]?.perClass && <span className="md-tab-divider" aria-hidden />}
              <button
                role="tab"
                aria-selected={tab === t.id}
                className={`md-tab ${tab === t.id ? "active" : ""}`}
                // The room has a page of its own, with the way back to here.
                onClick={() => (t.id === "layout" && currentClass ? openRoomPage({ name: "Settings", go: () => openSettingsTab(tab) }) : setTab(t.id))}
              >
                <Icon name={t.icon} size={20} />
                {t.label}
              </button>
            </Fragment>
          ))}
        </div>

        {perClass && currentClass && (
          <p className="settings-for muted">
            For <b>{currentClass}</b> — change the class from the menu at the top right.
          </p>
        )}
      </div>

      {/* A class's tab starts afresh when the class changes, as its pages do (see App). */}
      <div className="settings-body">
        {tab === "general" && <GeneralTab />}
        {tab === "timetable" && <TimetableSettings onReadCalendar={() => openCalendarPage(() => openSettingsTab("timetable"))} />}
        {tab === "behaviour" && <BehaviourButtonsTab />}
        {tab === "teaching" && <TeachingModeSettings />}
        {tab === "assessments" && <AssessmentSettings />}
        {tab === "tools" && <PluginSettings />}
        {tab === "export" && <ExportView />}
        {perClass &&
          (active.length === 0 ? (
            <div className="panel muted">Create a class first, then set it up here.</div>
          ) : !currentClass ? (
            <div className="panel muted">
              Pick a class from the menu at the top right to edit its {TABS.find((t) => t.id === tab)?.label.toLowerCase()}.
            </div>
          ) : tab === "students" ? (
            <RosterView key={currentClass} />
          ) : (
            <SeatingRulesEditor key={currentClass} />
          ))}
      </div>
    </div>
  );
}
