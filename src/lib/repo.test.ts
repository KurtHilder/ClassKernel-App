import { beforeEach, describe, expect, it } from "vitest";
import { MemFS, getFS, setFS } from "./fs";
import { mergeFile } from "./merge";
import * as repo from "./repo";
import {
  AttendanceEntry,
  BathroomVisit,
  DEFAULT_ROOM_CONFIG,
  DEFAULT_SCHOOL_CALENDAR,
  DEFAULT_SEATING_PREFS,
  DEFAULT_USER_PREFS,
  Mark,
  SchoolCalendar,
  Student,
  TimetableEntry,
} from "./types";
import { BC, BEHAVIOUR_COLOURS } from "./behaviourColours";

const DIR = "/data";
const CLS = "7B-Science";

let fs: MemFS;

beforeEach(async () => {
  fs = new MemFS();
  setFS(fs);
  await repo.ensureDataDir(DIR);
  await repo.saveClassInfo(DIR, { name: CLS, year: "7", subject: "Science", room: "Lab 2", notes: "hello", archived: false, color: "#1f6f8b" });
});

describe("data folder", () => {
  it("seeds the default behaviour catalog", async () => {
    const codes = await repo.loadBehaviourCodes(DIR);
    expect(codes.length).toBeGreaterThan(4);
    expect(codes.some((c) => c.kind === "positive")).toBe(true);
    expect(codes.some((c) => c.points < 0)).toBe(true);
  });

  it("snaps behaviour colours from before the fixed palette onto it", async () => {
    await getFS().writeAtomic(
      `${DIR}/behaviours.csv`,
      "code,label,kind,points,color\nTALK,Talking,negative,-1,#e0a63a\nEFF,Effort,positive,1,#2e9e5b\nX,No colour,negative,-1,\n",
    );
    const codes = await repo.loadBehaviourCodes(DIR);
    const hexes = BEHAVIOUR_COLOURS.map((c) => c.hex);
    expect(codes.map((c) => c.color)).toEqual([BC.amber, BC.green, BC.slate]);
    for (const c of codes) expect(hexes).toContain(c.color);
  });
});

describe("class.md", () => {
  it("round-trips info and notes through the front matter", async () => {
    const classes = await repo.listClasses(DIR);
    expect(classes).toHaveLength(1);
    expect(classes[0]).toMatchObject({ name: CLS, year: "7", subject: "Science", room: "Lab 2", notes: "hello", color: "#1f6f8b" });
  });

  it("isn't needed for a class to be listed, unlike the class's other files", async () => {
    await repo.saveStudents(DIR, "8B", []);
    // Left empty here once its files were removed on another computer.
    await fs.writeAtomic(`${DIR}/classes/9C/desktop.ini`, "");
    expect((await repo.listClasses(DIR)).map((c) => c.name)).toEqual([CLS, "8B"]);
  });

  it("parses a file without front matter as pure notes", () => {
    const info = repo.parseClassMd("X", "just notes\nline 2");
    expect(info.notes).toBe("just notes\nline 2");
    expect(info.year).toBe("");
    expect(info.color).toBe("");
  });

  it("loads older files without a colour, and ignores a malformed one", () => {
    expect(repo.parseClassMd("X", "---\nname: X\nyear: 9\n---\n").color).toBe("");
    expect(repo.parseClassMd("X", "---\nname: X\ncolor: red\n---\n").color).toBe("");
  });

  it("has a line for the shared room only in a class with one, and takes no path from it", async () => {
    expect(fs.files.get(`${DIR}/classes/${CLS}/class.md`)).not.toContain("layout");
    const info = repo.parseClassMd("X", "---\nname: X\nlayout: Lab 2\n---\nNotes");
    expect(info).toMatchObject({ layout: "Lab 2", notes: "Notes" });
    expect(repo.parseClassMd("X", repo.serializeClassMd(info))).toEqual(info);
    expect(repo.parseClassMd("X", "---\nname: X\n---\n").layout).toBe("");
    expect(repo.parseClassMd("X", "---\nname: X\nlayout: ../classes/9A\n---\n").layout).toBe("classes9A");
  });

  it("survives values containing colons", () => {
    const info = repo.parseClassMd("X", "---\nname: X\nroom: Block B: Lab 2\narchived: false\n---\n");
    expect(info.room).toBe("Block B: Lab 2");
  });
});

describe("report_comments.csv", () => {
  it("is empty for a class without comments", async () => {
    expect(await repo.loadReportComments(DIR, CLS)).toEqual({});
  });

  it("round-trips comments with commas, quotes and line breaks, and drops blank ones", async () => {
    const comments = {
      s1: 'A pleasure to teach, works hard.\nNeeds to show working on "explain" questions.',
      s2: "Keep it up!",
      s3: "   ",
    };
    await repo.saveReportComments(DIR, CLS, comments);
    expect(await repo.loadReportComments(DIR, CLS)).toEqual({ s1: comments.s1, s2: comments.s2 });
  });
});

describe("students.csv", () => {
  it("round-trips students including commas, quotes and unicode", async () => {
    const students: Student[] = [
      { id: "s1", firstName: "Anna", lastName: "O'Brien", adamNo: "", gender: "F", flags: "SEN;Medical", notes: 'says "hi", loves commas' },
      { id: "s2", firstName: "Zoë", lastName: "Müller", adamNo: "", gender: "", flags: "", notes: "line1\nline2" },
    ];
    await repo.saveStudents(DIR, CLS, students);
    const loaded = await repo.loadStudents(DIR, CLS);
    expect(loaded).toEqual(students);
  });

  it("writes a header row even for an empty roster", async () => {
    await repo.saveStudents(DIR, CLS, []);
    const raw = await fs.readText(`${DIR}/classes/${CLS}/students.csv`);
    expect(raw.trim()).toBe("id,first_name,last_name,adam_no,gender,flags,notes");
  });

  it("reads a roster from before Adam numbers with them blank", async () => {
    await fs.writeAtomic(`${DIR}/classes/${CLS}/students.csv`, "id,first_name,last_name,gender,flags,notes\r\ns1,Ann,Lee,F,,\r\n");
    expect((await repo.loadStudents(DIR, CLS))[0]).toMatchObject({ id: "s1", adamNo: "", gender: "F" });
  });
});

