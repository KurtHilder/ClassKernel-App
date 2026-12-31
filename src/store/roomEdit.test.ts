import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemFS, setFS } from "../lib/fs";
import * as repo from "../lib/repo";
import { DEFAULT_ROOM_CONFIG, Desk, LessonRecord } from "../lib/types";
import { useApp } from "./appStore";
import { changeRoom, redoRoom, undoRoom } from "./roomEdit";

const DIR = "/data";
const desk = (id: string, more: Partial<Desk> = {}): Desk => ({
  id, label: "", shape: "double", x: 100, y: 100, w: 160, h: 60, rotation: 0, color: "", textColor: "", stripColor: "", number: 0, ...more,
});
const app = () => useApp.getState();
const xs = () => app().desks.map((d) => d.x);
const move = (id: string, x: number, key?: string) => changeRoom({ desks: app().desks.map((d) => (d.id === id ? { ...d, x } : d)) }, key);

let run = 0;
beforeEach(async () => {
  vi.useFakeTimers();
  setFS(new MemFS());
  await repo.ensureDataDir(DIR);
  // A class of its own for each test: a class keeps its steps while the app is open.
  useApp.setState({ dataDir: DIR, currentClass: `7B-${++run}`, desks: [desk("a", { number: 1 })], roomConfig: DEFAULT_ROOM_CONFIG, lessons: [], saveError: null });
  return () => void vi.useRealTimers();
});

describe("changes to the room", () => {
  it("are saved, and go back and forward one by one", async () => {
    changeRoom({ desks: [...app().desks, desk("b", { x: 300 })] });
    move("a", 50);
    changeRoom({ config: { ...app().roomConfig, frontEdge: "left" } });
    expect(app().desks.map((d) => d.number)).toEqual([1, 2]);

    expect(undoRoom()).toBe(true);
    expect(app().roomConfig.frontEdge).toBe("top");
    undoRoom();
    expect(xs()).toEqual([100, 300]);
    undoRoom();
    expect(app().desks.map((d) => d.id)).toEqual(["a"]);
    expect(undoRoom()).toBe(false);

    redoRoom();
    redoRoom();
    expect(xs()).toEqual([50, 300]);
    redoRoom();
    expect(redoRoom()).toBe(false);
    await vi.runAllTimersAsync();
    expect((await repo.loadDesks(DIR, app().currentClass!)).map((d) => d.x)).toEqual([50, 300]);
    expect((await repo.loadRoomConfig(DIR, app().currentClass!)).frontEdge).toBe("left");
  });

  it("of one kind, quickly after each other, are one step", () => {
    for (let i = 1; i <= 5; i++) {
      move("a", 100 + i * 10, "nudge:a");
      vi.advanceTimersByTime(100);
    }
    vi.advanceTimersByTime(2000);
    move("a", 200, "nudge:a");
    undoRoom();
    expect(xs()).toEqual([150]);
    undoRoom();
    expect(xs()).toEqual([100]);
    expect(undoRoom()).toBe(false);
  });

  it("can't be redone once something else has changed", () => {
    move("a", 50);
    undoRoom();
    move("a", 70);
    expect(redoRoom()).toBe(false);
    expect(xs()).toEqual([70]);
  });

  it("leave another class's room alone", () => {
    move("a", 50);
    const first = app().currentClass;
    useApp.setState({ currentClass: "9A", desks: [desk("a", { x: 50 })] });
    expect(undoRoom()).toBe(false);
    expect(xs()).toEqual([50]);
    // Back in the first class it can still be taken back.
    useApp.setState({ currentClass: first });
    expect(undoRoom()).toBe(true);
    expect(xs()).toEqual([100]);
  });

  it("pass over a step that was undone on another computer", () => {
    move("a", 50);
    move("a", 70);
    // The other computer's change came in: this desk is somewhere else now.
    useApp.setState({ desks: [desk("a", { x: 400, number: 1 })] });
    expect(undoRoom()).toBe(false);
    expect(xs()).toEqual([400]);
  });

  it("never give a new desk a number that a saved lesson has", () => {
    useApp.setState({ lessons: [{ deskLabel: "Desk 14" } as LessonRecord] });
    changeRoom({ desks: [...app().desks, desk("b")] });
    expect(app().desks.map((d) => d.number)).toEqual([1, 15]);
  });
});
