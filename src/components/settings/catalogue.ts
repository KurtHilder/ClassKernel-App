import { fmtDecimal } from "../../lib/format";
import { isTauri } from "../../lib/fs";
import { BACKUP_DAYS_TO_KEEP } from "../../lib/repo";
import { GRADE_SCALES } from "../../lib/stats";
import { Palette, ThemeChoice } from "../../lib/theme";
import { SchoolCalendar, UserPrefs } from "../../lib/types";
import { SendEvery, WAIT_FOR_FOLDER_MS } from "../../store/appStore";
import { IconName } from "../Icon";

// Every setting in Settings, in the order they're shown: its name, the short
// line under it, what More opens, and other words it may be looked for by. The
// page and its search box both read this list, so whatever is on the page is
// found, by the words that are on it.

interface Section {
  id: string;
  name: string;
  icon: IconName;
  /** Said beside its title. */
  says?: string;
}

export const SECTIONS = [
  { id: "screen", name: "Screen", icon: "monitor", says: "Only for this computer" },
  { id: "lesson", name: "Lesson", icon: "school" },
  { id: "marks", name: "Marks", icon: "grading" },
  { id: "notes", name: "Notes", icon: "sticky_note_2" },
  { id: "data", name: "Data", icon: "folder" },
  { id: "timetable", name: "Timetable", icon: "calendar_month" },
] as const satisfies readonly Section[];

export type SectionId = (typeof SECTIONS)[number]["id"];
export const sectionOf = (id: SectionId): Section => SECTIONS.find((s) => s.id === id)!;

export type Options<V> = ReadonlyArray<readonly [value: V, label: string]>;

export interface Setting<V = unknown> {
  in: SectionId;
  /** The settings of a section with the same number are in one box. */
  box: number;
  name: string;
  line: string;
  more?: string;
  words: string;
  /** What there is to choose from. */
  options?: Options<V>;
  /** What another value is called, if it can have one. */
  other?(value: V): string;
  /** Which of the teacher's settings it is, where that's all there is to it. */
  pref?: keyof UserPrefs;
  /** An example, shown in an empty box. */
  hint?: string;
  /** Privacy mode hides it. Without privacy mode it always shows, whatever is set here. */
  isHidden?: boolean;
  /** It's only in the installed app, not in the demo in a browser. */
  isInstalled?: boolean;
}

const setting = <V = never>(s: Setting<V>) => s;
const pref = <K extends keyof UserPrefs>(key: K, s: Setting<UserPrefs[K]>): Setting<UserPrefs[K]> => ({ ...s, pref: key });