describe("attendance.csv", () => {
  it("round-trips entries", async () => {
    const entries: AttendanceEntry[] = [
      { date: "2026-07-01", studentId: "s1", status: "P", note: "" },
      { date: "2026-07-01", studentId: "s2", status: "A", note: "sick" },
    ];
    await repo.saveAttendance(DIR, CLS, entries);
    expect(await repo.loadAttendance(DIR, CLS)).toEqual(entries);
  });
});

describe("bathroom.csv", () => {
  it("round-trips visits and keeps an unfinished visit open", async () => {
    const visits: BathroomVisit[] = [
      { date: "2026-07-01", studentId: "s1", start: "2026-07-01T09:00:00.000Z", end: "2026-07-01T09:04:30.000Z" },
      { date: "2026-07-01", studentId: "s2", start: "2026-07-01T09:10:00.000Z", end: "" },
    ];
    await repo.saveBathroomVisits(DIR, CLS, visits);
    expect(await repo.loadBathroomVisits(DIR, CLS)).toEqual(visits);
  });

  it("writes the finished duration into the CSV for Excel", async () => {
    await repo.saveBathroomVisits(DIR, CLS, [
      { date: "2026-07-01", studentId: "s1", start: "2026-07-01T09:00:00.000Z", end: "2026-07-01T09:04:30.000Z" },
      { date: "2026-07-01", studentId: "s2", start: "2026-07-01T09:10:00.000Z", end: "" },
    ]);
    const raw = await fs.readText(`${DIR}/classes/${CLS}/bathroom.csv`);
    const lines = raw.trim().split("\r\n");
    expect(lines[0]).toBe("date,student_id,start,end,duration_seconds");
    expect(lines[1].endsWith(",270")).toBe(true); // 4m30s
    expect(lines[2].endsWith(",")).toBe(true); // still out: duration left blank
  });
});

describe("desks + seating", () => {
  it("round-trips desk geometry, colour and label boxes", async () => {
    await repo.saveDesks(DIR, CLS, [
      { id: "d1", label: "Front", shape: "double", x: 120, y: 140, w: 160, h: 60, rotation: 90, color: "#dcebf7", textColor: "#000000", stripColor: "#d7ecda", number: 4 },
      { id: "d2", label: "Book corner", shape: "label", x: 0, y: 0, w: 140, h: 40, rotation: 0, color: "", textColor: "", stripColor: "", number: 0 },
    ]);
    const desks = await repo.loadDesks(DIR, CLS);
    expect(desks[0]).toMatchObject({ x: 120, y: 140, w: 160, h: 60, rotation: 90, shape: "double", color: "#dcebf7" });
    expect(desks[0].textColor).toBe("#000000");
    expect(desks[0].stripColor).toBe("#d7ecda");
    expect(desks[1]).toMatchObject({ shape: "label", label: "Book corner", color: "" });
    expect(desks.map((d) => d.number)).toEqual([4, 0]);
  });

  it("numbers the desks of an older desks.csv as they were counted then", async () => {
    await fs.writeAtomic(
      `${DIR}/classes/${CLS}/desks.csv`,
      "desk_id,label,shape,x,y,w,h,rotation\r\nt,,teacher,0,0,140,60,0\r\na,,single,20,40,80,60,0\r\nb,Bench,double,20,140,160,60,0\r\nc,,single,20,240,80,60,0\r\n",
    );
    expect((await repo.loadDesks(DIR, CLS)).map((d) => d.number)).toEqual([0, 1, 2, 3]);
  });

  it("loads pre-colour desks.csv files (missing color columns)", async () => {
    await fs.writeAtomic(
      `${DIR}/classes/${CLS}/desks.csv`,
      "desk_id,label,shape,x,y,w,h,rotation\r\nd1,,single,20,40,80,60,0\r\n",
    );
    const desks = await repo.loadDesks(DIR, CLS);
    expect(desks[0].color).toBe("");
    expect(desks[0].textColor).toBe("");
    expect(desks[0].stripColor).toBe("");
  });

  it("round-trips seat assignments per plan", async () => {
    await repo.saveSeating(DIR, CLS, [
      { planName: "Plan A", deskId: "d1", seatIndex: 0, studentId: "s1" },
      { planName: "Plan B", deskId: "d1", seatIndex: 1, studentId: "s2" },
    ]);
    const seats = await repo.loadSeating(DIR, CLS);
    expect(seats).toHaveLength(2);
    expect(seats.find((s) => s.planName === "Plan B")?.seatIndex).toBe(1);
  });
});

describe("room.csv", () => {
  const scales = { seatFontScale: 1, deskFontScale: 1, labelFontScale: 1 };

  it("defaults to front=top, no crop and 1x fonts when missing", async () => {
    const config = await repo.loadRoomConfig(DIR, CLS);
    expect(config).toEqual({ frontEdge: "top", crop: null, ...scales });
  });

  it("round-trips front edge and crop", async () => {
    await repo.saveRoomConfig(DIR, CLS, { frontEdge: "left", crop: { x: 40, y: 60, w: 500, h: 400 }, ...scales });
    expect(await repo.loadRoomConfig(DIR, CLS)).toEqual({
      frontEdge: "left",
      crop: { x: 40, y: 60, w: 500, h: 400 },
      ...scales,
    });
  });

  it("round-trips a cleared crop", async () => {
    await repo.saveRoomConfig(DIR, CLS, { frontEdge: "bottom", crop: { x: 0, y: 0, w: 300, h: 300 }, ...scales });
    await repo.saveRoomConfig(DIR, CLS, { frontEdge: "bottom", crop: null, ...scales });
    expect(await repo.loadRoomConfig(DIR, CLS)).toEqual({ frontEdge: "bottom", crop: null, ...scales });
  });

  it("round-trips per-room font scales", async () => {
    await repo.saveRoomConfig(DIR, CLS, {
      frontEdge: "top",
      crop: null,
      seatFontScale: 1.4,
      deskFontScale: 0.8,
      labelFontScale: 2,
    });
    const loaded = await repo.loadRoomConfig(DIR, CLS);
    expect(loaded.seatFontScale).toBe(1.4);
    expect(loaded.deskFontScale).toBe(0.8);
    expect(loaded.labelFontScale).toBe(2);
  });
});

