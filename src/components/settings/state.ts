import { create } from "zustand";
import { useApp } from "../../store/appStore";
import { CATALOGUE, SectionId, SettingId } from "./catalogue";

/** Another page than Settings that a setting's own page was opened from, for its way back. */
export interface Origin {
  name: string;
  go: () => void;
}

interface SettingsPage {
  section: SectionId;
  /** What's in the search box. */
  query: string;
  /** The setting whose own page is open, such as the behaviour buttons. */
  open: SettingId | null;
  from: Origin | null;
  /** The setting to go to: one that was asked for, which lights up, or the one whose page was just left. */
  at: { id: SettingId; isLit: boolean } | null;
}

const AT_REST = { query: "", open: null, from: null, at: null };

/** Settings opens on the section where it was left. */
export const useSettingsPage = create<SettingsPage>(() => ({ ...AT_REST, section: "screen" }));
const { getState: get, setState: set } = useSettingsPage;

useApp.subscribe((now, before) => {
  if (before.classroomView === "settings" && now.classroomView !== "settings") set(AT_REST);
});

export const showSection = (section: SectionId) => set({ ...AT_REST, section });
export const search = (query: string) => set({ query, at: null });
/** From a setting's row to the page that it has of its own. */
export const openPage = (id: SettingId) => set({ ...AT_REST, section: CATALOGUE[id].in, open: id });

/** Back to the row, or to where it was opened from. */
export function closePage(): void {
  const { open, from } = get();
  set({ ...AT_REST, at: open && { id: open, isLit: false } });
  from?.go();
}

const go = () => useApp.getState().setView("settings");

/** Open Settings on a section, or on the one where it was left. */
export function openSettings(section: SectionId = get().section): void {
  showSection(section);
  go();
}

/** Open Settings at one setting, which lights up for a moment. */
export function openSetting(id: SettingId): void {
  set({ ...AT_REST, section: CATALOGUE[id].in, at: { id, isLit: true } });
  go();
}

/** Open the page that a setting has of its own. */
export function openSettingPage(id: SettingId, from: Origin | null = null): void {
  openPage(id);
  set({ from });
  go();
}