export const CATALOGUE = {
  // ---------- Screen ----------
  textSize: pref("uiScale", {
    in: "screen",
    box: 1,
    name: "Text size",
    line: "Makes everything bigger, for a board or a touch panel.",
    words: "zoom bigger larger smaller font scale display big",
    options: [
      [1, "100 %"],
      [1.25, "125 %"],
      [1.5, "150 %"],
      [1.75, "175 %"],
    ],
    other: (scale) => `${fmtDecimal(scale * 100)} %`,
  }),
  look: setting<ThemeChoice>({
    in: "screen",
    box: 1,
    name: "Light or dark",
    line: "Match Windows follows Windows' own setting.",
    more: "Dark is easier on the eyes in a dim room. Printing always uses the light colours.",
    words: "theme night black appearance mode dark light",
    options: [
      ["light", "Light"],
      ["dark", "Dark"],
      ["system", "Match Windows"],
    ],
  }),
  colours: setting<Palette>({
    in: "screen",
    box: 1,
    name: "Colours",
    line: "Navy and gold are the school's own.",
    words: "colour color theme palette green navy gold scheme",
    options: [
      ["green", "Green"],
      ["navy", "Navy and gold"],
    ],
  }),
  privacy: pref("privacyMode", {
    in: "screen",
    box: 2,
    name: "Privacy mode",
    line: "Covers marks and notes until you tap Show.",
    more: "For a screen your class can see. Pages with marks, behaviour or notes stay covered until you tap Show student details, and are covered again when you leave. Names, flags and notes stay out of lesson pop-ups and messages too. Switch it off only on a screen nobody else sees.",
    words: "cover hide projector big screen board private",
  }),
  seatNames: pref("seatNameStyle", {
    in: "screen",
    box: 2,
    name: "Names on seats",
    line: "On the seating plan your class sees.",
    words: "seat names first last surname initial",
    options: [
      ["full", "First and last name"],
      ["firstInitial", "First name + initial"],
      ["first", "First name only"],
    ],
  }),
  seatPoints: pref("showSeatPoints", {
    in: "screen",
    box: 2,
    name: "Points on seats",
    line: "Each student's behaviour points, for the whole class to see.",
    words: "scoreboard behaviour score",
    isHidden: true,
  }),
  popFlags: pref("popoverShowFlags", {
    in: "screen",
    box: 2,
    name: "Flags in pop-ups",
    line: "Such as SEN or Medical, when you tap a seat in a lesson.",
    words: "flag sen medical safety popup",
    isHidden: true,
  }),
  popNotes: pref("popoverShowNotes", {
    in: "screen",
    box: 2,
    name: "Notes in pop-ups",
    line: "A student's notes, when you tap a seat in a lesson.",
    words: "note popup comments",
    isHidden: true,
  }),

  // ---------- Lesson ----------
  teachMode: pref("teachingStyle", {
    in: "lesson",
    box: 1,
    name: "Teaching mode",
    line: "What the Teaching mode button opens.",
    more: "The room plan fills the screen. The side panel is a narrow list of tables at the edge, always on top, so your slides keep the rest. You can switch between them during a lesson.",
    words: "full screen strip dock slides",
    options: [
      ["room", "Room plan"],
      ["strip", "Side panel"],
    ],
  }),
  popup: pref("seatPopupStyle", {
    in: "lesson",
    box: 1,
    name: "Student pop-up",
    line: "What opens when you tap a student.",
    more: "List is a column of labelled buttons. Grid is a square of tiles, each with the behaviour's colour, icon and code. Round opens rings around the seat; the side panel uses the grid instead.",
    words: "popup seat tap tiles rings",
    options: [
      ["list", "List"],
      ["grid", "Grid"],
      ["round", "Round"],
    ],
  }),
  dockSide: pref("dockSide", {
    in: "lesson",
    box: 1,
    name: "Side panel edge",
    line: "Which side of the screen it sits on.",
    words: "dock strip left right",
    options: [
      ["left", "Left"],
      ["right", "Right"],
    ],
  }),
  barSide: pref("lessonBarSide", {
    in: "lesson",
    box: 1,
    name: "Room plan buttons",
    line: "Where Pick a student, Randomise and End lesson sit.",
    words: "edge toolbar position top bottom left right",
    options: [
      ["top", "Top"],
      ["right", "Right"],
      ["bottom", "Bottom"],
      ["left", "Left"],
    ],
  }),
  pin: setting({
    in: "lesson",
    box: 1,
    name: "Reseat PIN",
    line: "Needed to shuffle the seats again in a lesson.",
    more: "Randomise works once a lesson. After that it shows a lock and asks for this PIN, so nobody reshuffles the class by accident. Ending the lesson, or a new day, unlocks it. With no PIN yet, you're asked to set one the first time you unlock.",
    words: "pin lock code password randomise shuffle unlock change remove",
  }),
  behaviours: setting({
    in: "lesson",
    box: 2,
    name: "Behaviour buttons",
    line: "The same for all your classes.",
    words: "codes points positive negative icons merit demerit labels",
  }),

  // ---------- Marks ----------
  enter: pref("markGridEnter", {
    in: "marks",
    box: 1,
    name: "Enter moves",
    line: "After you type a mark. Tab goes the other way.",
    words: "mark entry grid keyboard across down tab arrow",
    options: [
      ["across", "Across (next question)"],
      ["down", "Down (next student)"],
    ],
  }),
  scale: pref("gradeScale", {
    in: "marks",
    box: 1,
    name: "Results as",
    line: "In the marking grid, dashboards, reports and exports.",
    more: `Levels: ${GRADE_SCALES.level.key}. Symbols: ${GRADE_SCALES.symbol.key}.`,
    words: "level symbol grade scale percentage",
    options: [
      ["level", "Levels (7 to 1)"],
      ["symbol", "Symbols (A to F)"],
    ],
  }),
  weights: setting({
    in: "marks",
    box: 1,
    name: "Exam weighting",
    line: "What the examinations count, in %. Informal tasks are the rest.",
    more: "Until a student has written an examination, the informal tasks make up the whole mark. Each task's own weight is set on the Marks page.",
    words: "weight informal formal examinations percentage share",
  }),
  topics: setting({
    in: "marks",
    box: 2,
    name: "Topics",
    line: "For tagging questions, grade by grade.",
    words: "topic subtopics content areas syllabus questions",
  }),
  levels: setting({
    in: "marks",
    box: 2,
    name: "Cognitive levels",
    line: "For tagging questions.",
    words: "level cl recall comprehension analysis evaluation bloom taxonomy questions",
  }),
  school: pref("reportSchool", {
    in: "marks",
    box: 3,
    name: "School on reports",
    line: "At the top of each parent report.",
    words: "parent reports name print header",
    hint: "e.g. Example College",
  }),
  teacher: pref("reportTeacher", {
    in: "marks",
    box: 3,
    name: "Your name on reports",
    line: "Leave a box empty to leave it off.",
    words: "my parent reports teacher print header",
    hint: "e.g. Ms J. Smith",
  }),

  // ---------- Notes ----------
  noteSize: pref("noteTextSize", {
    in: "notes",
    box: 1,
    name: "Text size in notes",
    line: "A− and A+ in a note box change it too.",
    words: "bigger font writing",
    options: [
      [14, "Small"],
      [16, "Medium"],
      [20, "Large"],
      [24, "Extra large"],
    ],
    other: (size) => `Size ${size}`,
  }),
  sections: setting({
    in: "notes",
    box: 2,
    name: "Sections",
    line: "The boxes in a detailed note, and the tags for a quick one.",
    more: "The same for all your classes. A quick note tagged Behaviour also shows under that student's Behaviour section. Renaming a section renames it in every note.",
    words: "tags work ethic wellbeing parent contact note",
  }),

  // ---------- Data ----------
  folder: setting({
    in: "data",
    box: 1,
    name: "Data folder",
    line: "Where everything is kept.",
    more: "Everything is kept here in .csv and .md files that open in Excel or Notepad. In OneDrive or Google Drive, it's backed up for you. The files hold names, flags, notes and marks as plain text, so treat the folder like a paper mark book and follow your school's rules on where it's kept.",
    words: "location google drive onedrive files csv path move change",
  }),
  copy: setting({
    in: "data",
    box: 1,
    name: "Copy on this computer",
    line: "Used if the data folder isn't there when ClassKernel starts.",
    more: `ClassKernel waits ${WAIT_FOR_FOLDER_MS / 1000} seconds for the folder, then carries on from this copy. Your changes go across when the folder is back. Backups are kept here too. Both hold the same student information, so switch it off on a computer other people sign in to.`,
    words: "offline local keep google drive onedrive",
  }),
  send: setting<SendEvery>({
    in: "data",
    box: 1,
    name: "Sending changes",
    line: "How often they go to the data folder.",
    more: "Every change is saved on this computer straight away. Sending them together keeps Google Drive or OneDrive from uploading all lesson. They also go at End lesson, Done after marking, switching class and closing the app.",
    words: "sync upload save google drive onedrive minutes",
    options: [
      ["2", "Every 2 minutes"],
      ["5", "Every 5 minutes"],
      ["10", "Every 10 minutes"],
      ["pauses", "At pauses only"],
      ["now", "With every save"],
    ],
  }),
  restore: setting({
    in: "data",
    box: 1,
    name: "Restore a backup",
    line: "One is made every time ClassKernel starts.",
    more: `All of today's are kept, and the last one from each of the ${BACKUP_DAYS_TO_KEEP} most recent earlier days you used the app. A safety copy of today's data is made before anything is restored.`,
    words: "backup backups undo recover old",
  }),
  export: setting({
    in: "data",
    box: 2,
    name: "Export to Excel",
    line: "Registers, behaviour, marks and more, in one workbook.",
    words: "spreadsheet xlsx download sheets",
  }),
  updates: setting({
    in: "data",
    box: 2,
    name: "Updates",
    line: "Whether there's a newer version.",
    more: "Checking is the only time ClassKernel uses the internet. It asks GitHub whether there's a newer version. None of your data is sent.",
    words: "update version internet new install",
    isInstalled: true,
  }),
  updatesAtStart: setting({
    in: "data",
    box: 2,
    name: "Check for updates at each start",
    line: "On this computer.",
    words: "update automatic internet version",
    isInstalled: true,
  }),
  zone: pref("timeZone", {
    in: "data",
    box: 2,
    name: "Time zone",
    line: "For the dates and times you see. Your records don't change.",
    words: "clock utc date time hours",
  }),

  // ---------- Timetable ----------
  cycle: setting<number>({
    in: "timetable",
    box: 1,
    name: "Days in the cycle",
    line: "After how many school days the timetable starts again.",
    more: "A school with two different weeks has a cycle of 10 days.",
    words: "day cycle length weeks",
  }),
  dayOff: setting<SchoolCalendar["cycleKind"]>({
    in: "timetable",
    box: 1,
    name: "After a day off",
    line: "Whether the count waits for it.",
    words: "cycle count skip week",
    options: [
      ["week", "Day 2 off, then Day 3"],
      ["on", "Day 2 off, then Day 2"],
    ],
  }),
  holidays: setting({
    in: "timetable",
    box: 1,
    name: "Public holidays",
    line: "South Africa's are days off.",
    more: "ClassKernel works them out for every year, with the Monday after one that falls on a Sunday. One that's declared for a single year, such as an election day, goes with the other days off.",
    words: "holiday days off calendar",
  }),
  terms: setting({
    in: "timetable",
    box: 2,
    name: "Terms and days off",
    line: "The school's own dates.",
    words: "term dates calendar ics outlook holiday mid-term half-term break first last year",
  }),
} satisfies Record<string, Setting>;