describe("seating_prefs.csv", () => {
  it("round-trips keep-apart, keep-together and front rules", async () => {
    await repo.saveSeatingPrefs(DIR, CLS, {
      apartPairs: [["s1", "s2"]],
      togetherPairs: [["s3", "s4"]],
      frontIds: ["s5", "s6"],
    });
    const loaded = await repo.loadSeatingPrefs(DIR, CLS);
    expect(loaded.apartPairs).toEqual([["s1", "s2"]]);
    expect(loaded.togetherPairs).toEqual([["s3", "s4"]]);
    expect(loaded.frontIds).toEqual(["s5", "s6"]);
  });

  it("defaults to empty rules when missing", async () => {
    expect(await repo.loadSeatingPrefs(DIR, CLS)).toEqual({
      apartPairs: [],
      togetherPairs: [],
      frontIds: [],
    });
  });
});

describe("lessons.csv", () => {
  it("round-trips lesson seat/behaviour records", async () => {
    const records = [
      {
        sessionId: "les-1",
        date: "2026-07-01",
        timestamp: "2026-07-01T09:00:00.000Z",
        studentId: "s1",
        deskId: "d1",
        deskLabel: "Front left",
        seatmates: "s2;s3",
        points: -2,
        positives: 1,
        negatives: 2,
      },
    ];
    await repo.saveLessons(DIR, CLS, records);
    expect(await repo.loadLessons(DIR, CLS)).toEqual(records);
  });
});

describe("rooms that classes share", () => {
  const config = { frontEdge: "left" as const, crop: { x: 10, y: 20, w: 300, h: 200 }, seatFontScale: 1.2, deskFontScale: 1, labelFontScale: 1 };
  const desks = [
    { id: "d1", label: "Front", shape: "double" as const, x: 120, y: 140, w: 160, h: 60, rotation: 0, color: "", textColor: "", stripColor: "", number: 3 },
  ];
  const cls = { name: CLS, year: "7", subject: "Science", room: "Lab 2", notes: "", archived: false, color: "" };

  it("are saved and listed with all that a class's own room has", async () => {
    await repo.saveSharedRoom(DIR, "Lab 2", { desks, config });
    expect(await repo.listSharedRooms(DIR)).toEqual(["Lab 2"]);
    expect(await repo.loadSharedRoom(DIR, "Lab 2")).toEqual({ desks, config });
    // The same files as a class's own, so either can be opened in Excel and copied over the other.
    await repo.saveDesks(DIR, CLS, desks);
    await repo.saveRoomConfig(DIR, CLS, config);
    for (const file of ["desks.csv", "room.csv"]) expect(fs.files.get(`${DIR}/layouts/Lab 2/${file}`)).toBe(fs.files.get(`${DIR}/classes/${CLS}/${file}`));
  });

  it("are a class's once its class.md says so; other classes keep their own", async () => {
    await repo.saveSharedRoom(DIR, "Lab 2", { desks, config });
    expect(await repo.loadRoomOf(DIR, cls)).toMatchObject({ desks: [], shared: null, lost: null });
    await repo.saveClassInfo(DIR, { ...cls, layout: "Lab 2" });
    const info = await repo.loadClassInfo(DIR, CLS);
    expect(info.layout).toBe("Lab 2");
    expect(await repo.loadRoomOf(DIR, info)).toEqual({ desks, config, shared: "Lab 2", lost: null });
  });

  it("are lost, and the class has its own, when their files aren't there or have nothing in them", async () => {
    await repo.saveDesks(DIR, CLS, [{ ...desks[0], id: "own" }]);
    const lost = async () => {
      const room = await repo.loadRoomOf(DIR, { ...cls, layout: "Lab 2" });
      return [room.lost, room.shared, room.desks[0]?.id];
    };
    expect(await repo.loadSharedRoom(DIR, "Lab 2")).toBeNull();
    expect(await lost()).toEqual(["Lab 2", null, "own"]);
    await fs.writeAtomic(`${DIR}/layouts/Lab 2/desks.csv`, "\0\0\0");
    expect(await lost()).toEqual(["Lab 2", null, "own"]);
    // A room that was cleared is there, with no desks in it.
    await repo.saveSharedRoom(DIR, "Lab 2", { desks: [], config });
    expect(await lost()).toEqual([null, "Lab 2", undefined]);
  });

  it("can be renamed", async () => {
    await repo.saveSharedRoom(DIR, "Lab 2", { desks, config });
    await repo.renameSharedRoom(DIR, "Lab 2", "Lab 3");
    expect(await repo.listSharedRooms(DIR)).toEqual(["Lab 3"]);
    expect((await repo.loadSharedRoom(DIR, "Lab 3"))?.desks).toEqual(desks);
  });

  it("no longer list once deleted", async () => {
    await repo.saveSharedRoom(DIR, "Temp", { desks: [], config });
    expect(await repo.listSharedRooms(DIR)).toContain("Temp");
    await repo.deleteSharedRoom(DIR, "Temp");
    expect(await repo.listSharedRooms(DIR)).not.toContain("Temp");
  });

  it("aren't listed when they were deleted on another computer, which leaves their folder here", async () => {
    await fs.mkdirs(`${DIR}/layouts/Temp`);
    expect(await repo.listSharedRooms(DIR)).toEqual([]);
  });
});

describe("marks.csv", () => {
  it("keeps empty marks as null (not zero)", async () => {
    const marks: Mark[] = [
      { assessmentId: "a1", studentId: "s1", mark: 34, comment: "good" },
      { assessmentId: "a1", studentId: "s2", mark: null, comment: "absent" },
      { assessmentId: "a1", studentId: "s3", mark: 0, comment: "" },
    ];
    await repo.saveMarks(DIR, CLS, marks);
    const loaded = await repo.loadMarks(DIR, CLS);
    expect(loaded.find((m) => m.studentId === "s2")?.mark).toBeNull();
    expect(loaded.find((m) => m.studentId === "s3")?.mark).toBe(0);
  });
});

