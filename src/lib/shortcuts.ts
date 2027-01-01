import type { View } from "../store/appStore";

// The keyboard shortcuts, in one place. The shortcuts list (F1) shows these
// groups, a test checks the user guide names every key in them
// (docs/user-guide/12-keyboard-shortcuts.md), and the helpers below are the
// rules every key handler shares: letters leave fields alone, and nothing
// answers behind a dialog.

/** The keys pressed together, as printed: ["Ctrl", "K"] is Ctrl+K. */
export type Combo = readonly string[];

export interface Shortcut {
  /** Each way to press it: [["F1"], ["?"]] is F1 or ?. */
  keys: readonly Combo[];
  /** What it does, as the list says it. */
  does: string;
}

export interface ShortcutGroup {
  id: string;
  title: string;
  /** Where and when these keys work. */
  where: string;
  items: readonly Shortcut[];
}

/**
 * The pages that Alt with a number goes to: the navigation rail from the top,
 * then Settings at its foot. (The timetable came last, and took the 0, so that
 * the others kept the numbers that teachers know.)
 */
export const PAGE_KEYS: ReadonlyArray<{ view: View; name: string; digit: string }> = [
  { view: "home", name: "Home", digit: "1" },
  { view: "timetable", name: "Timetable", digit: "0" },
  { view: "attendance", name: "Attendance", digit: "2" },
  { view: "seating", name: "Seats", digit: "3" },
  { view: "lesson", name: "Lesson", digit: "4" },
  { view: "behaviourLog", name: "Behaviour log", digit: "5" },
  { view: "notes", name: "Notes", digit: "6" },
  { view: "assessments", name: "Marks", digit: "7" },
  { view: "roster", name: "Class", digit: "8" },
  { view: "settings", name: "Settings", digit: "9" },
];

/** The Alt+number key for a page, or "" for a page without one. */
export function pageKey(view: View): string {
  const page = PAGE_KEYS.find((p) => p.view === view);
  return page ? `Alt+${page.digit}` : "";
}

/** A tooltip with its key: "Pick a student (P)". */
export function withKey(label: string, key: string): string {
  return key ? `${label} (${key})` : label;
}