export type SettingId = keyof typeof CATALOGUE;
/** What a setting can be set to. */
export type ValueOf<Id extends SettingId> = (typeof CATALOGUE)[Id] extends Setting<infer V> ? V : never;

/** All the settings that there are here. */
export const settingIds = (): SettingId[] => (Object.keys(CATALOGUE) as SettingId[]).filter((id) => !(CATALOGUE[id] as Setting).isInstalled || isTauri());

/** What used to be in Settings, or may be looked for there: only the search shows these. */
export const ELSEWHERE = {
  students: { name: "Students", where: "On the Class page", words: "roster learners class list names flags adam number gender add remove" },
  room: { name: "Room layout", where: "On the Class page", words: "desks tables seats plan furniture" },
  rules: { name: "Seating rules", where: "On the Class page", words: "apart together front random randomise keep" },
  details: { name: "Class details", where: "On the Class page", words: "grade subject room colour rename archive class notes" },
  import: { name: "Import class lists", where: "On Home", words: "template excel pdf adam students paste" },
  lessons: { name: "Your timetable", where: "On the Timetable page", words: "lessons periods week cycle calendar" },
  tools: { name: "Tools", where: "On the left. Pin one to keep it on Home.", words: "on off switch plugins timer clock stopwatch noise simulations graphs dashboards" },
  keys: { name: "Keyboard shortcuts", where: "Or press F1 on any page.", words: "keys alt ctrl" },
} satisfies Record<string, { name: string; where: string; words: string }>;

export type ElsewhereId = keyof typeof ELSEWHERE;