describe("assessments.csv", () => {
  it("round-trips question count and content area", async () => {
    await repo.saveAssessments(DIR, CLS, [
      { id: "a1", title: "Phys Test 1", date: "2026-02-01", totalMarks: 85, category: "Test", questionCount: 6, contentArea: "Physics", kind: "informal", weight: 1 },
    ]);
    const loaded = await repo.loadAssessments(DIR, CLS);
    expect(loaded[0]).toEqual({
      id: "a1",
      title: "Phys Test 1",
      date: "2026-02-01",
      totalMarks: 85,
      category: "Test",
      questionCount: 6,
      contentArea: "Physics",
      kind: "informal",
      weight: 1,
    });
  });

  it("round-trips an examination and its weight", async () => {
    await repo.saveAssessments(DIR, CLS, [
      { id: "a1", title: "June exam", date: "2026-06-01", totalMarks: 150, category: "Exam", questionCount: 1, contentArea: "", kind: "exam", weight: 2.5 },
      { id: "a2", title: "Practice", date: "2026-05-01", totalMarks: 20, category: "Test", questionCount: 1, contentArea: "", kind: "informal", weight: 0 },
    ]);
    const loaded = await repo.loadAssessments(DIR, CLS);
    expect(loaded.map((a) => [a.kind, a.weight])).toEqual([["exam", 2.5], ["informal", 0]]);
  });

  it("defaults questionCount to 1 for legacy rows without the column", async () => {
    // Simulate an old file that predates questionCount/content_area.
    await fs.writeAtomic(
      `${DIR}/classes/${CLS}/assessments.csv`,
      "assessment_id,title,date,total_marks,weight,category\r\na1,Old,2026-01-01,50,2,Quiz\r\n",
    );
    const loaded = await repo.loadAssessments(DIR, CLS);
    expect(loaded[0]).toMatchObject({ id: "a1", totalMarks: 50, questionCount: 1, contentArea: "" });
    // That early format's weight meant the same as today's; with no kind column, the category decides.
    expect(loaded[0]).toMatchObject({ weight: 2, kind: "informal" });
  });

  it("files without kind or weight count exams by category, everything at weight 1", async () => {
    await fs.writeAtomic(
      `${DIR}/classes/${CLS}/assessments.csv`,
      "assessment_id,title,date,total_marks,category,question_count,content_area\r\n" +
        "a1,T1,2026-01-01,50,Test,1,\r\na2,Prelim,2026-08-01,150,Prelim Exam,1,\r\n",
    );
    const loaded = await repo.loadAssessments(DIR, CLS);
    expect(loaded.map((a) => [a.kind, a.weight])).toEqual([["informal", 1], ["exam", 1]]);
  });
});