export const SHORTCUT_GROUPS: readonly ShortcutGroup[] = [
  {
    id: "anywhere",
    title: "Anywhere in the app",
    where: "On every screen, unless a dialog is open. Teaching mode keeps to the lesson: there only F1, Ctrl+Z and the lesson keys work.",
    items: [
      { keys: [["F1"], ["?"]], does: "Show or hide this list" },
      { keys: [["Ctrl", "K"]], does: "Open the tools list: type to find a tool, Enter opens the first one found" },
      { keys: [["Ctrl", "O"]], does: "Open the class menu: ↑ and ↓ choose a class, Enter opens it" },
      ...PAGE_KEYS.map((p) => ({ keys: [["Alt", p.digit]], does: `Go to ${p.name}` })),
      { keys: [["Ctrl", "Z"]], does: "Undo the last change while its Undo button is showing (not while you type in a box)" },
      { keys: [["Esc"]], does: "Close a dialog, menu or pop-up" },
    ],
  },
  {
    id: "switching",
    title: "The classroom and the open tools",
    where: "While tools are open in the switcher at the top. A tool shown to the class keeps the screen until Esc.",
    items: [
      { keys: [["Ctrl", "Tab"]], does: "Back to the screen before, the classroom or a tool, just as you left it; again to come back" },
      { keys: [["Ctrl", "W"]], does: "Close the tool in front" },
      { keys: [["Space"]], does: "Run or pause the simulation in front (in pH Curves, open or close the tap)" },
      { keys: [["Esc"]], does: "Leave a tool's Show to class view or teacher mode" },
    ],
  },
  {
    id: "lesson",
    title: "Lesson page and teaching mode",
    where: "On the Lesson page and in teaching mode, while no seat pop-up is open.",
    items: [
      { keys: [["P"]], does: "Pick a random student" },
      { keys: [["N"]], does: "Write a quick note about the lesson" },
      { keys: [["B"]], does: "Batch entry: one behaviour for several students" },
      { keys: [["T"]], does: "Start teaching mode; in teaching mode, leave it" },
      { keys: [["Esc"]], does: "Leave teaching mode" },
    ],
  },
  {
    id: "attendance",
    title: "Attendance",
    where: "On the Attendance page. A letter marks the student with the focus ring, or else the first without a mark, then moves on to the next without one.",
    items: [
      { keys: [["P"]], does: "Mark present" },
      { keys: [["A"]], does: "Mark absent" },
      { keys: [["L"]], does: "Mark late" },
      { keys: [["E"]], does: "Mark excused" },
      { keys: [["↑"], ["↓"]], does: "Choose the student above or below" },
      { keys: [["←"], ["→"]], does: "Move along the student's P A L E buttons; Enter or Space presses one" },
    ],
  },
  {
    id: "notes",
    title: "Notes",
    where: "On the Notes page.",
    items: [{ keys: [["N"]], does: "Write a quick note (about the student shown, if you chose one)" }],
  },
  {
    id: "marks",
    title: "Entering marks",
    where: "In a test's marking grid, quick marking and the mark calculator.",
    items: [
      { keys: [["Enter"]], does: "Grid: the next box, across or down as Settings → Assessments says" },
      { keys: [["Shift", "Enter"]], does: "Grid: back one box" },
      { keys: [["Tab"], ["Shift", "Tab"]], does: "Grid: the next or previous box the other way" },
      { keys: [["↑"], ["↓"], ["←"], ["→"]], does: "Grid: move around (← and → at the start or end of the mark)" },
      { keys: [["Enter"], ["↓"]], does: "Quick marking: the next student" },
      { keys: [["↑"]], does: "Quick marking: the student before" },
      { keys: [["="], ["Enter"]], does: "Calculator: put the answer in place of the sum" },
      { keys: [["C"], ["Esc"]], does: "Calculator: clear the sum" },
    ],
  },
  {
    id: "dialogs",
    title: "Dialogs and notes",
    where: "In any dialog: a question, a note, a comment.",
    items: [
      { keys: [["Enter"]], does: "Confirm: the dialog's main button" },
      { keys: [["Ctrl", "Enter"]], does: "Save a quick note or a mark comment" },
      { keys: [["Esc"]], does: "Close without saving (a quick note keeps your typing as a draft)" },
      { keys: [["Tab"], ["Shift", "Tab"]], does: "Move between the boxes and buttons" },
    ],
  },
  {
    id: "layout",
    title: "Room layout",
    where: "On the Class page's Room tab.",
    items: [
      { keys: [["Ctrl", "Z"]], does: "Undo" },
      { keys: [["Ctrl", "Y"], ["Ctrl", "Shift", "Z"]], does: "Redo" },
      { keys: [["Tab"], ["Enter"]], does: "Go to the next desk, and pick it" },
      { keys: [["Shift", "Click"]], does: "Pick another one as well" },
      { keys: [["Ctrl", "A"]], does: "Pick everything in the room" },
      { keys: [["←"], ["→"], ["↑"], ["↓"]], does: "Move what is picked" },
      { keys: [["R"]], does: "Turn what is picked" },
      { keys: [["Ctrl", "D"]], does: "Copy what is picked" },
      { keys: [["Delete"], ["Backspace"]], does: "Delete what is picked" },
      { keys: [["Esc"]], does: "Put back what you are dragging, or let go of what is picked" },
      { keys: [["Ctrl", "+"], ["Ctrl", "−"]], does: "Zoom in or out" },
      { keys: [["Ctrl", "Wheel"], ["Alt", "Wheel"]], does: "Zoom with the mouse wheel" },
      { keys: [["Ctrl", "0"]], does: "Fit the whole room" },
      { keys: [["Ctrl", "1"]], does: "Actual size (100%)" },
      { keys: [["Space"]], does: "Hold and drag to move around the room" },
    ],
  },
  {
    id: "tools",
    title: "In the tools",
    where: "While the tool is in front.",
    items: [
      { keys: [["Space"]], does: "Stopwatch: start or pause" },
      { keys: [["L"]], does: "Stopwatch: lap" },
      { keys: [["R"]], does: "Stopwatch: restart" },
      { keys: [["←"], ["→"]], does: "Collisions, Trampoline, Wave Machine, DC Motor and the magnet drop: step back or on" },
      { keys: [["Ctrl", "Z"]], does: "Circuits: undo" },
      { keys: [["Ctrl", "Y"], ["Ctrl", "Shift", "Z"]], does: "Circuits: redo" },
      { keys: [["Delete"], ["Backspace"]], does: "Circuits: remove what is selected" },
      { keys: [["R"]], does: "Circuits: turn the selected part, or the one you are placing" },
      { keys: [["Esc"]], does: "Circuits: stop placing and clear the selection" },
      { keys: [["A"], ["B"], ["C"], ["D"], ["E"], ["F"]], does: "Quiz (Periodic Table): choose an answer" },
      { keys: [["Space"], ["Enter"]], does: "Quiz (Periodic Table): the next question" },
    ],
  },
];

/** A key press that types into a field: a letter there is text, not a shortcut. */
export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target.tagName === "TEXTAREA" || target.tagName === "SELECT") return true;
  return target instanceof HTMLInputElement && !NOT_TYPED.has(target.type);
}
const NOT_TYPED = new Set(["button", "checkbox", "radio", "range", "color", "file", "image", "reset", "submit"]);

/**
 * Whether something is up that has the keys to itself: a dialog, a full-screen
 * preview (a parent report, Form F), the random student picker, or the copy
 * that stops everything while it runs. A tool's teacher mode isn't one of these:
 * its own keys (Space, ← and →) work in it, and classViewUp holds the app's.
 */
export function overlayUp(): boolean {
  return document.querySelector('[aria-modal="true"]:not(.teacher-mode), [role="dialog"]:not(.teacher-mode), [role="alertdialog"], .picker-overlay') !== null;
}

/** Whether a tool in front is shown to the class, which keeps the screen until Esc. */
export function classViewUp(): boolean {
  return document.querySelector(".tool-pane:not([hidden]) :is(.class-view, .teacher-mode)") !== null;
}

/**
 * The letter of a single-key shortcut, upper case, or null when the press is
 * not one: Ctrl, Alt or ⌘ held, the key held down, typing in a field, or a
 * dialog up.
 */
export function letterKey(e: KeyboardEvent): string | null {
  if (e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return null;
  if (e.key.length !== 1 || isTyping(e.target) || overlayUp()) return null;
  return e.key.toUpperCase();
}

/**
 * A box being typed in is finished with first, as a click elsewhere would
 * finish it: its change is kept, and the focus doesn't stay behind in a page
 * that is no longer on the screen.
 */
export function leaveField(): void {
  const at = document.activeElement;
  if (at instanceof HTMLElement && at !== document.body) at.blur();
}
