import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SCREEN_KEY, readScreenPrefs, saveScreenPrefs, screenOf, whatChanged } from "./screenPrefs";
import { DEFAULT_USER_PREFS } from "./types";

const START = screenOf(DEFAULT_USER_PREFS);
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
});
afterEach(() => vi.unstubAllGlobals());

describe("the screen's settings on this computer", () => {
  it("are nothing until they're saved, and come back as they were", () => {
    expect(readScreenPrefs()).toBeNull();
    const board = { privacyMode: false, uiScale: 1.5, seatNameStyle: "first" as const, showSeatPoints: true, popoverShowFlags: true, popoverShowNotes: true };
    saveScreenPrefs({ ...DEFAULT_USER_PREFS, ...board });
    expect(readScreenPrefs()).toEqual(board);
    // Nothing else is kept with them: a report's names belong to the data folder.
    expect(Object.keys(JSON.parse(store.get(SCREEN_KEY)!))).toEqual(Object.keys(START));
  });

  it.each([
    ["damaged", "{privacyMode: fal"],
    ["nothing", "null"],
    ["another type", '{"privacyMode":"no","uiScale":"big","seatNameStyle":3,"showSeatPoints":1}'],
    ["out of range", '{"uiScale":9,"seatNameStyle":"nickname"}'],
  ])("are covered and at 100 %% when what's kept is %s", (_, text) => {
    store.set(SCREEN_KEY, text);
    expect(readScreenPrefs()).toEqual(START);
    expect(START).toMatchObject({ privacyMode: true, uiScale: 1 });
  });

  it("do no harm where nothing can be kept", () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });
    expect(readScreenPrefs()).toBeNull();
    expect(() => saveScreenPrefs(START)).not.toThrow();
  });

  it("are told apart from the others", () => {
    const change = (more: object) => whatChanged(DEFAULT_USER_PREFS, { ...DEFAULT_USER_PREFS, ...more });
    expect(change({})).toEqual({ screen: false, others: false });
    expect(change({ uiScale: 1.25 })).toEqual({ screen: true, others: false });
    expect(change({ gradeScale: "symbol" })).toEqual({ screen: false, others: true });
    expect(change({ privacyMode: false, timeZone: "UTC" })).toEqual({ screen: true, others: true });
  });
});
