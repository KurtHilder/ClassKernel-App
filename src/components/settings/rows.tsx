import { ComponentType } from "react";
import { useTheme } from "../../store/theme";
import { SettingId } from "./catalogue";
import { CopyRow, FolderRow, RestoreRow, SendRow, ZoneRow } from "./DataRows";
import { BehavioursRow, PinRow } from "./LessonRows";
import { LevelsRow, WeightsRow } from "./MarksRows";
import NoteSectionsRow from "./NoteSectionsRow";
import { ChoiceRow, PageRow, PrefRow } from "./Row";
import { CycleRow, DayOffRow, HolidaysRow, TermsRow } from "./TimetableRows";
import { UpdatesAtStartRow, UpdatesRow } from "./UpdatesRows";

function LookRow() {
  const { choice, setChoice } = useTheme();
  return <ChoiceRow id="look" value={choice} onChange={setChoice} />;
}

function ColoursRow() {
  const { palette, setPalette } = useTheme();
  return <ChoiceRow id="colours" value={palette} onChange={setPalette} />;
}

/** The rows that are more than one of the teacher's preferences (catalogue.ts says which those are). */
const OWN_ROWS: Partial<Record<SettingId, ComponentType>> = {
  look: LookRow,
  colours: ColoursRow,
  pin: PinRow,
  behaviours: BehavioursRow,
  weights: WeightsRow,
  topics: () => <PageRow id="topics" />,
  levels: LevelsRow,
  sections: NoteSectionsRow,
  folder: FolderRow,
  copy: CopyRow,
  send: SendRow,
  restore: RestoreRow,
  export: () => <PageRow id="export" does="Open" />,
  updates: UpdatesRow,
  updatesAtStart: UpdatesAtStartRow,
  zone: ZoneRow,
  cycle: CycleRow,
  dayOff: DayOffRow,
  holidays: HolidaysRow,
  terms: TermsRow,
};

/** Settings in their rows, for one box. */
export default function SettingRows({ ids }: { ids: SettingId[] }) {
  return ids.map((id) => {
    const Own = OWN_ROWS[id];
    return Own ? <Own key={id} /> : <PrefRow key={id} id={id} />;
  });
}
