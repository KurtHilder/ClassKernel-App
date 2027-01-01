import { create } from "zustand";
import { useShallow } from "zustand/react/shallow";
import { backupStamp, nowIso, today } from "../lib/id";
import { NotSaved, Snapshot, diskFS, folderFinds, getFS, isTauri, onWorkWrite, setFolder } from "../lib/fs";
import { isEmptied } from "../lib/dataFiles";
import { unreadableIn } from "../lib/dataRows";
import { FolderAway, Missing, REMOVED_AFTER_MS, SendReport, countAsRemoved, holdsSameData, needsALook, sendChanges, takeInFirst } from "../lib/batchSync";
import * as repo from "../lib/repo";
import {
  LocalPaths,
  SettleTracker,
  SyncReport,
  changedFiles,
  decideBoot,
  describeError,
  endOfflineSession,
  filesInBackups,
  isReady,
  localPaths,
  matchCopy,
  mendCopy,
  readSession,
  readSource,
  readState,
  sameFolder,
  startOfflineSession,
  walk,
  writeSource,
  writeState,
} from "../lib/offline";
import { seedDemoData } from "../lib/demo";
import {
  isLessonRunning,
  isSeatingLocked,
  lessonRunningKey,
  markUnmarkedPresent,
  readLessonRunning,
  readLessonStart,
  readSeatedAt,
  seatedKey,
} from "../lib/lessonState";
import { PIN_HINT, hashPin, isValidPin, pinMatches } from "../lib/pin";
import { classNameTaken } from "../lib/classNames";
import { enterDock, enterFullscreen, restoreWindow } from "../lib/teachingWindow";
import { readScreenPrefs, saveScreenPrefs, screenOf, whatChanged } from "../lib/screenPrefs";
import { setTimeZone } from "../lib/time";
import { applyRenames, describeRenames, shortenCodes } from "../lib/behaviourCodes";
import { DEFAULT_NOTE_SECTIONS, Note, NoteKind, renameSectionInNotes } from "../lib/notes";
import { withQuestionCounts, withQuestionIds, withQuestionTotals } from "../lib/questionMarks";
import { DASHBOARDS_ID, pluginById } from "../plugins/registry";
import * as switcher from "../lib/toolSwitch";
import { isUndo } from "../lib/undo";
import {
  Assessment,
  AssessmentQuestion,
  AttendanceEntry,
  BathroomVisit,
  BehaviourCode,
  examWeightFor,
  BehaviourEvent,
  ClassInfo,
  CognitiveLevel,
  DEFAULT_ROOM_CONFIG,
  DEFAULT_SCHOOL_CALENDAR,
  DEFAULT_SEATING_PREFS,
  DEFAULT_USER_PREFS,
  Desk,
  LessonRecord,
  Mark,
  QuestionMark,
  RoomConfig,
  SchoolCalendar,
  SeatAssignment,
  SeatingPrefs,
  Student,
  TeachingStyle,
  TimerPreset,
  TimetableEntry,
  TopicEntry,
  UserPrefs,
} from "../lib/types";

export type View =
  | "home"
  | "timetable"
  | "roster"
  | "attendance"
  | "layout"
  | "import"
  | "seating"
  | "lesson"
  | "behaviourLog"
  | "assessments"
  | "notes"
  | "classInfo"
  | "plugin"
  | "settings";

const DATA_DIR_KEY = "classkernel.dataDir";
const draftsKey = (className: string) => `classkernel.noteDrafts.${className}`;
const longDraftsKey = (className: string) => `classkernel.longNoteDrafts.${className}`;

/** A note typed and kept as a draft (Draft in the quick-note box) until it's sent, thrown away, or the lesson ends. */
export interface NoteDraft {
  text: string;
  tags: string[];
}

/** A detailed note or a Form F as far as it's been written, kept until it's saved or thrown away. */
export interface LongNoteDraft {
  studentId: string;
  /** YYYY-MM-DD */
  date: string;
  sections: Record<string, string>;
}

/** What a draft is kept under: the note that's being changed, or the kind of the new one and whom it's about. */
export const longDraftKey = ({ kind, noteId, studentId }: Pick<NoteEditorRequest, "kind" | "noteId" | "studentId">) =>
  noteId ? `${kind}|${noteId}` : `${kind}|new|${studentId}`;

/** Something about the teacher's files that they should know. It stays above the page until it's dismissed, or over. */
export interface Notice {
  /** What it's about: a newer one takes its place. */
  id: "backup" | "emptied" | "unreadable" | "room";
  title: string;
  /** One for each file or value. */
  items: string[];
  /** What it means, or what to do. */
  advice: string;
  action?: { label: string; run: () => void };
}

/** Which note box is open: a quick note, a detailed note or a Form F, new or an existing one. */
export interface NoteEditorRequest {
  kind: NoteKind;
  /** "" = about the whole lesson (quick notes), or not chosen yet. */
  studentId: string;
  /** Editing this note; left out, a new one. */
  noteId?: string;
  /** Opened from a seat: the student can't be changed in the box. */
  fixedStudent?: boolean;
  /** A Form F to show as the printable form rather than to edit. */
  print?: boolean;
}

function readDrafts<T>(key: string): Record<string, T> {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Record<string, T>) : {};
  } catch {
    return {};
  }
}

function writeDrafts<T>(key: string, drafts: Record<string, T>) {
  try {
    if (Object.keys(drafts).length) localStorage.setItem(key, JSON.stringify(drafts));
    else localStorage.removeItem(key);
  } catch {
    // Kept for this session only.
  }
}
const KEEP_COPY_KEY = "classkernel.keepLocalCopy";

/** How long the launch waits for a missing data folder before opening this computer's copy. */
export const WAIT_FOR_FOLDER_MS = 30_000;

/** How often changes go to the data folder: every 2, 5 or 10 minutes, only at natural pauses, or right after each save. */
export type SendEvery = "2" | "5" | "10" | "pauses" | "now";
export const SEND_EVERY: SendEvery[] = ["2", "5", "10", "pauses", "now"];
const SEND_KEY = "classkernel.sendEvery";

/** How often this computer sends changes to the data folder (Settings → Data; every 2 minutes unless changed). */
export function sendEvery(): SendEvery {
  try {
    const v = localStorage.getItem(SEND_KEY) as SendEvery | null;
    return v && SEND_EVERY.includes(v) ? v : "2";
  } catch {
    return "2";
  }
}

/** Whether this computer keeps its own copy of the data folder (Settings → Data; on unless switched off). */
export function keepLocalCopy(): boolean {
  try {
    return localStorage.getItem(KEEP_COPY_KEY) !== "0";
  } catch {
    return true;
  }
}

/**
 * Where the data comes from when it isn't simply the data folder:
 * - waiting: the saved folder isn't there yet (Google Drive still starting);
 * - copy: working from this computer's copy; `back` once the folder has
 *   returned, until its changes are sent there (returnToFolder);
 * - batched: working in this computer's copy too, with the folder there.
 */
export type FolderStatus =
  | { kind: "waiting"; realDir: string; since: number; copyAvailable: boolean }
  | { kind: "copy"; realDir: string; copyRefreshedAt: string; back: boolean }
  /**
   * Working in this computer's copy, sending the changes to the data folder
   * (realDir) every few minutes and at natural pauses (batchSync.ts).
   * `failed`: files the last send couldn't take across (tried again next
   * time); `lastError`: why the last send, or a file in it, didn't go.
   */
  | {
      kind: "batched";
      realDir: string;
      lastSent: string | null;
      pending: boolean;
      driveAway: boolean;
      sending: boolean;
      failed: Array<{ file: string; error: string }>;
      lastError: string | null;
    };

/** A toast message, optionally with a single action (usually Undo). */
export interface Toast {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

/** An in-app modal replacing window.confirm / window.prompt. */
export interface DialogRequest {
  kind: "confirm" | "prompt";
  title: string;
  body?: string;
  confirmLabel?: string;
  /** Style the confirm button as destructive. */
  danger?: boolean;
  placeholder?: string;
  initial?: string;
  /** Mask the prompt's input and offer a number pad (PIN entry). */
  secret?: boolean;
  /** The most characters the prompt's input takes. */
  maxLength?: number;
}

export interface AppState {
  booted: boolean;
  demoMode: boolean;
  dataDir: string | null;
  classes: ClassInfo[];
  currentClass: string | null;
  view: View;
  /** Distraction-free teaching layout: hides all chrome, shows only the seating view. */
  focusMode: boolean;
  /** Which teaching mode is showing while focusMode is on. */
  focusStyle: TeachingStyle;
  /**
   * When the open class's seats were last assigned (localStorage, see
   * lessonState.ts). Mirrored here so every Randomise button re-renders the
   * moment the lock is set or lifted.
   */
  seatingLockedAt: string | null;
  /**
   * When the open class's lesson was started (localStorage, see lessonState.ts),
   * mirrored so the Start / End lesson buttons flip the moment it changes.
   */
  lessonRunningSince: string | null;
  /** Id of the plugin the "plugin" view is showing (see src/plugins/registry.ts). */
  activePlugin: string | null;
  /**
   * The tools open in the background, in the order they were opened: each
   * keeps its state until closed, like an app (see lib/toolSwitch.ts).
   */
  openTools: string[];
  /** Most recently used first: open tool ids and "classroom", for Ctrl+Tab and closing. */
  switchOrder: string[];
  /** The classroom page under the tools: where "Back to the classroom" goes (never "plugin"). */
  classroomView: View;
  /** The student the Dashboard's Student tab shows; null = the Class tab. */
  dashboardStudent: string | null;
  toast: Toast | null;
  dialog: DialogRequest | null;
  /**
   * Privacy mode covers marks/analysis screens until the teacher taps "Show
   * student details". Deliberately not persisted, and cleared on every
   * navigation / class switch / teaching-mode entry, so leaving a sensitive
   * screen always re-arms the cover.
   */
  sensitiveRevealed: boolean;
  /** Set when a file write failed; the teacher's edits are still in memory. */
  saveError: { label: string } | null;
  notices: Notice[];
  /** Null while the data folder itself is open (see FolderStatus). */
  folderStatus: FolderStatus | null;
  /** What a send did that needs a look, until the teacher dismisses it. */
  syncReport: SyncReport | null;

  behaviourCodes: BehaviourCode[];
  students: Student[];
  attendance: AttendanceEntry[];
  behaviourEvents: BehaviourEvent[];
  bathroomVisits: BathroomVisit[];
  desks: Desk[];
  seating: SeatAssignment[];
  seatingPrefs: SeatingPrefs;
  lessons: LessonRecord[];
  assessments: Assessment[];
  marks: Mark[];
  assessmentQuestions: AssessmentQuestion[];
  questionMarks: QuestionMark[];
  /** Parent-report comment per student id (report_comments.csv). */
  reportComments: Record<string, string>;
  /** The open class's notes (notes.csv): quick, detailed and Form F. */
  notes: Note[];
  /** The open class's note drafts, by student id ("" = the lesson), kept on this computer until the lesson ends. */
  noteDrafts: Record<string, NoteDraft>;
  /** Detailed notes and Forms F not saved yet, by longDraftKey. */
  longNoteDrafts: Record<string, LongNoteDraft>;
  /** The note box that's open, if any (shown over every screen, teaching mode too). */
  noteEditor: NoteEditorRequest | null;
  /** The notes' sections, which are also the quick notes' tags (note_sections.csv, app-wide). */
  noteSections: string[];
  roomConfig: RoomConfig;
  /** The room that the open class shares with others, whose drawing `desks` and `roomConfig` are. Null: they're the class's own. */
  sharedRoom: string | null;
  /** The shared room that the open class should have, but that can't be read just now. It has its own for so long. */
  lostRoom: string | null;
  /** Every room that classes share or can share (store/sharedRooms.ts). */
  sharedRooms: string[];
  // App-wide, loaded once with the data folder.
  topics: TopicEntry[];
  cognitiveLevels: CognitiveLevel[];
  userPrefs: UserPrefs;
  timerPresets: TimerPreset[];
  /** The lessons of every day of the cycle, with those of all classes (timetable.csv). */
  timetable: TimetableEntry[];
  /** The cycle, the terms and the days off (school_calendar.csv). */
  schoolCalendar: SchoolCalendar;

