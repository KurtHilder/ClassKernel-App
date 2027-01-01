import { useEffect, useState } from "react";
import { create } from "zustand";
import { useApp } from "../../store/appStore";
import ExportView from "../ExportView";
import { openCalendarPage } from "../timetable/state";
import Icon, { IconName } from "../Icon";
import GeneralTab from "./GeneralTab";
import BehaviourButtonsTab from "./BehaviourButtonsTab";
import TeachingModeSettings from "./TeachingModeSettings";
import AssessmentSettings from "./AssessmentSettings";
import TimetableSettings from "./TimetableSettings";

export type SettingsTab = "general" | "timetable" | "assessments" | "export" | "behaviour" | "teaching";

const TABS: Array<{ id: SettingsTab; label: string; icon: IconName }> = [
  { id: "general", label: "General", icon: "tune" },
  { id: "timetable", label: "Timetable", icon: "calendar_month" },
  { id: "behaviour", label: "Behaviour", icon: "thumbs_up_down" },
  { id: "teaching", label: "Teaching mode", icon: "co_present" },
  { id: "assessments", label: "Assessments", icon: "quiz" },
  { id: "export", label: "Export", icon: "download" },
];

const useSettingsTabRequest = create<{ tab: SettingsTab | null }>(() => ({ tab: null }));

/** Open Settings on one tab. */
export function openSettingsTab(tab: SettingsTab) {
  useSettingsTabRequest.setState({ tab });
  useApp.getState().setView("settings");
}

export default function SettingsView() {
  const [tab, setTab] = useState<SettingsTab>("general");
  // Asked to show one tab (openSettingsTab): it does, even if Settings was already open.
  const asked = useSettingsTabRequest((r) => r.tab);
  useEffect(() => {
    if (!asked) return;
    setTab(asked);
    useSettingsTabRequest.setState({ tab: null });
  }, [asked]);

  // The tabs stay put; only the open tab's page scrolls, under them.
  return (
    <div className="settings-view">
      <div className="settings-head">
        <div className="md-tabs" role="tablist" aria-label="Settings">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={`md-tab ${tab === t.id ? "active" : ""}`} onClick={() => setTab(t.id)}>
              <Icon name={t.icon} size={20} />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="settings-body">
        {tab === "general" && <GeneralTab />}
        {tab === "timetable" && <TimetableSettings onReadCalendar={() => openCalendarPage(() => openSettingsTab("timetable"))} />}
        {tab === "behaviour" && <BehaviourButtonsTab />}
        {tab === "teaching" && <TeachingModeSettings />}
        {tab === "assessments" && <AssessmentSettings />}
        {tab === "export" && <ExportView />}
      </div>
    </div>
  );
}