describe("assessment_questions.csv + question_marks.csv", () => {
  it("round-trips question definitions", async () => {
    const questions = [
      { assessmentId: "a1", id: "1", number: 1, topic: "Kinematics", marks: 6, cognitiveLevel: "L1" },
      { assessmentId: "a1", id: "2", number: 2, topic: "Momentum", marks: 28, cognitiveLevel: "L3" },
    ];
    await repo.saveAssessmentQuestions(DIR, CLS, questions);
    expect(await repo.loadAssessmentQuestions(DIR, CLS)).toEqual(questions);
  });

  it("keeps empty per-question marks as null", async () => {
    const qm = [
      { assessmentId: "a1", studentId: "s1", number: 1, mark: 4 },
      { assessmentId: "a1", studentId: "s2", number: 1, mark: null },
      { assessmentId: "a1", studentId: "s3", number: 1, mark: 0 },
    ];
    await repo.saveQuestionMarks(DIR, CLS, qm, []);
    const loaded = await repo.loadQuestionMarks(DIR, CLS);
    expect(loaded.find((m) => m.studentId === "s2")?.mark).toBeNull();
    expect(loaded.find((m) => m.studentId === "s3")?.mark).toBe(0);
  });

  const QUESTIONS = `${DIR}/classes/${CLS}/assessment_questions.csv`;
  const QUESTION_MARKS = `${DIR}/classes/${CLS}/question_marks.csv`;
  /** Questions of test a1 in the file, "id@number" each ("@2" for one without an id). */
  const questionsInFile = (...ids: string[]) =>
    fs.writeAtomic(QUESTIONS, ["assessment_id,q_number,topic,marks,cognitive_level,question_id", ...ids.map((q) => `a1,${q.split("@")[1]},,5,,${q.split("@")[0]}`), ""].join("\r\n"));
  /** Harry's marks for test a1 in the file, "id@number=mark" each. */
  const marksInFile = (...marks: string[]) =>
    fs.writeAtomic(QUESTION_MARKS, ["assessment_id,student_id,q_number,mark,question_id", ...marks.map((m) => m.split(/[@=]/)).map(([id, n, mark]) => `a1,harry,${n},${mark},${id}`), ""].join("\r\n"));
  const readMarks = async () => (await fs.readText(QUESTION_MARKS)).trim().split("\r\n").slice(1);
  const loadedMarks = async () => (await repo.loadQuestionMarks(DIR, CLS)).map((m) => [m.number, m.mark]);

  it("reads files from before questions had ids: the marks go by number", async () => {
    await fs.writeAtomic(QUESTIONS, "assessment_id,q_number,topic,marks,cognitive_level\r\na1,1,Forces,5,L1\r\na1,2,Energy,5,L2\r\n");
    await fs.writeAtomic(QUESTION_MARKS, "assessment_id,student_id,q_number,mark\r\na1,harry,1,4\r\na1,harry,2,3.5\r\n");
    const questions = await repo.loadAssessmentQuestions(DIR, CLS);
    expect(questions.map((q) => [q.id, q.number, q.topic])).toEqual([["", 1, "Forces"], ["", 2, "Energy"]]);
    expect(await loadedMarks()).toEqual([[1, 4], [2, 3.5]]);
    // Saving marks doesn't make up ids the questions haven't got.
    await repo.saveQuestionMarks(DIR, CLS, await repo.loadQuestionMarks(DIR, CLS), questions);
    expect(await readMarks()).toEqual(["a1,harry,1,4,", "a1,harry,2,3.5,"]);
  });

  it("keeps marks with their questions by id when only one of the two files has arrived", async () => {
    // Question 2 was taken out on another computer: the questions are here, the marks still as they were.
    await questionsInFile("1@1", "3@2", "4@3");
    await marksInFile("1@1=4", "2@2=1", "3@3=6", "4@4=2");
    const marks = await repo.loadQuestionMarks(DIR, CLS);
    expect(marks.map((m) => [m.number, m.mark, m.questionId])).toEqual([[1, 4, undefined], [null, 1, "2"], [2, 6, undefined], [3, 2, undefined]]);
    // The mark without a question stays in the file, under no number, and comes back the same.
    await repo.saveQuestionMarks(DIR, CLS, marks, await repo.loadAssessmentQuestions(DIR, CLS));
    expect(await readMarks()).toEqual(["a1,harry,1,4,1", "a1,harry,,1,2", "a1,harry,2,6,3", "a1,harry,3,2,4"]);
    expect(await repo.loadQuestionMarks(DIR, CLS)).toEqual(marks);
    // Once its question is here, so is the mark.
    await questionsInFile("1@1", "2@2", "3@3", "4@4");
    expect(await loadedMarks()).toEqual([[1, 4], [2, 1], [3, 6], [4, 2]]);
  });

  it("goes by number when an older version, which drops the ids, saved either file last", async () => {
    // The questions: every mark goes by number, whatever its id.
    await questionsInFile("@1", "@2");
    await marksInFile("1@1=4", "3@2=6", "4@3=2");
    expect(await loadedMarks()).toEqual([[1, 4], [2, 6], [3, 2]]);
    // The marks: those without an id do.
    await questionsInFile("1@1", "3@2");
    await marksInFile("@1=4", "@2=6");
    expect(await loadedMarks()).toEqual([[1, 4], [2, 6]]);
  });

  it("doesn't let a question copied by hand share the first one's id", async () => {
    await questionsInFile("1@1", "2@2", "2@3");
    expect((await repo.loadAssessmentQuestions(DIR, CLS)).map((q) => [q.id, q.number])).toEqual([["1", 1], ["2", 2], ["", 3]]);
  });

  it("puts the marks' numbers and ids right only if they aren't", async () => {
    const renumbered = async () => repo.renumberQuestionMarks(await fs.readText(QUESTION_MARKS), await repo.loadAssessmentQuestions(DIR, CLS));
    const right = "assessment_id,student_id,q_number,mark,question_id\r\na1,harry,1,4,1\r\na1,harry,2,6,3\r\n";
    await questionsInFile("1@1", "3@2");
    await marksInFile("1@1=4", "3@3=6");
    expect(await renumbered()).toBe(right);
    await marksInFile("1@1=4", "@2=6");
    expect(await renumbered()).toBe(right);
    // Right already: the file is left as it is (a column a newer version added stays).
    await fs.writeAtomic(QUESTION_MARKS, "assessment_id,student_id,q_number,mark,question_id,late\r\na1,harry,1,4.0,1,yes\r\n");
    expect(await renumbered()).toBeNull();
  });
});