  boot(): Promise<void>;
  /**
   * Open a folder the teacher chose. While this computer has changes not yet
   * copied back, the chosen folder is taken as where the data folder is now:
   * the changes are copied into it (after a confirm).
   */
  chooseDataDir(path: string): Promise<void>;
  pickAndSetDataDir(): Promise<void>;
  /** Load the data folder into the app: from the folder itself ("data"), or from this computer's copy of it ("copy"). */
  openFolder(path: string, opts: { kind: "data" | "copy"; create?: boolean; keepClass?: boolean }): Promise<void>;
  /** Stop waiting for the data folder and work from this computer's copy. */
  openLocalCopy(): Promise<void>;
  /** Copy this computer's changes back into the data folder now (it must be ready). */
  syncNow(): Promise<void>;
  dismissSyncReport(): void;
  /** Send this computer's changes to the data folder now, taking in any made elsewhere (Send now). */
  sendNow(): Promise<void>;
  /** A natural pause (End lesson, Done marking, another class): send, join and take in changes from elsewhere. */
  naturalPause(): void;
  /** How often changes are sent to the data folder (this computer only). */
  setSendEvery(every: SendEvery): Promise<void>;
  /** Stop sending in batches, everything sent first; resolves false if something couldn't be sent. */
  stopBatching(): Promise<boolean>;
  /** Switch this computer's copy on or off (Settings → Data); off also removes it, once its changes are in the data folder. */
  setKeepLocalCopy(on: boolean): Promise<void>;
  setView(view: View): void;
  /** Open one of the enabled plugins full-pane (or bring it back to the front, as it was left). */
  openPlugin(id: string): void;
  /** Close an open tool; if it was in front, go back to what was used before it. */
  closeTool(id: string): void;
  /** Back to the classroom page the teacher was on, leaving the tools open. */
  goToClassroom(): void;
  /** Ctrl+Tab: back to whatever was in front before (a tool or the classroom). */
  switchBack(): void;
  /** Open the Dashboard on one student's tab (null = back to the Class tab). */
  openStudentDashboard(studentId: string | null): void;
  /** Enter or leave teaching mode; style defaults to the one chosen in Settings. */
  setFocusMode(on: boolean, style?: TeachingStyle): void;
  /** Whether the open class's seats have already been assigned this lesson. */
  seatingLocked(): boolean;
  /** Record a seat assignment for the open class — locks it for the lesson. */
  markSeated(): void;
  /** Lift the lock for the open class (End lesson, or after the PIN). */
  unlockSeating(): void;
  /** Ask for the reseat PIN (creating one if none is set); true if unlocked. */
  requestSeatingUnlock(): Promise<boolean>;
  /** Whether the open class has a lesson running (started, not yet ended). */
  lessonRunning(): boolean;
  /**
   * Start the open class's lesson and mark every student without a mark today
   * present. Resolves to the marks it made, or null if one was already running.
   */
  startLesson(): Promise<AttendanceEntry[] | null>;
  /** The lesson is over (End lesson): the button goes back to Start lesson. */
  stopLesson(): void;
  showToast(message: string, action?: { label: string; run: () => void }): void;
  revealSensitive(): void;
  confirmDialog(opts: Omit<DialogRequest, "kind" | "placeholder" | "initial">): Promise<boolean>;
  promptDialog(opts: Omit<DialogRequest, "kind" | "danger">): Promise<string | null>;
  /** Called by the dialog component with the outcome (false/null = cancelled). */
  resolveDialog(result: boolean | string | null): void;
  retrySave(): Promise<void>;
  dismissNotice(id: Notice["id"]): void;

  /** False when it wasn't created: the name is taken (a message says so) or it couldn't be saved (the save-error banner does). */
  createClass(info: ClassInfo): Promise<boolean>;
  /** Every class's students, read from disk (the current class's from memory). */
  loadAllStudents(): Promise<Map<string, Student[]>>;
  openClass(name: string): Promise<void>;
  /** False when it couldn't be saved (the save-error banner says so). */
  updateClassInfo(info: ClassInfo): Promise<boolean>;
  /** False when it wasn't renamed; a message says why. */
  renameClass(oldName: string, newName: string): Promise<boolean>;

