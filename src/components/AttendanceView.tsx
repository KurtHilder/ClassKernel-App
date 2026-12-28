import { useEffect, useMemo, useRef, useState } from "react";
import { useApp, useAppPick } from "../store/appStore";
import { today } from "../lib/id";
import { AttendanceStatus, studentName, sortByName } from "../lib/types";
import { attendanceByStudent, attendanceSummary } from "../lib/stats";
import { longDate } from "../lib/format";
import { markEveryonePresent } from "../lib/lessonState";
import { isTyping, overlayUp } from "../lib/shortcuts";
import { takeBackMarks } from "../lib/undo";

const STATUSES: Array<{ code: AttendanceStatus; label: string }> = [
  { code: "P", label: "Present" },
  { code: "A", label: "Absent" },
  { code: "L", label: "Late" },
  { code: "E", label: "Excused" },
];

export default function AttendanceView() {
  const { students, attendance, setAttendance, showToast, userPrefs, sensitiveRevealed, revealSensitive } = useAppPick(
    "students",
    "attendance",
    "setAttendance",
    "showToast",
    "userPrefs",
    "sensitiveRevealed",
    "revealSensitive",
  );
  const [date, setDate] = useState(today());

  // The day's marks of the students in the class. One who was removed keeps theirs in the file, but isn't on this page.
  const todayEntries = useMemo(() => {
    const inClass = new Set(students.map((s) => s.id));
    return attendance.filter((e) => e.date === date && inClass.has(e.studentId));
  }, [attendance, date, students]);
  const statusOf = (studentId: string) => todayEntries.find((e) => e.studentId === studentId)?.status;
  const summary = attendanceSummary(todayEntries);
  const historical = useMemo(() => attendanceByStudent(attendance), [attendance]);

  // Register-taking happens front-of-class, so this screen is never gated —
  // but flags and per-student history stay hidden until explicitly revealed.
  const showDetails = !userPrefs.privacyMode || sensitiveRevealed;

  const setStatus = (studentId: string, status: AttendanceStatus) => {
    const rest = attendance.filter((e) => !(e.date === date && e.studentId === studentId));
    void setAttendance([...rest, { date, studentId, status, note: "" }]);
  };

  const markAllPresent = () => {
    const { attendance: next, made, before } = markEveryonePresent(attendance, students.map((s) => s.id), date);
    void setAttendance(next);
    showToast("Everyone marked present — adjust the exceptions", {
      label: "Undo",
      run: () => void setAttendance(takeBackMarks(useApp.getState().attendance, made, before)),
    });
  };

  const sorted = sortByName(students);

  // The register from the keyboard: P, A, L or E marks the student with the
  // focus ring (or else the first without a mark) and moves on to the next one
  // without a mark, so a class marked in order is one key per student. ↑ and ↓
  // choose another student, ← and → move along their buttons. Only while this
  // page is up, not behind a tool.
  const onScreen = useApp((st) => st.view === "attendance");
  const table = useRef<HTMLTableElement>(null);
  const latest = useRef({ sorted, statusOf, setStatus, showToast });
  latest.current = { sorted, statusOf, setStatus, showToast };
  useEffect(() => {
    if (!onScreen) return;
    const rows = () => [...(table.current?.querySelectorAll<HTMLElement>(".att-seg") ?? [])];
    const focusRow = (i: number, code?: AttendanceStatus) => {
      const row = rows()[i];
      const button =
        (code && row?.querySelector<HTMLElement>(`.att-btn.${code}`)) ||
        row?.querySelector<HTMLElement>('[aria-checked="true"]') ||
        row?.querySelector<HTMLElement>(".att-btn");
      button?.focus();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
      if (isTyping(e.target) || overlayUp()) return;
      const { sorted: list, statusOf: markOf, setStatus: mark, showToast: toast } = latest.current;
      if (list.length === 0) return;
      const at = rows().findIndex((r) => r.contains(document.activeElement));
      const firstUnmarked = list.findIndex((st) => !markOf(st.id));
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (at < 0) focusRow(Math.max(firstUnmarked, 0));
        else focusRow(Math.min(Math.max(at + (e.key === "ArrowDown" ? 1 : -1), 0), list.length - 1));
        return;
      }
      if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && at >= 0) {
        e.preventDefault();
        const buttons = [...rows()[at].querySelectorAll<HTMLElement>(".att-btn")];
        const i = buttons.indexOf(document.activeElement as HTMLElement);
        buttons[(i + (e.key === "ArrowRight" ? 1 : buttons.length - 1)) % buttons.length]?.focus();
        return;
      }
      const code = STATUSES.find((x) => x.code === e.key.toUpperCase())?.code;
      if (!code || e.repeat) return;
      e.preventDefault();
      const who = at >= 0 ? at : firstUnmarked;
      if (who < 0) {
        toast("Everyone has a mark: choose a student with ↑ or ↓ first");
        return;
      }
      mark(list[who].id, code);
      const next = list.findIndex((st, i) => i > who && !markOf(st.id));
      if (next >= 0) focusRow(next);
      else focusRow(who, code);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onScreen]);

  return (
    <div>
      <div className="view-header">
        {/* The box holds what is being typed. Left empty, it goes back to the date below: every mark has a day. */}
        <input
          type="date"
          defaultValue={date}
          onChange={(e) => e.target.value && setDate(e.target.value)}
          onBlur={(e) => (e.target.value = date)}
        />
        <div className="spacer" />
        <div className="att-summary">
          <span>✓ {summary.present} present</span>
          <span>✗ {summary.absent} absent</span>
          <span>⏱ {summary.late} late</span>
          <span>◦ {summary.excused} excused</span>
          <span>{students.length - todayEntries.length} unmarked</span>
        </div>
        <button className="primary" onClick={markAllPresent}>
          All present
        </button>
      </div>
      <p className="muted att-legend">
        P present · A absent · L late · E excused · type the letter to mark the next student, <kbd>↑</kbd> <kbd>↓</kbd> to
        choose another
      </p>

      <table className="data fit" ref={table}>
        <thead>
          <tr>
            <th>Student</th>
            <th style={{ width: 220 }}>{date === today() ? "Today" : longDate(date)}</th>
            {showDetails && (
              <>
                <th style={{ width: 130 }}>Attendance rate</th>
                <th style={{ width: 90 }}>Absences</th>
                <th style={{ width: 80 }}>Lates</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {sorted.map((s) => {
            const current = statusOf(s.id);
            const hist = historical.get(s.id);
            return (
              <tr key={s.id}>
                <td>
                  {studentName(s)}
                  {showDetails &&
                    s.flags &&
                    s.flags
                      .split(";")
                      .filter(Boolean)
                      .map((f) => (
                        <span key={f} className="tag warn" style={{ marginLeft: 6 }}>
                          {f}
                        </span>
                      ))}
                </td>
                <td>
                  <div className="att-seg" role="radiogroup" aria-label={`Attendance for ${studentName(s)}`}>
                    {STATUSES.map(({ code, label }) => (
                      <button
                        key={code}
                        title={label}
                        role="radio"
                        aria-checked={current === code}
                        className={`att-btn ${code} ${current === code ? "on" : ""}`}
                        onClick={() => setStatus(s.id, code)}
                      >
                        {code}
                      </button>
                    ))}
                  </div>
                </td>
                {showDetails && (
                  <>
                    <td>{hist?.rate != null ? `${Math.round(hist.rate * 100)}%` : <span className="muted">—</span>}</td>
                    <td>{hist?.absent ?? 0}</td>
                    <td>{hist?.late ?? 0}</td>
                  </>
                )}
              </tr>
            );
          })}
          {students.length === 0 && (
            <tr>
              <td colSpan={showDetails ? 5 : 2} className="empty-row">
                Add students in Settings → Students first.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {!showDetails && (
        <p className="muted">
          Flags and attendance history are hidden while this screen may be visible to the class.{" "}
          <button className="small" onClick={revealSensitive}>
            Show details
          </button>
        </p>
      )}
    </div>
  );
}