describe("app-wide topic bank, cognitive levels, settings", () => {
  it("round-trips topics keyed by grade", async () => {
    const topics = [
      { grade: "12", area: "Physics", subtopic: "Kinematics", short: "Kin" },
      { grade: "12", area: "Chemistry", subtopic: "", short: "" }, // area placeholder
    ];
    await repo.saveTopics(DIR, topics);
    expect(await repo.loadTopics(DIR)).toEqual(topics);
  });

  it("seeds default cognitive levels and round-trips edits", async () => {
    const seeded = await repo.loadCognitiveLevels(DIR);
    expect(seeded.length).toBe(4);
    await repo.saveCognitiveLevels(DIR, [{ code: "L1", label: "Knowledge" }]);
    expect(await repo.loadCognitiveLevels(DIR)).toEqual([{ code: "L1", label: "Knowledge" }]);
  });

  it("round-trips the mark-grid navigation preference", async () => {
    expect((await repo.loadUserPrefs(DIR)).markGridEnter).toBe("across"); // default
    await repo.saveUserPrefs(DIR, { ...DEFAULT_USER_PREFS, markGridEnter: "down" });
    expect((await repo.loadUserPrefs(DIR)).markGridEnter).toBe("down");
  });

  it("defaults privacy on when settings.csv is missing or predates the privacy keys", async () => {
    // No settings file at all.
    const fresh = await repo.loadUserPrefs(DIR);
    expect(fresh.privacyMode).toBe(true);
    expect(fresh.seatNameStyle).toBe("full");
    expect(fresh.showSeatPoints).toBe(false);
    expect(fresh.popoverShowFlags).toBe(false);
    expect(fresh.popoverShowNotes).toBe(false);
    expect(fresh.uiScale).toBe(1);
    expect(fresh.enabledPlugins).toEqual([]);
    // A legacy file holding only the old key: privacy still defaults on.
    await getFS().writeAtomic(`${DIR}/settings.csv`, "key,value\nmark_entry_enter,down\n");
    const legacy = await repo.loadUserPrefs(DIR);
    expect(legacy.markGridEnter).toBe("down");
    expect(legacy.privacyMode).toBe(true);
  });

  it("round-trips all privacy and display preferences", async () => {
    const prefs = {
      markGridEnter: "down" as const,
      privacyMode: false,
      seatNameStyle: "firstInitial" as const,
      showSeatPoints: true,
      popoverShowFlags: true,
      popoverShowNotes: true,
      uiScale: 1.5,
      lessonBarSide: "left" as const,
      enabledPlugins: ["graph-paper", "some-future-tool"],
      teachingStyle: "strip" as const,
      seatPopupStyle: "round" as const,
      noteTextSize: 20,
      dockSide: "right" as const,
      reseatPinHash: "a".repeat(64),
      timeZone: "Africa/Johannesburg",
      gradeScale: "symbol" as const,
      reportSchool: "St Benedict's College",
      reportTeacher: "Mr K. Hilder",
      examWeights: { "10": 60, "12": 75, "8": 37.5 },
      topicLinks: { "11": "10", "12": "10" },
    };
    await repo.saveUserPrefs(DIR, prefs);
    expect(await repo.loadUserPrefs(DIR)).toEqual(prefs);
  });

  it("leaves the report header names blank until they're set", async () => {
    const fresh = await repo.loadUserPrefs(DIR);
    expect(fresh.reportSchool).toBe("");
    expect(fresh.reportTeacher).toBe("");
  });

  it("shows results as SA levels unless symbols were chosen", async () => {
    expect((await repo.loadUserPrefs(DIR)).gradeScale).toBe("level");
    await getFS().writeAtomic(`${DIR}/settings.csv`, "key,value\ngrade_scale,letters\n");
    expect((await repo.loadUserPrefs(DIR)).gradeScale).toBe("level");
  });

  it("defaults teaching mode to the room plan with no reseat PIN", async () => {
    const fresh = await repo.loadUserPrefs(DIR);
    expect(fresh.teachingStyle).toBe("room");
    expect(fresh.dockSide).toBe("left");
    expect(fresh.reseatPinHash).toBe("");
    // A hand-edited PIN cell that isn't a hash is ignored rather than trusted.
    await getFS().writeAtomic(`${DIR}/settings.csv`, "key,value\nreseat_pin,1234\n");
    expect((await repo.loadUserPrefs(DIR)).reseatPinHash).toBe("");
  });

  it("defaults to the device time zone and ignores unknown zones", async () => {
    expect((await repo.loadUserPrefs(DIR)).timeZone).toBe("");
    await getFS().writeAtomic(`${DIR}/settings.csv`, "key,value\ntime_zone,Mars/Olympus\n");
    expect((await repo.loadUserPrefs(DIR)).timeZone).toBe("");
  });

  it("treats a settings file with no plugin key as no plugins enabled", async () => {
    await getFS().writeAtomic(`${DIR}/settings.csv`, "key,value\nui_scale,1\n");
    expect((await repo.loadUserPrefs(DIR)).enabledPlugins).toEqual([]);
    // An empty value is the same thing — every plugin switched back off.
    await getFS().writeAtomic(`${DIR}/settings.csv`, "key,value\nplugins_enabled,\n");
    expect((await repo.loadUserPrefs(DIR)).enabledPlugins).toEqual([]);
  });

  it("falls back to a left lesson bar when the setting is missing or unknown", async () => {
    await getFS().writeAtomic(`${DIR}/settings.csv`, "key,value\nui_scale,1\n");
    expect((await repo.loadUserPrefs(DIR)).lessonBarSide).toBe("left");
    await getFS().writeAtomic(`${DIR}/settings.csv`, "key,value\nlesson_bar_side,sideways\n");
    expect((await repo.loadUserPrefs(DIR)).lessonBarSide).toBe("left");
  });

  it("reads which grades share a topic list, dropping blanks and self-links", async () => {
    expect((await repo.loadUserPrefs(DIR)).topicLinks).toEqual({});
    await getFS().writeAtomic(`${DIR}/settings.csv`, "key,value\ntopic_links,11=10; 12 = 10 ;9=9;=8;7=\n");
    expect((await repo.loadUserPrefs(DIR)).topicLinks).toEqual({ "11": "10", "12": "10" });
  });

  it("clamps a bad ui_scale back into range", async () => {
    await getFS().writeAtomic(`${DIR}/settings.csv`, "key,value\nui_scale,9\n");
    expect((await repo.loadUserPrefs(DIR)).uiScale).toBe(2);
    await getFS().writeAtomic(`${DIR}/settings.csv`, "key,value\nui_scale,-3\n");
    expect((await repo.loadUserPrefs(DIR)).uiScale).toBe(1);
  });
});