  setStudents(students: Student[]): Promise<void>;
  setAttendance(entries: AttendanceEntry[]): Promise<void>;
  addBehaviourEvent(event: BehaviourEvent): Promise<void>;
  removeBehaviourEvent(timestamp: string, studentId: string, code: string): Promise<void>;
  /** Record several events in one write (batch entry). */
  addBehaviourEvents(events: BehaviourEvent[]): Promise<void>;
  /** Undo a batch: remove the events with this timestamp and code for these students. */
  removeBehaviourEvents(timestamp: string, code: string, studentIds: string[]): Promise<void>;
  setBehaviourEvents(events: BehaviourEvent[]): Promise<void>;
  setBehaviourCodes(codes: BehaviourCode[]): Promise<void>;
  /**
   * Rename one behaviour's code, carrying it into every class's log so each
   * logged event keeps its button. Resolves false (nothing changed) on a clash.
   */
  renameBehaviourCode(oldCode: string, newCode: string): Promise<boolean>;
  setBathroomVisits(visits: BathroomVisit[]): Promise<void>;
  /** Begin a bathroom trip for the student (no-op if one is already running). */
  startBathroomVisit(studentId: string): Promise<void>;
  /** Close the student's running trip outside, stamping the return time. */
  endBathroomVisit(studentId: string): Promise<void>;
  setDesks(desks: Desk[]): Promise<void>;
  setRoomConfig(config: RoomConfig): Promise<void>;
  setSeating(seats: SeatAssignment[]): Promise<void>;
  setSeatingPrefs(prefs: SeatingPrefs): Promise<void>;
  /** Save (or clear, with "") one student's parent-report comment. */
  setReportComment(studentId: string, comment: string): Promise<void>;
  /** Add a note, or replace the one with its id. */
  saveNote(note: Note): Promise<void>;
  /** Remove a note; resolves to it (for Undo), or null if there was none. */
  deleteNote(id: string): Promise<Note | null>;
  setNoteSections(sections: string[]): Promise<void>;
  /** Rename a section, in every class's notes too. Resolves false on a clash or a blank name. */
  renameNoteSection(from: string, to: string): Promise<boolean>;
  /** Keep (or, with null, drop) a note draft for a student ("" = the lesson). */
  setNoteDraft(studentId: string, draft: NoteDraft | null): void;
  /** The lesson ended: every draft for the open class is thrown away. */
  clearNoteDrafts(): void;
  setLongNoteDraft(key: string, draft: LongNoteDraft | null): void;
  openNoteEditor(request: NoteEditorRequest): void;
  closeNoteEditor(): void;
  addLessonRecords(records: LessonRecord[]): Promise<void>;
  setAssessments(assessments: Assessment[]): Promise<void>;
  setMarks(marks: Mark[]): Promise<void>;
  /** Give the marks too if they moved with their questions: the two change, and are saved, together. */
  setAssessmentQuestions(questions: AssessmentQuestion[], questionMarks?: QuestionMark[]): Promise<void>;
  setQuestionMarks(marks: QuestionMark[]): Promise<void>;
  setTopics(topics: TopicEntry[]): Promise<void>;
  setCognitiveLevels(levels: CognitiveLevel[]): Promise<void>;
  setUserPrefs(prefs: UserPrefs): Promise<void>;
  setTimerPresets(presets: TimerPreset[]): Promise<void>;
  setTimetable(timetable: TimetableEntry[]): Promise<void>;
  setSchoolCalendar(calendar: SchoolCalendar): Promise<void>;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
// One poll at a time: for the missing folder at launch, or for its return.
let pollTimer: ReturnType<typeof setTimeout> | undefined;
const stopPolling = () => {
  if (pollTimer) clearTimeout(pollTimer);
  pollTimer = undefined;
};
/** The waits involved (the browser demo's ?simulate=folder-missing shortens them). */
export const folderTiming = {
  waitMs: WAIT_FOR_FOLDER_MS,
  pollMs: 2000,
  returnPollMs: 10_000,
  settleMs: 30_000,
  /** How long the app waits, as it opens from this computer's copy, for what's new in the data folder. */
  takeInMs: 5000,
  /** Between two looks for files that aren't shown. */
  lookAgainMs: 1000,
};
/** A minute, for the send interval (the browser demo's ?simulate=drive shortens it), and how soon after a save a send follows "With every save". */
export const sendTiming = { minuteMs: 60_000, saveMs: 1000 };
/** Set in the browser demo with ?simulate=drive: the demo folder behaves as a synced one, with this computer's copy. */
let simulateDrive = false;
export function setSimulateDrive(on: boolean): void {
  simulateDrive = on;
}
/** Set in the browser demo with ?simulate=folder-missing: hides the demo folder after seeding. */
let simulateMissingFolder: ((dataDir: string) => Promise<void>) | null = null;
export function setSimulateMissingFolder(fn: ((dataDir: string) => Promise<void>) | null): void {
  simulateMissingFolder = fn;
}
let dialogResolve: ((result: boolean | string | null) => void) | null = null;
/**
 * What each file is that couldn't be saved, in the teacher's words, and the
 * class it was typed in. What was to be in it is kept by QueuedFS.
 */
const unsavedLabels = new Map<string, { label: string; cls: string | null }>();
/** Changes across several files that didn't all work out: they're gone through again as a whole. */
const toRedo = new Map<string, () => Promise<void>>();
/** The saves under way: some have a first step (reading what's there, making a folder) before they write. */
const saves = new Set<Promise<boolean>>();
/** Settles once everything saved so far is on the disk (or couldn't be). */
async function everythingSaved(): Promise<void> {
  do {
    await Promise.all(saves);
    await getFS().flush();
  } while (saves.size > 0);
  if (useApp.getState().saveError) await saveFailedAgain();
}

/** The banner names everything that isn't on the disk yet, and goes once it all is. */
function showUnsaved(): void {
  const { currentClass, saveError } = useApp.getState();
  const files = getFS().notSaved();
  for (const file of [...unsavedLabels.keys()]) if (!files.includes(file)) unsavedLabels.delete(file);
  const labels = files.map((file) => {
    const { label, cls } = unsavedLabels.get(file) ?? { label: file.slice(file.lastIndexOf("/") + 1), cls: null };
    return cls && cls !== currentClass ? `${label} (${cls})` : label;
  });
  const all = [...new Set([...labels, ...toRedo.keys()])];
  const label = all.length > 1 ? `${all.slice(0, -1).join(", ")} and ${all[all.length - 1]}` : (all[0] ?? null);
  if (label !== (saveError?.label ?? null)) useApp.setState({ saveError: label === null ? null : { label } });
}

let savingAgain: Promise<boolean> | null = null;
/** Try everything that couldn't be saved once more. Resolves true if it's all on the disk. */
async function saveFailedAgain(): Promise<boolean> {
  // A try under way may have been too early.
  if (savingAgain && (await savingAgain)) return true;
  return (savingAgain ??= tryAgain().finally(() => (savingAgain = null)));
}
async function tryAgain(): Promise<boolean> {
  const failed = getFS().notSaved();
  let isSaved = await getFS().saveAgain();
  for (const [label, redo] of isSaved ? [...toRedo] : []) {
    try {
      await redo();
      toRedo.delete(label);
    } catch (e) {
      console.error(`Still couldn't save ${label}`, e);
      isSaved = false;
    }
  }
  // A new class or shared room can be listed now.
  const { dataDir } = useApp.getState();
  const isListed = failed.some((file) => file.endsWith("/class.md") || file.includes("/layouts/"));
  if (dataDir && isSaved && isListed) {
    const lists = await Promise.all([repo.listClasses(dataDir), repo.listSharedRooms(dataDir)]).catch(() => null);
    if (lists && useApp.getState().dataDir === dataDir) useApp.setState({ classes: lists[0], sharedRooms: lists[1] });
  }
  showUnsaved();
  return isSaved;
}

/** What was in the notices that were dismissed: the same again isn't news. */
const dismissed = new Map<Notice["id"], string>();
const contentOf = ({ title, items }: Notice) => JSON.stringify([title, items]);
function tell(notice: Notice): void {
  if (dismissed.get(notice.id) === contentOf(notice)) return;
  useApp.setState(({ notices }) => ({ notices: [...notices.filter(({ id }) => id !== notice.id), notice] }));
}
/** It's over. */
function untell(id: Notice["id"]): void {
  dismissed.delete(id);
  if (useApp.getState().notices.some((n) => n.id === id)) useApp.setState(({ notices }) => ({ notices: notices.filter((n) => n.id !== id) }));
}

/** A tool switched off closes with it (see keepSwitchedOn in lib/toolSwitch.ts). */
function closeSwitchedOff(s: Pick<AppState, "openTools" | "switchOrder">, prefs: UserPrefs): Pick<AppState, "openTools" | "switchOrder"> {
  const kept = switcher.keepSwitchedOn(s.openTools, s.switchOrder, prefs.enabledPlugins);
  return { openTools: kept.open, switchOrder: kept.order };
}

/**
 * Wrap every file write so a failure surfaces as a banner instead of a silent
 * unhandled rejection. The in-memory edit is kept either way. Resolves false
 * when the write failed and the banner is showing for it. What was to be in a
 * file that couldn't be written is kept, and written with the next save that
 * works. `asWhole`: that isn't enough, as what comes after it in `fn` has to be
 * done as well.
 */
export function guarded(label: string, fn: () => Promise<void>, asWhole = false): Promise<boolean> {
  const save = tryToSave(label, fn, asWhole);
  saves.add(save);
  void save.then(() => saves.delete(save));
  return save;
}
async function tryToSave(label: string, fn: () => Promise<void>, asWhole: boolean): Promise<boolean> {
  const { dataDir, currentClass } = useApp.getState();
  try {
    await fn();
    toRedo.delete(label);
    showUnsaved();
    if (useApp.getState().saveError && !savingAgain) void saveFailedAgain();
    return true;
  } catch (e) {
    console.error(`Save failed: ${label}`, e);
    const inClass = dataDir && currentClass ? `${repo.classDir(dataDir, currentClass)}/` : null;
    for (const file of e instanceof NotSaved ? e.paths : []) unsavedLabels.set(file, { label, cls: inClass && file.startsWith(inClass) ? currentClass : null });
    if (asWhole || !(e instanceof NotSaved)) toRedo.set(label, fn);
    showUnsaved();
    return false;
  }
}

/** Where the drawing on screen is kept: in the open class's folder, or in the room that it shares. */
const roomOnScreen = ({ sharedRoom, currentClass }: AppState): repo.RoomOf | null => (sharedRoom ? { shared: sharedRoom } : currentClass);

export const useApp = create<AppState>((set, get) => {
  return {
  booted: false,
  demoMode: false,
  dataDir: null,
  classes: [],
  currentClass: null,
  view: "home",
  focusMode: false,
  focusStyle: "room",
  seatingLockedAt: null,
  lessonRunningSince: null,
  activePlugin: null,
  openTools: [],
  switchOrder: [switcher.CLASSROOM],
  classroomView: "home",
  dashboardStudent: null,
  toast: null,
  dialog: null,
  sensitiveRevealed: false,
  saveError: null,
  notices: [],
  folderStatus: null,
  syncReport: null,

  behaviourCodes: [],
  students: [],
  attendance: [],
  behaviourEvents: [],
  bathroomVisits: [],
  desks: [],
  seating: [],
  seatingPrefs: DEFAULT_SEATING_PREFS,
  lessons: [],
  assessments: [],
  marks: [],
  assessmentQuestions: [],
  questionMarks: [],
  reportComments: {},
  notes: [],
  noteDrafts: {},
  longNoteDrafts: {},
  noteEditor: null,
  noteSections: [...DEFAULT_NOTE_SECTIONS],
  roomConfig: DEFAULT_ROOM_CONFIG,
  sharedRoom: null,
  lostRoom: null,
  sharedRooms: [],
  topics: [],
  cognitiveLevels: [],
  // (This computer's text size already counts on the first screen, before the data folder is open.)
  userPrefs: { ...DEFAULT_USER_PREFS, ...readScreenPrefs() },
  timerPresets: [],
  timetable: [],
  schoolCalendar: DEFAULT_SCHOOL_CALENDAR,

  async boot() {
    try {
      if (!isTauri()) {
        // Browser demo mode: seed an in-memory dataset so every view works.
        const dataDir = await seedDemoData();
        set({ demoMode: true });
        if (simulateMissingFolder) {
          await simulateMissingFolder(dataDir);
        } else {
          await get().openFolder(dataDir, { kind: "data" });
          return;
        }
      }
      const paths = await localPaths();
      let saved: string | null = null;
      try {
        saved = localStorage.getItem(DATA_DIR_KEY);
      } catch {
        // Fall back to the copy's own record below.
      }
      saved ??= (await readState(paths))?.dataDir ?? null;
      const session = await readSession(paths);
      // Not to be kept, with nothing in it still to be sent: it couldn't (all) be removed before.
      const isLeft = await Promise.all([paths.copy, paths.base, paths.backups].map((dir) => diskFS().exists(dir)));
      if (!session && !keepLocalCopy() && isLeft.includes(true)) await removeCopy(paths);
      const target = session?.realDir ?? saved;
      const ready = target ? await isReady(target) : false;
      const plan = decideBoot({ savedDir: saved, session, ready, source: await readSource(paths) });
      if (plan.kind === "open") {
        try {
          await get().openFolder(plan.dir, { kind: "data" });
        } catch (e) {
          // The folder went away (or turned unreadable) while loading.
          console.warn("Couldn't open the data folder", e);
          waitForFolder(plan.dir, !!session || !!(await readSource(paths)));
        }
      } else if (plan.kind === "wait") {
        waitForFolder(plan.realDir, plan.copyAvailable);
      }
    } catch (e) {
      console.warn("Start-up failed", e);
    } finally {
      set({ booted: true });
    }
  },

  async chooseDataDir(path: string) {
    if (!(await stopBatchingNow())) {
      get().showToast("This computer's latest changes haven't reached your data folder yet — try again once Google Drive is back");
      return;
    }
    if (path !== get().dataDir && get().saveError && !(await saveFailedAgain())) {
      const ok = await get().confirmDialog({
        title: "Open another folder without saving?",
        body: `${UNSAVED_BODY(get().saveError?.label ?? "")} If you open another folder now, those changes are lost.`,
        confirmLabel: "Open anyway",
        danger: true,
      });
      if (!ok) return;
    }
    const paths = await localPaths();
    const session = await readSession(paths);
    const isMoved = !!session && (await isReady(path)) && (await holdsSameData(paths, path));
    if (session && (await changedFiles(paths)).length > 0) {
      // Only the data folder itself (wherever it is now) can take these
      // changes; they have no place in an empty or unrelated folder.
      if (!isMoved) {
        get().showToast("That folder doesn't hold your ClassKernel data — choose the folder with behaviours.csv and classes/ in it");
        return;
      }
      const ok = await get().confirmDialog({
        title: "Copy this computer's changes there?",
        body: `This computer has changes made while your data folder wasn't available. They'll be copied into ${path}, joined with anything changed there meanwhile.`,
        confirmLabel: "Copy and open",
      });
      if (!ok) return;
    }
    if (isMoved) {
      stopPolling();
      toldAway = true;
      try {
        // It carries on from this computer's copy, and sends the changes there.
        await get().openFolder(path, { kind: "data", keepClass: true });
      } catch (e) {
        console.warn("Couldn't open the folder", e);
        await openCopy(paths, session.realDir);
        get().showToast("Couldn't copy your changes there — still working from this computer's copy");
      }
      return;
    }
    stopPolling();
    // This computer's copy is of another folder, with nothing in it to send there.
    if (session) await endOfflineSession(paths);
    await get().openFolder(path, { kind: "data", create: true });
  },

  async pickAndSetDataDir() {
    const picked = await getFS().pickFolder();
    if (picked) await get().chooseDataDir(picked);
  },

  async openFolder(path, { kind, create = false, keepClass = false }) {
    if (batchedStatus()) await stopBatchingNow();
    const opening = ++openings;
    const isNew = path !== get().dataDir;
    if (isNew) getFS().forgetUnsaved(path);
    const paths = await localPaths();
    const keepsCopies = isTauri() || !!simulateMissingFolder || simulateDrive;
    // Google Drive may not show a file just when the app opens. So it opens from this computer's copy whenever there is one.
    let inCopy = kind === "copy";
    if (kind === "data") {
      await repo.ensureDataDir(path, create).catch((e) => {
        if (isNew) getFS().forgetUnsaved(path);
        throw e;
      });
      if (isTauri()) {
        try {
          localStorage.setItem(DATA_DIR_KEY, path);
        } catch {
          // state.json below still remembers it.
        }
      }
      if (keepsCopies) {
        void writeState(paths, path).catch((e) => console.warn("Couldn't record the data folder", e));
        inCopy = await hasCopyOf(paths, path);
      }
    }
    if (inCopy) {
      await startOfflineSession(paths, path);
      await mendCopy(paths);
    }
    getFS().forgetUnsaved(path, true);
    if (isNew) {
      toRedo.clear();
      lookForUnreadable(path);
      untell("emptied");
      untell("backup");
    }
    // The copy stands in for the folder, under the folder's own paths: whatever the folder does, nothing here has to change.
    setFolder(path, null, inCopy ? paths.copy : null);
    takeInUntil = inCopy && kind === "data" ? Date.now() + folderTiming.takeInMs : 0;
    if (inCopy) await takeInFirst(paths, path, null, takeInUntil);
    else await filesInBackups(paths, path).then((files) => folderFinds().expect(files), (e) => console.warn("Couldn't look in the backups", e));
    const { userPrefs, ...lists } = await loadAppWide(path, create);
    setTimeZone(userPrefs.timeZone);
    const previous = get().currentClass;
    set({ dataDir: path, userPrefs, ...lists, currentClass: null, ...closeSwitchedOff(get(), userPrefs) });
    const { classes } = lists;
    if (kind === "copy") set({ folderStatus: { kind: "copy", realDir: path, copyRefreshedAt: "", back: false } });
    else if (inCopy) workBatched(path);
    else set({ folderStatus: null });
    const active = classes.filter((c) => !c.archived);
    const reopen = keepClass && previous && classes.some((c) => c.name === previous) ? previous : active[0]?.name;
    // Opening a class while sending in batches is a pause: what's waiting goes now.
    showUnsaved();
    if (reopen) {
      await get().openClass(reopen);
      // Not only that class: the folder went away while it was being read.
      if (!inCopy && get().currentClass === null && !(await isReady(path))) throw new Error(`${path} can't be read just now`);
    } else if (batchedStatus()) void send(true);
    if (kind === "copy") return;
    if (inCopy) carryOn(paths, path);
    else if (keepsCopies) backUpAndCopy(paths, path, opening);
    void sendChain.then(shortenLongCodes);
  },

  async openLocalCopy() {
    const status = get().folderStatus;
    if (status?.kind !== "waiting") return;
    stopPolling();
    await openCopy(await localPaths(), status.realDir);
  },

  async syncNow() {
    const status = get().folderStatus;
    if (status?.kind !== "copy") return;
    if (!(await isReady(status.realDir))) {
      get().showToast("Your data folder still isn't available");
      return;
    }
    await returnToFolder(status.realDir);
  },

  dismissSyncReport() {
    set({ syncReport: null });
  },

  async sendNow() {
    if (!batchedStatus()) return;
    toldMissing = [];
    if (await send(true)) return;
    // Asked for: say why it didn't go (replacing any first-time notice).
    const s = batchedStatus();
    get().showToast(
      s?.driveAway
        ? "Still can't reach your data folder — your changes are safe on this computer"
        : `Not everything could be sent yet${s?.failed[0] ? ` (${s.failed[0].file})` : ""} — it's tried again with the next send`,
    );
  },

  naturalPause() {
    if (batchedStatus()) void send(true);
  },

  async setSendEvery(every) {
    try {
      localStorage.setItem(SEND_KEY, every);
    } catch {
      // Applies for this session only.
    }
    armSendTimer();
    if (every === "now" && unsent) sendSoon();
  },

  stopBatching() {
    return stopBatchingNow();
  },

  async setKeepLocalCopy(on) {
    try {
      localStorage.setItem(KEEP_COPY_KEY, on ? "1" : "0");
    } catch {
      // Applies for this session only.
    }
    // One after the other: switched off and on again, the copy may still be on its way out.
    switching = switching
      .then(() => stopping)
      .then(() => (keepLocalCopy() === on ? switchCopy(on) : undefined))
      .catch((e) => console.warn("Couldn't switch this computer's copy on or off", e));
    await switching;
  },

  setView(view) {
    if (view === "plugin") {
      set({ view, sensitiveRevealed: false });
      return;
    }
    // A classroom page: any open tools stay open behind it (activePlugin only
    // names the one in front), and it is where "Back to the classroom" goes.
    set({
      view,
      classroomView: view,
      activePlugin: null,
      switchOrder: switcher.touch(get().switchOrder, switcher.CLASSROOM),
      sensitiveRevealed: false,
    });
  },

  openPlugin(id) {
    const { openTools, switchOrder } = get();
    const { open, order, closed } = switcher.openTool(openTools, switchOrder, id);
    set({ view: "plugin", activePlugin: id, openTools: open, switchOrder: order, sensitiveRevealed: false });
    if (closed) {
      const name = pluginById(closed)?.name ?? "A tool";
      get().showToast(`${name} was closed: only ${switcher.MAX_OPEN_TOOLS} tools stay open at once`);
    }
  },
  closeTool(id) {
    const { openTools, switchOrder, view, activePlugin } = get();
    if (!openTools.includes(id)) return;
    const { open, order, next } = switcher.closeTool(openTools, switchOrder, id);
    set({ openTools: open, switchOrder: order });
    if (view === "plugin" && activePlugin === id) {
      if (next === switcher.CLASSROOM) get().goToClassroom();
      else get().openPlugin(next);
    }
  },
  goToClassroom() {
    get().setView(get().classroomView);
  },
  switchBack() {
    const { view, activePlugin, switchOrder, openTools } = get();
    const current = view === "plugin" && activePlugin ? activePlugin : switcher.CLASSROOM;
    const to = switcher.previous(switchOrder, current, openTools);
    if (!to) return;
    if (to === switcher.CLASSROOM) get().goToClassroom();
    else get().openPlugin(to);
  },
  openStudentDashboard(studentId) {
    // The dashboards are a plugin. Moving within them keeps the privacy
    // reveal; arriving from another screen re-arms it like any navigation.
    const { view, activePlugin } = get();
    const within = view === "plugin" && activePlugin === DASHBOARDS_ID;
    const { open, order } = switcher.openTool(get().openTools, get().switchOrder, DASHBOARDS_ID);
    set({
      view: "plugin",
      activePlugin: DASHBOARDS_ID,
      openTools: open,
      switchOrder: order,
      dashboardStudent: studentId,
      ...(within ? {} : { sensitiveRevealed: false }),
    });
  },

  setFocusMode(on, style) {
    const { userPrefs, focusStyle } = get();
    const nextStyle = style ?? (on ? userPrefs.teachingStyle : focusStyle);
    set({ focusMode: on, focusStyle: nextStyle, ...(on ? { sensitiveRevealed: false } : {}) });
    // The room plan owns the whole panel; the strip docks to one edge so
    // slides keep the rest. Both are best-effort (see teachingWindow.ts).
    if (!on) void restoreWindow();
    else if (nextStyle === "strip") void enterDock(userPrefs.dockSide, userPrefs.uiScale);
    else void enterFullscreen();
  },

  seatingLocked() {
    const { currentClass, seatingLockedAt } = get();
    return !!currentClass && isSeatingLocked(seatingLockedAt, readLessonStart(currentClass), today());
  },

  markSeated() {
    const { currentClass } = get();
    if (!currentClass) return;
    const at = nowIso();
    try {
      localStorage.setItem(seatedKey(currentClass), at);
    } catch {
      // The in-memory lock still holds for this session.
    }
    set({ seatingLockedAt: at });
  },

  unlockSeating() {
    const { currentClass } = get();
    if (!currentClass) return;
    try {
      localStorage.removeItem(seatedKey(currentClass));
    } catch {
      // Nothing stored to clear.
    }
    set({ seatingLockedAt: null });
  },

  async requestSeatingUnlock() {
    const { userPrefs, promptDialog, showToast } = get();
    if (!userPrefs.reseatPinHash) {
      // No PIN yet: the first unlock sets one, so every later one needs it.
      const pin = await promptDialog({
        title: "Create a reseat PIN",
        body: `Seats can be assigned once per lesson. Choose a PIN (${PIN_HINT}) to unlock another assignment — you'll need it every time from now on. You can change it in Settings → Teaching mode.`,
        confirmLabel: "Next",
        secret: true,
      });
      if (pin === null) return false;
      if (!isValidPin(pin)) {
        showToast(`A PIN must be ${PIN_HINT} — seat assignment stays locked`);
        return false;
      }
      const again = await promptDialog({ title: "Type the PIN again", confirmLabel: "Set PIN", secret: true });
      if (again === null) return false;
      if (again !== pin) {
        showToast("The PINs didn't match — seat assignment stays locked");
        return false;
      }
      await get().setUserPrefs({ ...get().userPrefs, reseatPinHash: await hashPin(pin) });
    } else {
      const pin = await promptDialog({
        title: "Enter PIN to reassign seats",
        body: "Seats have already been assigned this lesson.",
        confirmLabel: "Unlock",
        secret: true,
      });
      if (pin === null) return false;
      if (!(await pinMatches(pin, userPrefs.reseatPinHash))) {
        showToast("Incorrect PIN — seat assignment stays locked");
        return false;
      }
    }
    get().unlockSeating();
    showToast("Seat assignment unlocked");
    return true;
  },

  lessonRunning() {
    const { currentClass, lessonRunningSince } = get();
    return !!currentClass && isLessonRunning(lessonRunningSince, readLessonStart(currentClass), today());
  },

  async startLesson() {
    const { currentClass, students, attendance, setAttendance } = get();
    if (!currentClass || get().lessonRunning()) return null;
    const at = nowIso();
    try {
      localStorage.setItem(lessonRunningKey(currentClass), at);
    } catch {
      // It still counts as running for this session.
    }
    set({ lessonRunningSince: at });
    const marked = markUnmarkedPresent(
      attendance,
      students.map((s) => s.id),
      today(),
    );
    if (marked.added.length) await setAttendance(marked.attendance);
    return marked.added;
  },

  stopLesson() {
    const { currentClass } = get();
    if (!currentClass) return;
    try {
      localStorage.removeItem(lessonRunningKey(currentClass));
    } catch {
      // Nothing stored to clear.
    }
    set({ lessonRunningSince: null });
  },

  showToast(message, action) {
    set({ toast: action ? { message, actionLabel: action.label, onAction: action.run } : { message } });
    if (toastTimer) clearTimeout(toastTimer);
    // Leave undo-able toasts up longer.
    toastTimer = setTimeout(() => set({ toast: null }), action ? 6000 : 2500);
  },

  revealSensitive() {
    set({ sensitiveRevealed: true });
  },

  confirmDialog(opts) {
    dialogResolve?.(false);
    return new Promise<boolean>((resolve) => {
      dialogResolve = resolve as (r: boolean | string | null) => void;
      set({ dialog: { kind: "confirm", ...opts } });
    });
  },

  promptDialog(opts) {
    dialogResolve?.(null);
    return new Promise<string | null>((resolve) => {
      dialogResolve = resolve as (r: boolean | string | null) => void;
      set({ dialog: { kind: "prompt", ...opts } });
    });
  },

  resolveDialog(result) {
    const resolve = dialogResolve;
    dialogResolve = null;
    set({ dialog: null });
    resolve?.(result);
  },

  async retrySave() {
    const isSaved = await saveFailedAgain();
    get().showToast(isSaved ? "Saved" : "Still couldn't save — check the data folder is reachable");
  },

  dismissNotice(id) {
    const notice = get().notices.find((n) => n.id === id);
    if (notice) dismissed.set(id, contentOf(notice));
    set({ notices: get().notices.filter((n) => n.id !== id) });
  },

  async createClass(info) {
    const { dataDir, classes } = get();
    if (!dataDir) return false;
    // The name is the folder: saving over an existing class would replace its details and notes.
    const taken = classNameTaken(info.name, classes);
    if (taken) {
      get().showToast(`There is already a class called ${taken.name}${taken.archived ? " (archived)" : ""}`);
      return false;
    }
    folderFinds().startAfresh(repo.classDir(dataDir, info.name));
    if (!(await guarded("the new class", () => repo.saveClassInfo(dataDir, info)))) return false;
    set({ classes: await repo.listClasses(dataDir) });
    await get().openClass(info.name);
    return true;
  },

  async loadAllStudents() {
    const { dataDir, classes, currentClass, students } = get();
    const out = new Map<string, Student[]>();
    if (!dataDir) return out;
    for (const c of classes) out.set(c.name, c.name === currentClass ? students : await repo.loadStudents(dataDir, c.name));
    return out;
  },

  async openClass(name) {
    const { dataDir, currentClass: open, showToast } = get();
    if (!dataDir) return;
    const turn = ++classTurns;
    if (name !== open) await takeInFirst(await localPaths(), dataDir, name, takeInUntil);
    let why = `Your data folder isn't showing all of ${name}'s files just now, so it wasn't opened`;
    const data = await readClass(dataDir, name).catch((e) => {
      console.error(`Couldn't read the class ${name}`, e);
      why = `${name} wasn't opened, as one of its files can't be read. ${describeError(e).replace(/^.*?(?=classes\/)/, "")}`;
      return null;
    });
    // Another class was asked for meanwhile.
    if (turn !== classTurns) return;
    if (!data) {
      showToast(why, {
        label: "Try again",
        run: () => void get().openClass(name),
      });
      return;
    }
    const { currentClass, toast } = get();
    set({
      currentClass: name,
      dashboardStudent: null,
      ...data,
      noteDrafts: readDrafts<NoteDraft>(draftsKey(name)),
      longNoteDrafts: readDrafts<LongNoteDraft>(longDraftsKey(name)),
      noteEditor: null,
      seatingLockedAt: readSeatedAt(name),
      lessonRunningSince: readLessonRunning(name),
      sensitiveRevealed: false,
      // An Undo still showing is for the class it was made in: pressed now, it would change this one.
      toast: isUndo(toast) && name !== currentClass ? null : toast,
    });
    showUnsaved();
    tellRoom();
    // Another class is a natural pause: send what's waiting, and take in changes made elsewhere.
    if (batchedStatus()) void send(true);
  },

  async updateClassInfo(info) {
    const { dataDir } = get();
    if (!dataDir) return false;
    if (!(await guarded("the class details", () => repo.saveClassInfo(dataDir, info)))) return false;
    set({ classes: await repo.listClasses(dataDir) });
    return true;
  },

  async renameClass(oldName, newName) {
    const { dataDir, classes, folderStatus } = get();
    if (!dataDir || !newName || oldName === newName || (folderStatus && folderStatus.kind !== "batched")) return false;
    const info = classes.find((c) => c.name === oldName);
    if (!info) return false;
    // Its folder would be moved onto the other class's.
    const taken = classNameTaken(newName, classes, oldName);
    if (taken) {
      get().showToast(`There is already a class called ${taken.name}${taken.archived ? " (archived)" : ""}`);
      return false;
    }
    // Moves a folder: done in the data folder itself, not sent file by file.
    let renamed = false;
    try {
      await inDataFolder(async () => {
        await repo.renameClass(dataDir, oldName, newName);
        renamed = true;
        await repo.saveClassInfo(dataDir, { ...info, name: newName });
      });
    } catch (e) {
      console.error("Couldn't rename the class", e);
      // The folder not moving (open in another program, say) is the teacher's to know; class.md is rewritten by the next save.
      if (!renamed) get().showToast(`Couldn't rename the class: ${describeError(e)}`);
    }
    if (!renamed) return false;
    for (const key of [draftsKey, longDraftsKey]) {
      writeDrafts(key(newName), readDrafts(key(oldName)));
      writeDrafts(key(oldName), {});
    }
    set({ classes: await repo.listClasses(dataDir) });
    // Its lessons in the timetable are still its own.
    const { timetable, setTimetable } = get();
    if (timetable.some((e) => e.className === oldName)) await setTimetable(timetable.map((e) => (e.className === oldName ? { ...e, className: newName } : e)));
    if (get().currentClass === oldName) await get().openClass(newName);
    return true;
  },

  async setStudents(students) {
    const { dataDir, currentClass } = get();
    set({ students });
    if (dataDir && currentClass) await guarded("students", () => repo.saveStudents(dataDir, currentClass, students));
  },

  async setAttendance(attendance) {
    const { dataDir, currentClass } = get();
    set({ attendance });
    if (dataDir && currentClass) await guarded("attendance", () => repo.saveAttendance(dataDir, currentClass, attendance));
  },

  async addBehaviourEvent(event) {
    const { dataDir, currentClass, behaviourEvents } = get();
    const next = [...behaviourEvents, event];
    set({ behaviourEvents: next });
    if (dataDir && currentClass) await guarded("behaviour events", () => repo.saveBehaviourEvents(dataDir, currentClass, next));
  },

  async removeBehaviourEvent(timestamp, studentId, code) {
    const { dataDir, currentClass, behaviourEvents } = get();
    const idx = behaviourEvents.findIndex(
      (e) => e.timestamp === timestamp && e.studentId === studentId && e.code === code,
    );
    if (idx < 0) return;
    const next = behaviourEvents.filter((_, i) => i !== idx);
    set({ behaviourEvents: next });
    if (dataDir && currentClass) await guarded("behaviour events", () => repo.saveBehaviourEvents(dataDir, currentClass, next));
  },

  async addBehaviourEvents(events) {
    if (events.length === 0) return;
    const { dataDir, currentClass, behaviourEvents } = get();
    const next = [...behaviourEvents, ...events];
    set({ behaviourEvents: next });
    if (dataDir && currentClass) await guarded("behaviour events", () => repo.saveBehaviourEvents(dataDir, currentClass, next));
  },

  async removeBehaviourEvents(timestamp, code, studentIds) {
    const { dataDir, currentClass, behaviourEvents } = get();
    const ids = new Set(studentIds);
    const next = behaviourEvents.filter((e) => !(e.timestamp === timestamp && e.code === code && ids.has(e.studentId)));
    if (next.length === behaviourEvents.length) return;
    set({ behaviourEvents: next });
    if (dataDir && currentClass) await guarded("behaviour events", () => repo.saveBehaviourEvents(dataDir, currentClass, next));
  },

  async setBehaviourEvents(events) {
    const { dataDir, currentClass } = get();
    set({ behaviourEvents: events });
    if (dataDir && currentClass) await guarded("behaviour events", () => repo.saveBehaviourEvents(dataDir, currentClass, events));
  },

  async setBehaviourCodes(codes) {
    const { dataDir } = get();
    set({ behaviourCodes: codes });
    if (dataDir) await guarded("behaviour buttons", () => repo.saveBehaviourCodes(dataDir, codes));
  },

  async renameBehaviourCode(oldCode, newCode) {
    const { dataDir, behaviourCodes, behaviourEvents } = get();
    if (!newCode || newCode === oldCode || behaviourCodes.some((c) => c.code === newCode)) return false;
    const renames = new Map([[oldCode, newCode]]);
    const codes = applyRenames(behaviourCodes, renames);
    set({
      behaviourCodes: codes,
      behaviourEvents: behaviourEvents.map((e) => (e.code === oldCode ? { ...e, code: newCode } : e)),
    });
    if (dataDir) {
      // The logs first, then the buttons: a failure leaves the old code, still matching its events.
      await guarded("the behaviour logs", async () => {
        const { currentClass, behaviourEvents: events } = get();
        if (currentClass && events.some((e) => e.code === newCode)) await repo.saveBehaviourEvents(dataDir, currentClass, events);
        await repo.renameBehaviourCodesInClasses(dataDir, renames);
        await repo.saveBehaviourCodes(dataDir, get().behaviourCodes);
      }, true);
    }
    return true;
  },

  async setBathroomVisits(bathroomVisits) {
    const { dataDir, currentClass } = get();
    set({ bathroomVisits });
    if (dataDir && currentClass) await guarded("the Outside log", () => repo.saveBathroomVisits(dataDir, currentClass, bathroomVisits));
  },

  async startBathroomVisit(studentId) {
    const { bathroomVisits } = get();
    if (bathroomVisits.some((v) => v.studentId === studentId && !v.end)) return;
    await get().setBathroomVisits([...bathroomVisits, { date: today(), studentId, start: nowIso(), end: "" }]);
  },

  async endBathroomVisit(studentId) {
    const { bathroomVisits } = get();
    if (!bathroomVisits.some((v) => v.studentId === studentId && !v.end)) return;
    await get().setBathroomVisits(
      bathroomVisits.map((v) => (v.studentId === studentId && !v.end ? { ...v, end: nowIso() } : v)),
    );
  },

  async setDesks(desks) {
    const { dataDir } = get();
    const room = roomOnScreen(get());
    set({ desks });
    if (dataDir && room) await guarded("the room layout", () => repo.saveDesks(dataDir, room, desks));
  },

  async setRoomConfig(roomConfig) {
    const { dataDir } = get();
    const room = roomOnScreen(get());
    set({ roomConfig });
    if (dataDir && room) await guarded("room settings", () => repo.saveRoomConfig(dataDir, room, roomConfig));
  },

  async setSeating(seating) {
    const { dataDir, currentClass } = get();
    set({ seating });
    if (dataDir && currentClass) await guarded("the seating plan", () => repo.saveSeating(dataDir, currentClass, seating));
  },

  async setSeatingPrefs(seatingPrefs) {
    const { dataDir, currentClass } = get();
    set({ seatingPrefs });
    if (dataDir && currentClass) await guarded("seating rules", () => repo.saveSeatingPrefs(dataDir, currentClass, seatingPrefs));
  },

  async saveNote(note) {
    const { dataDir, currentClass, notes } = get();
    const next = notes.some((n) => n.id === note.id) ? notes.map((n) => (n.id === note.id ? note : n)) : [...notes, note];
    set({ notes: next });
    if (dataDir && currentClass) await guarded("the notes", () => repo.saveNotes(dataDir, currentClass, next));
  },

  async deleteNote(id) {
    const { dataDir, currentClass, notes } = get();
    const gone = notes.find((n) => n.id === id) ?? null;
    if (!gone) return null;
    const next = notes.filter((n) => n.id !== id);
    set({ notes: next });
    if (dataDir && currentClass) await guarded("the notes", () => repo.saveNotes(dataDir, currentClass, next));
    return gone;
  },

  async setNoteSections(sections) {
    const { dataDir } = get();
    set({ noteSections: sections });
    if (dataDir) await guarded("the note sections", () => repo.saveNoteSections(dataDir, sections));
  },

  async renameNoteSection(from, to) {
    const name = to.trim();
    const { dataDir, noteSections, notes } = get();
    if (!name || name === from || noteSections.includes(name)) return false;
    const sections = noteSections.map((s) => (s === from ? name : s));
    set({ noteSections: sections, notes: renameSectionInNotes(notes, from, name) });
    if (dataDir) {
      await guarded("the notes", async () => {
        await repo.renameNoteSectionInClasses(dataDir, from, name);
        await repo.saveNoteSections(dataDir, get().noteSections);
      }, true);
    }
    return true;
  },

  setNoteDraft(studentId, draft) {
    const { currentClass, noteDrafts } = get();
    const next = { ...noteDrafts };
    if (draft && (draft.text.trim() || draft.tags.length)) next[studentId] = draft;
    else delete next[studentId];
    set({ noteDrafts: next });
    if (currentClass) writeDrafts(draftsKey(currentClass), next);
  },

  clearNoteDrafts() {
    const { currentClass } = get();
    set({ noteDrafts: {} });
    if (currentClass) writeDrafts(draftsKey(currentClass), {});
  },

  setLongNoteDraft(key, draft) {
    const { currentClass, longNoteDrafts } = get();
    // The last one written in is the last in the list.
    const { [key]: _, ...next } = longNoteDrafts;
    if (draft) next[key] = draft;
    set({ longNoteDrafts: next });
    if (currentClass) writeDrafts(longDraftsKey(currentClass), next);
  },

  openNoteEditor(request) {
    set({ noteEditor: request });
  },

  closeNoteEditor() {
    set({ noteEditor: null });
  },

  async setReportComment(studentId, comment) {
    const { dataDir, currentClass, reportComments } = get();
    const next = { ...reportComments };
    if (comment.trim()) next[studentId] = comment;
    else delete next[studentId];
    set({ reportComments: next });
    if (dataDir && currentClass) await guarded("report comments", () => repo.saveReportComments(dataDir, currentClass, next));
  },

  async addLessonRecords(records) {
    const { dataDir, currentClass, lessons } = get();
    const next = [...lessons, ...records];
    set({ lessons: next });
    if (dataDir && currentClass) await guarded("lesson history", () => repo.saveLessons(dataDir, currentClass, next));
  },

  async setAssessments(assessments) {
    const { dataDir, currentClass } = get();
    set({ assessments });
    if (dataDir && currentClass) await guarded("assessments", () => repo.saveAssessments(dataDir, currentClass, assessments));
  },

  async setMarks(marks) {
    const { dataDir, currentClass } = get();
    set({ marks });
    if (dataDir && currentClass) await guarded("marks", () => repo.saveMarks(dataDir, currentClass, marks));
  },

  async setAssessmentQuestions(questions, questionMarks = get().questionMarks) {
    const { dataDir, currentClass } = get();
    const assessmentQuestions = withQuestionIds(questions);
    set({ assessmentQuestions, questionMarks });
    if (!dataDir || !currentClass) return;
    // Both files, so the ids the marks are saved with are always the questions' own.
    await guarded("assessment questions", async () => {
      await repo.allSaved([
        repo.saveAssessmentQuestions(dataDir, currentClass, assessmentQuestions),
        repo.saveQuestionMarks(dataDir, currentClass, questionMarks, assessmentQuestions),
      ]);
    });
  },

  async setQuestionMarks(questionMarks) {
    const { dataDir, currentClass, assessmentQuestions } = get();
    // Questions saved before they had ids get them with the first marks, not only once one is changed or taken out.
    if (assessmentQuestions.some((q) => !q.id)) return get().setAssessmentQuestions(assessmentQuestions, questionMarks);
    set({ questionMarks });
    if (dataDir && currentClass) await guarded("question marks", () => repo.saveQuestionMarks(dataDir, currentClass, questionMarks, assessmentQuestions));
  },

  async setTopics(topics) {
    const { dataDir } = get();
    set({ topics });
    if (dataDir) await guarded("topics", () => repo.saveTopics(dataDir, topics));
  },

  async setCognitiveLevels(cognitiveLevels) {
    const { dataDir } = get();
    set({ cognitiveLevels });
    if (dataDir) await guarded("cognitive levels", () => repo.saveCognitiveLevels(dataDir, cognitiveLevels));
  },

  async setUserPrefs(userPrefs) {
    const { dataDir, userPrefs: before } = get();
    const changed = whatChanged(before, userPrefs);
    // Before the state update, so every view re-renders in the new zone.
    setTimeZone(userPrefs.timeZone);
    set({ userPrefs, ...closeSwitchedOff(get(), userPrefs) });
    if (changed.screen) saveScreenPrefs(userPrefs);
    if (changed.others && dataDir) await guarded("settings", () => repo.saveUserPrefs(dataDir, { ...userPrefs, ...screenInFolder }));
  },

  async setTimetable(timetable) {
    const { dataDir } = get();
    set({ timetable });
    if (dataDir) await guarded("the timetable", () => repo.saveTimetable(dataDir, timetable));
  },

  async setSchoolCalendar(schoolCalendar) {
    const { dataDir } = get();
    set({ schoolCalendar });
    if (dataDir) await guarded("the term dates", () => repo.saveSchoolCalendar(dataDir, schoolCalendar));
  },

  async setTimerPresets(timerPresets) {
    const { dataDir } = get();
    set({ timerPresets });
    if (dataDir) await guarded("timer presets", () => repo.saveTimerPresets(dataDir, timerPresets));
  },
  };
});

/**
 * Subscribe to just these fields of the store: the component re-renders only
 * when one of them changes, not on every toast, tap or keystroke elsewhere in
 * the app (which a bare `useApp()` does). Actions never change, so picking
 * them costs nothing.
 */
export function useAppPick<K extends keyof AppState>(...keys: K[]): Pick<AppState, K> {
  return useApp(
    useShallow((s) => {
      const picked = {} as Pick<AppState, K>;
      for (const k of keys) picked[k] = s[k];
      return picked;
    }),
  );
}

// ---------- working in this computer's copy ----------
// Saves land in this computer's copy only (MirrorFS workIn) and are sent to
// the data folder every few minutes and at natural pauses, so a synced folder
// isn't uploading after every tap. The copy, its starting point and the marker
// that says so stay when the app closes (offline.ts). So changes not yet sent
// survive a crash or a power cut, and the next start goes on from there: it
// shows what this computer has, whatever Google Drive shows at that moment.
// Coming back from working offline is the same again: the folder is there,
// with changes left to send.
//
// The app only works in the data folder itself
//   - at its first start with a folder, until the copy is made (backUpAndCopy);
//   - for the moment that something is done there that can't be sent file by
//     file (inDataFolder);
//   - with "Keep a copy on this computer" switched off. Then a class isn't
//     opened while files that it had aren't shown (readClass).

/** Until when (a time in ms) what's new in the data folder is waited for: takeInFirst. */
let takeInUntil = 0;
/** Counts the times a folder was opened, and a class: only the last one asked for counts. */
let openings = 0;
let classTurns = 0;

let sendTimer: ReturnType<typeof setInterval> | undefined;
/** Something is, or may be, in this computer's copy that the data folder doesn't have yet. */
let unsent = false;
/**
 * The teacher has been told, once, that the data folder can't be reached.
 * Until it's back, the chip says so quietly; once it is, they're told that too.
 */
let toldAway = false;
/** What the data folder has stopped showing (batchSync.ts), as long as it's been in reach. */
const missing: Missing = new Map();
/** The classes among those that the teacher has been told of. */
let toldMissing: string[] = [];
let sendChain: Promise<unknown> = Promise.resolve();

/** One after the other: sends, and what ends the sending. */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const next = sendChain.then(work, work);
  sendChain = next.catch(() => {});
  return next;
}

function batchedStatus() {
  const s = useApp.getState().folderStatus;
  return s?.kind === "batched" ? s : null;
}

function patchBatched(patch: Partial<Extract<FolderStatus, { kind: "batched" }>>): void {
  const s = batchedStatus();
  if (s) useApp.setState({ folderStatus: { ...s, ...patch } });
}

function clearSendTimer(): void {
  if (sendTimer) clearInterval(sendTimer);
  sendTimer = undefined;
}

function armSendTimer(): void {
  clearSendTimer();
  if (!batchedStatus()) return;
  if (!keepLocalCopy()) {
    // In the copy only because something can't be sent just yet: that's tried until it can, but not mid-lesson.
    sendTimer = setInterval(() => {
      const { focusMode, dialog } = useApp.getState();
      if (!focusMode && !dialog) void stopBatchingNow();
    }, 2 * sendTiming.minuteMs);
  } else if (sendEvery() !== "pauses") {
    // ("With every save", this only tries again what couldn't go.)
    sendTimer = setInterval(() => {
      if (unsent) void send(false);
    }, (Number(sendEvery()) || 2) * sendTiming.minuteMs);
  }
}

/** "With every save": whether a send is on its way, and whether something was saved since it began. */
let isSoon = false;
let isSavedSince = false;
/** Send in a moment, so that one tap's files, or a row of marks, go together. */
function sendSoon(): void {
  isSavedSince = true;
  if (isSoon) return;
  isSoon = true;
  patchBatched({ sending: true });
  setTimeout(() => {
    isSavedSince = false;
    void send(false).then(() => {
      isSoon = false;
      if (isSavedSince) sendSoon();
    });
  }, sendTiming.saveMs);
}

function watchSaves(on: boolean): void {
  onWorkWrite(
    on
      ? () => {
          unsent = true;
          const s = batchedStatus();
          if (s && !s.pending) patchBatched({ pending: true });
          if (s && sendEvery() === "now") sendSoon();
        }
      : null,
  );
}

/**
 * Whether this computer has a copy of this data folder to open from: a
 * complete one, or one with changes still to be sent (also if it isn't to be
 * kept any longer).
 */
async function hasCopyOf(paths: LocalPaths, realDir: string): Promise<boolean> {
  const [session, source] = await Promise.all([readSession(paths), readSource(paths)]);
  if (session && !sameFolder(session.realDir, realDir)) {
    // The folder has moved, say to another drive letter: the changes go there.
    await diskFS().writeAtomic(paths.session, JSON.stringify({ ...session, realDir }));
    await writeSource(paths, realDir, source?.refreshedAt ?? "");
  }
  return !!session || (keepLocalCopy() && !!source && sameFolder(source.realDir, realDir));
}

/**
 * The first start with this folder on this computer: back it up and make this
 * computer's copy of it in the same pass, and work in that from then on. What
 * is saved meanwhile waits, so the copy is the folder as it was opened. With no
 * copy to be kept, it's only backed up.
 */
function backUpAndCopy(paths: LocalPaths, realDir: string, opening: number): void {
  const disk = diskFS();
  const isWanted = () => opening === openings && keepLocalCopy();
  const isCopied = getFS().whileHeld(async () => {
    const copy = isWanted() ? { to: paths.copy, guard: paths.session } : undefined;
    if (copy) {
      // There may be one of another folder, or part of one.
      await endOfflineSession(paths);
      await disk.removeLocal(paths.copy);
    }
    const { notCopied } = await disk.snapshot(realDir, backupStamp(), repo.BACKUP_DAYS_TO_KEEP, copy, backupsFor(paths));
    if (opening === openings) tellBackup(notCopied);
    // Without one of the files, it isn't a copy to work in: the next start makes it.
    if (!copy || !isWanted() || notCopied.length > 0) return false;
    const copied = await walk(paths.copy, "", disk);
    // A class that isn't shown with all its files now (readClass) would be without them in the copy.
    if (folderFinds().expected().some((rel) => !copied.includes(rel) && copied.includes(rel.replace(/^(classes\/[^/]+\/).*/, "$1class.md")))) return false;
    // The same with one that had something in it, and is empty now.
    const isBlank = await Promise.all(folderFinds().expected().map(async (rel) => isEmptied(await disk.readTextIfExists(`${paths.copy}/${rel}`))));
    if (isBlank.includes(true)) return false;
    await writeSource(paths, realDir);
    await startOfflineSession(paths, realDir);
    let matched = new Map<string, string | null>();
    while (isWanted()) {
      const found = folderFinds().asFound();
      const more = [...found].filter(([rel, text]) => matched.get(rel) !== text);
      if (more.length === 0) {
        // (Straight after that last look: nothing can have been read in between.)
        setFolder(realDir, null, paths.copy);
        workBatched(realDir);
        return true;
      }
      await matchCopy(paths, more);
      matched = found;
    }
    return false;
  });
  void isCopied
    .then(async (is) => {
      if (!is) {
        // Working in the folder itself: from now on it's known what each class has.
        const files = await filesInBackups(paths, realDir);
        if (opening === openings) folderFinds().expect(files);
        return;
      }
      armSendTimer();
      void send(true);
      // A class or a shared room that the folder didn't show at first is in the copy by now.
      const [classes, sharedRooms] = await Promise.all([repo.listClasses(realDir), repo.listSharedRooms(realDir)]);
      if (useApp.getState().dataDir === realDir) useApp.setState({ classes, sharedRooms });
    })
    .catch((e) => {
      console.warn("Couldn't back up the data folder, or copy it to this computer", e);
      if (opening === openings) tellNoBackup(e);
    });
}

/** Say which files aren't in the backup that was just made. */
function tellBackup(notCopied: Snapshot["notCopied"]): void {
  if (notCopied.length === 0) return untell("backup");
  tell({
    id: "backup",
    title: "This start's backup isn't complete",
    items: notCopied.map(({ file }) => `${file} couldn't be read, so it isn't in the backup.`),
    advice: "Is it open in another program, such as Excel? Close it there and start ClassKernel again to have it backed up. Earlier backups aren't affected.",
  });
}
function tellNoBackup(e: unknown): void {
  tell({
    id: "backup",
    title: "No backup could be made at this start",
    items: [describeError(e)],
    advice: "It's tried again when ClassKernel next starts. If this keeps showing, check that the disk isn't full, or pass this line on.",
  });
}

/** Work in this computer's copy again: it's current, kept so by every save made in the data folder itself. */
async function startBatching(realDir: string): Promise<void> {
  const paths = await localPaths();
  await getFS().whileHeld(async () => {
    const { folderStatus, dataDir } = useApp.getState();
    if (folderStatus || dataDir !== realDir || !keepLocalCopy()) return;
    await startOfflineSession(paths, realDir);
    setFolder(realDir, null, paths.copy);
    workBatched(realDir);
  });
  armSendTimer();
  void send(true);
}

/** What's saved in this computer's copy is sent from now on, starting (send) with whatever it has already. */
function workBatched(realDir: string, pending = false): void {
  unsent = true;
  missing.clear();
  toldMissing = [];
  watchSaves(true);
  useApp.setState({
    folderStatus: { kind: "batched", realDir, lastSent: null, pending, driveAway: false, sending: true, failed: [], lastError: null },
  });
}

/**
 * After that: back the folder up once what was waiting from before is in it,
 * and go on sending. Saves don't wait for the backup: they aren't made in the
 * folder.
 */
function carryOn(paths: LocalPaths, realDir: string): void {
  const opening = openings;
  void sendChain
    .then(() => diskFS().snapshot(realDir, backupStamp(), repo.BACKUP_DAYS_TO_KEEP, undefined, backupsFor(paths)))
    .then(({ notCopied }) => opening === openings && tellBackup(notCopied))
    .catch((e) => {
      console.warn("Backup snapshot failed", e);
      // With the data folder away, that's been said, and it's backed up at the next start.
      if (opening === openings && !batchedStatus()?.driveAway) tellNoBackup(e);
    })
    .then(() => {
      // The copy isn't to be kept: it was only here for what was waiting.
      if (!keepLocalCopy()) return stopBatchingNow();
    });
  armSendTimer();
}

/** Codes are three characters now: shorten any longer ones, once. */
async function shortenLongCodes(): Promise<void> {
  const { behaviourCodes, renameBehaviourCode, showToast } = useApp.getState();
  const renames = shortenCodes(behaviourCodes);
  if (renames.size === 0 || batchedStatus()?.driveAway) return;
  for (const [from, to] of renames) await renameBehaviourCode(from, to);
  showToast(`Behaviour codes are now 3 characters: ${describeRenames(renames)}`, { label: "OK", run: () => {} });
}

/**
 * Send what's waiting. At a pause it also joins files changed in both places
 * and takes in changes made elsewhere, then reads the open class again if
 * anything here changed. One send at a time. Resolves true when nothing is
 * left waiting.
 */
function send(atPause: boolean): Promise<boolean> {
  return inTurn(async () => {
    const s = batchedStatus();
    if (!s) return true;
    patchBatched({ sending: true });
    unsent = false;
    try {
      if (!(await isReady(s.realDir))) throw new FolderAway(`${s.realDir} can't be read just now`);
      const paths = await localPaths();
      const { currentClass } = useApp.getState();
      const report = await sendChanges(paths, s.realDir, backupStamp(), atPause, readAgain, missing, putBack);
      showSyncReport(report);
      tellEmptied(report.emptied, atPause);
      unsent = false;
      const changed = await changedFiles(paths);
      // Or saved while those were being looked for (watchSaves).
      const pending = changed.length > 0 || unsent;
      unsent = pending;
      const problem = report.failed[0];
      const hasSent = report.copied.length > 0 || report.joined.length > 0;
      patchBatched({
        sending: false,
        driveAway: false,
        pending,
        lastSent: hasSent || s.lastSent ? nowIso() : null,
        failed: report.failed,
        lastError: problem ? `${problem.file}: ${problem.error}` : null,
      });
      if (atPause) await writeSource(paths, s.realDir).catch((e) => console.warn("Couldn't record when the copy was last brought up to date", e));
      if (toldAway) {
        toldAway = false;
        useApp.getState().showToast(folderIsBack(report));
      }
      const { classes, showToast } = useApp.getState();
      if (currentClass && !classes.some((c) => c.name === currentClass)) showToast(`The class ${currentClass} was renamed or removed on another computer`);
      if (atPause) tellMissing(report.missing);
      return !pending;
    } catch (e) {
      console.warn("Couldn't send changes to the data folder", e);
      if (e instanceof FolderAway && e.report) showSyncReport(e.report);
      unsent = true;
      missing.clear();
      patchBatched({ sending: false, driveAway: true, pending: true, lastError: describeError(e) });
      if (!toldAway) {
        toldAway = true;
        useApp
          .getState()
          .showToast("Can't reach your data folder just now — your changes are safe on this computer and are sent once it's back", {
            label: "OK",
            run: () => {},
          });
      }
      return false;
    }
  });
}

/** Files to write to the data folder again although there's one there, as that's empty: the teacher said so. */
const putBack = new Set<string>();
/** Say which files have nothing in them in the data folder. A send between pauses doesn't look at all of them. */
function tellEmptied(files: string[], isAll: boolean): void {
  if (files.length === 0) return isAll ? untell("emptied") : undefined;
  if (!isAll) return;
  const [these, may] = files.length === 1 ? ["This file has nothing in it", "It"] : ["These files have nothing in them", "They"];
  tell({
    id: "emptied",
    title: "Empty in your data folder",
    items: [...files].sort(),
    advice: `${these} there any more. ${may} may be damaged, or still on the way. ClassKernel goes on with this computer's version, which still has everything. If this stays, press Put back.`,
    action: {
      label: "Put back",
      run: () => {
        files.forEach((file) => putBack.add(file));
        void send(true).finally(() => putBack.clear());
      },
    },
  });
}

/** What can't be read in each data file, as it was last read. */
const unreadable = new Map<string, { text: string; items: string[] }>();
/** From now on, say which values in this data folder's files can't be read: Excel, or someone typing there, left them so. */
function lookForUnreadable(dataDir: string): void {
  unreadable.clear();
  untell("unreadable");
  repo.watchFiles((path, text) => {
    if (!path.startsWith(`${dataDir}/`) || unreadable.get(path)?.text === text) return;
    const file = path.slice(dataDir.length + 1);
    const items = unreadableIn(file, text).map(({ row, column, value, problem }) => `${file}, row ${row}: ${column.replace(/_/g, " ")} “${value}” ${problem}.`);
    const had = unreadable.get(path)?.items ?? [];
    unreadable.set(path, { text, items });
    if (items.join() === had.join()) return;
    const all = [...unreadable.values()].flatMap((f) => f.items);
    if (all.length === 0) return untell("unreadable");
    tell({
      id: "unreadable",
      title: all.length === 1 ? "A value in your files can't be read" : `${all.length} values in your files can't be read`,
      items: all,
      advice: "Correct the file itself before you change that list here: when ClassKernel next saves the file, what it couldn't read is no longer in it.",
    });
  });
}

/**
 * Say, once, which classes the data folder has stopped showing. They may have
 * been deleted there, or Google Drive may still be catching up: that only the
 * teacher can know.
 */
function tellMissing({ classes, isLot }: SendReport["missing"]): void {
  const news = classes.filter((name) => !toldMissing.includes(name));
  toldMissing = classes;
  if (news.length === 0) return;
  const [what, it] = classes.length === 1 ? [`${classes[0]} isn't`, "it goes"] : [`${classes.length} classes aren't`, "they go"];
  useApp.getState().showToast(`${what} in your data folder just now. Unless that changes, ${it} from this computer too in ${isLot ? "an hour" : "ten minutes"}`, {
    label: "Remove now",
    run: () => {
      countAsRemoved(missing, classes);
      void send(true);
    },
  });
}

/**
 * Where the launch backups go: on this computer while it keeps a copy (so a
 * synced data folder isn't uploaded in full at every launch), otherwise in the
 * data folder's own backups/ (a shared computer keeps no student data).
 */
export function backupsFor(paths: LocalPaths): string | undefined {
  return keepLocalCopy() ? paths.backups : undefined;
}

/** The short message when the folder can be reached again. */
function folderIsBack({ joined, failed, held }: SendReport): string {
  const left = failed[0]?.file ?? held[0];
  if (left) return `Your data folder is back. Not everything could be sent yet (${left}) — it's tried again by itself`;
  return `Your data folder is back — this computer's changes are in it${joined.length > 0 ? ", joined with changes made on another computer" : ""}`;
}

/** A send that needs a look (clashes, files kept aside) stays on screen until dismissed. */
function showSyncReport(report: SyncReport): void {
  if (needsALook(report)) useApp.setState({ syncReport: report });
}

/** Say that the open class's shared room can't be read just now, and what's on screen instead; or no longer say so. */
function tellRoom(): void {
  const { currentClass, lostRoom } = useApp.getState();
  if (!lostRoom) return untell("room");
  tell({
    id: "room",
    title: `The room ${lostRoom} can't be opened just now`,
    items: [`Until it's back, ${currentClass} has a drawing of its own. ${lostRoom} itself isn't changed.`],
    advice: "It may still be on its way from another computer. If it's gone for good, choose another room under Room options, where you arrange the room.",
    action: { label: "Look again", run: () => void lookForRoom() },
  });
}
/** Look once more for the open class's shared room. */
export async function lookForRoom(): Promise<void> {
  const name = useApp.getState().lostRoom;
  if (batchedStatus()) await send(true);
  await readAgain();
  const { lostRoom, showToast } = useApp.getState();
  if (name) showToast(lostRoom ? `${lostRoom} still can't be opened` : `${name} is back`);
}

/** How often this computer's copy has been read again (readClass). */
let reloads = 0;

/**
 * Read again what was changed in the files behind the screen's back (by a send
 * that took something in, or as classes came to share a room): the whole-folder
 * lists, and the open class, keeping the screen as it is. What is typed or
 * tapped while that's being read is saved too, so then it's read once more,
 * rather than put back to how it was. If the class has gone (renamed or removed
 * on another computer), the first one opens instead: saving something in it
 * from here would make its folder again.
 */
export async function readAgain(): Promise<void> {
  reloads++;
  for (;;) {
    const before = useApp.getState();
    const { dataDir, currentClass } = before;
    if (!dataDir) return;
    const lists = await loadAppWide(dataDir);
    const isGone = currentClass !== null && !lists.classes.some((c) => c.name === currentClass);
    const data = { currentClass, ...lists, ...(currentClass && !isGone ? await loadClassData(dataDir, currentClass) : {}) };
    const now = useApp.getState();
    if ((Object.keys(data) as Array<keyof typeof data>).some((k) => now[k] !== before[k])) continue;
    setTimeZone(data.userPrefs.timeZone);
    useApp.setState(data);
    if (!isGone) return tellRoom();
    const next = data.classes.find((c) => !c.archived);
    if (next) await useApp.getState().openClass(next.name);
    else useApp.setState({ currentClass: null });
    return;
  }
}

let stopping: Promise<boolean> | null = null;
/**
 * Stop working in the copy: everything sent first, then saves go straight to
 * the data folder. If the copy isn't to be kept, it goes. Resolves false if not
 * everything could be sent: then nothing changes.
 */
function stopBatchingNow(): Promise<boolean> {
  stopping ??= stop().finally(() => (stopping = null));
  return stopping;
}
async function stop(): Promise<boolean> {
  // The copy may only just be being made (backUpAndCopy).
  await getFS().whileHeld(async () => {});
  const s = batchedStatus();
  if (!s) return true;
  clearSendTimer();
  const paths = await localPaths();
  let isStopped = false;
  while (!isStopped) {
    if (!(await send(true))) {
      armSendTimer();
      return false;
    }
    isStopped = await inTurn(() =>
      // Saves wait for this: one made after the last look, and before the change, would be left behind in the copy.
      getFS().whileHeld(async () => {
        if ((await changedFiles(paths, diskFS())).length > 0) return false;
        const held = await walk(paths.base, "", diskFS());
        watchSaves(false);
        setFolder(s.realDir, keepLocalCopy() ? paths.copy : null);
        folderFinds().expect(held);
        useApp.setState({ folderStatus: null });
        await endOfflineSession(paths).catch((e) => console.warn("Couldn't clear the session", e));
        return true;
      }),
    );
  }
  if (!keepLocalCopy()) await removeCopy(paths);
  return true;
}

let switching: Promise<void> = Promise.resolve();
/** "Keep a copy on this computer" was switched on, or off. */
async function switchCopy(on: boolean): Promise<void> {
  const { dataDir, folderStatus, showToast, openFolder } = useApp.getState();
  if (on) {
    // Switched off before, it may still be here, with changes waiting to be sent.
    if (folderStatus) armSendTimer();
    else if (dataDir) await openFolder(dataDir, { kind: "data", keepClass: true });
    showToast("This computer now keeps a copy of your data, and its backups");
    return;
  }
  const wasBatched = !!batchedStatus();
  if (!(await stopBatchingNow())) {
    showToast("This computer's latest changes haven't reached your data folder yet — its copy and backups are removed as soon as they have", {
      label: "OK",
      run: () => {},
    });
    return;
  }
  // (Otherwise that has removed them.)
  if (!wasBatched) await removeCopy(await localPaths());
}

/**
 * Remove what this computer has of the data, with nothing in it left to send,
 * and say so. What can't be removed just now (a file of it is open, say) goes
 * at the next start.
 */
async function removeCopy(paths: LocalPaths): Promise<void> {
  const disk = diskFS();
  const left = await getFS().whileHeld(async () => {
    // It may have been switched on again.
    if (keepLocalCopy() || useApp.getState().folderStatus) return null;
    const left: string[] = [];
    for (const what of [paths.session, paths.base, paths.copy, paths.backups]) {
      await disk.removeLocal(what).catch((e) => {
        console.warn(`Couldn't remove ${what}`, e);
        left.push(what);
      });
    }
    return left;
  });
  const { showToast } = useApp.getState();
  if (left?.length === 0) showToast("This computer's copy and backups removed");
  else if (left) {
    showToast("Not all of this computer's copy and backups could be removed (is one of the files open?) — it's tried again when ClassKernel next starts", {
      label: "OK",
      run: () => {},
    });
  }
}

/**
 * Do something to the data folder itself that a file-by-file send can't carry
 * (a class or a shared room renamed or deleted): everything sent first, then the
 * change made there directly, and in this computer's copy with it. Resolves
 * undefined if the folder couldn't be reached first.
 */
export async function inDataFolder<T>(fn: () => Promise<T>): Promise<T | undefined> {
  const { dataDir } = useApp.getState();
  if (!(await stopBatchingNow())) {
    useApp
      .getState()
      .showToast("That needs your data folder, and this computer's latest changes haven't reached it yet — try again once Google Drive is back");
    return undefined;
  }
  try {
    return await fn();
  } finally {
    if (dataDir && (await hasCopyOf(await localPaths(), dataDir))) await startBatching(dataDir).catch((e) => console.warn("Couldn't work in this computer's copy again", e));
  }
}

/**
 * Before the app closes (or is updated): everything saved goes to the disk, and
 * what's waiting to the data folder, for up to ten seconds. What can't be sent,
 * or is typed meanwhile, is in this computer's copy, and goes at the next start.
 */
export function sendBeforeClosing(): Promise<void> {
  if (!batchedStatus()) {
    // Saves may be waiting for this computer's first copy to be made (backUpAndCopy): that ends here.
    openings++;
    getFS().letGo();
  }
  const sent = async () => {
    await everythingSaved();
    if (batchedStatus()) await (keepLocalCopy() ? send(true) : stopBatchingNow());
  };
  return forUpTo(10_000, sent());
}

const UNSAVED_BODY = (what: string) => `Couldn't save ${what}. Is the disk full, or a file open in another program?`;

/** Whether the app may close (or be updated) now. If something still isn't on the disk, that's up to the teacher. */
export async function mayClose(): Promise<boolean> {
  const { dataDir, saveError, confirmDialog } = useApp.getState();
  if (!dataDir || !saveError) return true;
  return confirmDialog({
    title: "Close without saving?",
    body: `${UNSAVED_BODY(saveError.label)} If you close ClassKernel now, those changes are lost.`,
    confirmLabel: "Close anyway",
    danger: true,
  });
}

/** At the very end: the last of what was typed goes to the disk. */
export const saveBeforeClosing = () => forUpTo(2000, everythingSaved());

/** Closing never waits longer than that, or stops at a failure. */
async function forUpTo(ms: number, work: Promise<void>): Promise<void> {
  const timeUp = new Promise<void>((resolve) => setTimeout(resolve, ms));
  await Promise.race([work.catch((e) => console.warn("Couldn't finish everything before closing", e)), timeUp]);
}

/** The window was hidden (minimised, another app full screen): a good moment to send, without reading anything again. */
export function sendWhileHidden(): void {
  if (batchedStatus() && unsent) void send(false);
}

/** The screen's settings in the data folder (settings.csv), for a computer with an older version: see screenPrefs.ts. They're saved there as they are. */
let screenInFolder = screenOf(DEFAULT_USER_PREFS);

/**
 * The data folder's settings, with the ones that this computer keeps for its own screen over them. If it keeps none yet,
 * it was in use before they were its own: then it takes the folder's, once. With a folder that was only just chosen
 * (`isChosen`) it's a new computer, which starts covered and at 100 %, whatever another one left in the folder.
 */
async function loadPrefs(path: string, isChosen: boolean): Promise<UserPrefs> {
  const prefs = await repo.loadUserPrefs(path);
  screenInFolder = screenOf(prefs);
  let own = readScreenPrefs();
  if (!own && (isChosen || (await getFS().exists(`${path}/settings.csv`)))) {
    own = screenOf(isChosen ? DEFAULT_USER_PREFS : prefs);
    saveScreenPrefs(own);
  }
  return { ...prefs, ...own };
}

/** Everything the app holds for the whole data folder (not one class). `isChosen`: see loadPrefs. */
async function loadAppWide(path: string, isChosen = false) {
  const [classes, behaviourCodes, sharedRooms, topics, cognitiveLevels, userPrefs, timerPresets, noteSections, timetable, schoolCalendar] = await Promise.all([
    repo.listClasses(path),
    repo.loadBehaviourCodes(path),
    repo.listSharedRooms(path),
    repo.loadTopics(path),
    repo.loadCognitiveLevels(path),
    loadPrefs(path, isChosen),
    repo.loadTimerPresets(path),
    repo.loadNoteSections(path),
    repo.loadTimetable(path),
    repo.loadSchoolCalendar(path),
  ]);
  return { classes, behaviourCodes, sharedRooms, topics, cognitiveLevels, userPrefs, timerPresets, noteSections, timetable, schoolCalendar };
}

/** Since when the data folder itself hasn't shown all of a class's files. */
const notShownSince = new Map<string, number>();

/**
 * One class's records, or null if the app works in the data folder itself and
 * that isn't showing files that the class had. Opened without its marks, it
 * would lose them to the first one typed. They count as removed once they've
 * been missing for a while.
 */
async function readClass(dataDir: string, name: string) {
  for (let looks = 1; ; ) {
    const before = reloads;
    const data = await loadClassData(dataDir, name);
    // Changes from another computer came in meanwhile: part of this can be from before them.
    if (before !== reloads) continue;
    if (folderFinds().notShown(repo.classDir(dataDir, name)).length === 0) {
      notShownSince.delete(name);
      // The room it shares may only be hidden for a moment too. That doesn't keep the class shut, as nothing is saved in it then.
      if (!data.lostRoom || useApp.getState().folderStatus || looks === 3) return data;
    } else {
      const since = notShownSince.get(name) ?? Date.now();
      notShownSince.set(name, since);
      if (Date.now() - since >= REMOVED_AFTER_MS) return data;
    }
    if (looks++ === 3) return null;
    await new Promise((resolve) => setTimeout(resolve, folderTiming.lookAgainMs));
  }
}

/** One class's records. */
async function loadClassData(dataDir: string, name: string) {
  const [
    students,
    attendance,
    behaviourEvents,
    bathroomVisits,
    room,
    seating,
    seatingPrefs,
    lessons,
    assessments,
    marks,
    assessmentQuestions,
    questionMarks,
    reportComments,
    notes,
  ] = await Promise.all([
    repo.loadStudents(dataDir, name),
    repo.loadAttendance(dataDir, name),
    repo.loadBehaviourEvents(dataDir, name),
    repo.loadBathroomVisits(dataDir, name),
    repo.loadClassInfo(dataDir, name).then((info) => repo.loadRoomOf(dataDir, info)),
    repo.loadSeating(dataDir, name),
    repo.loadSeatingPrefs(dataDir, name),
    repo.loadLessons(dataDir, name),
    repo.loadAssessments(dataDir, name),
    repo.loadMarks(dataDir, name),
    repo.loadAssessmentQuestions(dataDir, name),
    repo.loadQuestionMarks(dataDir, name),
    repo.loadReportComments(dataDir, name),
    repo.loadNotes(dataDir, name),
  ]);
  const counted = withQuestionCounts(assessments, assessmentQuestions);
  return {
    students,
    attendance,
    behaviourEvents,
    bathroomVisits,
    desks: room.desks,
    roomConfig: room.config,
    sharedRoom: room.shared,
    lostRoom: room.lost,
    seating,
    seatingPrefs,
    lessons,
    assessments: counted,
    marks: withQuestionTotals(counted, questionMarks, marks),
    assessmentQuestions,
    questionMarks,
    reportComments,
    notes,
  };
}

/**
 * Work from this computer's copy, keeping its starting point for the way
 * back, and watch for the folder. Said once; then only the small chip in the
 * top bar shows it, until the folder is back.
 */
async function openCopy(paths: LocalPaths, realDir: string): Promise<void> {
  await useApp.getState().openFolder(realDir, { kind: "copy" });
  const copyRefreshedAt = (await readSource(paths))?.refreshedAt ?? "";
  useApp.setState({ folderStatus: { kind: "copy", realDir, copyRefreshedAt, back: false } });
  toldAway = true;
  useApp
    .getState()
    .showToast("Your data folder can't be reached — you're working from this computer's copy, and your changes go back once it's there", {
      label: "OK",
      run: () => {},
    });
  watchForReturn(realDir);
}

/** At launch: poll for the saved folder; after the wait, open this computer's copy if there is one. */
function waitForFolder(realDir: string, copyAvailable: boolean): void {
  const since = Date.now();
  useApp.setState({ dataDir: null, folderStatus: { kind: "waiting", realDir, since, copyAvailable } });
  const stillWaiting = () => {
    const st = useApp.getState().folderStatus;
    return st?.kind === "waiting" && st.since === since;
  };
  const tick = async () => {
    pollTimer = undefined;
    if (!stillWaiting()) return;
    // Long enough for a cloud drive to fetch a file it hasn't cached yet.
    if ((await isReady(realDir, 4000)) && stillWaiting()) {
      try {
        await useApp.getState().openFolder(realDir, { kind: "data" });
        return;
      } catch (e) {
        console.warn("Couldn't open the data folder yet", e);
      }
    }
    if (!stillWaiting()) return;
    if (copyAvailable && Date.now() - since >= folderTiming.waitMs) {
      await openCopy(await localPaths(), realDir);
      return;
    }
    pollTimer = setTimeout(() => void tick(), folderTiming.pollMs);
  };
  stopPolling();
  pollTimer = setTimeout(() => void tick(), folderTiming.pollMs);
}

/**
 * While working from the copy: watch for the data folder to come back. Once
 * it has stayed ready for a while (a cloud drive shows its cached files first
 * and catches up after), go back to it, but only at a safe moment: not
 * mid-lesson in teaching mode, and with no dialog open. Meanwhile the chip
 * says whether the folder can be read now, and offers to do it straight away
 * once it can.
 */
function watchForReturn(realDir: string): void {
  stopPolling();
  const settle = new SettleTracker(folderTiming.settleMs);
  const tick = async () => {
    pollTimer = undefined;
    if (useApp.getState().folderStatus?.kind !== "copy") return;
    const ready = await isReady(realDir);
    const settled = settle.poll(ready, Date.now());
    const st = useApp.getState();
    if (st.folderStatus?.kind !== "copy") return;
    if (settled && !st.focusMode && !st.dialog) {
      await returnToFolder(realDir);
      return;
    }
    if (st.folderStatus.back !== ready) useApp.setState({ folderStatus: { ...st.folderStatus, back: ready } });
    pollTimer = setTimeout(() => void tick(), folderTiming.returnPollMs);
  };
  pollTimer = setTimeout(() => void tick(), folderTiming.returnPollMs);
}

/**
 * The data folder is back: send this computer's changes there, joined with
 * what changed there meanwhile, and go on sending in batches. The copy, its
 * starting point and the marker are all that needs, so nothing is opened
 * again, and nothing covers the page: what is typed meanwhile is saved in the
 * copy and sent like the rest.
 */
async function returnToFolder(realDir: string): Promise<void> {
  stopPolling();
  workBatched(realDir, true);
  void send(true);
  carryOn(await localPaths(), realDir);
}

/**
 * Whether the app is working from this computer's copy, with the data folder
 * away. A few actions wait for it: a class or a shared room that is renamed or
 * deleted can't be copied back safely, and "Save to data folder" has nowhere to go.
 */
export function useWorkingFromCopy(): boolean {
  return useApp((s) => s.folderStatus?.kind === "copy");
}

/** Why an action waits for the data folder (a tooltip for its disabled button). */
export const NEEDS_DATA_FOLDER = "Available again once your data folder is back";

/** Whether the open class has a lesson running; re-renders when it starts or ends. */
export function useLessonRunning(): boolean {
  useApp((s) => s.lessonRunningSince);
  useApp((s) => s.currentClass);
  return useApp.getState().lessonRunning();
}

/** The current class's grade split: the examinations' share (%) of the weighted mark. */
export function useExamWeight(): number {
  return useApp((s) => examWeightFor(s.userPrefs, s.classes.find((c) => c.name === s.currentClass)?.year ?? ""));
}
