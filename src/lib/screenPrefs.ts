// The settings under Settings › Screen: what this screen shows, and to whom. They're kept on this computer, as the
// theme is (theme.ts): a board faces the class and a laptop on the teacher's desk doesn't, and a board's text is
// bigger. They were in the data folder's settings.csv before. Their rows are still there, for a computer with an older
// version, and nothing here changes them.

import { between, loadSaved, oneOf, savedText } from "./saved";
import { DEFAULT_USER_PREFS, SEAT_NAME_STYLES, UserPrefs } from "./types";

const KEYS = ["privacyMode", "uiScale", "seatNameStyle", "showSeatPoints", "popoverShowFlags", "popoverShowNotes"] as const;
export type ScreenPrefs = Pick<UserPrefs, (typeof KEYS)[number]>;

export const SCREEN_KEY = "classkernel.screen";

/** Just the screen's part of all the settings. */
export const screenOf = (prefs: ScreenPrefs): ScreenPrefs => Object.fromEntries(KEYS.map((key) => [key, prefs[key]])) as unknown as ScreenPrefs;

/** What this computer keeps, or null if that's nothing yet. Anything damaged is as on a new computer, so covered. */
export function readScreenPrefs(): ScreenPrefs | null {
  return savedText(SCREEN_KEY) === null ? null : loadSaved(SCREEN_KEY, screenOf(DEFAULT_USER_PREFS), { uiScale: between(1, 2), seatNameStyle: oneOf(SEAT_NAME_STYLES) });
}

export function saveScreenPrefs(prefs: ScreenPrefs): void {
  try {
    localStorage.setItem(SCREEN_KEY, JSON.stringify(screenOf(prefs)));
  } catch {
    // Not remembered; they still apply until the app closes.
  }
}

/** What differs between two sets of settings: some of the screen's, and some of the others. */
export function whatChanged(before: UserPrefs, now: UserPrefs): { screen: boolean; others: boolean } {
  const changed = (Object.keys(now) as Array<keyof UserPrefs>).filter((key) => now[key] !== before[key]);
  const isScreen = (key: keyof UserPrefs) => (KEYS as readonly string[]).includes(key);
  return { screen: changed.some(isScreen), others: changed.some((key) => !isScreen(key)) };
}