describe("the timetable and the school's calendar", () => {
  const lesson = (day: number, start: string, className: string, more: Partial<TimetableEntry> = {}): TimetableEntry => ({ day, start, end: "09:15", className, name: "", room: "Lab 2", period: "", calendarTitle: "", ...more });
  const entries = [lesson(1, "08:30", "10A", { period: "2", calendarTitle: "10A PHSC; Lab 2" }), lesson(6, "08:30", "", { name: "Break duty" })];
  const calendar: SchoolCalendar = {
    cycleDays: 6,
    cycleKind: "on",
    terms: [{ name: "Term 1", from: "2027-01-13", to: "2027-03-19", day: 3 }, { name: "", from: "2027-04-06", to: "", day: 1 }],
    daysOff: [{ name: "Half-term, and a day", from: "2027-02-19", to: "2027-02-22" }],
    publicHolidays: false,
  };

  it("come back as they were saved", async () => {
    await repo.saveTimetable(DIR, entries);
    await repo.saveSchoolCalendar(DIR, calendar);
    expect(await repo.loadTimetable(DIR)).toEqual(entries);
    expect(await repo.loadSchoolCalendar(DIR)).toEqual(calendar);
  });

  it("are empty, with a cycle of ten days, until something is saved", async () => {
    expect(await repo.loadTimetable(DIR)).toEqual([]);
    expect(await repo.loadSchoolCalendar(DIR)).toEqual(DEFAULT_SCHOOL_CALENDAR);
  });

  it("can be corrected in Excel, which has its own ways with times and dates", async () => {
    await fs.writeAtomic(`${DIR}/timetable.csv`, "day;start;end;class;name;room;period;calendar_title\r\n1;8:30;09:15:00;10A;;Lab 2;2;\r\n2;1:15 PM;2:00 PM;11B;;;;\r\n3;soon;09:15;12C;;;;\r\n");
    expect((await repo.loadTimetable(DIR)).map((e) => [e.day, e.start, e.end, e.className])).toEqual([[1, "08:30", "09:15", "10A"], [2, "13:15", "14:00", "11B"], [3, "soon", "09:15", "12C"]]);
    await fs.writeAtomic(`${DIR}/school_calendar.csv`, "kind;name;from;to;day\r\nCycle;week;;;99\r\nTerm;Term 1;2027/1/13;2027/03/19;3\r\nday_off;Half-term;2027/02/19;;\r\n");
    expect(await repo.loadSchoolCalendar(DIR)).toEqual({ ...DEFAULT_SCHOOL_CALENDAR, terms: [calendar.terms[0]], daysOff: [{ name: "Half-term", from: "2027-02-19", to: "2027-02-19" }] });
  });

  it("are joined day by day, and term by term", async () => {
    const saved = async (timetable: TimetableEntry[], cal: SchoolCalendar) => {
      await repo.saveTimetable(DIR, timetable);
      await repo.saveSchoolCalendar(DIR, cal);
      return Promise.all(["timetable.csv", "school_calendar.csv"].map((f) => fs.readText(`${DIR}/${f}`)));
    };
    const base = await saved(entries, calendar);
    const ours = await saved([{ ...entries[0], room: "Lab 4" }, entries[1]], { ...calendar, terms: [{ ...calendar.terms[0], day: 8 }, calendar.terms[1]] });
    const theirs = await saved([...entries, lesson(6, "10:00", "11B")], { ...calendar, cycleDays: 8, daysOff: [] });
    const joined = ["timetable.csv", "school_calendar.csv"].map((f, i) => mergeFile(f, base[i], ours[i], theirs[i]));
    expect(joined.map((j) => j.status === "merged" && j.clashes)).toEqual([[], []]);
    for (const [i, f] of ["timetable.csv", "school_calendar.csv"].entries()) await fs.writeAtomic(`${DIR}/${f}`, (joined[i] as { text: string }).text);
    expect(await repo.loadTimetable(DIR)).toEqual([{ ...entries[0], room: "Lab 4" }, entries[1], lesson(6, "10:00", "11B")]);
    expect(await repo.loadSchoolCalendar(DIR)).toEqual({ ...calendar, cycleDays: 8, daysOff: [], terms: [{ ...calendar.terms[0], day: 8 }, calendar.terms[1]] });
  });
});

describe("backups", () => {
  const LOCAL = "/this-computer/backups";
  const s1: Student = { id: "s1", firstName: "Amelia", lastName: "Adams", adamNo: "", gender: "", flags: "SEN", notes: "" };
  const students = `${DIR}/classes/${CLS}/students.csv`;

  /** Make reading some files fail, as Windows does for a file that isn't UTF-8 text or is open in Excel. */
  function refuseReads(refused: (path: string) => boolean): void {
    const { readText } = fs;
    fs.readText = (path) => (refused(path) ? Promise.reject(new Error(`${path}: os error 32`)) : readText.call(fs, path));
  }

  it("restores a snapshot over the live files, taking a safety copy first", async () => {
    await repo.saveStudents(DIR, CLS, [s1]);
    await fs.snapshot(DIR, "2026-01-01_080000", 14);
    // The live file is then wrecked.
    await repo.saveStudents(DIR, CLS, []);
    expect(await repo.loadStudents(DIR, CLS)).toHaveLength(0);
    const [snap] = await repo.listBackups(DIR);
    expect(snap).toEqual({ dir: `${DIR}/backups`, stamp: "2026-01-01_080000", onThisComputer: false, missing: [] });

    expect(await repo.restoreBackup(DIR, snap, `${DIR}/backups/pre-restore-test`)).toEqual({ notRestored: [] });
    expect(await repo.loadStudents(DIR, CLS)).toEqual([s1]);
    // The safety copy holds the pre-restore (empty) state and is listed.
    const safety = await getFS().readText(`${DIR}/backups/pre-restore-test/classes/${CLS}/students.csv`);
    expect(safety).not.toContain("s1");
    expect((await repo.listBackups(DIR)).map((b) => b.stamp)).toContain("pre-restore-test");
  });

  it("takes the launch backups on this computer, listed before the older ones in the data folder", async () => {
    await fs.snapshot(DIR, "2026-01-01_080000", 14);
    await fs.snapshot(DIR, "2026-02-01_080000", 14, undefined, LOCAL);
    await fs.snapshot(DIR, "2026-02-02_080000", 14, undefined, LOCAL);
    expect(await fs.exists(`${DIR}/backups/2026-02-01_080000`)).toBe(false);
    expect(await fs.exists(`${LOCAL}/2026-02-01_080000/classes/${CLS}/class.md`)).toBe(true);
    expect((await repo.listBackups(DIR, LOCAL)).map((b) => `${b.onThisComputer ? "here" : "folder"} ${b.stamp}`)).toEqual([
      "here 2026-02-02_080000",
      "here 2026-02-01_080000",
      "folder 2026-01-01_080000",
    ]);
    // Never anywhere but the app's own folder: old ones are pruned there.
    await expect(fs.snapshot(DIR, "x", 14, undefined, "/elsewhere")).rejects.toThrow(/local folder/);
  });

  it("restores from this computer's backups, with the safety copy kept here too", async () => {
    await repo.saveStudents(DIR, CLS, [s1]);
    await fs.snapshot(DIR, "2026-02-01_080000", 14, undefined, LOCAL);
    await repo.saveStudents(DIR, CLS, []);
    const [snap] = await repo.listBackups(DIR, LOCAL);
    await repo.restoreBackup(DIR, snap, `${LOCAL}/pre-restore-test`);
    expect(await repo.loadStudents(DIR, CLS)).toEqual([s1]);
    expect(await fs.exists(`${LOCAL}/pre-restore-test/classes/${CLS}/students.csv`)).toBe(true);
    expect(await fs.exists(`${DIR}/backups/pre-restore-test`)).toBe(false);
  });

  it("leaves alone files that aren't ClassKernel's own, in the backup and in the folder", async () => {
    await repo.saveStudents(DIR, CLS, [s1]);
    await getFS().writeAtomic(`${DIR}/desktop.ini`, "\uFFFE");
    await getFS().writeAtomic(`${DIR}/Form F scan.pdf`, "%PDF");
    await getFS().writeAtomic(`${DIR}/exports/marks.xlsx`, "PK");
    await fs.snapshot(DIR, "2026-02-01_080000", 14, undefined, LOCAL);
    await repo.saveStudents(DIR, CLS, []);
    refuseReads((path) => /desktop\.ini$|\.pdf$|\.xlsx$/.test(path));
    const [snap] = await repo.listBackups(DIR, LOCAL);
    expect(await repo.restoreBackup(DIR, snap, `${LOCAL}/pre-restore-test`)).toEqual({ notRestored: [] });
    expect(await repo.loadStudents(DIR, CLS)).toEqual([s1]);
  });

  it("changes nothing if a live file can't be read for the safety copy", async () => {
    await repo.saveStudents(DIR, CLS, [s1]);
    await fs.snapshot(DIR, "2026-02-01_080000", 14, undefined, LOCAL);
    await repo.saveStudents(DIR, CLS, []);
    refuseReads((path) => path === students);
    const [snap] = await repo.listBackups(DIR, LOCAL);
    await expect(repo.restoreBackup(DIR, snap, `${LOCAL}/pre-restore-test`)).rejects.toBeInstanceOf(repo.RestoreBlocked);
    expect(await fs.readTextIfExists(students)).not.toContain("s1");
  });

  it("restores the rest when one file can't be written, and says which", async () => {
    await repo.saveStudents(DIR, CLS, [s1]);
    await fs.snapshot(DIR, "2026-02-01_080000", 14, undefined, LOCAL);
    await repo.saveStudents(DIR, CLS, []);
    const info = `${DIR}/classes/${CLS}/class.md`;
    await getFS().writeAtomic(info, (await getFS().readText(info)).replace("Lab 2", "Lab 9"));
    const { writeAtomic } = fs;
    fs.writeAtomic = (path, text, root) =>
      path === students ? Promise.reject(new Error("os error 32")) : writeAtomic.call(fs, path, text, root);
    const [snap] = await repo.listBackups(DIR, LOCAL);
    expect(await repo.restoreBackup(DIR, snap, `${LOCAL}/pre-restore-test`)).toEqual({ notRestored: [`classes/${CLS}/students.csv`] });
    expect(await getFS().readText(info)).toContain("Lab 2");
  });

  it("rejects a restore of a missing snapshot", async () => {
    await expect(repo.restoreBackup(DIR, { dir: `${DIR}/backups`, stamp: "nope", onThisComputer: false, missing: [] }, "/data/backups/safety")).rejects.toThrow(
      /not found/i,
    );
  });
});

