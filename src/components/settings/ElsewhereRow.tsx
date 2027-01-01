import { useApp } from "../../store/appStore";
import Icon from "../Icon";
import { openShortcuts } from "../ShortcutsDialog";
import { openToolLauncher } from "../ToolLauncher";
import { openImportPage } from "../import/state";
import { openRoomPage } from "../room/origin";
import { ELSEWHERE, ElsewhereId } from "./catalogue";
import SettingRow from "./SettingRow";
import { openSettings, useSettingsPage } from "./state";

const go = useApp.getState().setView;

const OPENS: Record<ElsewhereId, () => void> = {
  students: () => go("roster"),
  room: () => openRoomPage(null),
  rules: () => go("seatingRules"),
  details: () => go("classInfo"),
  import: () => {
    const { section } = useSettingsPage.getState();
    openImportPage({ name: "Settings", go: () => openSettings(section) });
  },
  lessons: () => go("timetable"),
  tools: () => openToolLauncher(),
  keys: () => openShortcuts(),
};

/** Something that's on another page, found from here. */
export default function ElsewhereRow({ id }: { id: ElsewhereId }) {
  const { name, where } = ELSEWHERE[id];
  return (
    <SettingRow name={name} line={where}>
      {(nameId) => (
        <button aria-describedby={nameId} onClick={OPENS[id]}>
          Open <Icon name="chevron_right" size={18} />
        </button>
      )}
    </SettingRow>
  );
}