describe("rename", () => {
  it("moves the whole class folder", async () => {
    await repo.saveStudents(DIR, CLS, [{ id: "s1", firstName: "A", lastName: "B", adamNo: "", gender: "", flags: "", notes: "" }]);
    await repo.renameClass(DIR, CLS, "8A-Science");
    await repo.saveClassInfo(DIR, { name: "8A-Science", year: "8", subject: "Science", room: "", notes: "", archived: false, color: "" });
    const students = await repo.loadStudents(DIR, "8A-Science");
    expect(students).toHaveLength(1);
  });
});

describe("joining rules", () => {
  it("has a rule for every file the app saves, and only one", async () => {
    await repo.saveStudents(DIR, CLS, []);
    await repo.saveAttendance(DIR, CLS, []);
    await repo.saveBehaviourEvents(DIR, CLS, []);
    await repo.saveBathroomVisits(DIR, CLS, []);
    await repo.saveDesks(DIR, CLS, []);
    await repo.saveRoomConfig(DIR, CLS, DEFAULT_ROOM_CONFIG);
    await repo.saveSeating(DIR, CLS, []);
    await repo.saveSeatingPrefs(DIR, CLS, DEFAULT_SEATING_PREFS);
    await repo.saveReportComments(DIR, CLS, {});
    await repo.saveLessons(DIR, CLS, []);
    await repo.saveAssessments(DIR, CLS, []);
    await repo.saveAssessmentQuestions(DIR, CLS, []);
    await repo.saveQuestionMarks(DIR, CLS, [], []);
    await repo.saveMarks(DIR, CLS, []);
    await repo.saveTopics(DIR, []);
    await repo.saveCognitiveLevels(DIR, []);
    await repo.saveTimerPresets(DIR, []);
    await repo.saveTimetable(DIR, []);
    await repo.saveSchoolCalendar(DIR, DEFAULT_SCHOOL_CALENDAR);
    await repo.saveUserPrefs(DIR, DEFAULT_USER_PREFS);
    await repo.saveSharedRoom(DIR, "Lab", { desks: [], config: DEFAULT_ROOM_CONFIG });
    const saved = [...fs.files.keys()].map((k) => k.slice(DIR.length + 1)).filter((k) => !k.startsWith("backups/"));
    expect(saved.length).toBeGreaterThan(20);
    for (const rel of saved) {
      const matches = repo.FILE_RULES.filter((r) => r.pattern.test(rel));
      expect(matches.length, rel).toBe(1);
    }
  });

  it("keeps a report comment's 'updated' time until the comment changes", async () => {
    await repo.saveReportComments(DIR, CLS, { s1: "Good term", s2: "Keep going" });
    const first = await fs.readText(`${DIR}/classes/${CLS}/report_comments.csv`);
    const stamp = (text: string, id: string) => text.split("\r\n").find((l) => l.startsWith(id))?.split(",").pop();
    await new Promise((r) => setTimeout(r, 5));
    await repo.saveReportComments(DIR, CLS, { s1: "Good term", s2: "Keep going — much better" });
    const second = await fs.readText(`${DIR}/classes/${CLS}/report_comments.csv`);
    expect(stamp(second, "s1")).toBe(stamp(first, "s1"));
    expect(stamp(second, "s2")).not.toBe(stamp(first, "s2"));
  });
});
